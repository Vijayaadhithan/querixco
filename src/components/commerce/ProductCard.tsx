import { useId, useState } from "react";
import {
  AMAZON_THUMBNAIL,
  CATALOG_IMAGE_SIZES,
  catalogImageSources,
} from "@/features/commerce/storefront-startup";
import { useShop } from "./ShopContext";
import { Heart, Check, ImageOff, MessageSquare, ShoppingCart } from "lucide-react";
import {
  attributeText,
  demoStockLabel,
  productPrice,
  variantLabel,
  type Product,
} from "@/features/commerce/model";

export function ProductCard({
  product,
  sample = false,
  details = false,
  catalog = false,
  priority = false,
  hideCart = false,
  optionNumber,
  onDetails,
  onAsk,
  onSimilar,
  sharedReasons = [],
  showFacts = false,
  comparison,
  disabled,
}: {
  product: Product;
  sample?: boolean;
  details?: boolean;
  catalog?: boolean;
  priority?: boolean;
  hideCart?: boolean;
  optionNumber?: number;
  onDetails?: () => void;
  onAsk?: () => void;
  onSimilar?: () => void;
  sharedReasons?: string[];
  showFacts?: boolean;
  comparison?: { selected: boolean; disabled: boolean; toggle: () => void };
  disabled?: boolean;
}) {
  const shop = useShop();
  const saved = shop?.savedIds
    ? shop.savedIds.has(product.product_id)
    : shop?.saved.some((p) => p.product_id === product.product_id);
  const [failed, setFailed] = useState(false);
  const [useOriginal, setUseOriginal] = useState(false);
  const [selectedSku, setSelectedSku] = useState("");
  const variantGroup = useId();
  const inventory = product.demo_inventory;
  const variants = inventory?.variants ?? [];
  const variant =
    variants.find((item) => item.sku === selectedSku) ??
    variants.find((item) => item.quantity > 0) ??
    variants[0];
  const stock = details ? (variant ?? inventory) : inventory;
  const candidate = product.image_urls?.[0];
  const image =
    candidate &&
    (/^https:\/\//.test(candidate) ||
      (sample && /^\/commerce\/(?:[a-z-]+\.svg|photos\/[a-z-]+\.webp)$/.test(candidate)))
      ? candidate
      : undefined;
  const thumbnail =
    (catalog || details) && !useOriginal ? image?.match(AMAZON_THUMBNAIL)?.[1] : undefined;
  const imageSources = thumbnail ? catalogImageSources(thumbnail) : undefined;
  const facts = ["size", "shoe_size", "department", "material", "color", "scent", "style"]
    .filter((field) => product.attributes[field]?.value != null)
    .slice(0, showFacts ? 2 : 0);
  const reasons = (product.why_recommended ?? []).filter(
    (reason) => details || !sharedReasons.includes(reason),
  );
  const actions = (
    <>
      {comparison && (
        <label className="product-compare-choice">
          <input
            type="checkbox"
            aria-label={`Compare ${product.title}`}
            checked={comparison.selected}
            disabled={disabled || comparison.disabled}
            onChange={comparison.toggle}
          />
          Compare
        </label>
      )}
      {onAsk && (
        <button
          type="button"
          className="store-product-question"
          aria-label={catalog ? `Ask about ${product.title}` : undefined}
          disabled={disabled}
          onClick={onAsk}
        >
          <MessageSquare size={catalog ? 13 : 14} aria-hidden="true" />{" "}
          {catalog ? "Ask" : "Ask about this"}
        </button>
      )}
      {((!catalog && onDetails) || onSimilar) && (
        <button
          className="commerce-card-action"
          onClick={onSimilar ?? onDetails}
          disabled={disabled}
          aria-label={
            onSimilar ? `Find products similar to ${product.title}` : `View ${product.title}`
          }
        >
          {onSimilar ? "Find similar" : sample ? "View details" : "View listing details"}{" "}
        </button>
      )}
    </>
  );
  return (
    <article
      className={`commerce-product${catalog ? " store-card" : ""}${comparison?.selected ? " is-selected" : ""}`}
    >
      <div className={`commerce-product-image${image?.endsWith(".webp") ? " has-photo" : ""}`}>
        {image && !failed ? (
          <img
            src={imageSources?.src ?? image}
            srcSet={imageSources?.srcSet}
            sizes={
              thumbnail
                ? details
                  ? "(max-width: 640px) 86vw, 420px"
                  : CATALOG_IMAGE_SIZES
                : undefined
            }
            alt={product.title}
            width={640}
            height={640}
            loading={priority || details ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : undefined}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => (thumbnail ? setUseOriginal(true) : setFailed(true))}
          />
        ) : (
          <div className="commerce-image-fallback">
            <ImageOff size={24} />
            <span>Image unavailable</span>
          </div>
        )}
        {catalog && onDetails && (
          <button
            type="button"
            className="store-card-image-action"
            tabIndex={-1}
            aria-hidden="true"
            disabled={disabled}
            onClick={onDetails}
          />
        )}
        {shop && (
          <button
            className="store-save"
            aria-label={`${saved ? "Remove" : "Save"} ${product.title}${saved ? " from " : " to "}${shop.savedIds ? "wishlist" : "shortlist"}`}
            aria-pressed={saved}
            disabled={shop.busy}
            onClick={() => shop.toggleSaved(product)}
          >
            <Heart
              size={catalog ? 14 : 18}
              fill={saved ? "currentColor" : "none"}
              aria-hidden="true"
            />
          </button>
        )}
        {catalog && optionNumber !== undefined ? (
          <span className="store-option-number" aria-label={`Option ${optionNumber}`}>
            #{optionNumber}
          </span>
        ) : (
          !catalog && (
            <span className="commerce-product-number">Option {product.display_position ?? 1}</span>
          )
        )}
        {sample && <span className="commerce-image-label">Sample product</span>}
      </div>
      <div className="commerce-product-body">
        {product.brand?.value?.trim() && <p className="commerce-brand">{product.brand.value}</p>}
        <h3 title={showFacts || catalog ? product.title : undefined}>
          {catalog && onDetails ? (
            <button
              className="store-product-title"
              disabled={disabled}
              onClick={onDetails}
              aria-label={`View ${product.title}`}
            >
              {product.title}
            </button>
          ) : (
            product.title
          )}
        </h3>
        <div className="commerce-price">
          {productPrice(product)}
          {!catalog && <span>{sample ? "Sample price · USD" : "Historical price"}</span>}
        </div>
        {stock && (
          <div className="product-inventory">
            {details && variants.length > 1 && (
              <fieldset className="product-variants">
                <legend>Variant</legend>
                {variants.map((item) => (
                  <label key={item.sku}>
                    <input
                      type="radio"
                      name={variantGroup}
                      checked={item.sku === variant.sku}
                      onChange={() => setSelectedSku(item.sku)}
                    />
                    <span>
                      {variantLabel(item.options)}
                      {item.quantity === 0 ? " · Sold out" : ""}
                    </span>
                  </label>
                ))}
              </fieldset>
            )}
            <span
              className="product-stock"
              data-status={stock.status}
              aria-live={details ? "polite" : undefined}
            >
              {demoStockLabel(stock)}
              {details && stock.quantity > 0 && ` · ${stock.quantity} available`}
            </span>
            {details && <small>Simulated inventory</small>}
          </div>
        )}
        {!details && facts.length > 0 && (
          <dl className="product-facts">
            {facts.map((field) => (
              <div key={field}>
                <dt>{field.replaceAll("_", " ")}</dt>
                <dd>{attributeText(product.attributes[field]?.value)}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="commerce-reasons">
          {showFacts && reasons.length > 0 && (
            <strong className="product-match-label">Why it matches</strong>
          )}
          {reasons.slice(0, details ? undefined : 2).map((reason) => (
            <p key={reason}>
              <Check size={13} aria-hidden="true" />
              <span>{reason}</span>
            </p>
          ))}
        </div>
        {details &&
          product.rating?.average != null &&
          product.rating.count != null &&
          product.rating.count > 0 && (
            <p className="product-rating">
              {Number(product.rating.average).toFixed(1)} / 5 ·{" "}
              {product.rating.count.toLocaleString("en-US")} historical ratings
            </p>
          )}
        {details && product.description && (
          <p className="product-description">{product.description}</p>
        )}
        {details && (
          <dl className="commerce-attributes">
            {Object.entries(product.attributes)
              .filter(
                ([name, claim]) =>
                  claim !== null &&
                  !(
                    inventory &&
                    (name in (variant?.options ?? {}) ||
                      name === "size_options" ||
                      name === "color_options")
                  ),
              )
              .map(([name, claim]) => (
                <div key={name}>
                  <dt>{name.replaceAll("_", " ")}</dt>
                  <dd>{attributeText(claim!.value)}</dd>
                </div>
              ))}
            {Object.entries(variant?.options ?? {}).map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
            {!inventory && (
              <div>
                <dt>Availability</dt>
                <dd>Not verified</dd>
              </div>
            )}
          </dl>
        )}
        {catalog ? <div className="store-card-actions">{actions}</div> : actions}
        {shop?.add && !sample && !hideCart && (
          <button
            type="button"
            className="store-add-to-cart"
            aria-label={`Add ${product.title} to cart`}
            disabled={shop.busy || disabled || stock?.quantity === 0}
            onClick={() => shop.add?.(product, details ? selectedSku || undefined : undefined)}
          >
            <ShoppingCart size={14} aria-hidden="true" /> Add to cart
          </button>
        )}
      </div>
    </article>
  );
}
