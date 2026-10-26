"use client";

import { useEffect, useReducer, useState } from "react";
import type { CartItem, CartQuoteDto, CartQuoteResponse } from "@/contracts/cart";
import { postJson } from "@/components/api-client";

export function useCartQuote(items: CartItem[], enabled: boolean) {
  const [revision, refresh] = useReducer((value: number) => value + 1, 0);
  const key = JSON.stringify(items);
  const requestKey = `${key}:${revision}`;
  const [result, setResult] = useState<{ key: string; quote: CartQuoteDto | null; error: string | null } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      controller.abort();
      setResult({ key: requestKey, quote: null, error: "Checking your cart took too long. Please try again." });
    }, 15_000);
    postJson<CartQuoteResponse>("/api/cart/quote", { items: JSON.parse(key) }, { signal: controller.signal })
      .then(({ quote }) => { if (!controller.signal.aborted) setResult({ key: requestKey, quote, error: null }); })
      .catch((error: unknown) => { if (!controller.signal.aborted) setResult({ key: requestKey, quote: null, error: error instanceof Error ? error.message : "We couldn't check your cart." }); })
      .finally(() => window.clearTimeout(timeout));
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [key, enabled, requestKey]);

  const current = enabled && result?.key === requestKey ? result : null;
  return { quote: current?.quote ?? null, error: current?.error ?? null, loading: enabled && !current, refresh };
}
