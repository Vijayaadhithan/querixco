import { createContext, useContext } from "react";
import type { Product } from "@/features/commerce/model";

export const ShopContext = createContext<{
  saved: Product[];
  savedIds?: ReadonlySet<string>;
  busy?: boolean;
  add?: (product: Product, sku?: string) => void;
  ask?: (product: Product, taskId: number) => void;
  toggleSaved: (product: Product) => void;
} | null>(null);
export function useShop() {
  return useContext(ShopContext);
}
