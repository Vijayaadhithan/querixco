import { useState } from "react";
type Option = { value: string; label: string };
export function ChoiceFilter({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
}) {
  const [search, setSearch] = useState("");
  const large = options.length > 25;
  const needle = search.toLocaleLowerCase().trim();
  const current = options.find((item) => item.value === value);
  const results =
    large && needle
      ? options.filter((item) => item.label.toLocaleLowerCase().includes(needle))
      : options;
  const list =
    value && !results.some((item) => item.value === value)
      ? [current ?? { label: value, value }, ...results]
      : results;
  return (
    <div className="analytics-choice">
      <label htmlFor={id}>{label}</label>
      {large && (
        <input
          type="search"
          aria-label={"Find " + label.toLowerCase()}
          placeholder={"Find " + label.toLowerCase() + "…"}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              if (results.length === 1) {
                onChange(results[0].value);
                setSearch("");
              }
            }
          }}
        />
      )}
      <select
        id={id}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setSearch("");
        }}
      >
        <option value="">All</option>
        {list.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
      {needle && (
        <small role="status">
          {results.length === 1 ? "Press Enter to select the match" : results.length + " matches"}
        </small>
      )}
    </div>
  );
}
