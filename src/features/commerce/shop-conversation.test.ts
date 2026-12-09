import { expect, it } from "vitest";
import { interpretShopTurn } from "./shop-conversation";
import type { Basket } from "./shop-basket";
import type { Commerce, Product } from "./model";

const empty: Basket = { cart: [], wishlist: [], cart_count: 0, subtotal: "0.00", currency: "USD" };
function product(position: number, price: number): Product {
  return {
    product_id: `amazon:B${String(position).padStart(9, "0")}`,
    title: `Jacket ${position}`,
    display_position: position,
    price: { currency: "USD", amount: String(price) },
    attributes: {},
  };
}
const products = [product(1, 80), product(2, 60), product(3, 40), product(4, 100), product(5, 20)];
const commerce: Commerce = {
  action: "recommend",
  products,
  preferences: { tasks: [{ id: 1, query: "jackets", filters: {} }], active_task_id: 1 },
};
const current = { id: 42, commerce, sort: "relevance" } as const;
const parse = (text: string) => interpretShopTurn(text, [current], empty);
const add = (item: Product) => ({ action: "add", product_id: item.product_id });

it("distinguishes numbered lists and quantities using the visible results order", () => {
  expect(parse("Latest - add 3,5 to cart")).toEqual({
    result_id: 42,
    changes: [add(products[2]), add(products[4])],
  });
  expect(parse("Please add the third and fifth to my cart.")).toEqual(parse("add 3 and 5 to cart"));
  expect(parse("Add two of option 3 to cart")).toEqual({
    result_id: 42,
    changes: [{ ...add(products[2]), units: 2 }],
  });
  expect(
    interpretShopTurn("add 1 and 3 to cart", [{ ...current, sort: "price-asc" }], empty),
  ).toEqual({ result_id: 42, changes: [add(products[4]), add(products[1])] });
  expect(parse("Add 3,9 to cart")).toHaveProperty("clarify");
  expect(parse("Add 3 to cart and save 5")).toHaveProperty("clarify");
});

it("uses a group or an explicitly named earlier search and clarifies duplicate numbers", () => {
  const groups = [
    { task_id: 1, query: "jackets", action: "recommend", reply: "", products },
    { task_id: 2, query: "hoodies", action: "recommend", reply: "", products: [product(1, 15)] },
  ];
  const multi = { ...current, commerce: { ...commerce, groups } };
  expect(interpretShopTurn("add 3,5 to cart", [multi], empty)).toHaveProperty("clarify");
  expect(interpretShopTurn("add 3,5 to cart", [{ ...multi, taskId: 1 }], empty)).toEqual({
    result_id: 42,
    changes: [add(products[2]), add(products[4])],
  });
  expect(
    interpretShopTurn("Save option 5 from my first search", [{ ...current, id: 25 }, multi], empty),
  ).toEqual({ result_id: 25, changes: [{ action: "save", product_id: products[4].product_id }] });
});

it("supports grounded cart and wishlist history, follow-up comparison, and exact quantities", () => {
  expect(parse("What are the items added to the cart last chat and compare them?")).toEqual({
    source: "cart",
    when: "previous_chat",
    compare: true,
  });
  const inClothing = (text: string) =>
    interpretShopTurn(text, [current], empty, undefined, undefined, "clothing");
  expect(inClothing("What was in my cart last Clothing chat?")).toMatchObject({
    when: "previous_chat",
  });
  expect(inClothing("What was in my cart last Beauty chat?")).toHaveProperty("clarify");
  expect(parse("What is in my cart?")).toEqual({ source: "cart", when: "current", compare: false });
  expect(parse("Compare the jackets I saved yesterday.")).toMatchObject({
    source: "wishlist",
    when: "yesterday",
    compare: true,
    source_query: "jackets",
  });
  const lastReply = {
    id: 60,
    role: "assistant",
    content: "Here are your cart items.",
    commerce: {
      ...commerce,
      action: "basket",
      basket_source: "cart",
    },
  } as const;
  expect(interpretShopTurn("Compare them", [current], empty, lastReply)).toEqual({
    source: "cart",
    source_turn_id: 60,
    compare: true,
  });
  const target = { product_id: products[2].product_id, sku: "DEMO-B000000003-0000000000000001" };
  expect(
    interpretShopTurn("Make that two", [current], empty, {
      ...lastReply,
      commerce: { ...lastReply.commerce, basket_target: target },
    }),
  ).toEqual({ changes: [{ action: "quantity", ...target, quantity: 2 }] });
  expect(interpretShopTurn("Make that two", [current], empty, lastReply)).toHaveProperty("clarify");
  expect(parse("Save this search")).toBeNull();
});
