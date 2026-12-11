const messages: Record<string, string> = {
  BILLING_IDEMPOTENCY_CONFLICT:
    'This purchase request was already used for a different offer. Reload the page and try again.',
  BILLING_OFFER_ALREADY_SUBSCRIBED: 'You already subscribe to this offer.',
  BILLING_RESOURCE_ALREADY_SUBSCRIBED: 'This resource already has a subscription.',
  BILLING_SUBSCRIPTION_NOT_FOUND: 'Subscription not found.',
  BILLING_PRICE_NOT_FOUND: 'The selected price is no longer available.',
  BILLING_RENEWAL_UNSUPPORTED: 'This subscription does not support automatic renewal.',
  BILLING_OFFER_NOT_FOR_TENANTS: 'This offer is not available to tenants.',
  BILLING_REQUIRED_ENTITLEMENT_MISSING:
    'This offer requires the {{module}} module. Subscribe to {{module}} first.',
  BILLING_PACKAGE_EMPTY: 'This package has no active items.',
  BILLING_PACKAGE_UNAVAILABLE_ITEM: 'This package contains an item that is no longer available.',
  BILLING_PACKAGE_REQUIREMENT_MISSING:
    'This package includes a resource that requires the {{module}} module. Subscribe to {{module}} first or choose a package that includes it.',
  BILLING_ENVIRONMENT_REQUIRED: 'Select an environment to subscribe.',
  BILLING_OFFER_REQUIRED: 'Select the product or package to subscribe.',
  BILLING_IDEMPOTENCY_KEY_REQUIRED: 'Reload the page and try the purchase again.',
  BILLING_QUANTITY_INVALID: 'The quantity must be greater than zero.',
  BILLING_OFFER_UNAVAILABLE: 'This offer is not available for new subscriptions.',
  BILLING_PRICE_MISMATCH: 'The selected price does not belong to this offer.',
  BILLING_QUANTITY_ONE_REQUIRED: 'Modules and packages are subscribed with quantity one.',
  BILLING_RESOURCE_REQUIRED: 'Select the resource for this subscription.',
  BILLING_PROMOTION_INVALID: 'The promotion or coupon is not valid for this price.',
  BILLING_PROMOTION_LIMIT: 'This promotion reached its redemption limit.',
  BILLING_PROMOTION_TENANT_LIMIT: 'You reached the redemption limit of this promotion.',
  BILLING_COUPON_LIMIT: 'This coupon reached its redemption limit.',
  BILLING_COUPON_TENANT_LIMIT: 'You reached the redemption limit of this coupon.',
  BILLING_INSUFFICIENT_CREDIT: 'Insufficient prepaid credit.',
  BILLING_RESOURCE_PRICE_MISSING:
    'This resource is not for sale yet. Ask the platform to publish its price.',
  BILLING_PACKAGE_ITEM_REQUIREMENT_MISSING:
    'This product requires the {{module}} module. Add {{module}} to the package first.',
  BILLING_PACKAGE_ITEM_REQUIRED_BY_OTHER:
    'Another item of this package requires the {{module}} module. Remove that item first.',
  BILLING_MODULE_INCLUDED_IN_PACKAGE:
    'This module is already included in one of your packages. There is no need to subscribe to it again.',
  BILLING_OFFER_OVERLAPS_SUBSCRIPTION:
    'This offer includes something you already pay for. Open it again to review the switch.',
  BILLING_SWITCH_QUOTE_EXPIRED:
    'The switch quote expired. Open the offer again to get a new quote.',
  BILLING_SWITCH_QUOTE_CHANGED:
    'Your contracts changed since the quote. Open the offer again to review the switch.',
  BILLING_SWITCH_CURRENCY_MISMATCH: 'Contracts in another currency cannot be switched.',
  BILLING_SWITCH_SCOPE_INVALID: 'Only modules and packages can be switched.',
  BILLING_SWITCH_PROMOTION_UNSUPPORTED:
    'A promotion cannot be used on a plan change scheduled for the end of the period.',
  BILLING_PACKAGE_PRIMARY_NOT_ITEM:
    'The primary product must be an active module item of this package. Add it to the package items first.',
  BILLING_PACKAGE_PRIMARY_ITEM_REQUIRED:
    'This item is the primary product of the package. Choose another primary product first.',
  BILLING_PACKAGE_CODE_INVALID:
    'Use a package code like package.voip.start (lowercase segments separated by dots).',
  BILLING_TERM_INVALID: 'Choose monthly or a prepaid term of 3, 6, 12, 24 or 36 months.',
  BILLING_TERM_MODE_INVALID: 'Prepaid terms are offered only for monthly prices.',
  BILLING_TERM_NOT_OFFERED: 'This prepaid term is not offered for this price.',
  BILLING_TERM_SCHEDULED_UNSUPPORTED:
    'A prepaid term cannot be used on a plan change scheduled for the end of the period.',
  BILLING_TERM_COTERM_REQUIRED:
    'A plan change inside a prepaid term keeps the current term until it ends.',
  BILLING_TERM_COST_REQUIRED: 'Prepaid terms over 12 months require the plan cost.',
  BILLING_TERM_FOREIGN_COST:
    'Prepaid terms over 12 months are not offered for a cost in another currency.',
  BILLING_TERM_BELOW_FLOOR: 'This discount takes the price below the plan minimum.',
  BILLING_TERM_DISCOUNT_INVALID: 'The discount must be between 0 and 90 percent.',
  BILLING_PROMOTION_NOT_ELIGIBLE: 'This promotion does not apply to your account or to this term.',
  BILLING_TERM_NONE: 'This subscription has no prepaid term.',
  BILLING_TERM_RENEWAL_INVALID: 'Choose to renew the same term or to continue monthly.',
  BILLING_TERM_NOT_FOUND: 'Prepaid term not found.',
  BILLING_TERM_LADDER_INVALID:
    'Each ladder step needs distinct months (3, 6, 12, 24 or 36) and a discount from 0 to 90 percent.',
  BILLING_TERM_MAX_DISCOUNT_INVALID: 'The maximum total discount must be between 0 and 90 percent.',
  BILLING_FAILED: 'Unable to complete the billing operation.',
};

/** Modules with a `commercial.module.<module>` label; others show the raw entitlement. */
const LABELED_MODULES = new Set([
  'financial',
  'hr',
  'isp',
  'voip',
  'hosting',
  'sale',
  'support',
  'monitoring',
  'cyber-security',
  'infragis',
  'workorders',
  'realtime',
  'conversations',
]);

export interface BillingErrorText {
  key: string;
  /** `module` is either `i18n:<key>` (translate it) or a raw entitlement code. */
  params?: Record<string, string>;
}

/** Stable API codes, never arbitrary server text, select translated billing errors. */
export function billingErrorText(error: unknown): BillingErrorText | null {
  const body = (error as { error?: Record<string, unknown> } | null)?.error;
  const code = typeof body?.['code'] === 'string' ? body['code'] : null;
  if (code === 'COMMERCIAL_ENTITLEMENT_REQUIRED') {
    const module = String(body?.['requiredModule'] ?? body?.['module'] ?? '');
    const entitlement = body?.['requiredEntitlement'] ?? body?.['entitlementCode'];
    const decision = body?.['decision'];
    const key =
      decision === 'DENIED_POLICY_MISSING'
        ? 'commercial.entitlement.policyMissing'
        : decision === 'DENIED_TENANT_REQUIRED'
          ? 'commercial.entitlement.tenantRequired'
          : entitlement
            ? 'commercial.entitlement.required'
            : 'commercial.entitlement.requiredModule';
    return {
      key,
      params: {
        module: LABELED_MODULES.has(module)
          ? `i18n:commercial.module.${module}`
          : String(module || entitlement || '-'),
        ...(key === 'commercial.entitlement.required' ? { entitlement: String(entitlement) } : {}),
      },
    };
  }
  if (!code?.startsWith('BILLING_')) return null;
  const key = messages[code] ?? messages['BILLING_FAILED'];
  if (!key.includes('{{module}}')) return { key };
  const module = typeof body?.['requiredModule'] === 'string' ? body['requiredModule'] : '';
  const entitlement =
    typeof body?.['requiredEntitlement'] === 'string' ? body['requiredEntitlement'] : '';
  const label = LABELED_MODULES.has(module)
    ? `i18n:commercial.module.${module}`
    : entitlement || module || '-';
  return { key, params: { module: label } };
}

/** Snackbar form (`key|module=...`) used by the API interceptor. */
export function billingErrorMessage(error: unknown): string | null {
  const text = billingErrorText(error);
  if (!text) return null;
  return text.params
    ? [text.key, ...Object.entries(text.params).map(([key, value]) => `${key}=${value}`)].join('|')
    : text.key;
}
