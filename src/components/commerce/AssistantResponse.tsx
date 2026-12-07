import { useState } from "react";
import { useShop } from "./ShopContext";
import { usePortalUser } from "@/features/commerce/portal-context";
import { latestGroups, type Commerce, type Group, type Product } from "@/features/commerce/model";
import { STOREFRONTS, isStorefront } from "@/features/commerce/storefronts";
import { Comparison, ComparePicker, ProductOptions, type ProductSort } from "./ProductComparison";

function MoreResults({
  group,
  disabled,
  sample,
  fixedBatch,
  onSend,
}: {
  group: Group;
  disabled: boolean;
  sample: boolean;
  fixedBatch: boolean;
  onSend: (message: string) => void;
}) {
  const suggested = group.search?.page_size;
  const [count, setCount] = useState(
    suggested && Number.isInteger(suggested) && suggested >= 1 && suggested <= 20 ? suggested : 5,
  );
  if (sample)
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => onSend(`More options for task ${group.task_id}`)}
      >
        More options
      </button>
    );
  if (fixedBatch)
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => onSend(`More options for task ${group.task_id}`)}
      >
        Show more products
      </button>
    );
  return (
    <div className="chat-more-results">
      <label className="chat-result-quantity">
        Next batch
        <select
          value={count}
          disabled={disabled}
          onChange={(event) => setCount(Number(event.target.value))}
        >
          {Array.from({ length: 20 }, (_, index) => index + 1).map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onSend(`Show me ${count} more options for task ${group.task_id}`)}
      >
        Show {count} more
      </button>
    </div>
  );
}

function withoutInventoryNotice(text: string) {
  return text
    .replace(
      /^Prices are historical USD\. (?:Stock is unverified|Inventory is simulated)\.[ \t]*$/gm,
      "",
    )
    .trim();
}

function storefrontRecommendation(content: string, groups: Group[], commerce: Commerce) {
  const groupedReply = groups
    .map((group) => `Task ${group.task_id} — ${group.query || "Product request"}\n${group.reply}`)
    .join("\n\n");
  const guidance =
    "\n\nName the product or task number when asking for changes, more options, or product details.";
  if (groups.length > 1 && content !== groupedReply && content !== groupedReply + guidance) {
    return null;
  }
  const options: string[] = [];
  for (const group of groups) {
    if (group.action !== "recommend" || !group.query || !group.products.length) return null;
    const count = group.products.length;
    const label = count === 1 ? "option" : "options";
    const max = commerce.preferences.tasks.find((task) => task.id === group.task_id)?.filters
      .max_price;
    const budget = max != null && Number.isFinite(Number(max)) ? `$${Number(max).toFixed(2)}` : "";
    const reply = withoutInventoryNotice(groups.length === 1 ? content : group.reply);
    const opening = `Here ${count === 1 ? "is" : "are"} ${count} ${label} for ${group.query}.`;
    if (reply !== opening + (budget ? ` Budget: up to ${budget}.` : "")) return null;
    options.push(`${count} ${label} for ${group.query}${budget ? ` up to ${budget}` : ""}`);
  }
  return `I found ${new Intl.ListFormat("en-US").format(options)}.`;
}

export function AssistantResponse({
  commerce,
  content,
  sample,
  actionable,
  previousGroups = [],
  placement = "inline",
  sort = "relevance",
  disabled,
  onSend,
}: {
  commerce?: Commerce | null;
  content: string;
  sample: boolean;
  actionable: boolean;
  previousGroups?: Group[];
  placement?: "inline" | "chat" | "results";
  sort?: ProductSort;
  disabled: boolean;
  onSend: (message: string) => void;
}) {
  const portalUser = usePortalUser();
  const shop = useShop();
  const storefrontResults = placement === "results" && Boolean(portalUser);
  const groups = commerce
    ? latestGroups([{ id: "response", role: "assistant", content, commerce }])
    : [];
  const hasInventory = groups.some((group) =>
    group.products.some((product) => product.demo_inventory),
  );
  if (commerce?.handoff?.targets.length)
    return (
      <div className="chat-response-content">
        <p className="chat-prose">{content}</p>
        <div className="chat-handoffs">
          {commerce.handoff.targets
            .filter(
              (target) =>
                isStorefront(target.storefront_id) &&
                (!portalUser || portalUser.storefronts.includes(target.storefront_id)),
            )
            .map((target, index) => (
              <a
                key={`${target.storefront_id}-${index}`}
                href={`/${target.storefront_id}`}
                onClick={(event) => {
                  if (disabled) {
                    event.preventDefault();
                    return;
                  }
                  try {
                    sessionStorage.setItem(
                      `querix-transfer-${target.storefront_id}`,
                      JSON.stringify({ message: target.message, expires: Date.now() + 600_000 }),
                    );
                  } catch {
                    event.preventDefault();
                    window.alert(
                      "Browser storage is unavailable. Open the section above and paste your request.",
                    );
                  }
                }}
              >
                <strong>Continue in {STOREFRONTS[target.storefront_id].label}</strong>
                <span>{target.message}</span>
              </a>
            ))}
        </div>
      </div>
    );
  if (!groups.some((group) => group.products.length))
    return <p className="chat-prose">{content}</p>;
  if (placement === "chat") {
    const text = (commerce?.groups?.length ? content : groups[0]?.reply || content).trim();
    const summary =
      (commerce && storefrontRecommendation(content.trim(), groups, commerce)) ||
      withoutInventoryNotice(text.split(/(?:^|\n)\s*1\./)[0]);
    const fallback =
      commerce?.action === "details"
        ? `Listing details for ${groups[0]?.products[0]?.title ?? "this option"}.`
        : commerce?.action === "answer"
          ? "See the listing evidence for these options."
          : "";
    return (
      <div className="chat-response-content">
        {(summary || fallback) && <p className="chat-prose">{summary || fallback}</p>}
      </div>
    );
  }
  return (
    <div className="chat-response-content">
      {groups.map((group) => {
        const earlier = previousGroups.find(
          (g) =>
            g.task_id === group.task_id &&
            group.products.every((p) =>
              g.products.some((candidate) => candidate.product_id === p.product_id),
            ),
        );
        const choices = group.action === "compare" && earlier ? earlier.products : group.products;
        const viewDetails = actionable
          ? (product: Product) =>
              onSend(
                `Details about ${product.product_id.startsWith("sample:") ? (product.display_position ?? 1) : product.product_id} in task ${group.task_id}`,
              )
          : undefined;
        const showSimilar =
          actionable && !sample && group.action === "details"
            ? (product: Product) =>
                onSend(`More like ${product.product_id} in task ${group.task_id}`)
            : undefined;
        const optionsCount = group.products.length;
        const hasResultList = optionsCount > 0 && group.action === "recommend";
        const followUps = actionable && optionsCount > 0 && (
          <div className="chat-suggestions">
            {group.action === "compare" && (
              <ComparePicker products={choices} group={group} disabled={disabled} onSend={onSend} />
            )}
            <MoreResults
              group={group}
              sample={sample}
              fixedBatch={storefrontResults}
              disabled={disabled}
              onSend={onSend}
            />
            <button
              type="button"
              disabled={disabled}
              onClick={() => onSend(`Cheaper options for task ${group.task_id}`)}
            >
              Find cheaper options
            </button>
          </div>
        );
        const intro =
          group.action === "compare"
            ? "Here’s how these options compare."
            : group.action === "details"
              ? "Here are the details from the listing."
              : (group.reply || content).split(/\n\s*1\./)[0];
        const notice = storefrontResults
          ? intro.replace(
              /\s*Prices are historical USD[.;] (?:Stock is unverified|Inventory is simulated)\.?/gi,
              "",
            )
          : intro;
        return (
          <section
            className="chat-product-response"
            key={group.task_id}
            aria-label={group.query || "Product suggestions"}
          >
            {groups.length > 1 && <h3>{group.query || `Task ${group.task_id}`}</h3>}
            {placement === "inline" && <p className="chat-prose">{intro}</p>}
            {placement === "results" &&
              /partial match|not every listing|not all|unverified|saved results/i.test(notice) && (
                <p className="shop-match-notice" role="note">
                  {notice}
                </p>
              )}
            {hasResultList && (!storefrontResults || groups.length > 1) && (
              <div className="chat-results-bar">
                <p className="chat-results-count">
                  {optionsCount}{" "}
                  {storefrontResults
                    ? optionsCount === 1
                      ? "result"
                      : "results"
                    : optionsCount === 1
                      ? "option in this batch"
                      : "options in this batch"}
                </p>
                {!storefrontResults && followUps}
              </div>
            )}
            {group.action === "compare" && (
              <Comparison
                products={group.products}
                sample={sample}
                disabled={disabled}
                onDetails={viewDetails}
              />
            )}
            {group.action !== "compare" && optionsCount > 0 && (
              <ProductOptions
                key={`${group.task_id}:${group.action}:${group.products.map((p) => p.product_id).join(",")}`}
                maximum={
                  commerce?.preferences.tasks.find((task) => task.id === group.task_id)?.filters
                    .max_price
                }
                group={group}
                sample={sample}
                storefrontResults={storefrontResults}
                sort={sort}
                disabled={disabled}
                onAsk={
                  actionable && shop?.ask
                    ? (product) => shop.ask!(product, group.task_id)
                    : undefined
                }
                onDetails={showSimilar ? undefined : viewDetails}
                onSimilar={showSimilar}
                onSend={onSend}
              />
            )}
            {(!hasResultList || storefrontResults) && followUps}
          </section>
        );
      })}
      {content && (!storefrontResults || commerce?.action !== "recommend") && (
        <details className="chat-full-response">
          <summary>Read full listing explanation</summary>
          <p className="chat-prose">{content}</p>
        </details>
      )}
      <p className="chat-evidence-note">
        {sample
          ? "Fictional sample products and prices."
          : hasInventory
            ? "Historical prices in USD · Simulated inventory"
            : storefrontResults
              ? "Stock and suitability are unverified."
              : "Historical USD prices · Listing claims, not verified suitability or current stock."}
      </p>
    </div>
  );
}
