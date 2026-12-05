import type { StorefrontID } from "./storefronts";

export const COLLECTION_PAGE_SIZE = 5;

// The tab order matches the catalog API's collection indices.
export const COLLECTIONS = {
  clothing: {
    description: "Easy layers. Fresh silhouettes. Find the pieces that feel like you.",
    image: "/commerce/photos/blue-shirt.webp",
    items: ["Everyday shirts", "Dresses", "Light layers", "Knitwear"],
  },
  beauty: {
    description: "Explore your next routine, one thoughtful choice at a time.",
    image: "/commerce/photos/daily-cream.webp",
    items: ["Skin care", "Hair care", "Makeup", "Fragrance"],
  },
  footwear: {
    description: "From the morning commute to the weekend. Find your next pair.",
    image: "",
    items: ["Running shoes", "Everyday sneakers", "Sandals", "Boots"],
  },
  fashion: {
    description: "Little details. A look that is all yours. Explore bags, jewelry and more.",
    image: "",
    items: ["Bags", "Jewelry", "Watches", "Accessories"],
  },
} satisfies Record<StorefrontID, { description: string; image: string; items: string[] }>;
