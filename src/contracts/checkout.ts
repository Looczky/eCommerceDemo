import type { Currency } from "./catalog";

export type SessionRequest = Record<string, never>;

export type CheckoutRequest = {
  items: Array<{ productId: string; quantity: number; expectedUnitPriceMinor: number }>;
  customer: { name: string; email: string };
  shippingAddress: {
    line1: string;
    line2?: string;
    city: string;
    postalCode: string;
    countryCode: "US";
  };
};
export type OrderItemDto = {
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
};
export type OrderConfirmationDto = {
  id: string;
  status: "SIMULATED_CONFIRMED";
  createdAt: string;
  currency: Currency;
  items: OrderItemDto[];
  subtotalMinor: number;
  shippingMinor: 0;
  taxMinor: 0;
  totalMinor: number;
};
export type OrderResponse = { order: OrderConfirmationDto };
/** Per-tab sessionStorage only; never persist this contact data in localStorage. */
// Optional only so pre-marker saved attempts remain locked rather than discarded.
export type PendingCheckoutAttempt = { key: string; body: CheckoutRequest; sessionMarker?: string };
