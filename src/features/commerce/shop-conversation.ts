import {
  latestGroups,
  orderProducts,
  type Commerce,
  type Message,
  type Product,
  type ProductSort,
} from "./model";
import type { Basket, BasketChange, CartLine } from "./shop-basket";
import { STOREFRONTS, type StorefrontID } from "./storefronts";

const numbers =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(
    " ",
  );
const ordinals =
  "zero first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth".split(
    " ",
  );
const limit = 20;

type List = "cart" | "wishlist";
export type ShopTurn =
  | { changes: BasketChange[]; result_id?: number }
  | { empty_cart: true }
  | {
      source: List;
      when?: "current" | "previous_chat" | "yesterday";
      compare?: boolean;
      start_at?: number;
      end_at?: number;
      source_turn_id?: number;
      source_query?: string;
    };

type ScopedBatch = { id: number; commerce: Commerce; sort: ProductSort };
export type ShopInterpretation = ShopTurn | { clarify: string } | null;

function number(word: string) {
  const clean = word.toLowerCase().replace(/^([0-9]+)(?:st|nd|rd|th)$/, "$1");
  if (/^\d+$/.test(clean)) return Number(clean);
  return Math.max(numbers.indexOf(clean), ordinals.indexOf(clean));
}

function positions(text: string) {
  const cleaned = text
    .trim()
    .replace(/^(?:the\s+)?(?:options?|items?|numbers?|products?)\s+/, "")
    .replace(/#/g, "");
  const first = /^first\s+(\w+)$/.exec(cleaned);
  if (first) {
    const count = number(first[1]);
    if (count >= 1 && count <= limit) return Array.from({ length: count }, (_, i) => i + 1);
    return [];
  }
  const list = cleaned.split(/\s*(?:,\s*(?:and\s+)?|\band\b|&)\s*/).map((part) =>
    number(
      part
        .replace(/^the\s+/, "")
        .replace(/^(?:option|item|number|product)\s+/, "")
        .trim(),
    ),
  );
  return list.length <= limit && list.every((position) => position > 0) ? [...new Set(list)] : [];
}

function yesterday(now: Date) {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  return { start_at: start.getTime() / 1000, end_at: end.getTime() / 1000 };
}

function cartLine(text: string, lines: CartLine[]) {
  const wanted = positions(text);
  if (wanted.length === 1) return lines[wanted[0] - 1];
  const name = text.replace(/^the\s+/, "").trim();
  if (name === "it" || name === "that" || name === "this")
    return lines.length === 1 ? lines[0] : undefined;
  const matches = lines.filter((line) => line.title.toLowerCase() === name);
  return matches.length === 1 ? matches[0] : undefined;
}

function matchingProducts(
  reference: string,
  numbered: number[],
  products: Product[],
  subjectId?: string,
) {
  if (numbered.length)
    return numbered.map((position) =>
      products.find((product, index) => (product.display_position ?? index + 1) === position),
    );
  if (/^(?:it|this|that|this item|that item|this option)$/.test(reference) && subjectId)
    return [products.find((product) => product.product_id === subjectId)];
  if (
    /^(?:the )?(?:cheapest(?: one| option| item)?|cheaper one|lowest priced(?: one| option| item)?)$/.test(
      reference,
    )
  ) {
    const priced = products.filter(
      (product) =>
        product.price.currency === "USD" &&
        product.price.amount !== null &&
        /^\d+(?:\.\d+)?$/.test(product.price.amount),
    );
    const minimum = Math.min(...priced.map((product) => Number(product.price.amount)));
    return priced.filter((product) => Number(product.price.amount) === minimum);
  }
  return products.filter(
    (product) => product.title.toLowerCase() === reference.replace(/^the\s+/, ""),
  );
}

function groupCounts(reference: string) {
  const clauses = reference.split(
    /\s+(?:and|&)\s+(?=\w+\s+(?:(?:products?|items?|options?)\s+)?from\s+)/,
  );
  const matches = clauses.map((clause) =>
    /^(\w+)\s+(?:(products?|items?|options?)\s+)?from\s+(?:the\s+)?(.+)$/.exec(clause),
  );
  if (!matches.every((match) => match !== null) || (matches.length === 1 && !matches[0][2]))
    return null;
  return matches.map((match) => ({ count: number(match[1]), name: match[3] }));
}

function variantMatches(actual: string, requested: string) {
  const aliases: Record<string, string> = {
    small: "s",
    medium: "m",
    large: "l",
    "extra large": "xl",
  };
  const normalize = (value: string) => aliases[value.toLowerCase()] ?? value.toLowerCase();
  return normalize(actual) === normalize(requested);
}

function shopMessage(message: string) {
  return message
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[.!?]+$/, "")
    .replace(/^latest\b\s*[-–:]?\s*/, "");
}

const cartName = "(?:(?:my|the) )?(?:shopping )?cart";
const emptyCartWording = new RegExp(
  `^(?:(?:empty(?: out)?|clear(?: out)?) (?:(?:my|the) )?(?:entire |whole )?(?:shopping )?cart|(?:remove|delete) (?:everything|all(?: (?:items|products))?) (?:from|in) ${cartName})$`,
);
const cartItemsWording = new RegExp(
  `^(?:remove|delete|take|unsave|empty|clear) (.+?) (?:from|in|out of|off) ${cartName}(?:[,.]? remove (?:it|them))?$`,
);

export function priceBasedCartRemoval(message: string): boolean {
  const text = shopMessage(message)
    .replace(/^(?:(?:please|can you|could you|would you)[, ]+)+/, "")
    .replace(/,? please$/, "");
  return new RegExp(
    `^(?:actually,? +)?(?:remove|take out) (?:the )?(?:most expensive|more expensive|expensive|priciest|highest[- ]priced) (?:one|option|item) (?:from|of) ${cartName}$`,
  ).test(text);
}

const cartCorrectionWording = new RegExp(
  `^(?:actually,? +)?(?:remove|take(?: out)?|drop) (.+?)(?: (?:from|out of) ${cartName})?(?: out)?,? (?:and|then) (?:show|find|suggest|recommend|give)(?: me)? (?:(?:something|an option) lighter|(?:a )?(?:lighter|lightweight) (?:one|option|alternative|replacement))(?: in (?:colou?r|weight))?$`,
);

export function cartCorrectionCommand(message: string): boolean {
  const text = shopMessage(message)
    .replace(/^(?:(?:please|can you|could you|would you)[, ]+)+/, "")
    .replace(/,? please$/, "")
    .replace(/ \(referring to amazon:[a-z0-9]{10} in task [1-9][0-9]{0,2}\)$/, "")
    .replace(/[.!?]+$/, "");
  const target = cartCorrectionWording.exec(text)?.[1];
  return Boolean(
    target &&
    !/^(?:all|every|everything|both|the whole cart)(?: (?:items|products|of them))?$/.test(target),
  );
}

export function cartRemovalCommand(
  message: string,
): { type: "empty" } | { type: "remove"; reference?: string } | null {
  const command = shopMessage(message)
    .replace(/^(?:(?:please|can you|could you|i want to)[, ]+)+/, "")
    .replace(/,? please$/, "")
    .replace(/\bteh (?=(?:shopping )?cart\b)/, "the ")
    .replace(/^remoe\b|\bremoe(?= (?:it|them)$)/, "remove");
  if (!/^(?:empty|clear|remove|delete|take|unsave)\b/.test(command) || !/\bcart\b/.test(command))
    return null;
  if (emptyCartWording.test(command)) return { type: "empty" };
  const reference = cartItemsWording.exec(command)?.[1];
  const numbered = reference?.replace(/ (?:items|products)$/, "");
  if (numbered && positions(numbered).length) return { type: "remove", reference: numbered };
  return { type: "remove", reference };
}

export function interpretShopTurn(
  message: string,
  batches: ScopedBatch[],
  basket: Basket,
  lastReply?: Message,
  subjectId?: string,
  storefront?: StorefrontID,
  now = new Date(),
): ShopInterpretation {
  const original = shopMessage(message);
  const text = /^(?:(?:please|can you|could you|i want to)\s+)*(?:add|put|move)\b/.test(original)
    ? original.replace(
        /\b(to|in|into) (?:teh cart?|(?:my |the )?shopping cart)(?=(?:,? please)?$)/,
        "$1 the cart",
      )
    : original;
  const removal = cartRemovalCommand(message);
  if (removal?.type === "empty") return { empty_cart: true };
  if (removal) {
    if (!removal.reference)
      return {
        clarify: "Say “Empty my cart” to clear it, or give the item numbers shown in your cart.",
      };
    if (!basket.cart.length) return { clarify: "Your cart is empty." };
    const indexes = positions(removal.reference);
    if (indexes.some((index) => index > basket.cart.length))
      return {
        clarify: `Your cart has ${basket.cart.length} ${basket.cart.length === 1 ? "item" : "items"}. Use only the numbers shown in your cart.`,
      };
    const targets = indexes.length
      ? indexes.map((index) => basket.cart.at(index - 1))
      : [cartLine(removal.reference, basket.cart)];
    if (!targets.every((target) => target !== undefined))
      return {
        clarify: "Which items should I remove? Use the names or numbers shown in your cart.",
      };
    return {
      changes: targets.map(({ product_id, sku }) => ({ action: "remove", product_id, sku })),
    };
  }
  if (/^(?:open (?:my |the )?|my )?wish\s*list$/.test(text)) return { source: "wishlist" };
  if (/^(?:open (?:my |the )?|my )?cart$/.test(text)) return { source: "cart" };
  const list =
    /\bwish\s*list\b/.test(text) ||
    (/\b(?:saved|bookmarked)\b/.test(text) && !/\bcart\b/.test(text))
      ? "wishlist"
      : /\bcart\b/.test(text)
        ? "cart"
        : undefined;
  const lastId = typeof lastReply?.id === "number" ? lastReply.id : undefined;
  const lastBasket = lastReply?.commerce?.action === "basket" ? lastReply.commerce : undefined;
  if (
    /^(?:can you |please )?compare (?:them|those|these)(?: for me)?$/.test(text) &&
    lastBasket?.basket_source &&
    lastId
  )
    return { source: lastBasket.basket_source, source_turn_id: lastId, compare: true };

  const mutation =
    /^(?:(?:please|can you|could you|i want to)\s+)*(add|save|put|move|remove|delete|take|unsave|cart)\b\s*(.*)$/.exec(
      text,
    );
  if (
    list &&
    !mutation &&
    /\b(?:what(?:'s| is| are)?|show|list|compare|which|tell me|did i|i (?:added|saved))\b/.test(
      text,
    )
  ) {
    const prior =
      /\b(?:last|previous|prior)\s+(?:(clothing|beauty|shoes|footwear|fashion|accessories|shopping)\s+)?(?:chat|conversation|session)\b/.exec(
        text,
      );
    const department =
      prior?.[1] === "shoes" ? "footwear" : prior?.[1] === "accessories" ? "fashion" : prior?.[1];
    if (department && department !== "shopping" && storefront && department !== storefront) {
      const label = STOREFRONTS[department as StorefrontID].label;
      return { clarify: `Open ${label} to look up the previous chat in that department.` };
    }
    const when = prior ? "previous_chat" : /\byesterday\b/.test(text) ? "yesterday" : "current";
    const subject =
      /\bcompare\s+(?:the\s+)?([a-z][a-z -]{1,45})\s+(?:i|we)\s+(?:saved|added)\b/.exec(text)?.[1];
    return {
      source: list,
      when,
      compare: /\bcompar(?:e|ison)\b/.test(text),
      ...(subject && !/^(?:items|products|things|ones)$/.test(subject)
        ? { source_query: subject }
        : {}),
      ...(when === "yesterday" ? yesterday(now) : {}),
    };
  }

  const setQuantity =
    /^(?:(?:please|can you)\s+)*(?:make (it|that|this)|(set|change|update) (.+?) (?:quantity )?to)\s+(\w+)(?:\s+(?:units?|in (?:my |the )?cart))?$/.exec(
      text,
    );
  if (setQuantity && (lastBasket || /quantity|cart/.test(text))) {
    const explicit = setQuantity[3]?.replace(/^the quantity of\s+/, "");
    const target = explicit ? cartLine(explicit, basket.cart) : lastBasket?.basket_target;
    const quantity = number(setQuantity[4]);
    if (!target || quantity < 1 || quantity > 50)
      return { clarify: "Which cart item and quantity should I change?" };
    return {
      changes: [{ action: "quantity", product_id: target.product_id, sku: target.sku, quantity }],
    };
  }
  if (!mutation) return null;
  const verb = mutation[1];
  let reference = mutation[2]
    .replace(/\s+please$/, "")
    .replace(/\s+(?:to|in|into|from|out of|off)\s+(?:(?:my|the)\s+)?(?:cart|wish\s*list)\b.*/, "")
    .trim();
  const groupedAdd = verb === "add" && list !== "wishlist" ? groupCounts(reference) : null;
  if (!list && !groupedAdd && !/^(?:save|unsave|cart)$/.test(verb)) return null;
  if (
    verb === "save" &&
    !list &&
    /^(?:this |my |the )?(?:search|preference|filters?)\b/.test(mutation[2])
  )
    return null;
  if (/(?:\band\b|\bthen\b|;)\s*(?:add|save|remove|move|compare|show)\b/.test(mutation[2]))
    return {
      clarify: "Send each cart or wishlist action separately so I can apply it to the right items.",
    };
  if (["remove", "delete", "take", "unsave"].includes(verb)) {
    const indexes = positions(reference);
    const item =
      indexes.length === 1
        ? basket.wishlist[indexes[0] - 1]
        : basket.wishlist.find(
            (saved) => saved.title.toLowerCase() === reference.replace(/^the\s+/, ""),
          );
    return item
      ? { changes: [{ action: "unsave", product_id: item.product_id }] }
      : { clarify: "Which item should I remove from your wishlist?" };
  }
  if (verb === "move" && /from (?:my |the )?wish\s*list/.test(text)) {
    const index = positions(reference);
    const item =
      index.length === 1
        ? basket.wishlist[index[0] - 1]
        : basket.wishlist.find(
            (saved) => saved.title.toLowerCase() === reference.replace(/^the\s+/, ""),
          );
    return item && item.product
      ? { changes: [{ action: "move", product_id: item.product_id }] }
      : { clarify: "Which wishlist item should I move? Use its name or number." };
  }
  const action = list === "wishlist" || (verb === "save" && list !== "cart") ? "save" : "add";
  const ordinalSearch = /\b(?:from|in)\s+(?:my|the)\s+([a-z]+|\d+(?:st|nd|rd|th))\s+search\b/.exec(
    text,
  );
  const namedTask = /\b(?:for|in)\s+task\s+(\d+)\b/.exec(text);
  const batch = ordinalSearch ? batches[number(ordinalSearch[1]) - 1] : batches.at(-1);
  if (!batch)
    return {
      clarify: "Search for products first, then use the option numbers to add or save them.",
    };

  reference = reference
    .replace(/\s+(?:from|in)\s+(?:my|the)\s+\w+\s+search\b.*/, "")
    .replace(/\s+(?:for|in)\s+task\s+\d+\b.*/, "");
  const count = /^(\w+)\s+(?:units?\s+)?of\s+(.+)$/.exec(reference);
  const units = count ? number(count[1]) : 1;
  if (count) reference = count[2];
  if (units < 1 || units > 50 || (units !== 1 && action === "save"))
    return { clarify: "Use a quantity between 1 and 50 for a cart item." };

  const groups = latestGroups([
    { id: batch.id, role: "assistant", content: "", commerce: batch.commerce },
  ]);
  if (groupedAdd) {
    const count = groupedAdd.reduce((sum, group) => sum + group.count, 0);
    if (groupedAdd.some((group) => group.count < 1 || group.count > limit) || count > limit)
      return { clarify: `Choose up to ${limit} products to add at a time.` };
    const groupsUsed = new Set<number>();
    const products: Product[] = [];
    for (const request of groupedAdd) {
      const matching = groups.filter(
        (group) => group.query && shopMessage(group.query) === request.name,
      );
      if (matching.length !== 1 || groupsUsed.has(matching[0].task_id))
        return {
          clarify: `Which result group did you mean by “${request.name}”? Use the group name or task number shown with the products.`,
        };
      const group = matching[0];
      if (group.products.length < request.count)
        return {
          clarify: `${group.query} has only ${group.products.length} matching products. Choose a smaller count.`,
        };
      groupsUsed.add(group.task_id);
      products.push(...orderProducts(group.products, batch.sort).slice(0, request.count));
    }
    const ids = new Set(products.map((product) => product.product_id));
    if (ids.size !== count)
      return {
        clarify: "Some results appear in more than one group. Name the distinct products to add.",
      };
    return {
      result_id: batch.id,
      changes: [...ids].map((product_id) => ({ action: "add", product_id })),
    };
  }
  const taskId = namedTask ? Number(namedTask[1]) : undefined;
  const namedGroupSuffix = /\s+(?:for|from)\s+(?:the\s+)?(.+)$/.exec(reference);
  const namedGroups = namedGroupSuffix
    ? groups.filter((group) => group.query && shopMessage(group.query) === namedGroupSuffix[1])
    : [];
  if (namedGroups.length === 1 && namedGroupSuffix)
    reference = reference.slice(0, namedGroupSuffix.index);
  const scoped =
    taskId !== undefined
      ? groups.filter((group) => group.task_id === taskId)
      : namedGroups.length === 1
        ? namedGroups
        : groups;
  const variant = /\s+(?:in\s+)?(size|color|colour|volume)\s+(.+)$/.exec(reference);
  if (variant) reference = reference.slice(0, variant.index);
  const numbered = positions(reference);
  if (numbered.length && scoped.length !== 1)
    return {
      clarify:
        "Which result group do those option numbers belong to? Include its name or task number in your request.",
    };

  let products = scoped.flatMap((group) => orderProducts(group.products, batch.sort));
  if (
    !ordinalSearch &&
    /\bcheaper one$/.test(reference) &&
    lastReply?.commerce?.action === "compare"
  ) {
    const compared = new Set(lastReply.commerce.products.map((product) => product.product_id));
    products = products.filter((product) => compared.has(product.product_id));
  }
  if (/\bcheaper one$/.test(reference) && products.length !== 2)
    return {
      clarify:
        "Which two products should I compare for price? You can also ask for the cheapest option.",
    };
  const plural =
    /^(?:them|these|those|(?:these|those|both|all) (?:items|products|options|results)|both|all|all (?:of )?(?:them|these|those|the (?:items|products|options|results)))$/.test(
      reference,
    );
  if (plural && !ordinalSearch && !namedTask && !namedGroups.length) {
    if (lastBasket)
      return {
        clarify: "Name the products or result group you want to use for this cart request.",
      };
    if (lastReply?.commerce?.action === "compare") {
      const compared = new Set(lastReply.commerce.products.map((product) => product.product_id));
      products = products.filter((product) => compared.has(product.product_id));
      if (new Set(products.map((product) => product.product_id)).size !== compared.size)
        return { clarify: "Name the products or use their option numbers from the results." };
    }
  }
  const requested = plural ? products : matchingProducts(reference, numbered, products, subjectId);
  if (
    !requested.length ||
    requested.some((product) => !product) ||
    (!plural && !numbered.length && requested.length !== 1)
  )
    return {
      clarify:
        "Which product should I use? Choose the option number or exact product name from the results.",
    };
  const unique = new Map(
    requested
      .filter((product) => product !== undefined)
      .map((product) => [product.product_id, product]),
  );
  if (plural && /^both\b/.test(reference) && unique.size !== 2)
    return { clarify: "Which two products do you mean? Use their names or option numbers." };
  if (unique.size > limit)
    return { clarify: `Choose up to ${limit} products by name, option number, or result group.` };
  if (plural && count && !/\bunits? of\b/.test(mutation[2]))
    return {
      clarify:
        "Name the products or use their option numbers when adding only some of these results.",
    };
  const changes: BasketChange[] = [];
  for (const [product_id, product] of unique) {
    if (action === "save") {
      changes.push({ action, product_id });
      continue;
    }
    const axis = variant?.[1] === "colour" ? "color" : variant?.[1];
    const matches = axis
      ? product.demo_inventory?.variants.filter(
          (item) => item.options[axis] && variantMatches(item.options[axis], variant![2]),
        )
      : undefined;
    if (matches && matches.length === 0)
      return {
        clarify: `That variant was not listed for ${product.title}. Choose another size, color, or option.`,
      };
    changes.push({
      action,
      product_id,
      ...(units > 1 ? { units } : {}),
      ...(matches?.length === 1 ? { sku: matches[0].sku } : {}),
    });
  }
  return { result_id: batch.id, changes };
}
