import { Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatTabsModule } from '@angular/material/tabs';
import { MatIconModule } from '@angular/material/icon';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { filter, map } from 'rxjs';
import { NavAccessService } from '../../../services/nav-access.service';
import { RESALE_ACCOUNT_MODULES } from '../resale-account-modules';

/**
 * Revenda › Contas: one tab per resold module the tenant contracted and the user may read; each
 * tab is the module's own accounts page (form, actions, portal and operators unchanged).
 */
@Component({
  selector: 'app-resale-accounts',
  imports: [
    MatTabsModule,
    MatIconModule,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    TranslocoPipe,
  ],
  template: `
    @if (modules().length) {
      <nav
        mat-tab-nav-bar
        class="resale-account-tabs"
        [tabPanel]="panel"
        mat-stretch-tabs="false"
        [attr.aria-label]="'resale.accounts.modules' | transloco"
      >
        @for (module of modules(); track module.code) {
          <a
            mat-tab-link
            [routerLink]="module.code"
            routerLinkActive
            #active="routerLinkActive"
            [active]="active.isActive"
          >
            {{ module.label | transloco }}
          </a>
        }
      </nav>
      <mat-tab-nav-panel #panel>
        <router-outlet />
      </mat-tab-nav-panel>
    } @else {
      <section class="resale-account-empty">
        <mat-icon aria-hidden="true">storefront</mat-icon>
        <h1>{{ 'resale.accounts.title' | transloco }}</h1>
        <p>{{ 'resale.accounts.empty' | transloco }}</p>
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .resale-account-tabs {
      margin-bottom: 8px;
    }
    .resale-account-empty {
      display: grid;
      justify-items: center;
      gap: 8px;
      padding: 48px 16px;
      text-align: center;
      color: var(--mat-sys-on-surface-variant);
    }
    .resale-account-empty h1 {
      margin: 0;
      font: var(--mat-sys-title-large);
      color: var(--mat-sys-on-surface);
    }
    .resale-account-empty p {
      margin: 0;
      max-width: 480px;
    }
  `,
})
export class ResaleAccountsPage {
  private readonly access = inject(NavAccessService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** Modules shown as tabs: contracted by the tenant and readable by the user (fail-closed). */
  readonly modules = computed(() => {
    this.access.commercialEntitlements();
    return RESALE_ACCOUNT_MODULES.filter(
      (module) =>
        this.access.hasCommercialEntitlement(module.entitlementCode) &&
        this.access.hasPermissions(module.permissions),
    );
  });

  constructor() {
    // /resale/accounts alone opens the first visible module.
    effect(() => {
      this.url();
      const first = this.modules()[0];
      if (first && !this.route.firstChild) {
        void this.router.navigate([first.code], { relativeTo: this.route, replaceUrl: true });
      }
    });
  }
}
