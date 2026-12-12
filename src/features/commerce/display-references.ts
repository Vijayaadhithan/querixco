import { latestGroups, type Commerce, type Group } from "./model";

export function pinReference(text: string, commerce?: Commerce | null) {
  if (!commerce || /\bamazon:[a-z0-9]{10}\b/i.test(text)) return text;
  const ordinals =
    "first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth".split(
      " ",
    );
  const numbers =
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(
      " ",
    );
  const positions = new Set<number>();
  const taskId = /\btask\s+(\d+)\b/i.exec(text)?.[1];
  const groups = latestGroups([{ id: "visible", role: "assistant", content: "", commerce }]);
  const group = taskId
    ? groups.find((g) => g.task_id === Number(taskId))
    : groups.length === 1
      ? groups[0]
      : undefined;
  const references = text
    .replace(/\btask\s+\d+\b/gi, "")
    .replace(/\$\s*\d+(?:\.\d+)?|\b(?:us|uk|eu)(?: size)?\s+\d+(?:\.\d+)?/gi, "");
  const token = new RegExp(
    String.raw`\bfirst\s+(\d+|${numbers.join("|")})(?=\b)|\b(${ordinals.join("|")})\b|\b(?:option|product|item|choice|number)s?\s*#?\s*(\d+)(?:st|nd|rd|th)?\b|\b(\d+)(?:st|nd|rd|th)\b|\b(last (?:one|option|product|item))\b`,
    "gi",
  );
  for (const match of references.matchAll(token)) {
    if (match[1]) {
      const value = match[1].toLowerCase();
      const end = /^\d+$/.test(value) ? Number(value) : numbers.indexOf(value);
      if (!group || end < 1 || end > group.products.length) return null;
      for (let i = 1; i <= end; i++) positions.add(i);
    } else if (match[5]) {
      const last = group?.products.at(-1);
      positions.add(last?.display_position ?? group?.products.length ?? 0);
    } else {
      positions.add(
        match[3] || match[4]
          ? Number(match[3] ?? match[4])
          : ordinals.indexOf(match[2].toLowerCase()) + 1,
      );
    }
  }
  if (/^\s*compare\b/i.test(references)) {
    for (const match of references.matchAll(
      /\b(?:compare|and|with|vs\.?)\s+(\d+)(?!\d|[.%]\d)\b/gi,
    )) {
      positions.add(Number(match[1]));
    }
  }
  if (!positions.size) return text;
  const ids = [...positions].map(
    (position) =>
      group?.products.find((p, index) => (p.display_position ?? index + 1) === position)
        ?.product_id,
  );
  if (!group || ids.some((id) => !id)) return null;
  return `${text} (referring to ${ids.join(" and ")} in task ${group.task_id})`;
}
export function shopperMessage(text: string, groups: Group[]) {
  const pageRequest = /^Show me (\d+) more options for task (\d+)$/i.exec(text);
  if (pageRequest) {
    const item = groups.find((group) => group.task_id === Number(pageRequest[2]))?.query;
    return `Show me ${pageRequest[1]} more options${item ? " for " + item : ""}.`;
  }
  const similar = /^More like (amazon:[a-z0-9]{10}) in task (\d+)$/i.exec(text);
  if (similar) {
    const product = groups
      .find((group) => group.task_id === Number(similar[2]))
      ?.products.find((product) => product.product_id === similar[1]);
    return product ? `Show me options like ${product.title}.` : "Show me similar options.";
  }
  const action =
    /^(More options for|Cheaper options for|Details about (.+?) in|Compare (.+?) in) task (\d+)(?: \(referring to (.+?) in task \d+\))?$/i.exec(
      text,
    );
  if (action) {
    const group = groups.find((g) => g.task_id === Number(action[4]));
    const subject = group?.query || "options";
    if (action[1] === "More options for")
      return group?.query ? `Show me more ${subject}.` : "Show me more options.";
    if (action[1] === "Cheaper options for") return `Show me cheaper ${subject}.`;
    if (action[2]) {
      const p = group?.products.find(
        (p) => p.product_id === action[2] || String(p.display_position) === action[2],
      );
      return p ? `Show details for ${p.title}.` : "Show listing details.";
    }
    if (action[3]) {
      const ids = action[5]?.split(" and ") ?? [];
      const titles = ids.map((id) => group?.products.find((p) => p.product_id === id)?.title);
      return titles.length === 2 && titles.every(Boolean)
        ? `Compare ${titles.join(" and ")}.`
        : `Compare ${action[3]}.`;
    }
  }
  const edit =
    /^For task (\d+), (set|remove) (maximum price|minimum price|minimum rating|availability|size|color|material|style|scent|volume)(?: to (.+))?$/i.exec(
      text,
    );
  if (edit) {
    const subject = groups.find((g) => g.task_id === Number(edit[1]))?.query;
    return `${edit[2] === "set" ? "Set" : "Remove"} the ${edit[3]}${subject ? " for " + subject : ""}${edit[4] ? " to " + edit[4] : ""}.`;
  }
  return text.replace(
    / \(referring to (?:amazon:[A-Z0-9]{10})(?: and amazon:[A-Z0-9]{10})* in task \d+\)$/,
    "",
  );
}
