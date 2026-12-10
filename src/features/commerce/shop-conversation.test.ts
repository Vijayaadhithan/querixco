import { expect, it } from "vitest";
import { cartCorrectionCommand, interpretShopTurn } from "./shop-conversation";
import type { Basket } from "./shop-basket";
import type { Commerce, Message, Product } from "./model";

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
  expect(interpretShopTurn("add 3,5 to cart in task 1", [multi], empty)).toEqual({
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

it("recognizes explicit cart clearing commands", () => {
  expect(parse("Empty my cart")).toEqual({ empty_cart: true });
  expect(parse("empty the cart ")).toEqual({ empty_cart: true });
  expect(parse("Could you clear out the shopping cart?")).toEqual({ empty_cart: true });
  expect(parse("Empty my cart except the shirt")).toHaveProperty("clarify");
  expect(parse("Could you remove all items from my cart, please?")).toEqual({ empty_cart: true });
  expect(parse("Clear the entire cart")).toEqual({ empty_cart: true });
  expect(parse("Don't empty the cart")).toBeNull();
  expect(parse("How do I empty my cart?")).toBeNull();
  expect(parse("Remove all items from my wishlist")).toHaveProperty("clarify");
});

it("routes a single cart removal with a replacement search as one request", () => {
  expect(cartCorrectionCommand("Actually, remove it and show me something lighter.")).toBe(true);
  expect(cartCorrectionCommand("Remove item 2 from my cart and find a lighter option")).toBe(true);
  expect(cartCorrectionCommand("Take that out of my cart and suggest a lightweight one")).toBe(
    true,
  );
  expect(cartCorrectionCommand("Remove all items from my cart and find a lighter one")).toBe(false);
  expect(cartCorrectionCommand("Should I remove it and find something lighter?")).toBe(false);
});

it("uses cart row numbers and exact variants for removal", () => {
  const line = {
    storefront: "clothing",
    product_id: products[0].product_id,
    product: products[0],
    title: products[0].title,
    sku: "DEMO-B000000001-0000000000000001",
    options: { size: "S" },
    quantity: 1,
    available_quantity: 3,
    unit_price: "80.00",
    line_total: "80.00",
  } as const;
  const medium = { ...line, sku: "DEMO-B000000001-0000000000000002", options: { size: "M" } };
  const basket = { ...empty, cart: [line, medium] };
  const command = (text: string) => interpretShopTurn(text, [current], basket);
  expect(command("Remove 1 and 2 from my cart")).toEqual({
    changes: [line, medium].map(({ product_id, sku }) => ({ action: "remove", product_id, sku })),
  });
  expect(command("Remove 1 and 3 from my cart")).toHaveProperty("clarify");
  expect(command("empty 1,2 items in teh cart remoe it")).toEqual(
    command("Remove 1 and 2 from my cart"),
  );
  expect(command("empty 1,2,3,4 items in teh cart remoe it")).toEqual({
    clarify: "Your cart has 2 items. Use only the numbers shown in your cart.",
  });
  expect(command("Remove Jacket 1 from my cart")).toHaveProperty("clarify");
});

it("adds the exact products across a grouped result when the shopper says add them", () => {
  const groups = [
    { task_id: 1, query: "Shampoo", action: "recommend", reply: "", products: [products[0]] },
    {
      task_id: 2,
      query: "moisturizer",
      action: "recommend",
      reply: "",
      products: products.slice(2, 4),
    },
  ];
  const batch = { ...current, commerce: { ...commerce, action: "multi", groups } };
  const command = (text: string) => interpretShopTurn(text, [batch], empty);
  const expected = { result_id: 42, changes: [products[0], products[2], products[3]].map(add) };
  expect(command("add them to the cart")).toEqual(expected);
  expect(command("add them to teh car")).toEqual(expected);
  expect(command("add them to my shopping cart")).toEqual(expected);
  expect(command("add both from moisturizer to the cart")).toEqual({
    result_id: 42,
    changes: [products[2], products[3]].map(add),
  });
  expect(command("add both to cart")).toHaveProperty("clarify");
  expect(command("add two of them to cart")).toHaveProperty("clarify");
  expect(command("add 1 product from shampoo and 2 from moisturizer")).toEqual(expected);
  expect(command("add 2 products from shampoo and 2 from moisturizer")).toHaveProperty("clarify");
});

it("uses the compared items for a plural cart request and limits batch size", () => {
  const compared: Message = {
    id: 57,
    role: "assistant",
    content: "Comparison",
    commerce: { ...commerce, action: "compare", products: [products[1], products[3]] },
  };
  expect(interpretShopTurn("Add them to my cart", [current], empty, compared)).toEqual({
    result_id: 42,
    changes: [products[1], products[3]].map(add),
  });
  const large = Array.from({ length: 21 }, (_, index) => product(index + 1, 10));
  expect(
    interpretShopTurn(
      "add them to my cart",
      [{ ...current, commerce: { ...commerce, products: large } }],
      empty,
    ),
  ).toHaveProperty("clarify");
});
