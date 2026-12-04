/**
 * Stripe needs a company in a country Stripe supports, which TOGO doesn't have yet (Argentina isn't one). While it's
 * off, everything is charged in pesos through Mercado Pago: dollar/euro options are hidden and any stored non-ARS
 * currency is treated as ARS. Flip to true once there's a live Stripe account and its keys are in the env.
 */
export const STRIPE_ENABLED = false;

/** Currencies users can pick for charging. */
export const BILLING_CURRENCIES: string[] = STRIPE_ENABLED ? ["ARS", "USD"] : ["ARS"];

/** The currency a stored preference really charges in. */
export const billingCurrency = (c: string | null | undefined): string => (STRIPE_ENABLED && c ? c : "ARS");
