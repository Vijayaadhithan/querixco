import { COLLECTION_PAGE_SIZE } from "./collections";
import { STOREFRONTS } from "./storefronts";

export const AMAZON_THUMBNAIL =
  /^(https:\/\/m\.media-amazon\.com\/images\/I\/[\w+-]+)(?:\._[^./]+_)?\.jpe?g$/i;
export const CATALOG_IMAGE_SIZES = "(max-width: 520px) 46vw, (max-width: 880px) 29vw, 190px";
const WIDTHS = [240, 384, 640];
const STARTUP_MAX_AGE_MS = 10000;

export function catalogImageSources(base: string) {
  return {
    src: `${base}._AC_SX384_.jpg`,
    srcSet: WIDTHS.map((width) => `${base}._AC_SX${width}_.jpg ${width}w`).join(", "),
  };
}

declare global {
  interface Window {
    querixStorefrontStartup?: {
      started: number;
      requests: Record<string, Promise<Response | undefined>>;
    };
  }
}

export function takeStorefrontRequest(url: string) {
  if (typeof window === "undefined") return;
  const startup = window.querixStorefrontStartup;
  if (!startup || performance.now() - startup.started > STARTUP_MAX_AGE_MS) return;
  const request = startup.requests[url];
  delete startup.requests[url];
  return request;
}

// Run before the application bundle. Both endpoints enforce the portal session,
// and each response stays in this document's memory until its normal caller uses it.
export const storefrontStartupScript = `(() => {
  const departments = ${JSON.stringify(Object.keys(STOREFRONTS))};
  const section = location.pathname.slice(1);
  const home = location.pathname === "/demo/commerce";
  if (!home && !departments.includes(section)) return;
  const requests = Object.create(null);
  window.querixStorefrontStartup = { started: performance.now(), requests };
  const request = (url) => requests[url] = fetch(url, {
    credentials: "same-origin", cache: "no-store",
  }).catch(() => undefined);
  const identity = request("/api/commerce/auth/me");
  const preload = document.createElement("link");
  preload.rel = "preconnect";
  preload.href = "https://m.media-amazon.com";
  document.head.append(preload);
  const pattern = new RegExp(${JSON.stringify(AMAZON_THUMBNAIL.source)}, "i");
  const browse = (id) => {
    const url = "/api/commerce/browse?collection=0&page_size=${COLLECTION_PAGE_SIZE}&storefront=" + id;
    request(url).then((response) => response?.ok ? response.clone().json() : null).then((data) => {
      for (const product of data?.products?.slice(0, 2) ?? []) {
        const base = product.image_urls?.[0]?.match(pattern)?.[1];
        if (!base) continue;
        const image = document.createElement("link");
        image.rel = "preload";
        image.as = "image";
        image.href = base + "._AC_SX384_.jpg";
        image.imageSrcset = ${JSON.stringify(WIDTHS)}.map((width) => base + "._AC_SX" + width + "_.jpg " + width + "w").join(", ");
        image.imageSizes = ${JSON.stringify(CATALOG_IMAGE_SIZES)};
        image.referrerPolicy = "no-referrer";
        image.fetchPriority = "high";
        document.head.append(image);
      }
    }).catch(() => {});
  };
  if (!home) {
    browse(section);
  } else {
    identity.then((response) => response?.ok ? response.clone().json() : null).then((data) => {
      const user = data?.user;
      const id = departments.find((name) => user?.storefronts?.includes(name));
      if (id && !user.must_change_password) browse(id);
    }).catch(() => {});
  }
})();`;
