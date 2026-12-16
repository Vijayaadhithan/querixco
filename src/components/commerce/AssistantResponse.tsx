import { Brand } from "@/components/marketing/Brand";
import { useRef, useState } from "react";
import { useShop } from "./ShopContext";
import { usePortalUser } from "@/features/commerce/portal-context";
import { comparisonChoice } from "@/features/commerce/comparison-selection";
import {
  latestGroups,
  orderProducts,
  type Commerce,
  type Group,
  type Product,
} from "@/features/commerce/model";
import { STOREFRONTS, isStorefront, sectionSearch } from "@/features/commerce/storefronts";
import { Comparison, ComparisonTray, ProductOptions } from "./ProductComparison";
import { ProductDialog, type ProductPreview } from "./ProductDialog";
import type { ProductSort } from "@/features/commerce/model";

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

function resultDescription(group: Group, commerce: Commerce) {
  const count = group.products.length;
  const options = count === 1 ? "option" : "options";
  const max = commerce.preferences.tasks.find((task) => task.id === group.task_id)?.filters
    .max_price;
  const budget = max != null && Number.isFinite(Number(max)) ? `$${Number(max).toFixed(2)}` : "";
  return {
    count,
    options,
    budget,
    description: `${count} ${options} for ${group.query}${budget ? ` up to ${budget}` : ""}`,
  };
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
    const { count, options: label, budget, description } = resultDescription(group, commerce);
    const reply = withoutInventoryNotice(groups.length === 1 ? content : group.reply);
    const opening = `Here ${count === 1 ? "is" : "are"} ${count} ${label} for ${group.query}.`;
    if (reply !== opening + (budget ? ` Budget: up to ${budget}.` : "")) return null;
    options.push(description);
  }
  return `I found ${new Intl.ListFormat("en-US").format(options)}.`;
}

const sentenceSegmenter = new Intl.Segmenter("en", { granularity: "sentence" });
const listingLimit =
  /partial match|not every listing|not all|unverified|saved results|(?:cannot|can.t|does not|do not|did not|could not|couldn.t) (?:verify|confirm|guarantee|find)|no (?:exact |unseen |confirmed )?match|missing|conflicting|(?:allergy|allergic)|listing[s]? (?:do not|does not|don.t|doesn.t|only)/i;

function replySentences(text: string) {
  return text
    .split(/\n+/)
    .flatMap((line) =>
      [...sentenceSegmenter.segment(line.replace(/^\s*\d+\.\s+/, ""))]
        .map(({ segment }) => segment.trim())
        .filter(Boolean),
    );
}

function shortReply(text: string, opening: number) {
  return replySentences(text)
    .filter(
      (sentence, index) =>
        index < opening ||
        listingLimit.test(sentence) ||
        /^(?:For (?:the lowest price|a dressier look)|Option \d+ (?:has the lowest|is a lower-priced)|Would you like|Do you have a budget|I found candidates|I narrowed|I found \d+ matching)/i.test(
          sentence,
        ) ||
        /^Which option should I (?:save|add)\?/i.test(sentence) ||
        /^(?:Budget|Minimum rating):|^At least [\d,]+ customer ratings/i.test(sentence),
    )
    .join(" ");
}

function groupedReply(groups: Group[], commerce: Commerce) {
  const results: string[] = [];
  const questions: string[] = [];
  const limitations = new Map<string, Set<number>>();
  for (const group of groups) {
    const reply = withoutInventoryNotice(group.reply);
    if (group.action !== "recommend" || !group.query || !group.products.length) {
      const lead = group.action === "clarify" ? reply : shortReply(reply, 1);
      if (lead) questions.push(group.query ? `${group.query} · ${lead}` : lead);
      continue;
    }
    results.push(resultDescription(group, commerce).description);
    for (const sentence of replySentences(reply).filter((sentence) =>
      listingLimit.test(sentence),
    )) {
      const affected = limitations.get(sentence) ?? new Set<number>();
      affected.add(group.task_id);
      limitations.set(sentence, affected);
    }
  }
  const list = new Intl.ListFormat("en-US");
  const count = results.length ? `I found ${list.format(results)}.` : "";
  const notes = [...limitations].map(([sentence, affected]) => {
    if (affected.size === results.length) return sentence;
    const names = groups
      .filter((group) => affected.has(group.task_id))
      .map((group) => group.query!);
    return `${list.format(names)} · ${sentence}`;
  });
  return [count, ...notes, ...questions].filter(Boolean).join("\n");
}

function ReplyDetails({ text }: { text: string }) {
  return (
    <details className="chat-full-response store-reply-details">
      <summary>Show details</summary>
      <p className="chat-prose">{text}</p>
    </details>
  );
}

function StorefrontReply({
  commerce,
  content,
  groups,
}: {
  commerce?: Commerce | null;
  content: string;
  groups: Group[];
}) {
  const text = withoutInventoryNotice(content || groups[0]?.reply || "");
  const standard = commerce && storefrontRecommendation(content.trim(), groups, commerce);
  // A question or a required next step should remain readable in full.
  if (commerce?.action === "clarify" || commerce?.batch_operation) {
    return <p className="chat-prose">{text}</p>;
  }
  const fallback =
    commerce?.action === "details"
      ? `Listing details for ${groups[0]?.products[0]?.title ?? "this option"}.`
      : commerce?.action === "answer"
        ? "See the listing evidence for these options."
        : "";
  const selectedHighlight =
    commerce?.answer_generation?.method === "selected_listing_highlight"
      ? commerce.answer_generation.evidence?.text
      : undefined;
  const highlight = selectedHighlight && text.includes(selectedHighlight) ? selectedHighlight : "";
  const summaryText = highlight ? text.replace(highlight, "") : text;
  const opening =
    standard ||
    (commerce?.action === "multi" && groups.length > 1
      ? groupedReply(groups, commerce)
      : shortReply(
          summaryText,
          commerce?.action === "recommend" && !commerce.cart_updated && groups[0]?.products.length
            ? 1
            : 2,
        )) ||
    fallback;
  const summary = [opening, highlight].filter(Boolean).join(" ");
  const details = !standard && text && summary.replace(/\s+/g, " ") !== text.replace(/\s+/g, " ");
  return (
    <div className="chat-response-content">
      {summary && <p className="chat-prose">{summary}</p>}
      {details && <ReplyDetails text={text} />}
    </div>
  );
}

export function AssistantResponse({
  commerce,
  content,
  sample,
  actionable,
  previousGroups = [],
  placement = "inline",
  onContext,
  prioritize = true,
  sort = "relevance",
  disabled,
  onSend,
}: {
  commerce?: Commerce | null;
  content: string;
  sample: boolean;
  actionable: boolean;
  previousGroups?: Group[];
  placement?: "inline" | "chat" | "timeline";
  onContext?: (patch: { marked?: string[]; viewed?: string; photo?: [string, boolean] }) => void;
  prioritize?: boolean;
  sort?: ProductSort;
  disabled: boolean;
  onSend: (message: string) => void;
}) {
  const portalUser = usePortalUser();
  const shop = useShop();
  const timeline = placement === "timeline";
  const storefrontResults = timeline && Boolean(portalUser);
  const groups = commerce
    ? latestGroups([{ id: "response", role: "assistant", content, commerce }])
    : [];
  const hasInventory = groups.some((group) =>
    group.products.some((product) => product.demo_inventory),
  );
  const [preview, setPreview] = useState<(ProductPreview & { comparisonKey?: string }) | null>(
    null,
  );
  const [selections, setSelections] = useState<Record<string, string[]>>({});
  const opener = useRef<HTMLElement | null>(null);
  function updateSelection(key: string, change: (current: string[]) => string[]) {
    const marked = change(selections[key] ?? []);
    setSelections({ ...selections, [key]: marked });
    onContext?.({ marked });
  }
  function reportPhoto(id: string, failed: boolean) {
    onContext?.({ photo: [id, failed] });
  }
  function openPreview(value: NonNullable<typeof preview>) {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPreview(value);
  }
  function closePreview(restoreFocus = true) {
    setPreview(null);
    const target = opener.current;
    if (restoreFocus) requestAnimationFrame(() => target?.focus({ preventScroll: true }));
  }
  const taskId = preview?.taskId;
  const comparisonKey = preview?.comparisonKey;
  const dialog = preview && (
    <ProductDialog
      preview={preview}
      onPhotoStatus={reportPhoto}
      onView={(viewed) => onContext?.({ viewed })}
      sample={sample}
      disabled={disabled}
      loadPhotos={Boolean(portalUser)}
      hideCart={!actionable || commerce?.action === "basket"}
      comparisonFor={
        comparisonKey && preview.pool.length > 1
          ? (product) =>
              comparisonChoice(product.product_id, selections[comparisonKey] ?? [], (change) =>
                updateSelection(comparisonKey, change),
              )
          : undefined
      }
      onClose={closePreview}
      onAsk={
        actionable && shop?.ask && taskId
          ? (product) => {
              closePreview(false);
              shop.ask?.(product, taskId);
            }
          : undefined
      }
      onSimilar={
        actionable && !sample && taskId
          ? (product) => {
              closePreview(false);
              onSend(`More like ${product.product_id} in task ${taskId}`);
            }
          : undefined
      }
    />
  );
  if (commerce?.action === "basket") {
    const products = commerce.basket_comparison ?? [];
    return (
      <div className="chat-response-content">
        <p className="chat-prose">{content}</p>
        {products.length > 1 && (
          <Comparison
            products={products}
            sample={sample}
            onDetails={
              placement !== "chat"
                ? (product) => openPreview({ products: [product], pool: products })
                : undefined
            }
          />
        )}
        {dialog}
      </div>
    );
  }
  if (commerce?.handoff?.targets.length)
    return (
      <div className="chat-response-content">
        <p className="chat-prose">{content}</p>
        {portalUser &&
          !commerce.handoff.targets.some((t) =>
            portalUser.storefronts.includes(t.storefront_id),
          ) && <p>This section isn’t available on your account.</p>}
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
                      JSON.stringify({
                        message: target.message,
                        expires: Date.now() + 600_000,
                        ...(portalUser
                          ? {
                              owner: portalUser.id,
                              search: sectionSearch(target.storefront_id, target.message),
                            }
                          : {}),
                      }),
                    );
                  } catch {
                    event.preventDefault();
                    window.alert(
                      "Browser storage is unavailable. Open the section above and paste your request.",
                    );
                  }
                }}
              >
                <strong>
                  {portalUser && sectionSearch(target.storefront_id, target.message)
                    ? "Search in"
                    : "Continue in"}{" "}
                  {STOREFRONTS[target.storefront_id].label}
                </strong>
                <span>{target.message}</span>
              </a>
            ))}
        </div>
      </div>
    );
  const hasProducts = groups.some((group) => group.products.length);
  const reply = <StorefrontReply content={content} commerce={commerce} groups={groups} />;
  if (placement === "chat") {
    return (
      <>
        {reply}
        {groups.map((group) =>
          group.action === "compare" && group.products.length > 1 ? (
            <Comparison key={group.task_id} products={group.products} sample={sample} />
          ) : null,
        )}
      </>
    );
  }
  if (!hasProducts && !timeline) return <p className="chat-prose">{content}</p>;
  return (
    <div className="chat-response-content">
      {timeline && (
        <div className="store-result-reply">
          <span className="chat-avatar" aria-hidden="true">
            <Brand markOnly />
          </span>
          <div>{reply}</div>
        </div>
      )}
      {hasProducts &&
        groups.map((group) => {
          const earlier = previousGroups.find(
            (candidate) =>
              candidate.task_id === group.task_id &&
              group.products.every((product) =>
                candidate.products.some((item) => item.product_id === product.product_id),
              ),
          );
          const batch = (group.action !== "recommend" && earlier?.products) || group.products;
          const pool = orderProducts(batch, sort);
          const selectionKey = `${group.task_id}:${actionable}:${batch.map((product) => product.product_id).join(",")}`;
          const chosen = selections[selectionKey] ?? [];
          const updateChoice = (change: (current: string[]) => string[]) =>
            updateSelection(selectionKey, change);
          const browse = (products: Product[], choices = pool) =>
            openPreview({
              products,
              pool: choices,
              taskId: group.task_id,
              comparisonKey: selectionKey,
            });
          const optionsCount = group.products.length;
          const showComparison = group.action === "compare" && optionsCount > 1;
          const opensDetails = group.action === "details" || group.action === "compare";
          const hasResultList = optionsCount > 0 && group.action === "recommend";
          const followUps = actionable && optionsCount > 0 && (
            <div className="chat-suggestions">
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
            group.action === "details"
              ? "Here are the details from the listing."
              : (group.reply || content).split(/\n\s*1\./)[0];
          return (
            <section
              className="chat-product-response"
              key={group.task_id}
              aria-label={group.query || "Product suggestions"}
            >
              {groups.length > 1 && <h3>{group.query || `Task ${group.task_id}`}</h3>}
              {placement === "inline" && !showComparison && <p className="chat-prose">{intro}</p>}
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
              {showComparison ? (
                <Comparison
                  products={group.products}
                  sample={sample}
                  onDetails={(product) => browse([product])}
                />
              ) : (
                optionsCount > 0 &&
                opensDetails && (
                  <div className="chat-suggestions">
                    <button type="button" onClick={() => browse(group.products)}>
                      View listing details
                    </button>
                  </div>
                )
              )}
              {opensDetails && pool.length > 1 && (
                <ComparisonTray
                  products={pool}
                  chosen={chosen}
                  disabled={disabled}
                  onClear={() => updateChoice(() => [])}
                  onCompare={browse}
                />
              )}
              {!opensDetails && optionsCount > 0 && (
                <ProductOptions
                  onPhotoStatus={reportPhoto}
                  key={`${group.task_id}:${group.action}:${actionable}:${group.products.map((p) => p.product_id).join(",")}`}
                  maximum={
                    commerce?.preferences.tasks.find((task) => task.id === group.task_id)?.filters
                      .max_price
                  }
                  group={group}
                  sample={sample}
                  storefrontResults={storefrontResults}
                  prioritize={prioritize}
                  hideCart={timeline && !actionable}
                  sort={sort}
                  disabled={disabled}
                  chosen={chosen}
                  updateChoice={updateChoice}
                  onAsk={
                    actionable && shop?.ask
                      ? (product) => shop.ask!(product, group.task_id)
                      : undefined
                  }
                  onDetails={(product) => browse([product])}
                  onCompare={browse}
                />
              )}
              {(!hasResultList || storefrontResults) && followUps}
            </section>
          );
        })}
      {dialog}
      {content && !timeline && (
        <details className="chat-full-response">
          <summary>Read full listing explanation</summary>
          <p className="chat-prose">{content}</p>
        </details>
      )}
      {hasProducts && (
        <p className="chat-evidence-note">
          {sample
            ? "Fictional sample products and prices."
            : hasInventory
              ? "Historical prices in USD · Simulated inventory"
              : storefrontResults
                ? "Stock and suitability are unverified."
                : "Historical USD prices · Listing claims, not verified suitability or current stock."}
        </p>
      )}
    </div>
  );
}
