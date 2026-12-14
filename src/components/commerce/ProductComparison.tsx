import { ProductCard } from "./ProductCard";
import { useState, type CSSProperties, type ReactNode } from "react";
import { comparisonChoice, comparisonLimit } from "@/features/commerce/comparison-selection";
import {
  attributeText,
  demoStockLabel,
  productPrice,
  type Product,
  orderProducts,
  type ProductSort,
  type Group,
} from "@/features/commerce/model";

export function Comparison({
  products,
  sample,
  onDetails,
  navigation,
}: {
  products: Product[];
  sample: boolean;
  onDetails?: (product: Product) => void;
  navigation?: (product: Product, index: number) => ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const hasInventory = products.some((product) => product.demo_inventory);
  const fields = [...new Set(products.flatMap((p) => Object.keys(p.attributes)))];
  const values = (field: string) =>
    products.map((p) => attributeText(p.attributes[field]?.value).trim() || "Not specified");
  const sizeFields = fields.filter(
    (f) => /(?:^|_)size(?:_|$)/i.test(f) && values(f).some((v) => v !== "Not specified"),
  );
  // Department labels commonly vary in capitalization and possessive punctuation.
  // Keep punctuation in sizes, model numbers, and measurements meaningful.
  const comparable = (field: string, value: string) =>
    field === "department"
      ? value.toLowerCase().replace(/[’']/g, "").trim()
      : value.toLowerCase().trim();
  const differences = fields.filter(
    (f) => !sizeFields.includes(f) && new Set(values(f).map((v) => comparable(f, v))).size > 1,
  );
  const other = fields.filter((f) => !sizeFields.includes(f) && !differences.includes(f));
  const visible = [...sizeFields, ...differences, ...(expanded ? other : [])];
  let priceSummary = "";
  if (products.length === 2) {
    const [a, b] = products;
    const amounts = products.map((p) => (p.price.amount?.trim() ? Number(p.price.amount) : NaN));
    if (
      amounts.every(Number.isFinite) &&
      a.price.currency === b.price.currency &&
      productPrice(a) !== "Price not specified"
    ) {
      const gap = Math.abs(amounts[0] - amounts[1]);
      const cheaper =
        amounts[0] < amounts[1] ? (a.display_position ?? 1) : (b.display_position ?? 2);
      const delta = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: a.price.currency,
      }).format(gap);
      priceSummary = gap
        ? `Option ${cheaper} costs ${delta} less`
        : "Both options have the same listed price";
    }
  }
  return (
    <div className="commerce-comparison" tabIndex={0} role="region" aria-label="Product comparison">
      <table style={{ "--comparison-columns": products.length + 1 } as CSSProperties}>
        <caption>{priceSummary || "Compare listing details"}</caption>
        <thead>
          <tr>
            <th>Attribute</th>
            {products.map((product, index) => (
              <th key={index} scope="col">
                <small>Option {product.display_position ?? index + 1}</small>
                <span title={product.title}>{product.title}</span>
                {navigation?.(product, index)}
                {onDetails && (
                  <button
                    type="button"
                    className="comparison-listing-link"
                    aria-label={`View ${product.title}`}
                    onClick={() => onDetails(product)}
                  >
                    Listing details
                  </button>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>{sample ? "Sample" : "Historical"} price</th>
            {products.map((product) => (
              <td key={product.product_id}>{productPrice(product)}</td>
            ))}
          </tr>
          {products.some((p) => p.rating?.average != null) && (
            <tr>
              <th>Customer rating</th>
              {products.map((p) => (
                <td key={p.product_id}>
                  {p.rating?.average == null ? (
                    "Not specified"
                  ) : (
                    <>
                      {p.rating.average.toFixed(1)} / 5
                      {p.rating.count
                        ? " · " + p.rating.count.toLocaleString("en-US") + " ratings"
                        : ""}
                    </>
                  )}
                </td>
              ))}
            </tr>
          )}
          {visible.map((field) => (
            <tr key={field}>
              <th>{field.replaceAll("_", " ")}</th>
              {products.map((product) => (
                <td key={product.product_id}>
                  {attributeText(product.attributes[field]?.value).trim() || "Not specified"}
                </td>
              ))}
            </tr>
          ))}
          {(expanded || hasInventory) && (
            <tr>
              <th>{hasInventory ? "Demo inventory" : "Current stock"}</th>
              {products.map((product) => (
                <td key={product.product_id}>
                  {product.demo_inventory ? demoStockLabel(product.demo_inventory) : "Not verified"}
                </td>
              ))}
            </tr>
          )}
        </tbody>
      </table>
      <button
        type="button"
        className="comparison-disclosure"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? "Hide additional details" : "Show shared and unreported details"}
      </button>
    </div>
  );
}

export function ComparisonTray({
  products,
  chosen,
  disabled,
  onClear,
  onCompare,
}: {
  products: Product[];
  chosen: string[];
  disabled: boolean;
  onClear: () => void;
  onCompare: (selected: Product[], pool: Product[]) => void;
}) {
  if (chosen.length === 0) return null;
  return (
    <div className="product-compare-tray">
      <div aria-live="polite">
        <strong>
          {chosen.length} of {comparisonLimit} selected
        </strong>
        {chosen.map((id) => (
          <span key={id}>{products.find((p) => p.product_id === id)?.title}</span>
        ))}
      </div>
      <button
        type="button"
        className="product-clear-comparison"
        onClick={onClear}
        disabled={disabled}
      >
        Clear selection
      </button>
      <button
        type="button"
        disabled={chosen.length < 2 || disabled}
        onClick={() =>
          onCompare(
            products.filter((p) => chosen.includes(p.product_id)),
            products,
          )
        }
      >
        Compare selected products
      </button>
    </div>
  );
}

export function ProductOptions({
  group,
  maximum,
  sample,
  storefrontResults = false,
  prioritize = true,
  hideCart = false,
  sort = "relevance",
  disabled,
  chosen,
  updateChoice,
  onPhotoStatus,
  onDetails,
  onAsk,
  onCompare,
}: {
  group: Group;
  maximum?: string | number | null;
  sample: boolean;
  storefrontResults?: boolean;
  prioritize?: boolean;
  hideCart?: boolean;
  sort?: ProductSort;
  disabled: boolean;
  chosen: string[];
  onPhotoStatus?: (id: string, failed: boolean) => void;
  updateChoice: (change: (current: string[]) => string[]) => void;
  onDetails?: (p: Product) => void;
  onAsk?: (p: Product) => void;
  onCompare?: (selected: Product[], pool: Product[]) => void;
}) {
  const { products } = group;
  const ordered = orderProducts(products, sort);
  const details = group.action === "details";
  const hasOptionNumbers = group.action === "recommend";
  const canCompare = Boolean(onCompare) && products.length > 1 && !details;
  const common =
    products.length > 1
      ? (products[0].why_recommended ?? []).filter((reason) =>
          products.every((p) => p.why_recommended?.includes(reason)),
        )
      : [];
  const max = maximum == null || maximum === "" ? NaN : Number(maximum);
  const withinBudget =
    products.length > 1 &&
    Number.isFinite(max) &&
    products.every(
      (p) =>
        p.price.currency === "USD" &&
        Boolean(p.price.amount?.trim()) &&
        Number(p.price.amount) <= max,
    );
  const sharedFacts = common.filter(
    (reason) =>
      !withinBudget ||
      !/^(Its listed historical price is within your|Within your \$)/i.test(reason),
  );
  const budgetLabel =
    Math.round(max * 100) % 100 === 99 ? `under $${Math.ceil(max)}` : `$${max} or less`;
  return (
    <>
      {withinBudget && !storefrontResults && (
        <p className="product-shared-reason">All options are {budgetLabel}.</p>
      )}
      {sharedFacts.length > 0 && !storefrontResults && (
        <p className="product-shared-reason">
          <strong>In common</strong> · {sharedFacts.join(" ")}
        </p>
      )}
      <div
        className={`chat-product-grid ${products.length === 1 ? "is-single" : ""} ${details ? "is-detail" : ""}`}
        role="region"
        aria-label="Product options"
      >
        {ordered.map((product, index) => (
          <ProductCard
            key={product.product_id}
            product={product}
            onPhotoStatus={onPhotoStatus}
            hideCart={hideCart}
            optionNumber={
              storefrontResults && !details && hasOptionNumbers
                ? (product.display_position ?? index + 1)
                : undefined
            }
            sample={sample}
            catalog={storefrontResults && !details}
            priority={storefrontResults && prioritize && index === 0}
            details={details}
            disabled={disabled}
            showFacts
            sharedReasons={common}
            comparison={
              canCompare ? comparisonChoice(product.product_id, chosen, updateChoice) : undefined
            }
            onAsk={onAsk ? () => onAsk(product) : undefined}
            onDetails={onDetails ? () => onDetails(product) : undefined}
          />
        ))}
      </div>
      {canCompare && onCompare && (
        <ComparisonTray
          products={ordered}
          chosen={chosen}
          disabled={disabled}
          onClear={() => updateChoice(() => [])}
          onCompare={onCompare}
        />
      )}
    </>
  );
}
