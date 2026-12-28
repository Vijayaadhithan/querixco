type StockStatus = "in_stock" | "low_stock" | "sold_out";
export type DemoVariant = {
  sku: string;
  options: Record<string, string>;
  quantity: number;
  status: StockStatus;
};
type DemoInventory = {
  source: "simulated_demo";
  version: number;
  quantity: number;
  status: StockStatus;
  variants: DemoVariant[];
};

export function variantLabel(options: Record<string, string>) {
  return (
    Object.entries(options)
      .map(([field, value]) => `${field[0].toUpperCase()}${field.slice(1)} ${value}`)
      .join(" · ") || "Standard"
  );
}

export function demoStockLabel(stock: { status: StockStatus }) {
  if (stock.status === "sold_out") return "Sold out";
  return stock.status === "low_stock" ? "Low stock" : "In stock";
}

export type Product = {
  product_id: string;
  title: string;
  brand?: { value: string } | null;
  price: { amount: string | null; currency: string };
  image_urls?: string[];
  demo_inventory?: DemoInventory | null;
  description?: string | null;
  rating?: { average: number | null; count: number | null } | null;
  attributes: Record<string, { value: string | boolean | number | string[] } | null>;
  why_recommended?: string[];
  display_position?: number;
};
export type ProductSort = "relevance" | "price-asc" | "price-desc" | "rating-desc";

export type SalesResultSort = Exclude<ProductSort, "relevance">;

export function isSalesResultSort(value: unknown): value is SalesResultSort {
  return value === "price-asc" || value === "price-desc" || value === "rating-desc";
}

export function orderProducts(products: Product[], sort: ProductSort) {
  if (sort === "relevance") return products;
  const amount = (product: Product) =>
    sort === "rating-desc"
      ? (product.rating?.average ?? 0)
      : product.price.amount?.trim()
        ? Number(product.price.amount)
        : NaN;
  return [...products]
    .sort((a, b) => {
      const left = amount(a);
      const right = amount(b);
      if (!Number.isFinite(left) || !Number.isFinite(right))
        return Number(Number.isFinite(right)) - Number(Number.isFinite(left));
      return sort === "price-asc" ? left - right : right - left;
    })
    .map((product, index) => ({ ...product, display_position: index + 1 }));
}

export type Task = {
  id: number;
  query: string;
  need?: string;
  recipient?: string;
  filters: {
    min_rating?: string | number | null;
    min_price?: string | number | null;
    max_price?: string | number | null;
    demo_in_stock?: boolean | null;
    attributes?: Record<string, string | boolean>;
  };
};
type Preferences = {
  active_task_id?: number | null;
  tasks: Task[];
  archived_tasks?: { id: number; query: string }[];
};
type SearchPage = { page_size?: number; has_more?: boolean };
export type Group = {
  task_id: number;
  query?: string;
  action: string;
  reply: string;
  products: Product[];
  search?: SearchPage | null;
};
export type CartVariantSelection = { turn_id: number; choices: Record<string, string> };

export function isCartVariantSelection(value: unknown): value is CartVariantSelection {
  if (!value || typeof value !== "object" || !("turn_id" in value) || !("choices" in value))
    return false;
  if (
    typeof value.turn_id !== "number" ||
    !Number.isSafeInteger(value.turn_id) ||
    value.turn_id < 1 ||
    !value.choices ||
    typeof value.choices !== "object" ||
    Array.isArray(value.choices)
  )
    return false;
  const choices = Object.entries(value.choices);
  return (
    choices.length >= 1 &&
    choices.length <= 20 &&
    choices.every(
      ([id, sku]) =>
        /^amazon:[A-Z0-9]{10}$/.test(id) &&
        typeof sku === "string" &&
        /^DEMO-[A-Z0-9]{10}-[A-F0-9]{16}$/.test(sku),
    )
  );
}

export type ResultContext = {
  turn_id: number;
  marked: string[];
  failed_images: string[];
  viewed?: string;
};

export function isResultContext(value: unknown): value is ResultContext {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<ResultContext>;
  const valid = (id: unknown) => typeof id === "string" && /^amazon:[A-Z0-9]{10}$/.test(id);
  return (
    Number.isSafeInteger(data.turn_id) &&
    Number(data.turn_id) > 0 &&
    Array.isArray(data.marked) &&
    data.marked.length <= 5 &&
    data.marked.every(valid) &&
    new Set(data.marked).size === data.marked.length &&
    Array.isArray(data.failed_images) &&
    data.failed_images.length <= 100 &&
    data.failed_images.every(valid) &&
    (data.viewed === undefined || valid(data.viewed))
  );
}

export type Commerce = {
  shopping_reset?: boolean;
  intent?: { intent?: string };
  action: string;
  handoff?: {
    targets: {
      storefront_id: import("./storefronts").StorefrontID;
      label: string;
      href: string;
      message: string;
    }[];
  };
  reply?: string;
  preferences: Preferences;
  products: Product[];
  groups?: Group[];
  search?: SearchPage | null;
  state_version?: number;
  answer_generation?: {
    method?: string;
    evidence?: { text?: string };
  };
  batch_operation?: "sort_rating" | "cheapest" | "previous_list";
  sales_shortlist?: boolean;
  sales_cart_correction?: { color: boolean };
  cart_updated?: boolean;
  sales_comparison_selection?: boolean;
  sales_variants?: { product: Product; units: number }[];
  basket_source?: "cart" | "wishlist";
  basket_target?: { product_id: string; sku: string } | null;
  basket_comparison?: Product[];
};
export type Message = {
  superseded?: boolean;
  id: string | number;
  role: "user" | "assistant";
  content: string;
  commerce?: Commerce | null;
};
export type Conversation = {
  messages: Message[];
  preferences: Preferences;
  sessionId?: string;
  conversationId?: string;
};
export type CatalogSummary = {
  storefronts?: { id: string; label: string; families: string[]; product_count: number }[];
  product_count: number;
  indexed_product_count: number;
  categories: { domain: string; family: string; count: number }[];
  price_context: string;
};
export function attributeText(value: string | boolean | number | string[] | null | undefined) {
  if (value == null) return "Not specified";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return Array.isArray(value) ? value.join(", ") : String(value);
}
export const EMPTY_CONVERSATION: Conversation = {
  messages: [],
  preferences: { tasks: [] },
};
export const STARTERS = [
  {
    label: "A little care for dry skin",
    text: "A moisturizer for dry skin under $30",
    kind: "Beauty",
  },
  {
    label: "Two needs. One conversation.",
    text: "Shampoo under $15 and moisturizer under $25",
    kind: "Multi-product",
  },
  {
    label: "Find an everyday favorite",
    text: "A cotton shirt for adult men under $40",
    kind: "Fashion",
  },
];
export function productPrice(product: Product) {
  if (!product.price.amount?.trim()) return "Price not specified";
  const amount = Number(product.price.amount);
  if (!Number.isFinite(amount)) return "Price not specified";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: product.price.currency,
    }).format(amount);
  } catch {
    return "Price not specified";
  }
}
export function latestGroups(messages: Message[]): Group[] {
  const commerce = [...messages].reverse().find((message) => message.commerce)?.commerce;
  if (!commerce) return [];
  if (commerce.groups?.length) return commerce.groups;
  return [
    {
      task_id: commerce.preferences.active_task_id ?? 1,
      query: commerce.preferences.tasks.find(
        (task) => task.id === commerce.preferences.active_task_id,
      )?.query,
      action: commerce.action,
      reply: commerce.reply ?? "",
      products: commerce.products,
      search: commerce.search,
    },
  ];
}
