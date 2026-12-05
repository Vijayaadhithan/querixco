import type { StorefrontID } from "./storefronts";

export const COLLECTION_PAGE_SIZE = 12;
export const PRICE_PRESETS = [15, 25, 30, 50, 75, 100, 200];

// The tab order matches the catalog API's collection indices.
export const COLLECTIONS = {
  clothing: {
    image: "/commerce/photos/blue-shirt.webp",
    items: ["Everyday shirts", "Dresses", "Light layers", "Knitwear"],
  },
  beauty: {
    image: "/commerce/photos/daily-cream.webp",
    items: ["Skin care", "Hair care", "Makeup", "Fragrance"],
  },
  footwear: {
    image: "",
    items: ["Running shoes", "Everyday sneakers", "Sandals", "Boots"],
  },
  fashion: {
    image: "",
    items: ["Bags", "Jewelry", "Watches", "Accessories"],
  },
} satisfies Record<StorefrontID, { image: string; items: string[] }>;
