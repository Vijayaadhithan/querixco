import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Heart,
  LoaderCircle,
  Search,
  ShoppingCart,
  UserRound,
  X,
} from "lucide-react";
import { Brand } from "@/components/marketing/Brand";
import { STOREFRONTS, type StorefrontID, commerceURL } from "@/features/commerce/storefronts";
import { COLLECTION_PAGE_SIZE, COLLECTIONS, PRICE_PRESETS } from "@/features/commerce/collections";
import type { Product } from "@/features/commerce/model";
import { takeStorefrontRequest } from "@/features/commerce/storefront-startup";
import { ProductCard } from "./ProductCard";
import { Comparison } from "./ProductComparison";
import { PortalDialog } from "./PortalDialog";
import { useShop } from "./ShopContext";

const departmentNames = {
  clothing: "Clothing",
  beauty: "Beauty",
  footwear: "Shoes",
  fashion: "Accessories",
} satisfies Record<StorefrontID, string>;

export function StoreHeader({
  storefront,
  allowed,
  account,
  home = false,
  history,
  disabled = false,
  searchBusy = false,
  onSearch,
  onSaved,
  onCart,
  cartCount = 0,
}: {
  storefront?: StorefrontID;
  allowed: StorefrontID[];
  account: ReactNode;
  home?: boolean;
  history?: ReactNode;
  disabled?: boolean;
  searchBusy?: boolean;
  onSearch?: (text: string) => void;
  onSaved?: () => void;
  onCart?: () => void;
  cartCount?: number;
}) {
  const [query, setQuery] = useState("");
  const shop = useShop();
  const savedCount = shop?.savedIds?.size ?? shop?.saved.length ?? 0;
  const savedLabel = onCart ? "Wishlist" : "Saved";
  return (
    <header className="store-header">
      <div className="store-header-main store-shell">
        <a href="/demo/commerce" className="store-brand" aria-label="Querix shop home">
          <Brand />
          <span>Shop</span>
        </a>
        {onSearch && (
          <form
            className="store-search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              if (query.trim() && !disabled) {
                onSearch(query.trim());
              }
            }}
          >
            <Search size={16} aria-hidden="true" />
            <input
              aria-label="Search the store"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              maxLength={1000}
              type="search"
              placeholder={
                storefront
                  ? `Search ${departmentNames[storefront].toLowerCase()}`
                  : "Search products"
              }
            />
            <button disabled={disabled || !query.trim()} type="submit">
              {searchBusy ? (
                <LoaderCircle size={14} className="commerce-spin" aria-hidden="true" />
              ) : null}
              {searchBusy ? "Searching" : "Search"}
            </button>
          </form>
        )}
        <div className="store-header-actions">
          {history}
          {onSaved && (
            <button
              onClick={onSaved}
              aria-label={`Open ${onCart ? "wishlist" : "shortlist"}, ${savedCount} items`}
            >
              <Heart size={16} aria-hidden="true" />
              <span>
                {savedLabel}
                {savedCount ? ` (${savedCount})` : ""}
              </span>
            </button>
          )}
          {onCart && (
            <button
              type="button"
              className="store-cart-toggle"
              onClick={onCart}
              aria-label={`Open cart, ${cartCount} items`}
            >
              <ShoppingCart size={17} aria-hidden="true" />
              <span>Cart</span>
              {cartCount > 0 && (
                <small className="store-cart-count" aria-hidden="true">
                  {cartCount}
                </small>
              )}
            </button>
          )}
          <details
            className="commerce-account-menu"
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.currentTarget.open = false;
                event.currentTarget.querySelector("summary")?.focus();
              }
            }}
          >
            <summary aria-label="Account">
              <UserRound size={16} aria-hidden="true" />
              <span>Account</span>
            </summary>
            <div>{account}</div>
          </details>
        </div>
      </div>
      <div className="store-navigation">
        <div className="store-navigation-inner store-shell">
          <nav aria-label="Shop departments">
            <a href="/demo/commerce" aria-current={home ? "page" : undefined}>
              Shop home
            </a>
            {allowed.map((id) => (
              <a
                key={id}
                href={`/${id}`}
                aria-current={!home && storefront === id ? "page" : undefined}
              >
                {departmentNames[id]}
              </a>
            ))}
          </nav>
        </div>
      </div>
    </header>
  );
}

function ShopLanding({ departments }: { departments: StorefrontID[] }) {
  return (
    <>
      <section className="store-hero">
        <div>
          <h1>Shop everyday essentials</h1>
          <p>Explore the catalog by department.</p>
          <a href="#store-catalog">
            Browse products <ArrowRight size={14} aria-hidden="true" />
          </a>
        </div>
        <img
          src="/commerce/photos/storefront-edit.jpg"
          alt=""
          width={1280}
          height={720}
          decoding="async"
        />
      </section>
      <nav className="store-departments" aria-label="Browse by department">
        {departments.map((id) => (
          <a className="store-department-link" href={`/${id}`} key={id}>
            <span
              className={`store-department-photo store-department-photo-${id}`}
              aria-hidden="true"
            />
            <span>{departmentNames[id]}</span>
            <ChevronRight size={14} aria-hidden="true" />
          </a>
        ))}
      </nav>
    </>
  );
}

export function CatalogBrowse({
  storefront,
  onSearch,
  homeDepartments,
  disabled,
}: {
  storefront: StorefrontID;
  onSearch: (text: string) => void;
  homeDepartments?: StorefrontID[];
  disabled: boolean;
}) {
  const collections = COLLECTIONS[storefront];
  const DepartmentHeading = homeDepartments ? "h2" : "h1";
  const [selected, setSelected] = useState(0);
  const [price, setPrice] = useState("");
  const [inStock, setInStock] = useState(false);
  const [cursors, setCursors] = useState<string[]>([""]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [catalogChanged, setCatalogChanged] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [detail, setDetail] = useState<Product | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const gridHeading = useRef<HTMLSpanElement>(null);
  const page = cursors.length;
  const cursor = cursors.at(-1)!;
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      setCatalogChanged(false);
      setProducts([]);
      setNextCursor(null);
      setChosen([]);
      setComparing(false);
      setDetail(null);
      try {
        const params = new URLSearchParams({
          collection: String(selected),
          page_size: String(COLLECTION_PAGE_SIZE),
        });
        if (cursor) params.set("cursor", cursor);
        if (price) params.set("max_price", price);
        if (inStock) params.set("in_stock", "true");
        const url = commerceURL(`browse?${params}`, storefront);
        const prepared = !attempt ? await takeStorefrontRequest(url) : undefined;
        if (controller.signal.aborted) return;
        const response =
          prepared ??
          (await fetch(url, {
            credentials: "same-origin",
            signal: controller.signal,
          }));
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (response.status === 409) setCatalogChanged(true);
        if (!response.ok) throw new Error(data.error || "We couldn’t load this collection.");
        if (!Array.isArray(data.products)) throw new Error("We couldn’t load this collection.");
        setProducts(data.products.slice(0, COLLECTION_PAGE_SIZE));
        setNextCursor(data.next_cursor ?? null);
      } catch (e) {
        if (!controller.signal.aborted)
          setError(e instanceof Error ? e.message : "We couldn’t load this collection.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    queueMicrotask(() => {
      if (!controller.signal.aborted) void load();
    });
    return () => controller.abort();
  }, [storefront, selected, price, inStock, cursor, attempt]);
  function turnPage(next: string[]) {
    setCursors(next);
    gridHeading.current?.focus();
  }
  function close() {
    setDetail(null);
    setComparing(false);
    const target = opener.current;
    requestAnimationFrame(() => target?.focus({ preventScroll: true }));
  }
  return (
    <div className="store-browse">
      {homeDepartments ? (
        <ShopLanding departments={homeDepartments} />
      ) : (
        <nav className="store-breadcrumb" aria-label="Breadcrumb">
          <a href="/demo/commerce">Shop home</a>
          <ChevronRight size={12} aria-hidden="true" />
          <span aria-current="page">{departmentNames[storefront]}</span>
        </nav>
      )}
      <header className="store-department-heading" id="store-catalog">
        <DepartmentHeading>{STOREFRONTS[storefront].label}</DepartmentHeading>
      </header>
      <div className="store-collection-toolbar">
        <div className="store-collection-tabs" role="group" aria-label="Collections">
          {collections.map((label, index) => (
            <button
              key={label}
              aria-pressed={selected === index}
              onClick={() => {
                if (selected === index) return;
                setSelected(index);
                setCursors([""]);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="store-price-filter">
          Price
          <select
            value={price}
            onChange={(event) => {
              setPrice(event.target.value);
              setCursors([""]);
            }}
          >
            <option value="">Any price</option>
            {PRICE_PRESETS.map((amount) => (
              <option key={amount} value={amount}>
                ${amount} or less
              </option>
            ))}
          </select>
        </label>
        <label className="store-stock-filter">
          <input
            type="checkbox"
            checked={inStock}
            onChange={(event) => {
              setInStock(event.target.checked);
              setCursors([""]);
            }}
          />
          In stock only
        </label>
      </div>
      <div className="store-collection-heading">
        <span className="sr-only" tabIndex={-1} ref={gridHeading}>
          {collections[selected]}
        </span>
        <span className="store-catalog-status" role="status">
          {loading
            ? "Loading products…"
            : !error && products.length > 0
              ? `Showing ${(page - 1) * COLLECTION_PAGE_SIZE + 1}–${(page - 1) * COLLECTION_PAGE_SIZE + products.length} · Historical prices in USD${products.some((product) => product.demo_inventory) ? " · Simulated inventory" : ""}`
              : ""}
        </span>
      </div>
      {error ? (
        <div className="store-empty" role="alert">
          <h3>The collection couldn’t load</h3>
          <p>{error}</p>
          <button onClick={() => (catalogChanged ? turnPage([""]) : setAttempt((x) => x + 1))}>
            {catalogChanged ? "Back to first page" : "Try again"}
          </button>
        </div>
      ) : loading ? (
        <div className="store-product-grid" aria-label="Loading products" aria-busy="true">
          {Array.from({ length: COLLECTION_PAGE_SIZE }, (_, i) => (
            <div className="store-skeleton" key={i}>
              <div />
              <span />
              <span />
            </div>
          ))}
        </div>
      ) : products.length ? (
        <div className="store-product-grid">
          {products.map((product, index) => (
            <ProductCard
              key={product.product_id}
              product={product}
              catalog
              priority={index < 2}
              onDetails={() => {
                opener.current = document.activeElement as HTMLElement;
                setDetail(product);
              }}
              comparison={{
                selected: chosen.includes(product.product_id),
                disabled: !chosen.includes(product.product_id) && chosen.length >= 2,
                toggle: () =>
                  setChosen((current) =>
                    current.includes(product.product_id)
                      ? current.filter((id) => id !== product.product_id)
                      : [...current, product.product_id],
                  ),
              }}
            />
          ))}
        </div>
      ) : (
        <div className="store-empty">
          <h3>
            {inStock
              ? "No in-stock products match these filters"
              : price
                ? "No products at this price"
                : "No products in this collection"}
          </h3>
          {price && (
            <button
              onClick={() => {
                setPrice("");
                setCursors([""]);
              }}
            >
              Clear price filter
            </button>
          )}
        </div>
      )}
      {(page > 1 || nextCursor) && !catalogChanged && (
        <nav aria-label="Collection pages" className="store-pagination">
          <button disabled={loading || page === 1} onClick={() => turnPage(cursors.slice(0, -1))}>
            <ChevronLeft size={16} aria-hidden="true" /> Previous
          </button>
          <span>Page {page}</span>
          <button
            disabled={loading || !nextCursor}
            onClick={() => nextCursor && turnPage([...cursors, nextCursor])}
          >
            Next <ChevronRight size={16} aria-hidden="true" />
          </button>
        </nav>
      )}
      {chosen.length > 0 && (
        <div className="product-compare-tray">
          <strong>{chosen.length} of 2 selected</strong>
          <button onClick={() => setChosen([])}>Clear selection</button>
          <button
            disabled={chosen.length !== 2}
            onClick={() => {
              opener.current = document.activeElement as HTMLElement;
              setComparing(true);
            }}
          >
            Compare products
          </button>
        </div>
      )}
      {(detail || comparing) && (
        <PortalDialog busy={false} onClose={close}>
          <div className="store-modal">
            <div className="store-modal-header">
              <h2 id="portal-dialog-title">{comparing ? "Compare your finds" : "A closer look"}</h2>
              <button aria-label="Close product details" onClick={close}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            {detail ? (
              <>
                <ProductCard product={detail} details />
                <button
                  className="store-primary"
                  disabled={disabled}
                  onClick={() => {
                    close();
                    onSearch(`Find products similar to ${detail.title.slice(0, 500)}`);
                  }}
                >
                  Find similar with the assistant
                </button>
              </>
            ) : (
              <Comparison
                products={products.filter((p) => chosen.includes(p.product_id))}
                sample={false}
                disabled={false}
              />
            )}
          </div>
        </PortalDialog>
      )}
    </div>
  );
}

export function Shortlist({ onClose }: { onClose: () => void }) {
  const shop = useShop();
  return (
    <PortalDialog busy={false} onClose={onClose}>
      <div className="store-modal">
        <div className="store-modal-header">
          <h2 id="portal-dialog-title">Your shortlist</h2>
          <button aria-label="Close shortlist" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <p className="store-shortlist-note">
          Your finds for this visit. Historical prices in USD · Simulated inventory where shown.
        </p>
        {shop?.saved.length ? (
          <div className="store-product-grid">
            {shop.saved.map((product) => (
              <ProductCard key={product.product_id} product={product} catalog />
            ))}
          </div>
        ) : (
          <div className="store-empty">
            <Heart size={18} aria-hidden="true" />
            <h3>No saved products yet</h3>
            <p>Use the heart on a product to save it here.</p>
          </div>
        )}
      </div>
    </PortalDialog>
  );
}
