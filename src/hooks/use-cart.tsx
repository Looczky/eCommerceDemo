"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import type { CartItem, StoredCart } from "@/contracts/cart";
import type { PendingCheckoutAttempt } from "@/contracts/checkout";
import { CART_STORAGE_KEY, MAX_CART_LINES, MAX_QUANTITY, MAX_UNIT_PRICE_MINOR } from "@/contracts/limits";

export const ATTEMPT_STORAGE_KEY = "ecommerce-demo:checkout:v1";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type CartSnapshot = {
  hydrated: boolean;
  items: CartItem[];
  notice: string;
  attempt: PendingCheckoutAttempt | null;
  busy: boolean;
  completedOrderIds: string[];
};
const serverSnapshot: CartSnapshot = { hydrated: false, items: [], notice: "", attempt: null, busy: false, completedOrderIds: [] };
let snapshot = serverSnapshot;
let initialized = false;
const listeners = new Set<() => void>();

function emit(patch: Partial<CartSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((listener) => listener());
}

function normalizeCart(value: unknown): CartItem[] {
  if (!value || typeof value !== "object" || !("version" in value) || value.version !== 1 || !("items" in value) || !Array.isArray(value.items)) return [];
  const items = new Map<string, number>();
  for (const item of value.items) {
    if (!item || typeof item !== "object" || typeof item.productId !== "string" || !uuid.test(item.productId) || !Number.isInteger(item.quantity) || item.quantity < 1) continue;
    const id = item.productId.toLowerCase();
    if (!items.has(id) && items.size >= MAX_CART_LINES) continue;
    items.set(id, Math.min(MAX_QUANTITY, (items.get(id) ?? 0) + item.quantity));
  }
  return Array.from(items, ([productId, quantity]) => ({ productId, quantity }));
}

function readAttempt(value: string | null): PendingCheckoutAttempt | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    const body = parsed?.body;
    if (!uuid.test(parsed?.key ?? "") || !Array.isArray(body?.items) || !body.items.length || body.items.length > MAX_CART_LINES) return null;
    const ids = new Set<string>();
    for (const item of body.items) {
      if (!uuid.test(item?.productId ?? "") || ids.has(item.productId) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_QUANTITY || !Number.isInteger(item.expectedUnitPriceMinor) || item.expectedUnitPriceMinor < 1 || item.expectedUnitPriceMinor > MAX_UNIT_PRICE_MINOR) return null;
      ids.add(item.productId);
    }
    if (typeof body.customer?.name !== "string" || typeof body.customer?.email !== "string" || typeof body.shippingAddress?.line1 !== "string" || typeof body.shippingAddress?.city !== "string" || typeof body.shippingAddress?.postalCode !== "string" || body.shippingAddress?.countryCode !== "US") return null;
    return parsed as PendingCheckoutAttempt;
  } catch { return null; }
}

function completedOrders(value: unknown): string[] {
  if (!value || typeof value !== "object" || !("completedOrderIds" in value) || !Array.isArray(value.completedOrderIds)) return [];
  return value.completedOrderIds.filter((id): id is string => typeof id === "string" && uuid.test(id));
}

function hydrate() {
  let items: CartItem[] = [];
  let attempt: PendingCheckoutAttempt | null = null;
  let notice = "";
  let completedOrderIds: string[] = [];
  try {
    const stored = window.localStorage.getItem(CART_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      items = normalizeCart(parsed);
      completedOrderIds = completedOrders(parsed);
    }
  } catch { notice = "Your browser couldn't restore saved cart data. Your cart will work in this tab."; }
  try {
    const raw = window.sessionStorage.getItem(ATTEMPT_STORAGE_KEY);
    attempt = readAttempt(raw);
    if (raw && !attempt) {
      notice = "A saved checkout could not be restored. Check for an earlier confirmation before placing another order.";
      window.sessionStorage.removeItem(ATTEMPT_STORAGE_KEY);
    }
  } catch { notice = "Checkout recovery storage is unavailable. Enable session storage before checking out."; }
  emit({ hydrated: true, items, attempt, notice, completedOrderIds });
}

function storageChanged(event: StorageEvent) {
  if (event.storageArea !== window.localStorage || (event.key !== CART_STORAGE_KEY && event.key !== null)) return;
  try {
    const parsed = event.newValue ? JSON.parse(event.newValue) : null;
    emit({ items: normalizeCart(parsed), completedOrderIds: completedOrders(parsed) });
  }
  catch { emit({ notice: "Another tab saved unreadable cart data. Your current cart has been kept." }); }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!initialized) { initialized = true; hydrate(); }
  if (listeners.size === 1) window.addEventListener("storage", storageChanged);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener("storage", storageChanged);
  };
}

function persistItems(items: CartItem[]) {
  let notice = snapshot.notice;
  let completedOrderIds = snapshot.completedOrderIds;
  try {
    const stored = window.localStorage.getItem(CART_STORAGE_KEY);
    const latest = stored ? completedOrders(JSON.parse(stored)) : [];
    completedOrderIds = [...new Set([...completedOrderIds, ...latest])];
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ version: 1, items, completedOrderIds } satisfies StoredCart));
  }
  catch { notice = "Your cart is available in this tab, but this browser couldn't save it for later."; }
  emit({ items, notice, completedOrderIds });
}

const actions = {
  addItem(productId: string, quantity: number): string | null {
    if (!snapshot.hydrated || snapshot.busy || snapshot.attempt) return "Resolve your saved checkout before changing the cart.";
    const existing = snapshot.items.find((item) => item.productId === productId);
    if (!existing && snapshot.items.length >= MAX_CART_LINES) return `Your cart can hold up to ${MAX_CART_LINES} different products.`;
    if ((existing?.quantity ?? 0) + quantity > MAX_QUANTITY) return `You can add up to ${MAX_QUANTITY} of one product.`;
    persistItems(existing ? snapshot.items.map((item) => item.productId === productId ? { ...item, quantity: item.quantity + quantity } : item) : [...snapshot.items, { productId, quantity }]);
    return null;
  },
  setQuantity(productId: string, quantity: number) {
    if (snapshot.busy || snapshot.attempt || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) return;
    persistItems(snapshot.items.map((item) => item.productId === productId ? { ...item, quantity } : item));
  },
  removeItem(productId: string) {
    if (snapshot.busy || snapshot.attempt) return;
    persistItems(snapshot.items.filter((item) => item.productId !== productId));
  },
  setBusy(busy: boolean) { emit({ busy }); },
  isCurrentAttempt(key: string) { return snapshot.attempt?.key === key; },
  saveAttempt(attempt: PendingCheckoutAttempt): boolean {
    try { window.sessionStorage.setItem(ATTEMPT_STORAGE_KEY, JSON.stringify(attempt)); }
    catch {
      emit({ notice: "This browser cannot save checkout recovery data. Enable session storage before placing an order." });
      return false;
    }
    emit({ attempt });
    return true;
  },
  clearAttempt(): boolean {
    try { window.sessionStorage.removeItem(ATTEMPT_STORAGE_KEY); }
    catch {
      emit({ notice: "Your browser could not clear saved checkout recovery data. The saved checkout remains locked." });
      return false;
    }
    emit({ attempt: null, busy: false });
    return true;
  },
  async completePurchase(attempt: PendingCheckoutAttempt, orderId: string): Promise<"completed" | "stale" | "blocked"> {
    if (!actions.isCurrentAttempt(attempt.key)) return "stale";
    const finalize = (): "completed" | "stale" | "blocked" => {
      if (!actions.isCurrentAttempt(attempt.key)) return "stale";
      try {
        // Read current shared cart inside the cross-tab lock, not an old render.
        const stored = window.localStorage.getItem(CART_STORAGE_KEY);
        const parsed = stored ? JSON.parse(stored) : null;
        const receipts = [...new Set([...snapshot.completedOrderIds, ...completedOrders(parsed)])];
        let items = stored ? normalizeCart(parsed) : snapshot.items;
        if (!receipts.includes(orderId)) {
          items = items.flatMap((item) => {
            const purchased = attempt.body.items.find((line) => line.productId === item.productId)?.quantity ?? 0;
            const quantity = Math.max(0, item.quantity - purchased);
            return quantity ? [{ ...item, quantity }] : [];
          });
          receipts.push(orderId);
          // Items and receipt commit in one storage write. Failed cleanup can
          // safely replay without consuming later additions a second time.
          window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ version: 1, items, completedOrderIds: receipts } satisfies StoredCart));
        }
        emit({ items, completedOrderIds: receipts, busy: false });
        return actions.clearAttempt() ? "completed" : "blocked";
      } catch {
        emit({ busy: false, notice: "Your confirmed order is safe, but cart recovery could not be saved. The checkout remains locked; restore storage and retry." });
        return "blocked";
      }
    };
    // Serialize cloned tabs sharing the same persisted cart and order receipt.
    if (!navigator.locks) {
      emit({ busy: false, notice: "This browser cannot safely coordinate checkout recovery. The checkout remains locked." });
      return "blocked";
    }
    return navigator.locks.request("ecommerce-demo:complete-purchase", finalize);
  },
};
const CartContext = createContext(false);

export function CartProvider({ children }: { children: ReactNode }) {
  return <CartContext.Provider value={true}>{children}</CartContext.Provider>;
}

export function useCart() {
  const provided = useContext(CartContext);
  const state = useSyncExternalStore(subscribe, () => snapshot, () => serverSnapshot);
  if (!provided) throw new Error("CartProvider is required.");
  return { ...state, locked: state.busy || !!state.attempt, ...actions };
}
