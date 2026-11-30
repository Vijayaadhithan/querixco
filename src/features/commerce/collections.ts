import type { StorefrontID } from "./storefronts";

// Curated entry points use the existing scoped search API. Never labelled as bestsellers.
export const COLLECTIONS = {
  clothing: {
    title: "Everyday, well chosen.",
    description: "Easy layers. Fresh silhouettes. Find the pieces that feel like you.",
    image: "/commerce/photos/blue-shirt.webp",
    items: [
      { label: "Everyday shirts", query: "cotton shirt", family: "apparel" },
      { label: "Dresses", query: "summer dress", family: "apparel" },
      { label: "Light layers", query: "lightweight jacket", family: "apparel" },
      { label: "Knitwear", query: "knit sweater", family: "apparel" },
    ],
  },
  beauty: {
    title: "Find your kind of care.",
    description: "Explore your next routine, one thoughtful choice at a time.",
    image: "/commerce/photos/daily-cream.webp",
    items: [
      { label: "Skin care", query: "moisturizer", family: "skin_care" },
      { label: "Hair care", query: "shampoo", family: "hair_care" },
      { label: "Makeup", query: "lipstick", family: "makeup" },
      { label: "Fragrance", query: "perfume", family: "fragrance" },
    ],
  },
  footwear: {
    title: "A good day starts here.",
    description: "From the morning commute to the weekend. Find your next pair.",
    image: "",
    items: [
      { label: "Running shoes", query: "running shoes", family: "footwear" },
      { label: "Everyday sneakers", query: "casual sneakers", family: "footwear" },
      { label: "Sandals", query: "sandals", family: "footwear" },
      { label: "Boots", query: "boots", family: "footwear" },
    ],
  },
  fashion: {
    title: "The finishing touch.",
    description: "Little details. A look that is all yours. Explore bags, jewelry and more.",
    image: "",
    items: [
      { label: "Bags", query: "crossbody bag", family: "bags" },
      { label: "Jewelry", query: "necklace", family: "jewelry" },
      { label: "Watches", query: "watch", family: "watches" },
      { label: "Accessories", query: "scarf", family: "accessories" },
    ],
  },
} satisfies Record<
  StorefrontID,
  {
    title: string;
    description: string;
    image: string;
    items: { label: string; query: string; family: string }[];
  }
>;
