import { Injectable, inject, signal } from '@angular/core';
import { ApiService } from '../../../services/api.service';

export interface BillingProduct {
  BprUUID: string;
  BpdUUID?: string | null;
  BprCode: string;
  BprName: string;
  BprModule: string;
  BprBillingScope: 'MODULE' | 'RESOURCE' | 'USAGE';
  BprNotes?: string | null;
  BprEntitlementPattern?: string | null;
  BprRequiresEntitlementCode?: string | null;
  BprResourceType?: string | null;
  BprIsPublic?: number | null;
  BprPublicSlug?: string | null;
  BprPublicName?: string | null;
  BprPublicSummary?: string | null;
  BprPublicDescription?: string | null;
  BprPublicSortOrder?: number | null;
  BpdSortOrder?: number | null;
  BprSalesMode: 'STANDALONE' | 'PACKAGE_ONLY' | 'BOTH';
  BprStatus: number;
  ActivePrices?: number;
  PriceCount?: number;
}

export interface BillingProductDefinition {
  BpdUUID: string;
  BpdID?: string | null;
  BpdCode: string;
  BpdName: string;
  BpdModule: string;
  BpdBillingScope: 'MODULE' | 'RESOURCE' | 'USAGE';
  BpdAudience?: 'TENANT' | 'MASTER' | 'BOTH';
  BpdDescription?: string | null;
  BpdEntitlementPattern?: string | null;
  BpdRequiresEntitlementCode?: string | null;
  BpdResourceType?: string | null;
  BpdIsPublic?: number | null;
  BpdPublicSlug?: string | null;
  BpdPublicName?: string | null;
  BpdPublicSummary?: string | null;
  BpdPublicDescription?: string | null;
  BpdPublicSortOrder?: number | null;
  BpdSortOrder?: number | null;
  BpdStatus: number;
}

export interface BillingPrice {
  BpcUUID: string;
  BillingProductBprUUID: string | null;
  BillingPackageBpaUUID: string | null;
  OfferType: 'PRODUCT' | 'PACKAGE';
  OfferName: string;
  BprCode?: string | null;
  BprName?: string | null;
  BpcName: string;
  BpcCurrency: string;
  BpcBillingMode: string;
  BpcUnitCode: string;
  BpcUnitPrice: number;
  BpcSetupAmount: number;
  BpcIncludedQuantity: number;
  BpcMinimumCommitment: number;
  BpcConfigJson?: string | null;
  BpcStatus: number;
}

export interface BillingPackage {
  BpaUUID: string;
  BpaID: string;
  BpaCode: string;
  BpaName: string;
  BpaNotes?: string | null;
  BpaPublicSlug?: string | null;
  BpaPublicName?: string | null;
  BpaPublicSummary?: string | null;
  BpaPublicDescription?: string | null;
  BpaIsPublic: number;
  BpaSortOrder: number;
  BpaStatus: number;
  ItemCount?: number | null;
}

export interface BillingPackageItem {
  BkiUUID: string;
  BkiID: string;
  BillingPackageBpaUUID: string;
  BpaCode?: string | null;
  BpaName?: string | null;
  BillingProductBprUUID: string;
  BprCode?: string | null;
  BprName?: string | null;
  BkiEntitlementCode?: string | null;
  BkiIncludedQuantity: number;
  BkiRequired: number;
  BkiSortOrder: number;
  BkiConfigJson?: string | null;
  BkiStatus: number;
}

export interface BillingPromotion {
  BpmUUID: string;
  BpmID: string;
  BpmCode: string;
  BpmName: string;
  BpmDescription?: string | null;
  BpmCurrency?: string | null;
  BpmRequiresCoupon: number;
  BpmMaxRedemptions?: number | null;
  BpmMaxRedemptionsPerTenant?: number | null;
  BpmStackingPolicy: string;
  BpmEligibilityJson?: string | null;
  BpmIsPublic: number;
  BpmStartsAt?: string | null;
  BpmEndsAt?: string | null;
  BpmStatus: number;
  RuleCount?: number | null;
  CouponCount?: number | null;
}

export interface BillingPromotionRule {
  BrlUUID: string;
  BrlID: string;
  BillingPromotionBpmUUID: string;
  BpmCode?: string | null;
  BpmName?: string | null;
  BillingProductBprUUID?: string | null;
  BprCode?: string | null;
  BprName?: string | null;
  BillingPriceBpcUUID?: string | null;
  BpcName?: string | null;
  BrlDiscountType: string;
  BrlAppliesTo: string;
  BrlDiscountValue: number;
  BrlCycles?: number | null;
  BrlStatus: number;
}

export interface BillingPromotionCoupon {
  BcoUUID: string;
  BcoID: string;
  BillingPromotionBpmUUID: string;
  BpmCode?: string | null;
  BpmName?: string | null;
  BcoCode: string;
  BcoMaxUses?: number | null;
  BcoMaxUsesPerTenant?: number | null;
  BcoExpiresAt?: string | null;
  BcoStatus: number;
}

export interface BillingWallet {
  BwaUUID: string;
  BwaCurrency: string;
  BwaBalance: number;
  BwaReservedBalance: number;
  BwaStatus: number;
}

export interface BillingTenantLookupItem {
  EnvironmentUUID: string;
  EnvironmentName?: string | null;
  TenantEmail?: string | null;
  TenantStatus: number;
  /** Null while the tenant owner has not verified its e-mail; master writes are refused. */
  TenantEmailVerifiedAt?: string | null;
  DefaultCurrency?: string | null;
  WalletCount?: number | null;
  WalletSummary?: string | null;
}

export interface BillingLedgerEntry {
  BleUUID: string;
  BleType: string;
  BleDirection: string;
  BleAmount: number;
  BleCurrency: string;
  BleBalanceBefore: number;
  BleBalanceAfter: number;
  BleReference?: string | null;
  BleReason?: string | null;
  BleDateCreated?: string | null;
}

export interface BillingSystemLedgerEntry extends BillingLedgerEntry {
  BleID: string;
  EnvironmentUUID: string;
  EnvironmentName?: string | null;
  TenantEmail?: string | null;
  EntryOrigin: 'GATEWAY' | 'MANUAL' | 'SYSTEM';
  BleResourceLabel?: string | null;
  CreatedByUserUsrUUID?: string | null;
  CreatedByName?: string | null;
  CreatedByEmail?: string | null;
  BpiUUID?: string | null;
  BpiID?: string | null;
  BpiStatus?: string | null;
  BpiPaymentMethod?: string | null;
  BpiProviderReference?: string | null;
  BpiChargeAmount?: number | null;
  BpiSurchargeAmount?: number | null;
  BpiPaidAt?: string | null;
  PbcName?: string | null;
}

export interface BillingPaymentIntent {
  BpiUUID: string;
  BpiID: string;
  UserUsrUUID: string;
  BpiAmount: number;
  BpiCurrency: string;
  BpiStatus: string;
  PayBankConnectionPbcUUID?: string | null;
  PbcProvider?: string | null;
  BpiProviderReference?: string | null;
  BpiCheckoutUrl?: string | null;
  BpiPaymentMethod?: 'PIX_BOLETO' | 'CREDIT_CARD' | null;
  BpiSurchargeAmount?: number | null;
  BpiChargeAmount?: number | null;
  BpiReference?: string | null;
  BpiExpiresAt?: string | null;
  BpiDateCreated?: string | null;
}

export interface BillingSubscription {
  BsuUUID: string;
  BsuStatus: string;
  BsuQuantity: number;
  BsuCurrency: string;
  BsuBillingModeSnapshot: string;
  BsuUnitPriceSnapshot: number;
  BsuSetupAmountSnapshot: number;
  BsuReservedAmountSnapshot: number;
  BsuResourceType?: string | null;
  BsuResourceUUID?: string | null;
  BsuResourceLabel?: string | null;
  BsuStartedAt?: string | null;
  BsuCurrentPeriodStart?: string | null;
  BsuCurrentPeriodEnd?: string | null;
  BsuNextBillAt?: string | null;
  BsuCancelAtPeriodEnd?: number | boolean | null;
  BsuCanceledAt?: string | null;
  BsuSuspendedAt?: string | null;
  BsuBlockedAt?: string | null;
  BlockAt?: string | null;
  ReleaseAt?: string | null;
  BsuDateCreated?: string | null;
  EnvironmentUUID?: string | null;
  EnvironmentName?: string | null;
  BprCode?: string | null;
  BprName?: string | null;
  BpcName?: string | null;
  BillingPromotionBpmUUID?: string | null;
  BillingPromotionCouponBcoUUID?: string | null;
  BpmCode?: string | null;
  BpmName?: string | null;
  BsuPromotionCodeSnapshot?: string | null;
  BsuOriginalUnitPriceSnapshot?: number | null;
  BsuOriginalSetupAmountSnapshot?: number | null;
  BsuDiscountTypeSnapshot?: string | null;
  BsuDiscountValueSnapshot?: number | null;
  BsuDiscountCyclesSnapshot?: number | null;
  /** Prepaid term in months (1 = monthly) and its frozen discount; BsuTermStartAt null = monthly contract. */
  BsuTermMonths?: number | null;
  BsuTermDiscountPercentSnapshot?: number | null;
  BsuTermRenewalPolicy?: 'SAME_TERM' | 'MONTHLY' | null;
  BsuTermStartAt?: string | null;
  NextCycleAmount?: number | null;
}

/** Prepaid term offered for a monthly price (3 to 36 months), as listed by the catalog. */
export interface BillingTermOffer {
  months: number;
  discountPercent: number;
  setupWaive: number | boolean;
  monthlyAmount: number;
  totalAmount: number;
  savingsAmount: number;
}

/** Server quote of a new subscription: term, promotion, setup and the amount charged now. */
export interface BillingCheckoutQuote {
  priceUUID: string;
  currency: string;
  billingMode: string;
  termMonths: number;
  termDiscountPercent: number;
  monthlyFullAmount: number;
  monthlyAmount: number;
  setupAmount: number;
  chargeAmount: number;
  totalAmount: number;
  savingsAmount: number;
  promotionApplied: boolean;
  promotionCode: string | null;
  /** TERM_DISCOUNT_IS_BETTER: the code is valid but the term discount is larger, so it is not used. */
  promotionNote: string | null;
  periodEnd: string | null;
  renewalAmount: number | null;
  availableBalance: number;
}

/** Moving a prepaid contract to a longer term: the new term quote and the credit of the current one. */
export interface BillingTermChangePreview {
  subscriptionUUID: string;
  currentTermMonths: number;
  termMonths: number;
  creditAmount: number;
  netAmount: number;
  quote: BillingCheckoutQuote;
}

/** What canceling a subscription does now (prepaid terms return unused time to the wallet). */
export interface BillingCancelPreview {
  subscriptionUUID: string;
  mode: 'WITHDRAWAL' | 'EARLY' | 'PERIOD_END';
  creditAmount: number;
  currency: string;
  effectiveAt: string | null;
}

/** Master: prepaid term revenue of one currency. */
export interface BillingTermRevenue {
  Currency: string;
  ContractCount: number;
  ReceivedAmount: number;
  RecognizedAmount: number;
  DeferredAmount: number;
}

/** Master: prepaid term of a price. */
export interface BillingPriceTerm {
  BtmUUID: string;
  BtmMonths: number;
  BtmDiscountPercent: number;
  BtmSetupWaive: number | boolean;
  BtmStatus: number | boolean;
  BpcCurrency: string;
  BpcUnitPrice: number;
  MonthlyAmount: number;
  TotalAmount: number;
  /** Reason the floor refuses this term now (VPS plan minimum, cost or currency), or null. */
  FloorError?: string | null;
}

export interface BillingPriceTermLadderResult {
  Months: number;
  DiscountPercent: number;
  SetupWaive: number;
  Applied: number;
  Reason: string | null;
}

/** Prepaid terms of a catalog/offer row (API `terms`, or the raw `TermsJson` string). */
export function billingTermOffers(row: Record<string, unknown>): BillingTermOffer[] {
  let value: unknown = row['terms'] ?? row['TermsJson'];
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  return Array.isArray(value)
    ? (value as BillingTermOffer[])
        .map((term) => ({ ...term, months: Number(term.months) }))
        .filter((term) => term.months > 1)
        .sort((a, b) => a.months - b.months)
    : [];
}

export interface BillingEntitlementGrant {
  entitlementCode: string;
  productCode?: string | null;
  module?: string | null;
  billingScope?: string | null;
  resourceType?: string | null;
}

export type BillingCatalogItem = BillingProduct &
  Omit<BillingPrice, 'BprCode' | 'BprName'> & {
    OfferUUID: string;
    OfferBillingScope: string;
    CoverageStatus: 'INCLUDED' | 'EXTRA';
    SubscriptionStatus?: string | null;
    PromotionCode?: string | null;
    PromotionName?: string | null;
    PromotionDiscountType?: string | null;
    PromotionDiscountValue?: number | null;
    TermsJson?: string | null;
    terms?: BillingTermOffer[];
  };

export interface BillingSwitchContract {
  subscriptionUUID: string;
  subscriptionID: string;
  offerType: 'PRODUCT' | 'PACKAGE';
  offerName: string;
  status: string;
  currentPeriodEnd: string | null;
  /**
   * FULL is replaced (same package family, or a standalone product the offer covers); PARTIAL is a
   * standalone product only partly covered and INFO a package of another family: both stay billed.
   */
  coverage: 'FULL' | 'PARTIAL' | 'INFO';
  creditAmount: number;
  /** Modules of the contract that the offer also includes. */
  sharedModules?: string | null;
}

/** Scheduled change (migration or earlier downgrade) of a replaced contract that the switch cancels. */
export interface BillingSwitchScheduledChange {
  subscriptionUUID: string;
  subscriptionID: string;
  offerName: string;
  scheduledStartAt: string | null;
}

/** Server quote of a checkout against the current contracts (no double billing). */
export interface BillingSwitchPreview {
  quotedAt: string;
  currency: string;
  setupAmount: number;
  chargeAmount: number;
  creditAmount: number;
  netAmount: number;
  availableBalance: number;
  replaceCount: number;
  partialCount: number;
  infoCount?: number;
  /** SCHEDULED = downgrade in the package family: starts at effectiveAt, nothing is charged now. */
  mode?: 'IMMEDIATE' | 'SCHEDULED';
  effectiveAt?: string | null;
  /** Prepaid term of the new contract; coterm = it keeps the term (and end) of the replaced term. */
  termMonths?: number;
  termDiscountPercent?: number;
  coterm?: boolean;
  periodEnd?: string | null;
  contracts: BillingSwitchContract[];
  scheduledChanges?: BillingSwitchScheduledChange[];
}

export interface BillingTenantDashboardWallet {
  currency: string;
  balance: number;
  reserved: number;
  available: number;
}

export interface BillingTenantDashboardMetrics {
  catalogItems: number;
  activeSubscriptions: number;
  pendingCancelSubscriptions: number;
  suspendedSubscriptions: number;
  pendingPaymentSubscriptions: number;
  totalSubscriptions: number;
  pendingTopups: number;
  ledgerEntries: number;
  activeEntitlements: number;
}

export interface BillingTenantDashboardContract {
  subscriptionUUID: string;
  productCode?: string | null;
  productName?: string | null;
  planName?: string | null;
  module?: string | null;
  status: string;
  quantity: number;
  currency: string;
  unitPrice: number;
  totalAmount: number;
  contractedAt?: string | null;
  currentPeriodStart?: string | null;
  currentPeriodEnd?: string | null;
  nextBillAt?: string | null;
  resourceType?: string | null;
  resourceLabel?: string | null;
}

export interface BillingTenantDashboardLedger {
  ledgerUUID: string;
  type: string;
  direction: string;
  amount: number;
  currency: string;
  balanceAfter: number;
  reference?: string | null;
  createdAt?: string | null;
}

export interface BillingTenantDashboardAlert {
  severity: 'info' | 'warning' | 'error';
  code: string;
  message: string;
  blockAt?: string | null;
}

export interface BillingUpcomingPriceAdjustment {
  BpjUUID: string;
  BsuUUID: string;
  OfferName: string;
  Currency: string;
  CurrentUnitPrice: number;
  NewUnitPrice: number;
  EffectiveAt: string;
  AppliesAt: string | null;
  AdjustmentType: 'NEW_PRICE' | 'PERCENT' | 'INDEX';
  IndexCode: string | null;
  Percent: number | null;
  Reason: string | null;
}

export interface BillingTenantDashboard {
  generatedAt: string;
  wallet: BillingTenantDashboardWallet;
  metrics: BillingTenantDashboardMetrics;
  nextRenewal?: {
    subscriptionUUID: string;
    productCode?: string | null;
    productName?: string | null;
    planName?: string | null;
    module?: string | null;
    nextBillAt?: string | null;
    currency: string;
    amount: number;
  } | null;
  contractedModules: BillingTenantDashboardContract[];
  recentLedger: BillingTenantDashboardLedger[];
  alerts: BillingTenantDashboardAlert[];
}

interface ApiListResponse<T> {
  data?: {
    items?: T[];
    total?: number;
    limit?: number;
    offset?: number;
    item?: T;
  };
}

@Injectable({ providedIn: 'root' })
export class BillingService {
  private readonly api = inject(ApiService);
  readonly entitlementRevision = signal(0);

  private async allPages<T>(endpoint: string, params: URLSearchParams): Promise<T[]> {
    params.set('limit', '200');
    const items: T[] = [];
    for (;;) {
      params.set('offset', String(items.length));
      const response = await this.api.get<ApiListResponse<T>>(`${endpoint}${this.query(params)}`);
      const page = response.data?.items ?? [];
      items.push(...page);
      if (!page.length || items.length >= Number(response.data?.total ?? items.length))
        return items;
    }
  }

  /** Adds an active package item to the live subscriptions of its package (idempotent). */
  async applyPackageItemToSubscriptions(itemUUID: string) {
    const response = await this.api.post<{
      data?: { item?: { appliedCount: number; pendingCount: number } };
    }>(`system/billing/package-items/${itemUUID}/apply-subscriptions`, {});
    return response.data?.item ?? { appliedCount: 0, pendingCount: 0 };
  }

  async getTenantDashboard() {
    const response =
      await this.api.get<ApiListResponse<BillingTenantDashboard>>('billing/dashboard');
    return response.data?.item ?? null;
  }

  async listUpcomingPriceAdjustments(): Promise<BillingUpcomingPriceAdjustment[]> {
    const response = await this.api.get<ApiListResponse<BillingUpcomingPriceAdjustment>>(
      'billing/price-adjustments/upcoming',
    );
    return response.data?.items ?? [];
  }

  async listProducts(search = '', status: number | null = null) {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (status !== null) params.set('status', String(status));
    return this.allPages<BillingProduct>('system/billing/products', params);
  }

  async listProductDefinitions(search = '', status: number | null = null) {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (status !== null) params.set('status', String(status));
    const response = await this.api.get<ApiListResponse<BillingProductDefinition>>(
      `system/billing/product-definitions${this.query(params)}`,
    );
    return response.data?.items ?? [];
  }

  async listModuleDefinitions(search = '') {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    const response = await this.api.get<ApiListResponse<BillingProductDefinition>>(
      `system/billing/module-definitions${this.query(params)}`,
    );
    return response.data?.items ?? [];
  }

  async createProduct(payload: Record<string, unknown>) {
    const response = await this.api.post<ApiListResponse<BillingProduct>>(
      'system/billing/products',
      payload,
    );
    return response.data?.item ?? null;
  }

  async updateProduct(uuid: string, payload: Record<string, unknown>) {
    const response = await this.api.put<ApiListResponse<BillingProduct>>(
      `system/billing/products/${uuid}`,
      payload,
    );
    return response.data?.item ?? null;
  }

  async deleteProduct(uuid: string) {
    await this.api.delete(`system/billing/products/${uuid}`);
  }

  async createProductDefinition(payload: Record<string, unknown>) {
    const response = await this.api.post<ApiListResponse<BillingProduct>>(
      'system/billing/product-definitions',
      payload,
    );
    return response.data?.item ?? null;
  }

  async updateProductDefinition(uuid: string, payload: Record<string, unknown>) {
    const response = await this.api.put<ApiListResponse<BillingProduct>>(
      `system/billing/product-definitions/${uuid}`,
      payload,
    );
    return response.data?.item ?? null;
  }

  async deleteProductDefinition(uuid: string) {
    await this.api.delete(`system/billing/product-definitions/${uuid}`);
  }

  async listPrices(search = '', productUUID = '', status: number | null = null) {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (productUUID) params.set('productUUID', productUUID);
    if (status !== null) params.set('status', String(status));
    return this.allPages<BillingPrice>('system/billing/prices', params);
  }

  async createPrice(payload: Record<string, unknown>) {
    const response = await this.api.post<ApiListResponse<BillingPrice>>(
      'system/billing/prices',
      payload,
    );
    return response.data?.item ?? null;
  }

  async updatePrice(uuid: string, payload: Record<string, unknown>) {
    const response = await this.api.put<ApiListResponse<BillingPrice>>(
      `system/billing/prices/${uuid}`,
      payload,
    );
    return response.data?.item ?? null;
  }

  async deletePrice(uuid: string) {
    await this.api.delete(`system/billing/prices/${uuid}`);
  }

  /** Package count from the canonical list envelope total. */
  async countPackages() {
    const response = await this.api.get<{ data?: { total?: number } }>(
      'system/billing/packages?limit=1&offset=0',
    );
    return Number(response.data?.total ?? 0);
  }

  async listPromotions(search = '', status: number | null = null) {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (status !== null) params.set('status', String(status));
    const response = await this.api.get<ApiListResponse<BillingPromotion>>(
      `system/billing/promotions${this.query(params)}`,
    );
    return response.data?.items ?? [];
  }

  async createPromotion(payload: Record<string, unknown>) {
    const response = await this.api.post<ApiListResponse<BillingPromotion>>(
      'system/billing/promotions',
      payload,
    );
    return response.data?.item ?? null;
  }

  async updatePromotion(uuid: string, payload: Record<string, unknown>) {
    const response = await this.api.put<ApiListResponse<BillingPromotion>>(
      `system/billing/promotions/${uuid}`,
      payload,
    );
    return response.data?.item ?? null;
  }

  async deletePromotion(uuid: string) {
    await this.api.delete(`system/billing/promotions/${uuid}`);
  }

  async listPromotionRules(promotionUUID = '', search = '', status: number | null = null) {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (status !== null) params.set('status', String(status));
    const base = promotionUUID
      ? `system/billing/promotions/${promotionUUID}/rules`
      : 'system/billing/promotion-rules';
    const response = await this.api.get<ApiListResponse<BillingPromotionRule>>(
      `${base}${this.query(params)}`,
    );
    return response.data?.items ?? [];
  }

  async createPromotionRule(promotionUUID: string, payload: Record<string, unknown>) {
    const response = await this.api.post<ApiListResponse<BillingPromotionRule>>(
      `system/billing/promotions/${promotionUUID}/rules`,
      payload,
    );
    return response.data?.item ?? null;
  }

  async updatePromotionRule(uuid: string, payload: Record<string, unknown>) {
    const response = await this.api.put<ApiListResponse<BillingPromotionRule>>(
      `system/billing/promotion-rules/${uuid}`,
      payload,
    );
    return response.data?.item ?? null;
  }

  async deletePromotionRule(uuid: string) {
    await this.api.delete(`system/billing/promotion-rules/${uuid}`);
  }

  async listPromotionCoupons(promotionUUID = '', search = '', status: number | null = null) {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (status !== null) params.set('status', String(status));
    const base = promotionUUID
      ? `system/billing/promotions/${promotionUUID}/coupons`
      : 'system/billing/promotion-coupons';
    const response = await this.api.get<ApiListResponse<BillingPromotionCoupon>>(
      `${base}${this.query(params)}`,
    );
    return response.data?.items ?? [];
  }

  async createPromotionCoupon(promotionUUID: string, payload: Record<string, unknown>) {
    const response = await this.api.post<ApiListResponse<BillingPromotionCoupon>>(
      `system/billing/promotions/${promotionUUID}/coupons`,
      payload,
    );
    return response.data?.item ?? null;
  }

  async bulkCreatePromotionCoupons(promotionUUID: string, payload: Record<string, unknown>) {
    const response = await this.api.post<{ data?: { items?: Array<{ uuid: string; code: string }>; total?: number } }>(
      `system/billing/promotions/${promotionUUID}/coupons/bulk`, payload,
    );
    return response.data ?? { items: [], total: 0 };
  }

  async updatePromotionCoupon(uuid: string, payload: Record<string, unknown>) {
    const response = await this.api.put<ApiListResponse<BillingPromotionCoupon>>(
      `system/billing/promotion-coupons/${uuid}`,
      payload,
    );
    return response.data?.item ?? null;
  }

  async deletePromotionCoupon(uuid: string) {
    await this.api.delete(`system/billing/promotion-coupons/${uuid}`);
  }

  async manualCredit(payload: Record<string, unknown>) {
    const response = await this.api.post<ApiListResponse<BillingLedgerEntry>>(
      'system/billing/wallets/manual-credit',
      payload,
    );
    return response.data?.item ?? null;
  }

  async searchTenants(search = '') {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    const response = await this.api.get<ApiListResponse<BillingTenantLookupItem>>(
      `system/billing/tenants${this.query(params)}`,
    );
    return response.data?.items ?? [];
  }

  async listSystemSubscriptions(search = '', status = '') {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (status.trim()) params.set('status', status.trim());
    const response = await this.api.get<ApiListResponse<BillingSubscription>>(
      `system/billing/subscriptions${this.query(params)}`,
    );
    return response.data?.items ?? [];
  }

  async listWallets() {
    const response = await this.api.get<ApiListResponse<BillingWallet>>('billing/wallet');
    return response.data?.items ?? [];
  }

  async listEntitlementGrants() {
    const response = await this.api.get<ApiListResponse<BillingEntitlementGrant>>(
      'billing/entitlements/grants',
    );
    return response.data?.items ?? [];
  }

  async listLedger(search = '', currency = '') {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (currency.trim()) params.set('currency', currency.trim());
    const response = await this.api.get<ApiListResponse<BillingLedgerEntry>>(
      `billing/ledger${this.query(params)}`,
    );
    return response.data?.items ?? [];
  }

  async listTopups(status = '') {
    const params = new URLSearchParams();
    if (status.trim()) params.set('status', status.trim());
    const response = await this.api.get<ApiListResponse<BillingPaymentIntent>>(
      `billing/topups${this.query(params)}`,
    );
    return response.data?.items ?? [];
  }

  async createTopup(payload: Record<string, unknown>) {
    const response = await this.api.post<ApiListResponse<BillingPaymentIntent>>(
      'billing/topups',
      payload,
    );
    return response.data?.item ?? null;
  }

  async listCatalog(search = '') {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    return this.allPages<BillingCatalogItem>('billing/catalog', params);
  }

  async listSubscriptions(search = '', status = '') {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (status.trim()) params.set('status', status.trim());
    return this.allPages<BillingSubscription>('billing/subscriptions', params);
  }

  async switchPreview(
    priceUUID: string,
    offerType: string,
    offerUUID: string,
    termMonths: number | null = null,
  ) {
    const params = new URLSearchParams({ offerType, offerUUID });
    if (termMonths && termMonths > 1) params.set('termMonths', String(termMonths));
    const response = await this.api.get<{ data?: { item?: BillingSwitchPreview } }>(
      `billing/catalog/${priceUUID}/switch-preview?${params}`,
    );
    return response.data?.item ?? null;
  }

  async createSubscription(payload: Record<string, unknown>) {
    const response = await this.api.post<ApiListResponse<BillingSubscription>>(
      'billing/subscriptions',
      payload,
    );
    const item = response.data?.item ?? null;
    this.invalidateEntitlements();
    return item;
  }

  async checkoutQuote(
    priceUUID: string,
    offerType: string,
    offerUUID: string,
    termMonths: number,
    promotionCode: string | null,
    silent = false,
  ) {
    const params = new URLSearchParams({ offerType, offerUUID });
    if (termMonths > 1) params.set('termMonths', String(termMonths));
    if (promotionCode) params.set('promotionCode', promotionCode);
    const response = await this.api.get<{ data?: { item?: BillingCheckoutQuote } }>(
      `billing/catalog/${priceUUID}/quote?${params}`,
      { silent },
    );
    return response.data?.item ?? null;
  }

  async pendingCoupon(): Promise<string | null> {
    const response = await this.api.get<{ data?: { couponCode?: string | null } }>(
      'billing/promotions/pending',
      { silent: true },
    );
    return response.data?.couponCode ?? null;
  }

  /** Quote of moving a prepaid contract to a longer term (credit of the unused paid time). */
  async termChangePreview(uuid: string, termMonths: number) {
    const response = await this.api.get<{ data?: { item?: BillingTermChangePreview } }>(
      `billing/subscriptions/${uuid}/term-change-preview?termMonths=${termMonths}`,
    );
    return response.data?.item ?? null;
  }

  async changeSubscriptionTerm(uuid: string, termMonths: number, idempotencyKey: string) {
    const response = await this.api.post<ApiListResponse<BillingSubscription>>(
      `billing/subscriptions/${uuid}/term-change`,
      { termMonths, idempotencyKey },
    );
    this.invalidateEntitlements();
    return response.data?.item ?? null;
  }

  async cancelPreview(uuid: string) {
    const response = await this.api.get<{ data?: { item?: BillingCancelPreview } }>(
      `billing/subscriptions/${uuid}/cancel-preview`,
    );
    return response.data?.item ?? null;
  }

  async listPriceTerms(priceUUID: string) {
    const response = await this.api.get<ApiListResponse<BillingPriceTerm>>(
      `system/billing/prices/${priceUUID}/terms`,
    );
    return response.data?.items ?? [];
  }

  async savePriceTerm(
    priceUUID: string,
    months: number,
    payload: { discountPercent: number; setupWaive: boolean; status: boolean },
  ) {
    const response = await this.api.put<ApiListResponse<BillingPriceTerm>>(
      `system/billing/prices/${priceUUID}/terms/${months}`,
      payload,
    );
    return response.data?.items ?? [];
  }

  async deletePriceTerm(termUUID: string) {
    await this.api.delete(`system/billing/price-terms/${termUUID}`);
  }

  async applyPriceTermLadder(priceUUID: string) {
    const response = await this.api.post<ApiListResponse<BillingPriceTermLadderResult>>(
      `system/billing/prices/${priceUUID}/terms/apply-ladder`,
      {},
    );
    return response.data?.items ?? [];
  }

  /** Master: received, recognized and deferred amounts of live prepaid terms, per currency. */
  async termRevenue() {
    const response = await this.api.get<ApiListResponse<BillingTermRevenue>>(
      'system/billing/term-revenue',
    );
    return response.data?.items ?? [];
  }

  async cancelSubscription(uuid: string) {
    await this.api.delete(`billing/subscriptions/${uuid}`);
    this.invalidateEntitlements();
  }

  invalidateEntitlements(): void {
    this.entitlementRevision.update((revision) => revision + 1);
  }

  private query(params: URLSearchParams) {
    const value = params.toString();
    return value ? `?${value}` : '';
  }
}
