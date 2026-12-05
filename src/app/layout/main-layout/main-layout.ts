import { networkCatalogPermissionAliases } from '../../core/guards/network-catalog-permissions';
import { visibleNavigation } from '../navigation/nav-visibility';
import { MatDialog } from '@angular/material/dialog';
// ==========================================================
// Layout: main-layout.ts
// ----------------------------------------------------------
// Menu lateral, Topbar, Tenant Switch, Responsividade,
// Avatar, Logout, Breadcrumb e integração com API.
// ==========================================================

import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  HostBinding,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';

import { NgTemplateOutlet } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';

// Shared
import { BreadcrumbComponent } from '../../shared/breadcrumb/breadcrumb';
import { PhoneDock } from '../../shared/phone-dock/phone-dock';
import { PhoneDockButton } from '../../shared/phone-dock/phone-dock-button';
import { openAssistantDialog, type AssistantScreen } from '../../shared/assistant/assistant-dialog';
import { PhoneDockService } from '../../shared/phone-dock/phone-dock.service';
import { ConversationsDock } from '../../shared/conversations-dock/conversations-dock';
import { ConversationsDockButton } from '../../shared/conversations-dock/conversations-dock-button';
import { ConversationsDockService } from '../../shared/conversations-dock/conversations-dock.service';
import { isSignedStorageUrl } from '../../shared/storage/signed-url';
import { NavigationLoadingService } from '../../shared/route-loader/navigation-loading.service';
import { AsyncOperationActivityComponent } from '../../shared/operations/async-operation-activity';
import { AsyncOperationsService } from '../../shared/operations/async-operations.service';
import {
  InboxNotification,
  NotificationInboxService,
} from '../../services/notification-inbox.service';
import { navUnreadCounts, routePath } from '../navigation/nav-unread';
import {
  notificationAriaLabel,
  notificationDescription,
  notificationIcon,
  notificationTitle,
} from '../../services/notification-display';

// Material
import { MatBadgeModule } from '@angular/material/badge';
import { MatIconModule } from '@angular/material/icon';
import { MatMenu, MatMenuModule } from '@angular/material/menu';
import { MatSidenav, MatSidenavModule } from '@angular/material/sidenav';
import { MatButtonModule } from '@angular/material/button';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatTooltipModule } from '@angular/material/tooltip';

// Services
import { ThemeMode, ThemeService } from '../../services/theme.service';
import { AuthService } from '../../services/auth.service';
import { TenantService } from '../../services/tenant.service';
import { NetworkService } from '../../services/network.service';
import { SessionService } from '../../services/session.service';
import { ApiService } from '../../services/api.service';
import { AppI18nService, AppLanguage, LanguageOptionCode } from '../../services/app-i18n.service';
import { RuntimeVersionService } from '../../services/runtime-version.service';
import { SystemParameterService } from '../../services/system-parameter.service';
import { BillingService } from '../../pages/billing/shared/billing.service';
import { SupportReportService } from '../../services/support-report.service';
import { HelpVideoService } from '../../services/help-video.service';
import { HelpVideoButtonComponent } from '../../shared/help-video/help-video-button';
import { NAV_ITEMS, NavItem } from '../navigation/nav-registry';
import {
  NAV_CATEGORY_ICONS,
  estimateCompactFlyoutHeight,
  fitCompactFlyout,
  navCategoryGroupId,
  navCategoryKey,
  toggleNavSection,
  withCategoryGroups,
  withSectionTitles,
} from '../navigation/nav-sections';
import { MNS_MENU } from '../../shared/menu/mns-menu';
import { ContextModeService, type ContextMode } from '../../services/context-mode.service';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  extractEnvironmentAccess,
  tenantIdentityLine,
  tenantIdentityParts,
  normalizeEnvironmentUUID,
  readStoredEnvironmentUUID,
  resolveSelectedEnvironmentUUID,
  writeStoredEnvironmentUUID,
} from '../../core/environment/environment-context';

// =======================================================
// Types
// =======================================================

/**
 * Localized menu entry; `path` is the full translated trail used for tooltips, `searchText` adds
 * the category titles above the entry (they are not part of the path) so search finds them too.
 */
interface ShellNavItem extends NavItem {
  path: string;
  searchText: string;
  areaTitle?: string;
  categoryTitle?: string;
  /** Display-only category group of the expanded sidebar (`withCategoryGroups`). */
  categoryGroup?: boolean;
  children?: ShellNavItem[];
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export interface UserEnvironment {
  EnvironmentUUID: string;
  EnvironmentName: string;
  RoleCode: string;
  RoleName: string;
  Status: number;
  IsDefault?: number;
  TenantCode?: string | null;
  TaxIdLabel?: string | null;
  TaxIdDisplay?: string | null;
}

/** The tenant menu shows a search field above this many tenants. */
const TENANT_SEARCH_THRESHOLD = 7;

interface UserAccessResponse {
  status: string;
  message: string;
  data?: {
    access?: UserEnvironment[];
  };
}

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    RouterOutlet,
    RouterLink,
    BreadcrumbComponent,
    AsyncOperationActivityComponent,
    PhoneDock,
    PhoneDockButton,
    ConversationsDock,
    ConversationsDockButton,
    HelpVideoButtonComponent,
    MatBadgeModule,
    MatIconModule,
    MatMenuModule,
    MatSidenavModule,
    MatButtonModule,
    MatToolbarModule,
    MatTooltipModule,
    MNS_MENU,
    TranslocoPipe,
  ],
  templateUrl: './main-layout.html',
  styleUrls: ['./main-layout.scss'],
  host: { '(document:keydown)': 'onGlobalKeydown($event)' },
})
export class MainLayout {
  // =======================================================
  // Injected Services
  // =======================================================
  private readonly themeService = inject(ThemeService);
  private readonly auth = inject(AuthService);
  private readonly contextModes = inject(ContextModeService);
  private readonly tenantAccess = inject(TenantService);
  private readonly router = inject(Router);
  private readonly network = inject(NetworkService);
  private readonly session = inject(SessionService);
  private readonly api = inject(ApiService);
  private readonly i18n = inject(AppI18nService);
  readonly phoneDock = inject(PhoneDockService);
  readonly conversationsDock = inject(ConversationsDockService);
  private readonly runtimeVersion = inject(RuntimeVersionService);
  private readonly parameters = inject(SystemParameterService);
  private readonly billing = inject(BillingService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly navigationLoadingService = inject(NavigationLoadingService);
  private readonly navigationEvent = toSignal(this.router.events, { initialValue: null });
  readonly asyncOperations = inject(AsyncOperationsService);
  protected readonly inbox = inject(NotificationInboxService);
  private readonly reportService = inject(SupportReportService);
  readonly helpVideos = inject(HelpVideoService);
  private readonly dialogs = inject(MatDialog);

  // =======================================================
  // Signals — Core UI State
  // =======================================================
  readonly theme = this.themeService.theme;
  readonly themeOptions: { value: ThemeMode; label: string; icon: string }[] = [
    { value: 'light', label: 'topbar.themeLight', icon: 'light_mode' },
    { value: 'dark', label: 'topbar.themeDark', icon: 'dark_mode' },
    { value: 'midnight', label: 'topbar.themeMidnight', icon: 'nights_stay' },
    { value: 'system', label: 'topbar.themeSystem', icon: 'settings_suggest' },
  ];
  readonly user = this.auth.user;
  readonly online = this.network.online;

  readonly sidenav = viewChild(MatSidenav);
  readonly drawerOpened = signal(true);
  readonly drawerCompact = signal(false);
  readonly isDesktopCompact = computed(() => this.drawerCompact() && !this.isHandset());
  readonly compactHoverRootId = signal<string | null>(null);
  readonly compactHoverChildId = signal<string | null>(null);
  readonly compactHoverGrandId = signal<string | null>(null);
  readonly compactRootFlyoutTop = signal(8);
  readonly compactChildFlyoutTop = signal(8);
  readonly compactGrandFlyoutTop = signal(8);
  readonly compactFlyoutLeft = signal(92);
  readonly compactChildFlyoutLeft = signal(334);
  readonly compactGrandFlyoutLeft = signal(576);
  readonly compactRootFlyoutMaxHeight = signal(560);
  readonly compactChildFlyoutMaxHeight = signal(560);
  readonly compactGrandFlyoutMaxHeight = signal(560);
  readonly menuSearch = signal('');
  readonly isSearching = computed(() => this.menuSearch().trim().length > 0);
  readonly isHandset = signal(this.checkHandset());
  readonly currentYear = new Date().getFullYear();
  readonly expandedSections = signal<Set<string>>(new Set());
  readonly currentLanguage = this.i18n.language;
  readonly currentLanguageOption = this.i18n.selectedLanguageOption;
  readonly languageOptions = this.i18n.languageOptions;
  readonly appVersion = this.runtimeVersion.appVersion;

  showUpdateNotice() {
    if (this.appVersion().updateAvailable) this.runtimeVersion.showUpdateNotice();
  }
  readonly navigationLoading = this.navigationLoadingService.isNavigating;

  // =======================================================
  // Tenant Signals
  // =======================================================
  readonly environments = signal<UserEnvironment[]>([]);
  readonly activeEnvironmentId = signal<string | null>(null);
  readonly commercialEntitlements = signal<string[]>([]);
  readonly loadingEnvironments = signal<boolean>(false);
  readonly contextMode = this.contextModes.mode;
  readonly isMasterUser = this.contextModes.isMasterUser;
  readonly effectiveContextMode = this.contextModes.effectiveMode;

  readonly currentEnvironment = computed(() => {
    const list = this.environments();
    const id = this.activeEnvironmentId();
    return list.find((e) => e.EnvironmentUUID === id) ?? null;
  });

  readonly currentEnvironmentName = computed(
    () => this.currentEnvironment()?.EnvironmentName ?? this.i18n.t('layout.noEnvironment'),
  );
  readonly currentEnvironmentTooltip = computed(() =>
    [this.currentEnvironmentName(), tenantIdentityLine(this.currentEnvironment())]
      .filter(Boolean)
      .join('\n'),
  );
  readonly tenantIdentityLine = tenantIdentityLine;
  readonly tenantIdentityParts = tenantIdentityParts;
  readonly scopeMenu = viewChild<MatMenu>('scopeMenu');
  readonly tenantSearch = signal('');
  readonly showTenantSearch = computed(() => this.environments().length > TENANT_SEARCH_THRESHOLD);
  /** Filters the complete membership list by name, public code or tax ID digits. */
  readonly filteredEnvironments = computed(() => {
    const term = this.tenantSearch().trim().toLowerCase();
    const list = this.environments();
    if (!term) return list;
    const compact = term.replace(/[^0-9a-z]/g, '');
    return list.filter((env) => {
      const text = [env.EnvironmentName, env.TenantCode, env.TaxIdDisplay]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return text.includes(term) || (!!compact && text.replace(/[^0-9a-z]/g, '').includes(compact));
    });
  });

  private static readonly LAYOUT_COMPACT_STORAGE_KEY = 'mc_layout_compact';
  private compactCloseTimer: ReturnType<typeof setTimeout> | null = null;
  private autoExpandScheduled = false;

  @HostBinding('class')
  themeClass = '';

  constructor() {
    // Atualiza tema automaticamente
    effect(() => {
      this.themeClass = `${this.theme()}-theme`;
    });

    effect(() => {
      this.localizedNavItems();
      this.scheduleAutoExpandSections();
    });

    effect(() => {
      this.billing.entitlementRevision();
      if (this.auth.isLoggedIn() && this.activeEnvironmentId()) {
        void this.refreshCommercialEntitlements();
      }
    });

    // Phone dock: tenants with PhoneWeb (fail-closed entitlement), never in master context.
    effect(() => {
      this.phoneDock.available.set(
        this.auth.isLoggedIn() &&
          Boolean(this.activeEnvironmentId()) &&
          this.effectiveContextMode() !== 'master' &&
          this.hasCommercialEntitlement('module.voip.phone.user'),
      );
    });
    effect(() => {
      this.phoneDock.environmentChanged(this.activeEnvironmentId());
    });

    // Conversations dock: tenants with the Conversas module and `tenant.conversations.read`.
    effect(() => {
      this.conversationsDock.setAvailable(
        this.auth.isLoggedIn() &&
          Boolean(this.activeEnvironmentId()) &&
          this.effectiveContextMode() !== 'master' &&
          this.hasPermission('tenant.conversations.read') &&
          this.hasCommercialEntitlement('module.conversations.*'),
      );
    });
    effect(() => {
      this.conversationsDock.environmentChanged(this.activeEnvironmentId());
    });

    effect(() => {
      if (this.auth.isLoggedIn()) return;
      this.activeEnvironmentId.set(null);
      this.environments.set([]);
      this.commercialEntitlements.set([]);
      this.closeCompactFlyouts();
    });

    // Responsividade
    if (typeof window !== 'undefined') {
      const compactStored = localStorage.getItem(MainLayout.LAYOUT_COMPACT_STORAGE_KEY) === '1';
      if (compactStored && !this.checkHandset()) {
        this.drawerCompact.set(true);
      }

      const resize = () => {
        const mobile = this.checkHandset();
        const wasHandset = this.isHandset();
        this.isHandset.set(mobile);

        if (mobile) {
          this.drawerOpened.set(false);
          this.drawerCompact.set(false);
          this.closeCompactFlyouts();
        } else if (wasHandset) {
          this.drawerOpened.set(true);
          const restoreCompact =
            localStorage.getItem(MainLayout.LAYOUT_COMPACT_STORAGE_KEY) === '1';
          this.drawerCompact.set(restoreCompact);
          this.closeCompactFlyouts();
        }
      };

      resize();
      window.addEventListener('resize', resize);
      this.destroyRef.onDestroy(() => window.removeEventListener('resize', resize));
    }

    // Auto expand menus
    effect(() => {
      const event = this.navigationEvent();
      if (event instanceof NavigationEnd) {
        this.scheduleAutoExpandSections();
        void this.refreshCommercialEntitlements();
      }
    });

    this.destroyRef.onDestroy(() => this.clearCompactCloseTimer());
    this.scheduleAutoExpandSections();

    // Carrega environments (tenants); reloads when a tenant identity changes.
    void this.initEnvironments();
    let accessRevision = this.tenantAccess.accessRevision();
    effect(() => {
      const revision = this.tenantAccess.accessRevision();
      if (revision === accessRevision) return;
      accessRevision = revision;
      void this.initEnvironments();
    });
    void this.runtimeVersion.refresh();

    effect(() => {
      const loggedIn = this.auth.isLoggedIn();
      const tenant = this.activeEnvironmentId();
      const master = this.effectiveContextMode() === 'master';
      if (!loggedIn || (!tenant && !master)) return;
      void this.asyncOperations.resume(this.destroyRef);
    });
  }

  // =======================================================
  // Responsividade
  // =======================================================
  private checkHandset(): boolean {
    return typeof window !== 'undefined' && window.innerWidth <= 960;
  }

  toggleDrawer() {
    if (this.isHandset()) {
      this.drawerOpened.set(!this.drawerOpened());
      return;
    }

    if (!this.drawerOpened()) {
      this.drawerOpened.set(true);
      void this.sidenav()?.open();
    }
    this.closeCompactFlyouts();
    this.setDesktopCompact(!this.drawerCompact());
  }

  closeDrawerOnMobile() {
    if (this.isHandset()) this.drawerOpened.set(false);
  }

  // =======================================================
  // Navegação e Menu
  // =======================================================
  isActiveRoute(route?: string): boolean {
    if (!route) return false;
    const normalize = (url: string) => {
      const path = url.split(/[?#]/)[0]?.replace(/\/+$/, '');
      return path || '/';
    };

    return normalize(this.router.url) === normalize(route);
  }

  // =======================================================
  // App assistant (Ask panel, Ctrl+K / Cmd+K)
  // =======================================================

  /** The assistant answers inside the active tenant; without one only the menu search exists. */
  readonly assistantAvailable = computed(() => !!this.activeEnvironmentId());

  onGlobalKeydown(event: KeyboardEvent): void {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    if (event.defaultPrevented) return;
    // Terminals (VPS and device consoles) keep Ctrl+K for the shell (kill to end of line).
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('.xterm, mns-terminal, [data-keep-shortcuts]')) return;
    if (event.key.toLowerCase() !== 'k') return;
    if (!this.assistantAvailable()) return;
    event.preventDefault();
    this.openAssistant();
  }

  openAssistant(): void {
    if (!this.assistantAvailable()) return;
    openAssistantDialog(this.dialogs, {
      screens: () => this.assistantScreens(),
      // Path only: filters in the query string may hold personal data.
      route: this.router.url.split(/[?#]/)[0],
    });
  }

  /** Visible menu leaves the user can open (permission, scope and contract already applied). */
  private assistantScreens(): AssistantScreen[] {
    const screens: AssistantScreen[] = [];
    const walk = (items: ShellNavItem[], icon?: string) => {
      for (const item of items) {
        const itemIcon = item.icon ?? icon;
        if (item.children?.length) {
          walk(item.children, itemIcon);
          continue;
        }
        const route = this.routeForItem(item);
        if (!route || route.includes(':')) continue;
        screens.push({
          label: item.label,
          path: item.searchText || item.path,
          route,
          icon: itemIcon,
        });
      }
    };
    walk(this.localizedNavItems());
    return screens;
  }

  private routeForItem(item: NavItem): string | undefined {
    const scope = item.scope ?? 'public';
    const mode = this.effectiveContextMode();

    if (scope === 'public') return item.route;
    if (scope === 'master') {
      return this.isMasterUser() && mode === 'master' ? item.masterRoute : undefined;
    }
    if (scope === 'both') {
      if (this.isMasterUser() && mode === 'master') return item.masterRoute;
      return item.route;
    }
    return mode === 'tenant' ? item.route : undefined;
  }

  /**
   * Unread notifications projected on the visible menu (inbox summary per App page): the leaf
   * shows the count and every ancestor a dot, so the path to the page is marked at every level,
   * in the expanded menu and in the compact flyouts alike.
   */
  readonly navUnread = computed(() =>
    navUnreadCounts(
      this.sidebarGroupedItems(),
      (item) => this.routeForItem(item),
      this.inbox.unreadByRoute(),
    ),
  );

  /** Unread notifications at or below a menu entry (0 = nothing). */
  navUnreadCount(item: NavItem): number {
    return this.navUnread().get(item.id) ?? 0;
  }

  /** Screen reader suffix of a menu entry with unread notifications. */
  navUnreadLabel(item: NavItem, count: number): string {
    if (item.children?.length) return this.i18n.t('notifications.navUnreadInside');
    return count === 1
      ? this.i18n.t('notifications.navUnreadOne')
      : this.i18n.t('notifications.navUnreadMany', { count: String(count) });
  }

  /** Menu leaf briefly highlighted after opening a notification from the bell. */
  readonly notifiedNavId = signal<string | null>(null);
  private notifiedTimer: ReturnType<typeof setTimeout> | null = null;

  private highlightNavFor(route: string) {
    const path = routePath(route);
    let found: string | null = null;
    const walk = (items: NavItem[]) => {
      for (const item of items) {
        if (found) return;
        if (item.children?.length) walk(item.children);
        else {
          const target = this.routeForItem(item);
          if (target && routePath(target) === path) found = item.id;
        }
      }
    };
    walk(this.localizedNavItems());
    if (this.notifiedTimer) clearTimeout(this.notifiedTimer);
    this.notifiedNavId.set(found);
    if (found) this.notifiedTimer = setTimeout(() => this.notifiedNavId.set(null), 4000);
  }

  isActiveItem(item: NavItem): boolean {
    return this.isActiveRoute(item.route) || this.isActiveRoute(item.masterRoute);
  }

  isActiveSection(item: NavItem): boolean {
    return (
      this.isActiveRoute(item.route) ||
      this.isActiveRoute(item.masterRoute) ||
      (item.children?.some((child) => this.isActiveSection(child)) ?? false)
    );
  }

  autoExpandSections() {
    const expanded = new Set<string>();
    const scan = (items: NavItem[]) => {
      for (const it of items) {
        if (this.isActiveSection(it)) expanded.add(it.id);
        if (it.children) scan(it.children);
      }
    };
    scan(this.sidebarGroupedItems());
    this.expandedSections.set(expanded);
  }

  private scheduleAutoExpandSections() {
    if (this.autoExpandScheduled) return;
    this.autoExpandScheduled = true;

    queueMicrotask(() => {
      this.autoExpandScheduled = false;
      this.autoExpandSections();
    });
  }

  isExpanded(id: string) {
    return this.expandedSections().has(id);
  }

  toggleSection(id: string) {
    // Accordion at every level: opening an entry closes its open siblings (app.md → Navigation).
    this.expandedSections.set(toggleNavSection(this.sidebarNavItems, this.expandedSections(), id));
  }

  async navigateTo(item: NavItem) {
    const route = this.routeForItem(item);
    if (!route) return;
    await this.router.navigate([route]);
    this.closeDrawerOnMobile();
  }

  onRootItemClick(item: NavItem) {
    if (!this.isHandset() && this.drawerCompact() && item.children?.length) {
      this.onCompactRootEnter(item);
      return;
    }

    if (item.children?.length) this.toggleSection(item.id);
    else void this.navigateTo(item);
  }

  private setDesktopCompact(enabled: boolean) {
    this.drawerCompact.set(enabled);
    this.closeCompactFlyouts();

    if (typeof localStorage !== 'undefined') {
      if (enabled) {
        localStorage.setItem(MainLayout.LAYOUT_COMPACT_STORAGE_KEY, '1');
      } else {
        localStorage.removeItem(MainLayout.LAYOUT_COMPACT_STORAGE_KEY);
      }
    }
  }

  readonly compactHoverRootItem = computed(() => {
    if (!this.isDesktopCompact()) return null;
    const id = this.compactHoverRootId();
    if (!id) return null;
    // Titled menu, so the flyouts show the category titles too.
    return this.sectionedNavItems().find((item) => item.id === id) ?? null;
  });

  readonly compactHoverChildItem = computed(() => {
    const root = this.compactHoverRootItem();
    const id = this.compactHoverChildId();
    if (!root || !id) return null;
    return root.children?.find((child) => child.id === id) ?? null;
  });

  readonly compactHoverGrandItem = computed(() => {
    const child = this.compactHoverChildItem();
    const id = this.compactHoverGrandId();
    if (!child || !id) return null;
    return child.children?.find((grand) => grand.id === id) ?? null;
  });

  onCompactRootEnter(item: NavItem, event?: MouseEvent) {
    if (!this.isDesktopCompact()) return;

    this.clearCompactCloseTimer();

    if (!item.children?.length) {
      this.closeCompactFlyouts();
      return;
    }

    this.compactHoverRootId.set(item.id);
    this.compactHoverChildId.set(null);
    this.compactHoverGrandId.set(null);
    const placement = this.computeFlyoutPlacement(event, this.compactFlyoutEntries(item.id));
    this.compactRootFlyoutTop.set(placement.top);
    this.compactFlyoutLeft.set(placement.left);
    this.compactRootFlyoutMaxHeight.set(placement.maxHeight);
    this.refitCompactFlyout('root', placement.anchorTop);
  }

  onCompactRootLeave() {
    this.scheduleCompactClose();
  }

  onCompactChildEnter(item: NavItem, event?: MouseEvent) {
    this.clearCompactCloseTimer();

    if (!item.children?.length) {
      this.compactHoverChildId.set(null);
      this.compactHoverGrandId.set(null);
      return;
    }

    this.compactHoverChildId.set(item.id);
    this.compactHoverGrandId.set(null);
    const placement = this.computeFlyoutPlacement(event, item.children ?? []);
    this.compactChildFlyoutTop.set(placement.top);
    this.compactChildFlyoutLeft.set(placement.left);
    this.compactChildFlyoutMaxHeight.set(placement.maxHeight);
    this.refitCompactFlyout('child', placement.anchorTop);
  }

  onCompactGrandEnter(item: NavItem, event?: MouseEvent) {
    this.clearCompactCloseTimer();

    if (!item.children?.length) {
      this.compactHoverGrandId.set(null);
      return;
    }

    this.compactHoverGrandId.set(item.id);
    const placement = this.computeFlyoutPlacement(event, item.children ?? []);
    this.compactGrandFlyoutTop.set(placement.top);
    this.compactGrandFlyoutLeft.set(placement.left);
    this.compactGrandFlyoutMaxHeight.set(placement.maxHeight);
    this.refitCompactFlyout('grand', placement.anchorTop);
  }

  onCompactFlyoutEnter() {
    this.clearCompactCloseTimer();
  }

  onCompactFlyoutLeave() {
    this.scheduleCompactClose();
  }

  async onCompactFlyoutNavigate(item: NavItem) {
    await this.navigateTo(item);
    this.closeCompactFlyouts();
  }

  /** Entries of the root flyout as rendered (with category titles), for the height estimate. */
  private compactFlyoutEntries(rootId: string): NavItem[] {
    return this.filteredNavItems.find((root) => root.id === rootId)?.children ?? [];
  }

  private computeFlyoutPlacement(
    event: MouseEvent | undefined,
    entries: readonly { id: string; categoryTitle?: string }[],
  ) {
    const target = event?.currentTarget as HTMLElement | null;
    if (!target || typeof window === 'undefined') {
      return {
        top: this.compactRootFlyoutTop(),
        left: this.compactFlyoutLeft(),
        maxHeight: this.compactRootFlyoutMaxHeight(),
        anchorTop: this.compactRootFlyoutTop(),
      };
    }

    const viewportWidth = window.innerWidth;
    const margin = 16;
    const gap = 8;
    const flyoutWidth = 234;
    const targetRect = target.getBoundingClientRect();
    const sidenav = target.closest('mat-sidenav') as HTMLElement | null;
    const sidenavRect = sidenav?.getBoundingClientRect();
    const preferredLeft =
      target.classList.contains('root-item') && sidenavRect
        ? sidenavRect.right + gap
        : targetRect.right + gap;
    const fallbackLeft = targetRect.left - flyoutWidth - gap;
    const maxLeft = Math.max(margin, viewportWidth - flyoutWidth - margin);
    const left =
      preferredLeft <= maxLeft ? preferredLeft : Math.max(margin, Math.min(fallbackLeft, maxLeft));
    const { top, maxHeight } = fitCompactFlyout(
      targetRect.top,
      estimateCompactFlyoutHeight(entries),
      window.innerHeight,
      margin,
    );

    return { top, left: Math.round(left), maxHeight, anchorTop: targetRect.top };
  }

  /**
   * The estimate places the flyout at once; after it renders, its real height (fonts, badges,
   * long labels) decides the final top, so it never runs past the bottom of the viewport.
   */
  private refitCompactFlyout(level: 'root' | 'child' | 'grand', anchorTop: number) {
    if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') return;
    requestAnimationFrame(() => {
      const panel = this.host.nativeElement.querySelector<HTMLElement>(`.compact-flyout-${level}`);
      if (!panel) return;
      const { top } = fitCompactFlyout(anchorTop, panel.scrollHeight, window.innerHeight);
      const signals = {
        root: this.compactRootFlyoutTop,
        child: this.compactChildFlyoutTop,
        grand: this.compactGrandFlyoutTop,
      };
      signals[level].set(top);
    });
  }

  private scheduleCompactClose() {
    this.clearCompactCloseTimer();
    this.compactCloseTimer = setTimeout(() => this.closeCompactFlyouts(), 140);
  }

  private clearCompactCloseTimer() {
    if (!this.compactCloseTimer) return;
    clearTimeout(this.compactCloseTimer);
    this.compactCloseTimer = null;
  }

  private closeCompactFlyouts() {
    this.clearCompactCloseTimer();
    this.compactHoverRootId.set(null);
    this.compactHoverChildId.set(null);
    this.compactHoverGrandId.set(null);
  }

  // =======================================================
  // ✅ MENU: autoridade de plataforma vs tenant
  // =======================================================
  private currentKnownEnvironmentUUID(): string | null {
    return (
      normalizeEnvironmentUUID(this.activeEnvironmentId()) ??
      readStoredEnvironmentUUID() ??
      normalizeEnvironmentUUID(this.auth.user()?.EnvironmentUUID)
    );
  }

  private hasTenantSelected(): boolean {
    return !!this.currentKnownEnvironmentUUID();
  }

  /** Keeps the content-sized scope panel from shrinking while the tenant search filters it. */
  lockScopeMenuWidth(): void {
    const panelId = this.scopeMenu()?.panelId;
    requestAnimationFrame(() => {
      const panel = panelId ? document.getElementById(panelId) : null;
      if (panel) panel.style.minWidth = `${panel.offsetWidth}px`;
    });
  }

  setContextMode(mode: ContextMode) {
    if (!this.isMasterUser()) return;
    this.contextModes.set(mode);
    this.closeCompactFlyouts();
    void this.refreshCommercialEntitlements();
    this.scheduleAutoExpandSections();
  }

  // =======================================================
  // Scope trigger: System/Tenant context and active tenant (always named)
  // =======================================================
  readonly showScopeSwitch = computed(() => this.isMasterUser() || !!this.environments().length);

  scopeName() {
    return this.effectiveContextMode() === 'master'
      ? this.i18n.t('topbar.system')
      : this.currentEnvironmentName();
  }

  scopeTooltip() {
    return this.effectiveContextMode() === 'master'
      ? `${this.i18n.t('topbar.context')}: ${this.i18n.t('topbar.system')}`
      : this.currentEnvironmentTooltip();
  }

  scopeAriaLabel() {
    return this.effectiveContextMode() === 'master'
      ? this.scopeTooltip()
      : `${this.i18n.t('topbar.tenant')}: ${this.currentEnvironmentTooltip()}`;
  }

  scopeMenuLabel() {
    return this.i18n.t(this.isMasterUser() ? 'topbar.context' : 'topbar.tenant');
  }

  languageTriggerLabel() {
    return `${this.i18n.t('topbar.language')}: ${this.i18n.t(this.currentLanguageLabel())}`;
  }

  // =======================================================
  // Notifications bell (things that happened to me; Activity is the work I started)
  // =======================================================
  /** Text read by screen readers when the unread count grows (WCAG 4.1.3). */
  readonly notificationsAnnouncement = signal('');
  private lastUnreadCount = 0;
  private readonly announceUnread = effect(() => {
    const count = this.inbox.unreadCount();
    if (count > this.lastUnreadCount) {
      this.notificationsAnnouncement.set(this.unreadLabel(count));
    }
    this.lastUnreadCount = count;
  });

  private unreadLabel(count: number) {
    return count === 1
      ? this.i18n.t('topbar.notificationsUnreadOne')
      : this.i18n.t('topbar.notificationsUnread', { count: String(count) });
  }

  notificationsBadge(): string | null {
    const count = this.inbox.unreadCount();
    return count > 9 ? '9+' : count > 0 ? String(count) : null;
  }

  notificationsLabel() {
    const count = this.inbox.unreadCount();
    return count ? this.unreadLabel(count) : this.i18n.t('topbar.notifications');
  }

  notificationsHint() {
    const count = this.inbox.unreadCount();
    if (!count) return null;
    return count === 1
      ? this.i18n.t('topbar.notificationsHintOne')
      : this.i18n.t('topbar.notificationsHint', { count: String(count) });
  }

  private readonly translate = (key: string, params?: Record<string, string>) =>
    this.i18n.t(key, params);

  notificationIcon(item: InboxNotification) {
    return notificationIcon(item);
  }

  notificationTitle(item: InboxNotification) {
    return notificationTitle(item, this.translate);
  }

  notificationDescription(item: InboxNotification) {
    return notificationDescription(item, this.i18n.language());
  }

  notificationAriaLabel(item: InboxNotification) {
    return notificationAriaLabel(item, this.translate, this.i18n.language());
  }

  openNotifications() {
    void this.inbox.load();
    void this.inbox.refresh();
  }

  openNotification(item: InboxNotification) {
    void this.inbox.markRead(item);
    const route = item.route || '/';
    // Navigation auto-expands the menu path; the leaf is highlighted for a few seconds.
    void this.router.navigateByUrl(route).then(() => this.highlightNavFor(route));
  }

  /** Panel order: unread first ("New" section), then the read ones ("Earlier"). */
  readonly panelItems = computed(() => {
    const items = this.inbox.items();
    return [...items.filter((item) => !item.readAt), ...items.filter((item) => !!item.readAt)];
  });

  /** A section heading opens the list and the first read item after unread ones. */
  startsPanelSection(index: number): boolean {
    const items = this.panelItems();
    return index === 0 || !!items[index].readAt !== !!items[index - 1]?.readAt;
  }

  private hasPermission(required: string): boolean {
    if (networkCatalogPermissionAliases(required).some((alias) => this.hasPermission(alias)))
      return true;
    const normalizedRequired = required.toLowerCase();
    const permissions = this.user()?.permissions ?? [];
    return permissions.some((permission) => {
      const normalizedPermission = String(permission ?? '').toLowerCase();
      if (normalizedPermission === normalizedRequired) return true;
      if (normalizedPermission === 'platform.master.access') return true;
      if (normalizedPermission === 'tenant.*' && normalizedRequired.startsWith('tenant.'))
        return true;
      if (!normalizedPermission.includes('*')) return false;
      const pattern = `^${normalizedPermission
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*')}$`;
      return new RegExp(pattern).test(normalizedRequired);
    });
  }

  private hasPermissions(item: NavItem): boolean {
    if (item.resourceAccess && this.auth.user()?.resourceAccess?.[item.resourceAccess] !== true)
      return false;
    if (!item.permissions || item.permissions.length === 0) return true;
    return item.permissions.every((permission) => this.hasPermission(permission));
  }

  private canShowByEnvironment(item: NavItem): boolean {
    const scope = item.scope ?? 'public';
    const mode = this.effectiveContextMode();

    if (scope === 'public') return true;
    if (scope === 'master') return this.isMasterUser() && mode === 'master';
    if (scope === 'both') {
      if (this.isMasterUser() && mode === 'master') return !!item.masterRoute;
      return !!item.route && (!this.isMasterUser() || this.hasTenantSelected());
    }
    if (scope === 'tenant') {
      return mode === 'tenant' && (!this.isMasterUser() || this.hasTenantSelected());
    }
    return false;
  }

  private hasCommercialEntitlement(required?: string): boolean {
    if (!required) return true;
    if (this.isMasterUser() && this.effectiveContextMode() === 'master') return true;

    const normalizedRequired = required.toLowerCase();
    const requiredModulePrefix = normalizedRequired.endsWith('.*')
      ? normalizedRequired.slice(0, -1)
      : null;
    return this.commercialEntitlements().some((grant) => {
      const normalizedGrant = grant.toLowerCase();
      if (normalizedGrant === normalizedRequired) return true;
      if (
        requiredModulePrefix &&
        !normalizedGrant.includes('*') &&
        normalizedGrant.startsWith(requiredModulePrefix)
      ) {
        return true;
      }
      if (!normalizedGrant.includes('*')) return false;
      const pattern = `^${normalizedGrant
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*')}$`;
      return new RegExp(pattern).test(normalizedRequired);
    });
  }

  // menu final (filtrado)
  readonly localizedNavItems = computed(() => {
    this.i18n.language();
    return this.localizeMenu(
      visibleNavigation(this.navItemsRaw, {
        permitted: (item) => this.hasPermissions(item),
        entitled: (code) => this.hasCommercialEntitlement(code),
        context: (item) => this.canShowByEnvironment(item),
      }),
    );
  });

  // Getter filtrado por busca (usa o menu filtrado)
  // Labels are short and contextual, so search matches the full localized path
  // (for example "Suporte › Chamados › Origens" for "chamado origens").
  get filteredNavItems(): ShellNavItem[] {
    const terms = normalizeSearchText(this.menuSearch()).split(/\s+/).filter(Boolean);
    const base = this.localizedNavItems();

    if (!terms.length) return this.sectionedNavItems();

    const filter = (items: ShellNavItem[]): ShellNavItem[] =>
      items
        .map((i) => {
          const path = normalizeSearchText(i.searchText);
          const match = terms.every((term) => path.includes(term));
          const children = i.children ? filter(i.children) : undefined;
          if (match || (children && children.length)) return { ...i, children };
          return null;
        })
        .filter(Boolean) as ShellNavItem[];

    return this.withTitles(filter(base));
  }

  private withTitles(items: ShellNavItem[]): ShellNavItem[] {
    return withSectionTitles(items, (key) => this.i18n.t(key));
  }

  /** The visible menu with its area and category titles (no search). */
  private readonly sectionedNavItems = computed(() => this.withTitles(this.localizedNavItems()));

  /**
   * Expanded sidebar (desktop and mobile): categories with 2+ visible entries become collapsible
   * groups and no category title is shown (app.md → Navigation Structure). The compact rail
   * flyouts keep `filteredNavItems` with category titles.
   */
  get sidebarNavItems(): ShellNavItem[] {
    return this.isSearching()
      ? this.groupCategories(this.filteredNavItems)
      : this.sidebarGroupedItems();
  }

  private readonly sidebarGroupedItems = computed(() =>
    this.groupCategories(this.sectionedNavItems()),
  );

  private groupCategories(items: ShellNavItem[]): ShellNavItem[] {
    return withCategoryGroups(items, (parent, category, children) => {
      const label = this.i18n.t(navCategoryKey(category));
      return {
        id: navCategoryGroupId(parent.id, category),
        label,
        icon: NAV_CATEGORY_ICONS[category] ?? 'folder',
        category,
        categoryGroup: true,
        path: `${parent.path} › ${label}`,
        searchText: `${parent.searchText} › ${label}`,
        children,
      };
    });
  }

  // =======================================================
  // Avatar
  // =======================================================
  readonly avatarUrl = computed(() => {
    const u = this.user();
    if (!u?.avatarUrl) return null;
    if (isSignedStorageUrl(u.avatarUrl)) return u.avatarUrl;
    const version = u.avatarVersion ?? 0;
    return `${u.avatarUrl}${u.avatarUrl.includes('?') ? '&' : '?'}v=${version}`;
  });

  /** Signed-in account shown in the profile menu heading. */
  readonly profileHint = computed(() => this.user()?.email ?? '');

  get avatarLetter() {
    const u = this.user();
    return u?.firstName?.[0]?.toUpperCase() || u?.email?.[0]?.toUpperCase() || 'U';
  }

  readonly greeting = computed(() => {
    const h = new Date().getHours();
    return h < 12
      ? this.i18n.t('greeting.morning')
      : h < 18
        ? this.i18n.t('greeting.afternoon')
        : this.i18n.t('greeting.evening');
  });

  readonly currentLanguageLabel = computed(
    () =>
      this.languageOptions.find((lang) => lang.code === this.currentLanguageOption())?.labelKey ??
      'lang.english',
  );

  // =======================================================
  // Tema
  // =======================================================
  changeTheme(mode: ThemeMode) {
    this.themeService.setTheme(mode);
  }

  openSupportReport() {
    void this.reportService.openReportDialog();
  }

  async openHelpVideo() {
    const video = this.helpVideos.current();
    if (!video) return;
    const { openHelpVideo } = await import('../../shared/help-video/help-video-dialog');
    openHelpVideo(this.dialogs, video);
  }

  changeLanguage(language: LanguageOptionCode) {
    if (language === 'auto') {
      this.i18n.useSystemLanguage(true);
      return;
    }
    this.i18n.setLanguage(language as AppLanguage, true);
  }

  // =======================================================
  // Tenant Switch
  // =======================================================
  private async initEnvironments() {
    this.loadingEnvironments.set(true);

    try {
      const resp = await this.api.get<UserAccessResponse>('user/access');
      const list = extractEnvironmentAccess(resp);

      this.environments.set(list);

      if (!list.length) {
        const preservedEnv = this.currentKnownEnvironmentUUID();
        this.activeEnvironmentId.set(preservedEnv);

        if (preservedEnv) {
          writeStoredEnvironmentUUID(preservedEnv);
          this.auth.updateUser({ EnvironmentUUID: preservedEnv });
        } else {
          this.auth.updateUser({ EnvironmentUUID: null });
          writeStoredEnvironmentUUID(null);
        }

        return;
      }

      const finalEnv = resolveSelectedEnvironmentUUID(
        list,
        readStoredEnvironmentUUID() ?? this.auth.user()?.EnvironmentUUID,
      );
      if (!finalEnv) return;

      this.activeEnvironmentId.set(finalEnv);
      writeStoredEnvironmentUUID(finalEnv);

      // Keeps AuthService coherent with the selected environment for guards.
      this.auth.updateUser({
        EnvironmentUUID: finalEnv,
      });
      await this.syncEnvironmentLanguage();
      await this.refreshCommercialEntitlements();
    } catch (e) {
      console.error('❌ Failed to load environments:', e);
      this.environments.set([]);

      const preservedEnv =
        readStoredEnvironmentUUID() ?? normalizeEnvironmentUUID(this.auth.user()?.EnvironmentUUID);
      this.activeEnvironmentId.set(preservedEnv);
      if (preservedEnv) {
        this.auth.updateUser({ EnvironmentUUID: preservedEnv });
        await this.syncEnvironmentLanguage();
        await this.refreshCommercialEntitlements();
      } else {
        this.commercialEntitlements.set([]);
      }
    } finally {
      this.loadingEnvironments.set(false);
    }
  }

  async switchEnvironment(env: UserEnvironment) {
    const environmentUUID = normalizeEnvironmentUUID(env?.EnvironmentUUID);
    if (!environmentUUID || environmentUUID === this.activeEnvironmentId()) return;

    this.dialogs.closeAll();
    this.reportService.clearDraft();
    this.activeEnvironmentId.set(environmentUUID);
    writeStoredEnvironmentUUID(environmentUUID);
    if (this.isMasterUser()) {
      this.setContextMode('tenant');
    }

    // Mantém AuthService sincronizado (guards/menu)
    this.auth.updateUser({
      EnvironmentUUID: environmentUUID,
    });
    this.auth.updateUser({ permissions: [] });
    if (!(await this.auth.loadMeFromApi(this.api))) return;
    await this.syncEnvironmentLanguage();
    await this.refreshCommercialEntitlements();
    await this.router.navigate(['/dashboard']);
  }

  private async syncEnvironmentLanguage() {
    if (this.i18n.languageMode() !== 'auto') return;
    this.parameters.clearCache('DEFAULT_LANGUAGE');
    try {
      const language = await this.parameters.resolveDefaultLanguage(this.currentLanguage());
      this.i18n.applyResolvedSystemLanguage(language);
    } catch (error) {
      console.error('❌ Failed to resolve default environment language:', error);
    }
  }

  private async refreshCommercialEntitlements() {
    if (!this.auth.isLoggedIn() || this.isLoggingOut() || !this.activeEnvironmentId()) {
      this.commercialEntitlements.set([]);
      return;
    }
    if (this.isMasterUser() && this.effectiveContextMode() === 'master') {
      this.commercialEntitlements.set([]);
      return;
    }
    try {
      const grants = await this.billing.listEntitlementGrants();
      if (!this.auth.isLoggedIn() || this.isLoggingOut()) return;
      this.commercialEntitlements.set(grants.map((grant) => grant.entitlementCode).filter(Boolean));
    } catch (error) {
      if (
        !this.auth.isLoggedIn() ||
        this.isLoggingOut() ||
        (error instanceof HttpErrorResponse && error.status === 401)
      ) {
        this.commercialEntitlements.set([]);
        return;
      }
      console.error('❌ Failed to load commercial entitlements:', error);
      this.commercialEntitlements.set([]);
    }
  }

  async setDefaultEnvironment(env: UserEnvironment, event?: Event) {
    event?.stopPropagation();
    event?.preventDefault();

    if (!env || Number(env.IsDefault ?? 0) === 1) return;

    try {
      await this.api.post<any>('user/access/default', { environmentUUID: env.EnvironmentUUID });

      this.environments.update((list) =>
        list.map((item) => ({
          ...item,
          IsDefault: item.EnvironmentUUID === env.EnvironmentUUID ? 1 : 0,
        })),
      );
    } catch (err) {
      console.error('❌ Failed to set default environment:', err);
    }
  }

  // =======================================================
  // Logout
  // =======================================================
  isLoggingOut = signal(false);

  async logout() {
    if (this.isLoggingOut()) return;
    this.isLoggingOut.set(true);
    this.conversationsDock.signOut();
    await this.phoneDock.signOut();
    this.commercialEntitlements.set([]);
    this.activeEnvironmentId.set(null);
    this.environments.set([]);
    try {
      await this.api.post('auth/signout', {});
    } catch (error) {
      console.warn('Failed to revoke remote session during logout.', error);
    }
    this.auth.logout();
    await new Promise((r) => setTimeout(r, 120));
    this.router.navigate(['/signin']);
    this.isLoggingOut.set(false);
  }

  private localizeMenu(items: NavItem[], parentPath = '', parentSearch = ''): ShellNavItem[] {
    return items.map((item) => {
      const label = this.i18n.t(item.label);
      const path = parentPath ? `${parentPath} › ${label}` : label;
      const category = item.category ? this.i18n.t(navCategoryKey(item.category)) : '';
      const searchText = [parentSearch, category, label].filter(Boolean).join(' › ');
      return {
        ...item,
        label,
        path,
        searchText,
        children: item.children ? this.localizeMenu(item.children, path, searchText) : undefined,
      };
    });
  }

  // =======================================================
  // Menu Data (RAW) — see layout/navigation/nav-registry.ts
  // =======================================================
  readonly navItemsRaw: NavItem[] = NAV_ITEMS;
}
