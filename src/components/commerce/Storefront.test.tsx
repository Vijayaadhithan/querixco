import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CatalogBrowse } from "./Storefront";
import { SAMPLE_PRODUCTS } from "@/features/commerce/sample";
import type { Product } from "@/features/commerce/model";
import { ShopContext } from "./ShopContext";
let root: Root;
let element: HTMLDivElement;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  element = document.createElement("div");
  document.body.append(element);
  root = createRoot(element);
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.open = true;
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.open = false;
  });
});
afterEach(async () => {
  await act(async () => root.unmount());
  element.remove();
  vi.unstubAllGlobals();
});
it.each(["clothing", "beauty", "footwear", "fashion"] as const)(
  "browses %s without sending a conversation turn and opens details locally",
  async (storefront) => {
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ products: SAMPLE_PRODUCTS.slice(0, 3) }),
    });
    vi.stubGlobal("fetch", fetch);
    const send = vi.fn();
    await act(async () =>
      root.render(<CatalogBrowse storefront={storefront} disabled={false} onSearch={send} />),
    );
    expect(fetch.mock.calls[0][0]).toBe(
      `/api/commerce/browse?collection=0&page_size=12&storefront=${storefront}`,
    );
    expect(element.querySelectorAll(".store-product-grid .commerce-product")).toHaveLength(3);
    await act(async () =>
      element.querySelector<HTMLButtonElement>(".store-product-title")!.click(),
    );
    expect(element.querySelector("dialog")?.textContent).toContain("Product details");
    expect(send).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(1);
  },
);
it("shows a recoverable browse error, then renders the retry without inventing products", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockRejectedValueOnce(new Error("Catalog unavailable"))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ products: SAMPLE_PRODUCTS.slice(0, 1) }),
      }),
  );
  await act(async () =>
    root.render(<CatalogBrowse storefront="beauty" disabled={false} onSearch={vi.fn()} />),
  );
  expect(element.querySelector('[role="alert"]')?.textContent).toContain("Catalog unavailable");
  expect(element.querySelectorAll(".commerce-product")).toHaveLength(0);
  await act(async () => element.querySelector<HTMLButtonElement>('[role="alert"] button')!.click());
  expect(element.querySelectorAll(".commerce-product")).toHaveLength(1);
});

it("pages twelve products at a time and starts over when a shopper selects a price", async () => {
  const first = Array.from({ length: 12 }, (_, index) => ({
    ...SAMPLE_PRODUCTS[0],
    product_id: `id-${index}`,
  }));
  const next = SAMPLE_PRODUCTS[1];
  const fetch = vi.fn().mockImplementation((url: string) => {
    const params = new URL(url, "https://example.com").searchParams;
    return Promise.resolve(
      Response.json(
        params.has("cursor")
          ? { products: [next], next_cursor: null }
          : { products: first, next_cursor: "page-two" },
      ),
    );
  });
  vi.stubGlobal("fetch", fetch);
  await act(async () =>
    root.render(<CatalogBrowse storefront="beauty" onSearch={vi.fn()} disabled={false} />),
  );
  expect(element.querySelectorAll(".commerce-product")).toHaveLength(12);
  const pagination = () => element.querySelectorAll<HTMLButtonElement>(".store-pagination button");
  await act(async () => pagination()[1].click());
  expect(element.querySelectorAll(".commerce-product")).toHaveLength(1);
  expect(element.querySelector(".store-catalog-status")?.textContent).toContain("13–13");
  expect(pagination()[1].disabled).toBe(true);
  await act(async () => pagination()[0].click());
  expect(element.querySelectorAll(".commerce-product")).toHaveLength(12);
  await act(async () => pagination()[1].click());
  await act(async () => {
    const select = element.querySelector("select")!;
    select.value = "25";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(fetch.mock.lastCall?.[0]).toBe(
    "/api/commerce/browse?collection=0&page_size=12&max_price=25&storefront=beauty",
  );
  expect(element.querySelector(".store-pagination span")?.textContent).toBe("Page 1");
});
it("discards a slow response after changing collections", async () => {
  let resolve!: (value: unknown) => void;
  const pending = new Promise((r) => {
    resolve = r;
  });
  const fetch = vi
    .fn()
    .mockReturnValueOnce(pending)
    .mockResolvedValueOnce({ ok: true, json: async () => ({ products: [SAMPLE_PRODUCTS[1]] }) });
  vi.stubGlobal("fetch", fetch);
  await act(async () =>
    root.render(<CatalogBrowse storefront="beauty" disabled={false} onSearch={vi.fn()} />),
  );
  await act(async () =>
    element.querySelectorAll<HTMLButtonElement>(".store-collection-tabs button")[1].click(),
  );
  await act(async () =>
    resolve({ ok: true, json: async () => ({ products: [SAMPLE_PRODUCTS[0]] }) }),
  );
  expect(element.querySelector(".commerce-product h3")?.textContent).toBe(SAMPLE_PRODUCTS[1].title);
  expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
});

it("opens demo variants and requests an in-stock collection from the first page", async () => {
  const product = {
    ...SAMPLE_PRODUCTS[0],
    title: "Cotton tee",
    description: "Cotton jersey with a crew neck.",
    rating: { average: 4.5, count: 42 },
    demo_inventory: {
      source: "simulated_demo",
      version: 1,
      quantity: 7,
      status: "in_stock",
      variants: [
        { sku: "m", options: { size: "M" }, quantity: 7, status: "in_stock" },
        { sku: "l", options: { size: "L" }, quantity: 0, status: "sold_out" },
      ],
    },
  };
  const fetch = vi
    .fn()
    .mockImplementation(() =>
      Promise.resolve(Response.json({ products: [product], next_cursor: "next-page" })),
    );
  vi.stubGlobal("fetch", fetch);
  await act(async () =>
    root.render(<CatalogBrowse storefront="clothing" onSearch={vi.fn()} disabled={false} />),
  );
  expect(element.querySelector(".product-stock")?.textContent).toBe("In stock");
  const opener = element.querySelector<HTMLButtonElement>(".store-product-title")!;
  opener.focus();
  await act(async () => opener.click());
  const dialog = element.querySelector("dialog")!;
  expect(dialog.textContent).toContain("7 available");
  expect(dialog.textContent).toContain("42 historical ratings");
  await act(async () =>
    dialog.querySelectorAll<HTMLInputElement>('input[type="radio"]')[1].click(),
  );
  expect(dialog.querySelector(".product-stock")?.textContent).toBe("Sold out");
  await act(async () => {
    dialog.querySelector<HTMLButtonElement>('[aria-label="Close product details"]')!.focus();
    dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
    await new Promise((resolve) => requestAnimationFrame(resolve));
  });
  expect(document.activeElement).toBe(opener);
  await act(async () =>
    element.querySelectorAll<HTMLButtonElement>(".store-pagination button")[1].click(),
  );
  await act(async () =>
    element.querySelector<HTMLInputElement>(".store-stock-filter input")!.click(),
  );
  expect(fetch.mock.lastCall?.[0]).toBe(
    "/api/commerce/browse?collection=0&page_size=12&in_stock=true&storefront=clothing",
  );
  expect(element.querySelector(".store-pagination span")?.textContent).toBe("Page 1");
});

it("loads more photos in the dialog and shares its comparison marks with the catalog", async () => {
  const front = "https://example.com/front.jpg";
  const back = "https://example.com/back.jpg";
  const product: Product = {
    ...SAMPLE_PRODUCTS[0],
    product_id: "amazon:B000000001",
    title: "Fixture shirt",
    image_urls: [front],
    demo_inventory: {
      source: "simulated_demo",
      version: 1,
      quantity: 5,
      status: "in_stock",
      variants: [
        { sku: "s", options: { size: "S" }, quantity: 3, status: "in_stock" },
        { sku: "m", options: { size: "M" }, quantity: 2, status: "in_stock" },
        { sku: "l", options: { size: "L" }, quantity: 0, status: "sold_out" },
      ],
    },
  };
  const next = { ...SAMPLE_PRODUCTS[1], image_urls: ["https://example.com/next.jpg"] };
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ products: [product, next] }))
    .mockResolvedValueOnce(Response.json({ ...product, image_urls: [front, back, back] }));
  vi.stubGlobal("fetch", fetch);
  const add = vi.fn();
  await act(async () =>
    root.render(
      <ShopContext.Provider value={{ saved: [], toggleSaved: vi.fn(), add }}>
        <CatalogBrowse storefront="clothing" onSearch={vi.fn()} disabled={false} />
      </ShopContext.Provider>,
    ),
  );
  expect(fetch).toHaveBeenCalledTimes(1);
  await act(async () => element.querySelector<HTMLButtonElement>(".store-product-title")!.click());
  expect(fetch.mock.calls[1][0]).toBe("/api/commerce/shop/product?product_id=amazon%3AB000000001");
  const dialog = element.querySelector("dialog")!;
  const photos = dialog.querySelectorAll<HTMLButtonElement>(".store-product-photos button");
  expect(photos).toHaveLength(2);
  const radio = dialog.querySelectorAll<HTMLInputElement>('input[type="radio"]');
  await act(async () => radio[1].click());
  await act(async () => photos[1].click());
  expect(dialog.querySelector<HTMLImageElement>(".commerce-product-image img")!.src).toBe(back);
  expect(photos[1].getAttribute("aria-pressed")).toBe("true");
  const cart = dialog.querySelector<HTMLButtonElement>(".store-detail-actions .store-add-to-cart")!;
  await act(async () => cart.click());
  expect(add).toHaveBeenLastCalledWith(product, "m");
  await act(async () => radio[2].click());
  expect(cart.disabled).toBe(true);
  await act(async () =>
    dialog
      .querySelector<HTMLInputElement>(".store-detail-actions .product-compare-choice input")!
      .click(),
  );
  await act(async () =>
    dialog
      .querySelector<HTMLButtonElement>('[aria-label="Next product from Fixture shirt"]')!
      .click(),
  );
  expect(dialog.querySelector<HTMLImageElement>(".commerce-product-image img")!.src).toBe(
    next.image_urls[0],
  );
  expect(dialog.querySelector(".store-product-photos")).toBeNull();
  await act(async () =>
    dialog
      .querySelector<HTMLInputElement>(".store-detail-actions .product-compare-choice input")!
      .click(),
  );
  await act(async () => dialog.dispatchEvent(new Event("cancel", { cancelable: true })));
  expect(
    element.querySelectorAll(".store-product-grid .product-compare-choice input:checked"),
  ).toHaveLength(2);
  expect(element.querySelector(".product-compare-tray")?.textContent).toContain("2 of 2 selected");
});
