import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CatalogBrowse } from "./Storefront";
import { SAMPLE_PRODUCTS } from "@/features/commerce/sample";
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
      root.render(
        <CatalogBrowse
          onAssistant={vi.fn()}
          storefront={storefront}
          disabled={false}
          onSearch={send}
        />,
      ),
    );
    expect(fetch.mock.calls[0][0]).toBe(
      `/api/commerce/browse?collection=0&storefront=${storefront}`,
    );
    expect(element.querySelectorAll(".store-product-grid .commerce-product")).toHaveLength(3);
    await act(async () =>
      element.querySelector<HTMLButtonElement>(".commerce-card-action")!.click(),
    );
    expect(element.querySelector("dialog")?.textContent).toContain("A closer look");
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
    root.render(
      <CatalogBrowse
        onAssistant={vi.fn()}
        storefront="beauty"
        disabled={false}
        onSearch={vi.fn()}
      />,
    ),
  );
  expect(element.querySelector('[role="alert"]')?.textContent).toContain("Catalog unavailable");
  expect(element.querySelectorAll(".commerce-product")).toHaveLength(0);
  await act(async () => element.querySelector<HTMLButtonElement>('[role="alert"] button')!.click());
  expect(element.querySelectorAll(".commerce-product")).toHaveLength(1);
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
    root.render(
      <CatalogBrowse
        onAssistant={vi.fn()}
        storefront="beauty"
        disabled={false}
        onSearch={vi.fn()}
      />,
    ),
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
