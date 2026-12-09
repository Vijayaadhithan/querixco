import { ProductCard } from "./ProductCard";
import { useState } from "react";
import {
  attributeText,
  demoStockLabel,
  productPrice,
  type Product,
  type Group,
} from "@/features/commerce/model";

export function Comparison({
  products,
  sample,
  onDetails,
  disabled,
}: {
  products: Product[];
  sample: boolean;
  onDetails?: (product: Product) => void;
  disabled: boolean;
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
      <table>
        <caption>{priceSummary || "Compare listing details"}</caption>
        <thead>
          <tr>
            <th>Attribute</th>
            {products.map((product, index) => (
              <th key={product.product_id} scope="col">
                <small>Option {product.display_position ?? index + 1}</small>
                <span title={product.title}>{product.title}</span>
                {onDetails && (
                  <button
                    type="button"
                    className="comparison-listing-link"
                    disabled={disabled}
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
function compareCommand(products: Product[], group: Group, ids: string[]) {
  const positions = ids.map((id) => {
    const index = products.findIndex((p) => p.product_id === id);
    return products[index]?.display_position ?? index + 1;
  });
  return `Compare option ${positions[0]} and option ${positions[1]} in task ${group.task_id} (referring to ${ids.join(" and ")} in task ${group.task_id})`;
}

export type ProductSort = "relevance" | "price-asc" | "price-desc";

function orderProducts(products: Product[], sort: ProductSort) {
  if (sort === "relevance") return products;
  const amount = (product: Product) =>
    product.price.amount?.trim() ? Number(product.price.amount) : NaN;
  return [...products].sort((a, b) => {
    const left = amount(a);
    const right = amount(b);
    if (!Number.isFinite(left) || !Number.isFinite(right))
      return Number(Number.isFinite(right)) - Number(Number.isFinite(left));
    return sort === "price-asc" ? left - right : right - left;
  });
}

export function ProductOptions({
  group,
  maximum,
  sample,
  storefrontResults = false,
  prioritize = true,
  sort = "relevance",
  disabled,
  onDetails,
  onAsk,
  onSimilar,
  onSend,
}: {
  group: Group;
  maximum?: string | number | null;
  sample: boolean;
  storefrontResults?: boolean;
  prioritize?: boolean;
  sort?: ProductSort;
  disabled: boolean;
  onDetails?: (p: Product) => void;
  onAsk?: (p: Product) => void;
  onSimilar?: (p: Product) => void;
  onSend: (message: string) => void;
}) {
  const [chosen, setChosen] = useState<string[]>([]);
  const { products } = group;
  const details = group.action === "details";
  const canCompare = Boolean(onDetails) && products.length > 1 && !details;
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
        {orderProducts(products, sort).map((product, index) => {
          const selected = chosen.includes(product.product_id);
          return (
            <ProductCard
              key={product.product_id}
              product={product}
              sample={sample}
              catalog={storefrontResults && !details}
              priority={storefrontResults && prioritize && index === 0}
              details={details}
              disabled={disabled}
              showFacts
              sharedReasons={common}
              comparison={
                canCompare
                  ? {
                      selected,
                      disabled: !selected && chosen.length >= 2,
                      toggle: () =>
                        setChosen((current) =>
                          selected
                            ? current.filter((id) => id !== product.product_id)
                            : [...current, product.product_id],
                        ),
                    }
                  : undefined
              }
              onAsk={onAsk ? () => onAsk(product) : undefined}
              onDetails={onDetails ? () => onDetails(product) : undefined}
              onSimilar={onSimilar ? () => onSimilar(product) : undefined}
            />
          );
        })}
      </div>
      {canCompare && chosen.length > 0 && (
        <div className="product-compare-tray">
          <div aria-live="polite">
            <strong>{chosen.length} of 2 selected</strong>
            {chosen.map((id) => (
              <span key={id}>{products.find((p) => p.product_id === id)?.title}</span>
            ))}
          </div>
          <button
            type="button"
            className="product-clear-comparison"
            onClick={() => setChosen([])}
            disabled={disabled}
          >
            Clear selection
          </button>
          <button
            disabled={chosen.length !== 2 || disabled}
            onClick={() => onSend(compareCommand(products, group, chosen))}
          >
            Compare selected products
          </button>
        </div>
      )}
    </>
  );
}

export function ComparePicker({
  products,
  group,
  disabled,
  onSend,
}: {
  products: Product[];
  group: Group;
  disabled: boolean;
  onSend: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  if (products.length < 2) return null;
  const submit = (ids: string[]) => {
    onSend(compareCommand(products, group, ids));
    setOpen(false);
    setChosen([]);
  };
  if (products.length === 2) return null;
  return (
    <div className="chat-compare-picker">
      <button aria-expanded={open} disabled={disabled} onClick={() => setOpen(!open)}>
        {group.action === "compare" ? "Choose different products" : "Choose products to compare"}
      </button>
      {open && (
        <fieldset disabled={disabled}>
          <legend>Choose two products</legend>
          {products.map((p) => {
            const selected = chosen.includes(p.product_id);
            return (
              <label key={p.product_id}>
                <input
                  type="checkbox"
                  checked={selected}
                  disabled={!selected && chosen.length >= 2}
                  onChange={() =>
                    setChosen(
                      selected
                        ? chosen.filter((id) => id !== p.product_id)
                        : [...chosen, p.product_id],
                    )
                  }
                />
                {p.title} · {productPrice(p)}
              </label>
            );
          })}
          <button disabled={chosen.length !== 2} onClick={() => submit(chosen)}>
            Compare selected products
          </button>
        </fieldset>
      )}
    </div>
  );
}
