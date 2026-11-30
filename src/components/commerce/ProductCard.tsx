import { useState } from "react";
import { Check, ImageOff } from "lucide-react";
import { attributeText, productPrice, type Product } from "@/features/commerce/model";
export function ProductCard({
  product,
  sample = false,
  details = false,
  onDetails,
  onSimilar,
  sharedReasons = [],
  showFacts = false,
  comparison,
  disabled,
}: {
  product: Product;
  sample?: boolean;
  details?: boolean;
  onDetails?: () => void;
  onSimilar?: () => void;
  sharedReasons?: string[];
  showFacts?: boolean;
  comparison?: { selected: boolean; disabled: boolean; toggle: () => void };
  disabled?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const candidate = product.image_urls?.[0];
  const image =
    candidate &&
    (/^https:\/\//.test(candidate) ||
      (sample && /^\/commerce\/(?:[a-z-]+\.svg|photos\/[a-z-]+\.webp)$/.test(candidate)))
      ? candidate
      : undefined;
  const facts = ["size", "shoe_size", "department", "material", "color", "scent", "style"]
    .filter((field) => product.attributes[field]?.value != null)
    .slice(0, showFacts ? 2 : 0);
  const reasons = (product.why_recommended ?? []).filter(
    (reason) => details || !sharedReasons.includes(reason),
  );
  return (
    <article className={`commerce-product${comparison?.selected ? " is-selected" : ""}`}>
      <div className={`commerce-product-image${image?.endsWith(".webp") ? " has-photo" : ""}`}>
        {image && !failed ? (
          <img
            src={image}
            alt={product.title}
            width={640}
            height={640}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
          />
        ) : (
          <div className="commerce-image-fallback">
            <ImageOff size={24} />
            <span>Image unavailable</span>
          </div>
        )}
        <span className="commerce-product-number">Option {product.display_position ?? 1}</span>
        {sample && <span className="commerce-image-label">Sample product</span>}
      </div>
      <div className="commerce-product-body">
        {product.brand?.value?.trim() && <p className="commerce-brand">{product.brand.value}</p>}
        <h3 title={showFacts ? product.title : undefined}>{product.title}</h3>
        <div className="commerce-price">
          {productPrice(product)}
          <span>{sample ? "Sample price · USD" : "Historical price"}</span>
        </div>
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
        {details && (
          <dl className="commerce-attributes">
            {Object.entries(product.attributes)
              .filter(([, claim]) => claim !== null)
              .map(([name, claim]) => (
                <div key={name}>
                  <dt>{name.replaceAll("_", " ")}</dt>
                  <dd>{attributeText(claim!.value)}</dd>
                </div>
              ))}
            <div>
              <dt>Availability</dt>
              <dd>Not verified</dd>
            </div>
          </dl>
        )}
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
        {(onDetails || onSimilar) && (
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
      </div>
    </article>
  );
}
