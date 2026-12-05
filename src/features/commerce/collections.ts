import type { StorefrontID } from "./storefronts";

export const COLLECTION_PAGE_SIZE = 12;
export const PRICE_PRESETS = [15, 25, 30, 50, 75, 100, 200];

// The tab order matches the catalog API's collection indices.
export const COLLECTIONS = {
  clothing: ["Everyday shirts", "Dresses", "Light layers", "Knitwear"],
  beauty: ["Skin care", "Hair care", "Makeup", "Fragrance"],
  footwear: ["Running shoes", "Everyday sneakers", "Sandals", "Boots"],
  fashion: ["Bags", "Jewelry", "Watches", "Accessories"],
} satisfies Record<StorefrontID, string[]>;
