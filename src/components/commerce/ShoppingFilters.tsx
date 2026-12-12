import { useId, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { latestGroups, type Commerce, type Task, type Message } from "@/features/commerce/model";
import { PRICE_PRESETS } from "@/features/commerce/collections";

const fields = [
  "minimum rating",
  "maximum price",
  "minimum price",
  "size",
  "color",
  "material",
  "style",
  "scent",
  "volume",
] as const;
type Field = (typeof fields)[number];
function valueOf(task: Task, field: Field): string {
  const value =
    field === "minimum rating"
      ? task.filters.min_rating
      : field === "maximum price"
        ? task.filters.max_price
        : field === "minimum price"
          ? task.filters.min_price
          : task.filters.attributes?.[field];
  return value == null ? "" : String(value);
}
function command(task: Task, field: Field, value: string) {
  if (!value) return `For task ${task.id}, remove ${field}`;
  return `For task ${task.id}, set ${field} to ${field.endsWith("price") ? "$" : ""}${value}`;
}

export function ShoppingFilters({
  current,
  messages,
  previous,
  previousEdit,
  disabled,
  onSend,
}: {
  messages: Message[];
  current: Commerce["preferences"];
  previous?: Commerce["preferences"];
  previousEdit?: string;
  disabled: boolean;
  onSend: (text: string) => void;
}) {
  const active = current.tasks.find((t) => t.id === current.active_task_id) ?? current.tasks[0];
  const [selected, setSelected] = useState<number | null>(null);
  const task = current.tasks.find((t) => t.id === selected) ?? active;
  const [editing, setEditing] = useState<Field | null>(null);
  const [value, setValue] = useState("");
  if (!task) return null;
  const prior = previous?.tasks.find(
    (t) =>
      t.id === task.id &&
      (t.query === task.query || previousEdit?.startsWith(`For task ${task.id}, `)),
  );
  const changes = prior ? fields.filter((f) => valueOf(task, f) !== valueOf(prior, f)) : [];
  const undo = changes.length === 1 ? changes[0] : null;
  const valid =
    editing === "minimum rating"
      ? /^(?:[0-4](?:\.\d{1,2})?|5(?:\.0{1,2})?)$/.test(value.trim())
      : editing?.endsWith("price")
        ? /^\d{1,12}(?:\.\d{1,2})?$/.test(value.trim())
        : !!value.trim();
  const maximum = Number(task.filters.max_price);
  const originallyUnder = messages.some(
    (m, index) =>
      m.role === "user" &&
      [...m.content.matchAll(/\bunder\s+\$?(\d+(?:\.\d{1,2})?)(?![\d.])/gi)].some(
        (match) => Math.round(Number(match[1]) * 100) === Math.round(maximum * 100) + 1,
      ) &&
      messages[index + 1]?.commerce?.preferences.tasks.some(
        (t) =>
          t.id === task.id && t.query === task.query && Number(t.filters.max_price) === maximum,
      ),
  );
  const maxLabel = originallyUnder
    ? `Under $${Number((maximum + 0.01).toFixed(2))}`
    : `Max $${valueOf(task, "maximum price")}`;
  function apply(text: string) {
    setEditing(null);
    onSend(text);
  }
  return (
    <section className="shopping-filters" aria-label="Edit shopping preferences">
      <div className="shopping-filter-row">
        {current.tasks.length > 1 ? (
          <select
            aria-label="Shopping item to edit"
            value={task.id}
            disabled={disabled}
            onChange={(e) => {
              setSelected(Number(e.target.value));
              setEditing(null);
            }}
          >
            {current.tasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.query || `Item ${t.id}`}
                {t.recipient ? ` · ${t.recipient}` : ""}
              </option>
            ))}
          </select>
        ) : (
          <strong>{task.query || "Current search"}</strong>
        )}
        {fields
          .filter((f) => valueOf(task, f))
          .map((f) => (
            <button
              key={f}
              type="button"
              disabled={disabled}
              aria-label={`Edit ${f}: ${valueOf(task, f)}`}
              onClick={() => {
                setEditing(f);
                setValue(valueOf(task, f));
              }}
            >
              {f === "maximum price"
                ? maxLabel
                : (f === "minimum price" ? "Min $" : f + " ") + valueOf(task, f)}
            </button>
          ))}
        <select
          aria-label="Add a shopping filter"
          value=""
          disabled={disabled}
          onChange={(event) => {
            const field = event.target.value as Field;
            if (field) {
              setEditing(field);
              setValue("");
            }
          }}
        >
          <option value="">+ Add filter</option>
          {fields
            .filter((field) => !valueOf(task, field))
            .map((field) => (
              <option key={field} value={field}>
                {field}
              </option>
            ))}
        </select>
        {undo && prior && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => apply(command(task, undo, valueOf(prior, undo)))}
          >
            Undo {undo} change
          </button>
        )}
      </div>
      {editing && (
        <form
          className="shopping-filter-edit"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid && !disabled) apply(command(task, editing, value.trim()));
          }}
        >
          <label>
            {editing}
            <input
              autoFocus
              maxLength={120}
              inputMode={editing.endsWith("price") ? "decimal" : "text"}
              value={value}
              disabled={disabled}
              onChange={(e) => setValue(e.target.value)}
            />
          </label>
          <button type="submit" disabled={!valid || disabled}>
            Apply
          </button>
          <button
            type="button"
            disabled={disabled || !valueOf(task, editing)}
            onClick={() => apply(command(task, editing, ""))}
          >
            Remove
          </button>
          <button type="button" onClick={() => setEditing(null)}>
            Cancel
          </button>
        </form>
      )}
    </section>
  );
}

const listingFields = ["size", "color", "material", "style", "scent", "volume"] as const;
type ListingField = (typeof listingFields)[number];

function getFacetOptions(messages: Message[], task: Task, field: ListingField) {
  const options = new Map<string, string>();
  // Use the latest compatible result set before applying this facet, so another
  // available value can be selected without first clearing the active value.
  for (const message of messages.slice().reverse()) {
    if (message.superseded || !message.commerce) continue;
    const source = message.commerce.preferences.tasks.find((item) => item.id === task.id);
    if (
      !source ||
      source.query !== task.query ||
      source.need !== task.need ||
      source.recipient !== task.recipient
    )
      continue;
    if (
      String(source.filters.min_price ?? "") !== String(task.filters.min_price ?? "") ||
      String(source.filters.max_price ?? "") !== String(task.filters.max_price ?? "") ||
      Boolean(source.filters.demo_in_stock) !== Boolean(task.filters.demo_in_stock)
    )
      continue;
    const sourceFields = source.filters.attributes ?? {};
    const currentFields = task.filters.attributes ?? {};
    const different = [
      ...new Set([...Object.keys(sourceFields), ...Object.keys(currentFields)]),
    ].some((name) => name !== field && sourceFields[name] !== currentFields[name]);
    if (different) continue;
    const group = latestGroups([message]).find(
      (item) => item.task_id === task.id && item.action === "recommend",
    );
    if (!group?.products.length) continue;
    for (const product of group.products) {
      const variants = product.demo_inventory?.variants;
      const values =
        variants && (field === "size" || field === "color" || field === "volume")
          ? variants
              .filter(
                (variant) =>
                  (!task.filters.demo_in_stock || variant.quantity > 0) &&
                  (["size", "color", "volume"] as const).every(
                    (axis) =>
                      axis === field ||
                      currentFields[axis] == null ||
                      String(currentFields[axis]).toLowerCase() ===
                        variant.options[axis]?.toLowerCase(),
                  ),
              )
              .map((variant) => variant.options[field])
          : [product.attributes[field]?.value];
      for (const value of values) {
        if (
          typeof value === "string" &&
          value.trim() &&
          value.length <= 120 &&
          !/[\r\n\0]/.test(value)
        ) {
          options.set(value.toLowerCase(), value);
        }
      }
    }
    if (!sourceFields[field]) break;
  }
  const selected = valueOf(task, field);
  if (selected) options.set(selected.toLowerCase(), selected);
  return [...options.values()].sort((a, b) => a.localeCompare(b, "en-US", { numeric: true }));
}

const priceFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

export function ShoppingFacets({
  current,
  messages,
  disabled,
  onSend,
}: {
  current: Commerce["preferences"];
  messages: Message[];
  disabled: boolean;
  onSend: (text: string) => void;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  const fieldsId = useId();
  const task =
    current.tasks.find((item) => item.id === selected) ??
    current.tasks.find((item) => item.id === current.active_task_id) ??
    current.tasks[0];
  if (!task) return null;
  const inStock = Boolean(task.filters.demo_in_stock);
  const hasInventory = messages.some(
    (message) =>
      !message.superseded &&
      latestGroups([message]).some(
        (group) =>
          group.task_id === task.id && group.products.some((product) => product.demo_inventory),
      ),
  );
  const applied = fields.filter((field) => valueOf(task, field)).length + Number(inStock);
  return (
    <aside className="store-facets" aria-label="Filter search results" data-expanded={expanded}>
      <h3>Filters</h3>
      {applied > 0 && (
        <div className="applied-filters" aria-label="Active filters">
          {fields
            .filter((field) => valueOf(task, field))
            .map((field) => {
              const value = valueOf(task, field);
              const label =
                field === "maximum price"
                  ? "Up to $" + value
                  : field === "minimum price"
                    ? "From $" + value
                    : field === "minimum rating"
                      ? value + "★ & up"
                      : value;
              return (
                <button
                  type="button"
                  key={field}
                  disabled={disabled}
                  aria-label={"Remove " + field + " " + value}
                  onClick={() => onSend(command(task, field, ""))}
                >
                  {label} ×
                </button>
              );
            })}
          {inStock && (
            <button
              type="button"
              disabled={disabled}
              aria-label="Remove in-stock filter"
              onClick={() => onSend(`For task ${task.id}, remove availability`)}
            >
              In stock ×
            </button>
          )}
        </div>
      )}
      <button
        type="button"
        className="store-filter-toggle"
        aria-expanded={expanded}
        aria-controls={fieldsId}
        onClick={() => setExpanded(!expanded)}
      >
        <SlidersHorizontal size={14} aria-hidden="true" />
        Filters{applied > 0 ? ` (${applied})` : ""}
      </button>
      <div className="store-facet-fields" id={fieldsId}>
        {current.tasks.length > 1 && (
          <label>
            Shopping item
            <select
              value={task.id}
              disabled={disabled}
              onChange={(event) => setSelected(Number(event.target.value))}
            >
              {current.tasks.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.query}
                </option>
              ))}
            </select>
          </label>
        )}
        {(["maximum price", "minimum price"] as const).map((field) => {
          const maximum = field === "maximum price";
          const value = valueOf(task, field);
          const other = Number(
            valueOf(task, maximum ? "minimum price" : "maximum price") || (maximum ? 0 : Infinity),
          );
          const presets = PRICE_PRESETS.filter((amount) =>
            maximum ? amount >= other : amount <= other,
          );
          const options = [...new Set([...presets.map(String), ...(value ? [value] : [])])]
            .filter((option) => option === value || Number(option) !== Number(value))
            .sort((a, b) => Number(a) - Number(b));
          return (
            <label key={field}>
              {maximum ? "Maximum price" : "Minimum price"}
              <select
                value={value}
                disabled={disabled}
                onChange={(event) => onSend(command(task, field, event.target.value))}
              >
                <option value="">{maximum ? "Any price" : "No minimum"}</option>
                {options.map((option) => (
                  <option key={option} value={option}>
                    {priceFormatter.format(Number(option))}
                    {maximum ? " or less" : " or more"}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
        <label>
          Minimum rating
          <select
            value={valueOf(task, "minimum rating")}
            disabled={disabled}
            onChange={(event) => onSend(command(task, "minimum rating", event.target.value))}
          >
            <option value="">Any rating</option>
            {[
              ...new Set(
                [valueOf(task, "minimum rating"), "4.5", "4", "3.5", "3"]
                  .filter(Boolean)
                  .map(Number),
              ),
            ]
              .sort((a, b) => b - a)
              .map((n) => (
                <option
                  key={n}
                  value={
                    Number(valueOf(task, "minimum rating")) === n
                      ? valueOf(task, "minimum rating")
                      : String(n)
                  }
                >
                  {n} stars &amp; up
                </option>
              ))}
          </select>
        </label>
        {(hasInventory || inStock) && (
          <label className="store-stock-filter">
            <input
              type="checkbox"
              checked={inStock}
              disabled={disabled}
              onChange={(event) =>
                onSend(
                  `For task ${task.id}, ${event.target.checked ? "set availability to in stock" : "remove availability"}`,
                )
              }
            />
            In stock only
          </label>
        )}
        {listingFields.map((field) => {
          const options = getFacetOptions(messages, task, field);
          if (!options.length) return null;
          return (
            <label key={field}>
              {field[0].toUpperCase() + field.slice(1)}
              <select
                value={valueOf(task, field)}
                disabled={disabled}
                onChange={(event) => onSend(command(task, field, event.target.value))}
              >
                <option value="">Any {field}</option>
                {options.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
      </div>
    </aside>
  );
}
