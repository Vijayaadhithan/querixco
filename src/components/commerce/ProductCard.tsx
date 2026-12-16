import { useEffect, useId, useState } from "react";
import {
  AMAZON_THUMBNAIL,
  CATALOG_IMAGE_SIZES,
  catalogImageSources,
} from "@/features/commerce/storefront-startup";
import { useShop } from "./ShopContext";
import { Heart, Check, Info, ImageOff, MessageSquare, ShoppingCart } from "lucide-react";
import {
  attributeText,
  demoStockLabel,
  productPrice,
  variantLabel,
  type Product,
} from "@/features/commerce/model";
import { portalRequest } from "@/features/commerce/portal-client";

export type ProductComparisonChoice = { selected: boolean; disabled: boolean; toggle: () => void };

function isProductPhoto(url: string, sample: boolean) {
  return (
    /^https:\/\//.test(url) ||
    (sample && /^\/commerce\/(?:[a-z-]+\.svg|photos\/[a-z-]+\.webp)$/.test(url))
  );
}

function ProductPhoto({
  images,
  onStatus,
  title,
  catalog,
  details,
  priority,
}: {
  images: string[];
  onStatus?: (failed: boolean) => void;
  title: string;
  catalog: boolean;
  details: boolean;
  priority: boolean;
}) {
  const [index, setIndex] = useState(0);
  const image = images[index];
  const [useOriginal, setUseOriginal] = useState(false);
  if (!image) {
    return (
      <div className="commerce-image-fallback">
        <ImageOff size={24} aria-hidden="true" />
        <span>Image unavailable</span>
      </div>
    );
  }
  const thumbnail =
    (catalog || details) && !useOriginal ? image.match(AMAZON_THUMBNAIL)?.[1] : undefined;
  const sources = thumbnail ? catalogImageSources(thumbnail) : undefined;
  return (
    <img
      src={sources?.src ?? image}
      srcSet={sources?.srcSet}
      sizes={
        thumbnail ? (details ? "(max-width: 640px) 86vw, 420px" : CATALOG_IMAGE_SIZES) : undefined
      }
      alt={title}
      width={640}
      height={640}
      loading={priority || details ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      referrerPolicy="no-referrer"
      onLoad={() => onStatus?.(false)}
      onError={() => {
        if (thumbnail) {
          setUseOriginal(true);
          return;
        }
        if (index + 1 >= images.length) onStatus?.(true);
        setIndex(index + 1);
        setUseOriginal(false);
      }}
    />
  );
}

export function listingNotes(notes: string[]) {
  const seen = new Set<string>();
  return notes.flatMap((line) => {
    const text = line.trim();
    // Older chats sometimes quote an entire follow-up alongside its shorter concern.
    const unknown = text.match(/^For your concern ‘(.+?)’: .*no matching evidence was found\.$/i);
    const caution =
      Boolean(unknown) ||
      /cannot|not (?:verified|confirmed)|unverified|conflict|negat|clarif|caution|does not|do not|no matching|warns against|do[n’']t confirm/i.test(
        text,
      );
    const label =
      unknown && /fragranc|no smell/i.test(unknown[1])
        ? "The listing doesn’t confirm a fragrance-free formula."
        : text;
    const key = label.toLocaleLowerCase().replace(/\s+/g, " ");
    if (!key || seen.has(key)) return [];
    seen.add(key);
    return [{ label, caution }];
  });
}

export function ProductCard({
  product,
  sample = false,
  details = false,
  pinnedActions = false,
  loadPhotos = false,
  onPhotoStatus,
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
  pinnedActions?: boolean;
  loadPhotos?: boolean;
  onPhotoStatus?: (id: string, failed: boolean) => void;
  catalog?: boolean;
  priority?: boolean;
  hideCart?: boolean;
  optionNumber?: number;
  onDetails?: () => void;
  onAsk?: () => void;
  onSimilar?: () => void;
  sharedReasons?: string[];
  showFacts?: boolean;
  comparison?: ProductComparisonChoice;
  disabled?: boolean;
}) {
  const shop = useShop();
  const saved = shop?.savedIds
    ? shop.savedIds.has(product.product_id)
    : shop?.saved.some((p) => p.product_id === product.product_id);
  const [extraPhotos, setExtraPhotos] = useState<string[]>([]);
  const [photo, setPhoto] = useState<string>();
  const [selectedSku, setSelectedSku] = useState("");
  const variantGroup = useId();
  const inventory = product.demo_inventory;
  const variants = inventory?.variants ?? [];
  const variant =
    variants.find((item) => item.sku === selectedSku) ??
    variants.find((item) => item.quantity > 0) ??
    variants[0];
  const stock = details ? (variant ?? inventory) : inventory;
  const listingPhotos = (product.image_urls ?? []).filter((url) => isProductPhoto(url, sample));
  const photos = details ? [...new Set([...listingPhotos, ...extraPhotos])] : listingPhotos;
  const image = photo && photos.includes(photo) ? photo : photos[0];
  const productId = product.product_id;
  const needsPhotos = loadPhotos && details && !sample && listingPhotos.length < 2;
  useEffect(() => {
    if (!needsPhotos || !/^amazon:[A-Z0-9]{10}$/.test(productId)) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ product_id: productId });
    void portalRequest<Product>(`shop/product?${params}`, "GET", undefined, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted && result.product_id === productId) {
          setExtraPhotos((result.image_urls ?? []).filter((url) => isProductPhoto(url, false)));
        }
      })
      .catch(() => {
        // The product remains usable with the photos already present in the listing.
      });
    return () => controller.abort();
  }, [needsPhotos, productId]);
  const facts = [
    "color",
    "material",
    "fit",
    "pattern",
    "size",
    "shoe_size",
    "department",
    "scent",
    "style",
  ]
    .filter((field) => product.attributes[field]?.value != null)
    .slice(0, showFacts ? 2 : 0);
  const reasons = listingNotes(
    (product.why_recommended ?? []).filter((reason) => details || !sharedReasons.includes(reason)),
  );
  const compare = comparison && (
    <label className="product-compare-choice">
      <input
        type="checkbox"
        aria-label={`${pinnedActions ? "Mark to compare" : "Compare"} ${product.title}`}
        checked={comparison.selected}
        disabled={disabled || comparison.disabled}
        onChange={comparison.toggle}
      />
      {pinnedActions ? "Mark to compare" : "Compare"}
    </label>
  );
  const addToCart = shop?.add && !sample && !hideCart && (
    <button
      type="button"
      className="store-add-to-cart"
      aria-label={`Add ${product.title} to cart`}
      disabled={shop.busy || disabled || stock?.quantity === 0}
      onClick={() => shop.add?.(product, details ? variant?.sku : undefined)}
    >
      <ShoppingCart size={14} aria-hidden="true" /> Add to cart
    </button>
  );
  const actions = (
    <>
      {!pinnedActions && compare}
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
  const mainPhoto = (
    <div className={`commerce-product-image${image?.endsWith(".webp") ? " has-photo" : ""}`}>
      <ProductPhoto
        key={image}
        images={image ? [image, ...photos.filter((url) => url !== image).slice(0, 2)] : []}
        onStatus={(failed) => onPhotoStatus?.(productId, failed)}
        title={product.title}
        catalog={catalog}
        details={details}
        priority={priority}
      />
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
  );
  return (
    <article
      className={`commerce-product${catalog ? " store-card" : ""}${comparison?.selected ? " is-selected" : ""}`}
    >
      {pinnedActions && (addToCart || compare) && (
        <div className="store-detail-actions">
          {addToCart}
          {compare}
        </div>
      )}
      {details ? (
        <div className="commerce-product-media">
          {mainPhoto}
          {photos.length > 1 && (
            <div className="store-product-photos" role="group" aria-label="Product photos">
              {photos.map((url, index) => (
                <button
                  type="button"
                  key={url}
                  aria-label={`Photo ${index + 1} of ${photos.length}`}
                  aria-pressed={url === image}
                  onClick={() => setPhoto(url)}
                >
                  <img
                    src={url}
                    alt=""
                    width={48}
                    height={48}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        mainPhoto
      )}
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
            <strong className="product-match-label">Listing details</strong>
          )}
          {reasons.slice(0, details ? undefined : 2).map(({ label, caution }) => (
            <p key={label}>
              {caution ? (
                <Info size={13} aria-label="Unverified or conflicting detail" />
              ) : (
                <Check size={13} aria-hidden="true" />
              )}
              <span>{label}</span>
            </p>
          ))}
        </div>
        {product.rating?.average != null && !product.rating.count && (
          <p className="product-rating">
            {Number(product.rating.average).toFixed(1)} / 5 · Rating count unavailable
          </p>
        )}
        {product.rating?.average != null &&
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
        {!pinnedActions && addToCart}
      </div>
    </article>
  );
}
