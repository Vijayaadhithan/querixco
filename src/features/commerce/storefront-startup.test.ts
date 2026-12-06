import { afterEach, expect, it, vi } from "vitest";
import { storefrontStartupScript, takeStorefrontRequest } from "./storefront-startup";

const collection = "/api/commerce/browse?collection=0&page_size=12&storefront=clothing";

afterEach(() => {
  vi.unstubAllGlobals();
  delete window.querixStorefrontStartup;
  document.head
    .querySelectorAll("link[rel=preload], link[rel=preconnect]")
    .forEach((link) => link.remove());
  history.replaceState(null, "", "/");
});

it("starts both protected requests immediately and supplies each response once", async () => {
  history.replaceState(null, "", "/clothing");
  const network = vi
    .fn()
    .mockImplementation((url) =>
      Promise.resolve(
        Response.json(
          url === collection
            ? { products: [{ image_urls: ["https://m.media-amazon.com/images/I/test.jpg"] }] }
            : { user: { storefronts: ["clothing"] } },
        ),
      ),
    );
  vi.stubGlobal("fetch", network);
  new Function(storefrontStartupScript)();
  expect(network.mock.calls.map(([url]) => url)).toEqual(["/api/commerce/auth/me", collection]);
  const response = await takeStorefrontRequest(collection);
  expect(await response?.json()).toMatchObject({ products: [{ image_urls: expect.any(Array) }] });
  expect(takeStorefrontRequest(collection)).toBeUndefined();
  expect(await (await takeStorefrontRequest("/api/commerce/auth/me"))?.json()).toEqual({
    user: { storefronts: ["clothing"] },
  });
  await vi.waitFor(() =>
    expect(document.head.querySelector('link[rel="preload"]')?.getAttribute("href")).toContain(
      "test._AC_SX384_.jpg",
    ),
  );
});

it("leaves public pages alone and handles an expired startup request", async () => {
  history.replaceState(null, "", "/products");
  const network = vi.fn();
  vi.stubGlobal("fetch", network);
  new Function(storefrontStartupScript)();
  expect(network).not.toHaveBeenCalled();
  window.querixStorefrontStartup = {
    started: performance.now() - 10001,
    requests: { [collection]: Promise.resolve(Response.json({ products: [] })) },
  };
  expect(takeStorefrontRequest(collection)).toBeUndefined();
});
