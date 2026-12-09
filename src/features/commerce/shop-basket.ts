import { useCallback, useEffect, useRef, useState } from "react";
import type { Product } from "./model";
import { portalRequest } from "./portal-client";
import type { StorefrontID } from "./storefronts";

type SavedItem = {
  product_id: string;
  storefront: StorefrontID;
  title: string;
  product: Product | null;
};
export type CartLine = SavedItem & {
  sku: string;
  quantity: number;
  available_quantity: number;
  options: Record<string, string>;
  unit_price: string | null;
  line_total: string | null;
};
type Basket = {
  wishlist: SavedItem[];
  cart: CartLine[];
  cart_count: number;
  subtotal: string;
  currency: "USD";
};
type BasketChange =
  | { action: "save" | "unsave"; product_id: string }
  | { action: "add" | "move"; product_id: string; sku?: string }
  | { action: "remove"; product_id: string; sku: string }
  | { action: "quantity"; product_id: string; sku: string; quantity: number };

const empty: Basket = { wishlist: [], cart: [], cart_count: 0, subtotal: "0.00", currency: "USD" };

function requireBasket(result: Basket) {
  if (!Array.isArray(result.wishlist) || !Array.isArray(result.cart))
    throw new Error("Wishlist and cart are unavailable. Try again shortly.");
  return result;
}

export function useShopBasket(accountId?: string) {
  const [snapshot, setSnapshot] = useState<{ owner: string; data: Basket } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const operation = useRef<{ identity: string; key: string } | null>(null);
  const lock = useRef(false);
  const generation = useRef(0);

  const load = useCallback(async () => {
    if (!accountId || lock.current) return;
    const request = ++generation.current;
    try {
      const data = requireBasket(await portalRequest<Basket>("shop"));
      if (generation.current === request) {
        setSnapshot({ owner: accountId, data });
        setError("");
      }
    } catch (cause) {
      if (generation.current === request)
        setError(cause instanceof Error ? cause.message : "Could not load your wishlist and cart.");
    }
  }, [accountId]);

  const invalidate = useCallback(() => {
    generation.current++;
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => {
      window.clearTimeout(timer);
      invalidate();
    };
  }, [invalidate, load]);

  async function change(item: BasketChange, message: string) {
    if (!accountId || lock.current) return false;
    lock.current = true;
    const request = ++generation.current;
    const identity = JSON.stringify({ accountId, item });
    const key =
      operation.current?.identity === identity ? operation.current.key : crypto.randomUUID();
    operation.current = { identity, key };
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = requireBasket(
        await portalRequest<Basket>("shop", "POST", { ...item, operation_id: key }),
      );
      if (generation.current === request) {
        setSnapshot({ owner: accountId, data });
        setNotice(message);
      }
      operation.current = null;
      return true;
    } catch (cause) {
      if (generation.current === request)
        setError(
          cause instanceof Error ? cause.message : "Could not update your wishlist or cart.",
        );
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function findProduct(productId: string) {
    return portalRequest<Product>(`shop/product?${new URLSearchParams({ product_id: productId })}`);
  }

  return {
    data: snapshot && snapshot.owner === accountId ? snapshot.data : empty,
    ready: snapshot?.owner === accountId && Boolean(accountId),
    busy,
    error,
    notice,
    setError,
    setNotice,
    load,
    change,
    findProduct,
  };
}
