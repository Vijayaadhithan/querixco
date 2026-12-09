import { useId, useState } from "react";
import { LoaderCircle, Minus, Plus, ShoppingCart, Trash2, X } from "lucide-react";
import {
  productPrice,
  variantLabel,
  type DemoVariant,
  type Product,
} from "@/features/commerce/model";
import type { CartLine, useShopBasket } from "@/features/commerce/shop-basket";
import { STOREFRONTS } from "@/features/commerce/storefronts";
import { PortalDialog } from "./PortalDialog";
import { ProductCard } from "./ProductCard";

function usd(amount: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    Number(amount),
  );
}

export function BasketDialog({
  panel,
  basket,
  onClose,
  onCart,
  onMove,
  onEmpty,
}: {
  panel: "wishlist" | "cart";
  basket: ReturnType<typeof useShopBasket>;
  onClose: () => void;
  onCart: () => void;
  onMove: (product: Product) => void;
  onEmpty: () => void;
}) {
  const [detail, setDetail] = useState<Product | null>(null);
  const labelId = useId();
  const lines = basket.data.cart;
  const saved = basket.data.wishlist;
  const review = lines.some((line) => line.line_total === null);
  const title = panel === "wishlist" ? "Wishlist" : "Cart";

  function changeQuantity(line: CartLine, quantity: number) {
    void basket.change(
      { action: "quantity", product_id: line.product_id, sku: line.sku, quantity },
      "Quantity updated.",
    );
  }

  return (
    <PortalDialog busy={basket.busy} onClose={onClose} labelId={labelId}>
      <div className="store-modal store-basket">
        <div className="store-modal-header">
          <h2 id={labelId}>{detail?.title ?? title}</h2>
          <button type="button" aria-label={`Close ${title.toLowerCase()}`} onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {basket.error && (
          <div className="store-basket-alert" role="alert">
            {basket.error}{" "}
            <button type="button" onClick={() => void basket.load()}>
              Refresh
            </button>
          </div>
        )}
        {basket.notice && (
          <p className="store-basket-status" role="status">
            {basket.notice}
          </p>
        )}
        {!basket.ready && !basket.error ? (
          <p role="status">
            <LoaderCircle size={15} className="commerce-spin" /> Loading {title.toLowerCase()}…
          </p>
        ) : detail ? (
          <>
            <button className="store-basket-back" type="button" onClick={() => setDetail(null)}>
              Back to wishlist
            </button>
            <ProductCard product={detail} details hideCart />
            <button
              className="store-primary"
              type="button"
              disabled={basket.busy}
              onClick={() => onMove(detail)}
            >
              <ShoppingCart size={15} aria-hidden="true" /> Move to cart
            </button>
          </>
        ) : panel === "wishlist" ? (
          <>
            {saved.length ? (
              <ul className="store-basket-items">
                {saved.map((item) => (
                  <li className="store-basket-row" key={item.product_id}>
                    <div className="store-basket-listing">
                      {item.product ? (
                        <button
                          type="button"
                          className="store-basket-title"
                          onClick={() => setDetail(item.product)}
                        >
                          {item.product.title}
                        </button>
                      ) : (
                        <strong>{item.title}</strong>
                      )}
                      <p>
                        {STOREFRONTS[item.storefront].label} ·{" "}
                        {item.product ? productPrice(item.product) : "Listing unavailable"}
                      </p>
                    </div>
                    <div className="store-basket-actions">
                      <button
                        type="button"
                        className="store-primary"
                        disabled={
                          basket.busy ||
                          !item.product ||
                          item.product.demo_inventory?.quantity === 0
                        }
                        onClick={() => item.product && onMove(item.product)}
                        aria-label={`Move ${item.product?.title ?? item.title} to cart`}
                      >
                        Move to cart
                      </button>
                      <button
                        type="button"
                        className="store-basket-remove"
                        disabled={basket.busy}
                        aria-label={`Remove ${item.product?.title ?? item.title} from wishlist`}
                        onClick={() =>
                          void basket.change(
                            { action: "unsave", product_id: item.product_id },
                            "Removed from wishlist.",
                          )
                        }
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              basket.ready && (
                <p className="store-basket-empty">Tap a heart to save a product for later.</p>
              )
            )}
            {basket.data.cart_count > 0 && (
              <button type="button" className="store-primary" onClick={onCart}>
                View cart
              </button>
            )}
          </>
        ) : (
          <>
            {lines.length ? (
              <ul className="store-basket-items">
                {lines.map((line, index) => {
                  const name = line.product?.title ?? line.title;
                  const maximum = Math.min(50, line.available_quantity);
                  return (
                    <li className="store-basket-row" key={`${line.product_id}:${line.sku}`}>
                      <div className="store-basket-listing">
                        <strong>
                          <span className="store-basket-position">#{index + 1}</span>
                          {name}
                        </strong>
                        <p>
                          {variantLabel(line.options)}
                          {line.unit_price && ` · ${usd(line.unit_price)} each`}
                        </p>
                        {line.line_total === null && (
                          <p className="store-basket-warning">
                            {maximum && line.unit_price
                              ? `Only ${maximum} available for this variant`
                              : "Unavailable"}
                          </p>
                        )}
                      </div>
                      <div className="store-basket-actions">
                        <div
                          className="store-basket-quantity"
                          role="group"
                          aria-label={`Quantity for ${name}`}
                        >
                          <button
                            type="button"
                            disabled={
                              basket.busy || line.quantity <= 1 || !maximum || !line.unit_price
                            }
                            aria-label={`Decrease quantity of ${name}`}
                            onClick={() =>
                              changeQuantity(line, Math.min(line.quantity - 1, maximum))
                            }
                          >
                            <Minus size={15} aria-hidden="true" />
                          </button>
                          <output aria-label={`Quantity of ${name}`}>{line.quantity}</output>
                          <button
                            type="button"
                            disabled={basket.busy || line.quantity >= maximum || !line.unit_price}
                            aria-label={`Increase quantity of ${name}`}
                            onClick={() => changeQuantity(line, line.quantity + 1)}
                          >
                            <Plus size={15} aria-hidden="true" />
                          </button>
                        </div>
                        {line.line_total && <strong>{usd(line.line_total)}</strong>}
                        <button
                          type="button"
                          className="store-basket-remove store-basket-remove-label"
                          disabled={basket.busy}
                          aria-label={`Remove ${name} from cart`}
                          onClick={() =>
                            void basket.change(
                              { action: "remove", product_id: line.product_id, sku: line.sku },
                              "Removed from cart.",
                            )
                          }
                        >
                          Remove
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              basket.ready && <p className="store-basket-empty">Your cart is empty.</p>
            )}
            {basket.ready && (
              <div className="store-basket-subtotal">
                <strong>{review ? "Subtotal for available items" : "Subtotal"}</strong>
                <strong>{usd(basket.data.subtotal)}</strong>
                <small>Historical USD prices · Demo inventory</small>
              </div>
            )}
            {lines.length > 0 && (
              <button
                type="button"
                className="store-basket-clear"
                disabled={basket.busy}
                onClick={onEmpty}
              >
                Empty cart
              </button>
            )}
          </>
        )}
      </div>
    </PortalDialog>
  );
}

export function EmptyCartDialog({
  busy,
  error,
  onClose,
  onConfirm,
}: {
  busy: boolean;
  error: string;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const labelId = useId();
  return (
    <PortalDialog busy={busy} onClose={onClose} labelId={labelId}>
      <div className="store-modal">
        <h2 id={labelId}>Empty your cart?</h2>
        <p>This removes every item from your cart. Your wishlist stays saved.</p>
        {error && (
          <p className="store-basket-alert" role="alert">
            {error}
          </p>
        )}
        <div className="store-basket-confirm-actions">
          <button type="button" className="store-basket-cancel" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="portal-primary portal-danger"
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? "Emptying…" : "Empty cart"}
          </button>
        </div>
      </div>
    </PortalDialog>
  );
}

export function VariantDialog({
  product,
  move,
  busy,
  error,
  onClose,
  onAdd,
}: {
  product: Product;
  move: boolean;
  busy: boolean;
  error: string;
  onClose: () => void;
  onAdd: (sku: string) => void;
}) {
  const id = useId();
  const [sku, setSku] = useState("");
  const variants: DemoVariant[] = product.demo_inventory?.variants ?? [];
  return (
    <PortalDialog busy={busy} onClose={onClose} labelId={id}>
      <div className="store-modal store-basket">
        <div className="store-modal-header">
          <h2 id={id}>Choose a variant</h2>
          <button
            type="button"
            aria-label="Close variant selection"
            onClick={onClose}
            disabled={busy}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <p>{product.title}</p>
        <label className="store-basket-select">
          Variant
          <select value={sku} onChange={(event) => setSku(event.target.value)} disabled={busy}>
            <option value="">Select an option</option>
            {variants.map((variant) => (
              <option key={variant.sku} value={variant.sku} disabled={!variant.quantity}>
                {variantLabel(variant.options)}
                {!variant.quantity ? " · Sold out" : ""}
              </option>
            ))}
          </select>
        </label>
        {error && (
          <p className="store-basket-alert" role="alert">
            {error}
          </p>
        )}
        <button
          type="button"
          className="store-primary"
          disabled={!sku || busy}
          onClick={() => onAdd(sku)}
        >
          {move ? "Move to cart" : "Add to cart"}
        </button>
      </div>
    </PortalDialog>
  );
}

export function ChatVariantDialog({
  variants,
  busy,
  error,
  onClose,
  onApply,
}: {
  variants: import("@/features/commerce/shop-basket").VariantRequirement[];
  busy: boolean;
  error: string;
  onClose: () => void;
  onApply: (choices: Record<string, string>) => void;
}) {
  const id = useId();
  const [values, setValues] = useState<Record<string, string>>({});
  return (
    <PortalDialog busy={busy} onClose={onClose} labelId={id}>
      <div className="store-modal store-basket">
        <div className="store-modal-header">
          <h2 id={id}>Choose cart variants</h2>
          <button
            type="button"
            aria-label="Close variant selection"
            onClick={onClose}
            disabled={busy}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {variants.map(({ product, units }) => (
          <label className="store-basket-select" key={product.product_id}>
            {product.title}
            <select
              value={values[product.product_id] ?? ""}
              disabled={busy}
              onChange={(event) =>
                setValues((current) => ({
                  ...current,
                  [product.product_id]: event.target.value,
                }))
              }
            >
              <option value="">Choose a variant</option>
              {product.demo_inventory?.variants.map((variant) => (
                <option key={variant.sku} value={variant.sku} disabled={variant.quantity < units}>
                  {variantLabel(variant.options)}
                  {variant.quantity < units &&
                    (variant.quantity ? " · Not enough stock" : " · Sold out")}
                </option>
              ))}
            </select>
          </label>
        ))}
        {error && (
          <p className="store-basket-alert" role="alert">
            {error}
          </p>
        )}
        <button
          type="button"
          className="store-primary"
          disabled={busy || !variants.every(({ product }) => values[product.product_id])}
          onClick={() => onApply(values)}
        >
          Add selected items
        </button>
      </div>
    </PortalDialog>
  );
}
