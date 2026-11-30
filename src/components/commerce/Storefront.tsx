import { useEffect, useRef, useState, type ReactNode } from "react";
import { Heart, Search, Sparkles, X, ShoppingBag } from "lucide-react";
import { Brand } from "@/components/marketing/Brand";
import { STOREFRONTS, type StorefrontID, commerceURL } from "@/features/commerce/storefronts";
import { COLLECTIONS } from "@/features/commerce/collections";
import type { Product } from "@/features/commerce/model";
import { ProductCard } from "./ProductCard";
import { Comparison } from "./ProductComparison";
import { PortalDialog } from "./PortalDialog";
import { useShop } from "./ShopContext";

export function StoreHeader({
  storefront,
  allowed,
  account,
  disabled = false,
  onSearch,
  onAssistant,
  onSaved,
}: {
  storefront?: StorefrontID;
  allowed: StorefrontID[];
  account: ReactNode;
  disabled?: boolean;
  onSearch?: (text: string) => void;
  onAssistant?: () => void;
  onSaved?: () => void;
}) {
  const [query, setQuery] = useState("");
  const shop = useShop();
  return (
    <header className="store-header">
      <div className="store-announcement">A little inspiration. A more personal way to shop.</div>
      <div className="store-header-main">
        <a href="/demo/commerce" className="store-brand" aria-label="Querix shop home">
          <Brand />
          <span>THE SHOP</span>
        </a>
        {onSearch ? (
          <form
            className="store-search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              if (query.trim() && !disabled) {
                onSearch(query.trim());
                setQuery("");
              }
            }}
          >
            <Search size={20} aria-hidden="true" />
            <input
              aria-label="Search the store"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              maxLength={1000}
              placeholder="Search products, or tell us what you have in mind"
            />
            <button disabled={disabled || !query.trim()} type="submit">
              Search
            </button>
          </form>
        ) : (
          <p className="store-header-note">Discover something that feels like you.</p>
        )}
        <div className="store-header-actions">
          {onSaved && (
            <button
              onClick={onSaved}
              aria-label={`Open shortlist, ${shop?.saved.length ?? 0} items`}
            >
              <Heart size={20} />
              <span>Shortlist{shop?.saved.length ? ` (${shop.saved.length})` : ""}</span>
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
            <summary>Account</summary>
            <div>{account}</div>
          </details>
        </div>
      </div>
      <div className="store-navigation">
        <nav aria-label="Shop departments">
          <a href="/demo/commerce" aria-current={!storefront ? "page" : undefined}>
            Discover
          </a>
          {allowed.map((id) => (
            <a key={id} href={`/${id}`} aria-current={storefront === id ? "page" : undefined}>
              {STOREFRONTS[id].label}
            </a>
          ))}
        </nav>
        {onAssistant && (
          <button className="store-assistant-toggle" onClick={onAssistant}>
            <Sparkles size={16} /> Shopping assistant
          </button>
        )}
      </div>
    </header>
  );
}

export function CatalogBrowse({
  storefront,
  onSearch,
  onAssistant,
  disabled,
}: {
  storefront: StorefrontID;
  onSearch: (text: string) => void;
  onAssistant: () => void;
  disabled: boolean;
}) {
  const collection = COLLECTIONS[storefront];
  const [selected, setSelected] = useState(0);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [detail, setDetail] = useState<Product | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      setProducts([]);
      setChosen([]);
      setComparing(false);
      setDetail(null);
      try {
        const response = await fetch(commerceURL(`browse?collection=${selected}`, storefront), {
          credentials: "same-origin",
          signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "We couldn’t load this collection.");
        if (!Array.isArray(data.products)) throw new Error("We couldn’t load this collection.");
        if (!controller.signal.aborted) setProducts(data.products);
      } catch (e) {
        if (!controller.signal.aborted)
          setError(e instanceof Error ? e.message : "We couldn’t load this collection.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [storefront, selected, attempt]);
  function close() {
    setDetail(null);
    setComparing(false);
    opener.current?.focus();
  }
  return (
    <div className="store-browse">
      <section className={`store-hero store-hero-${storefront}`}>
        <div>
          <span className="store-eyebrow">
            THE {storefront === "fashion" ? "ACCESSORIES" : storefront.toUpperCase()} EDIT
          </span>
          <h1>{collection.title}</h1>
          <p>{collection.description}</p>
          <button onClick={onAssistant} disabled={disabled}>
            <Sparkles size={16} /> Help me find my match
          </button>
        </div>
        {collection.image ? (
          <img src={collection.image} alt="" className="store-hero-image" />
        ) : products[0]?.image_urls?.[0]?.startsWith("https://") ? (
          <img
            key={products[0].product_id}
            src={products[0].image_urls[0]}
            referrerPolicy="no-referrer"
            alt=""
            className="store-hero-image"
            onError={(e) => {
              e.currentTarget.style.visibility = "hidden";
            }}
          />
        ) : (
          <ShoppingBag className="store-hero-symbol" aria-hidden="true" />
        )}
      </section>
      <div className="store-collection-heading">
        <div>
          <span className="store-eyebrow">EXPLORE THE COLLECTION</span>
          <h2>A place to start</h2>
        </div>
        <p>Browse first. Make it personal as you go.</p>
      </div>
      <div className="store-collection-tabs" role="group" aria-label="Collections">
        {collection.items.map((item, index) => (
          <button
            key={item.label}
            aria-pressed={selected === index}
            onClick={() => setSelected(index)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div aria-live="polite" className="store-catalog-status">
        {loading
          ? "Loading the collection…"
          : error
            ? ""
            : `${products.length} options to explore · Historical prices`}
      </div>
      {error ? (
        <div className="store-empty" role="alert">
          <h3>The collection couldn’t load</h3>
          <p>{error}</p>
          <button onClick={() => setAttempt((x) => x + 1)}>Try again</button>
        </div>
      ) : loading ? (
        <div className="store-product-grid" aria-label="Loading products" aria-busy="true">
          {Array.from({ length: 8 }, (_, i) => (
            <div className="store-skeleton" key={i}>
              <div />
              <span />
              <span />
            </div>
          ))}
        </div>
      ) : products.length ? (
        <div className="store-product-grid">
          {products.map((product) => (
            <ProductCard
              key={product.product_id}
              product={product}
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
          <h3>No products in this collection right now</h3>
          <p>Try another collection or describe what you’re looking for above.</p>
        </div>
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
                <X size={20} />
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
            <X size={20} />
          </button>
        </div>
        <p className="store-shortlist-note">
          Your finds for this visit. Historical prices; availability is not verified.
        </p>
        {shop?.saved.length ? (
          <div className="store-product-grid">
            {shop.saved.map((product) => (
              <ProductCard key={product.product_id} product={product} />
            ))}
          </div>
        ) : (
          <div className="store-empty">
            <Heart size={28} />
            <h3>Keep your favorites close</h3>
            <p>Tap the heart on any product to save it here while you shop.</p>
          </div>
        )}
      </div>
    </PortalDialog>
  );
}
