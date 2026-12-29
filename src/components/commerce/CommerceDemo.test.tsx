import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CommerceDemo } from "./CommerceDemo";
import * as client from "@/features/commerce/client";
import { SAMPLE_PRODUCTS } from "@/features/commerce/sample";
import { PortalContext } from "@/features/commerce/portal-context";
import type { Conversation } from "@/features/commerce/model";
vi.mock("@/features/commerce/client", async (original) => ({
  ...(await original<typeof client>()),
  liveStatus: vi.fn(),
  connectLive: vi.fn(),
  loadCatalog: vi.fn(),
  sendLive: vi.fn(),
  startLive: vi.fn(),
  deleteSavedLive: vi.fn(),
  listLive: vi.fn(),
  openLive: vi.fn(),
  newLive: vi.fn(),
  deleteLive: vi.fn(),
}));
let root: Root;
let element: HTMLDivElement;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  HTMLElement.prototype.scrollTo = vi.fn();
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.open = true;
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.open = false;
  });
  sessionStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ products: SAMPLE_PRODUCTS.slice(0, 4) }),
    }),
  );
  element = document.createElement("div");
  document.body.append(element);
  root = createRoot(element);
  vi.mocked(client.liveStatus).mockResolvedValue({ available: true });
  vi.mocked(client.connectLive).mockResolvedValue({
    sessionId: "test-session",
    messages: [],
    preferences: { tasks: [] },
  });
  vi.mocked(client.loadCatalog).mockResolvedValue({
    product_count: 50000,
    indexed_product_count: 50000,
    categories: [],
    price_context: "historical USD",
  });
  vi.mocked(client.startLive).mockResolvedValue({
    session_id: "test-session",
    conversation_id: "test-session",
  });
  vi.mocked(client.deleteSavedLive).mockResolvedValue({ deleted: true, active: false });
  vi.mocked(client.listLive).mockResolvedValue({ conversations: [] });
  vi.mocked(client.openLive).mockResolvedValue({});
  vi.mocked(client.newLive).mockResolvedValue({});
  vi.mocked(client.deleteLive).mockResolvedValue({});
});
afterEach(async () => {
  await act(async () => root.unmount());
  element.remove();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});
it("shares comparison marks with listing details and changes columns without sending a message", async () => {
  const products = SAMPLE_PRODUCTS.slice(0, 4);
  vi.mocked(client.sendLive).mockResolvedValueOnce({
    message_id: 2,
    reply: "For your request: moisturizer.",
    commerce: {
      action: "recommend",
      products,
      preferences: { active_task_id: 1, tasks: [{ id: 1, query: "moisturizer", filters: {} }] },
    },
  });
  await act(async () => root.render(<CommerceDemo />));
  const starter = [...element.querySelectorAll<HTMLButtonElement>("button")].find((button) =>
    button.textContent?.includes("A little care for dry skin"),
  )!;
  await act(async () => starter.click());
  const options = element.querySelectorAll<HTMLInputElement>(".product-compare-choice input");
  await act(async () => button(`View ${products[1].title}`).click());
  const details = element.querySelector("dialog[open]")!;
  await act(async () =>
    details
      .querySelector<HTMLInputElement>(".store-detail-actions .product-compare-choice input")!
      .click(),
  );
  await act(async () => details.dispatchEvent(new Event("cancel", { cancelable: true })));
  expect(options[1].checked).toBe(true);
  await act(async () => options[3].click());
  const compare = button("Compare selected products");
  await act(async () => {
    compare.focus();
    compare.click();
  });
  const dialog = element.querySelector("dialog[open]")!;
  expect(dialog.querySelector(".commerce-comparison")?.textContent).toContain(products[1].title);
  expect(dialog.querySelector(".commerce-comparison")?.textContent).toContain(products[3].title);
  await act(async () =>
    dialog
      .querySelector<HTMLButtonElement>(`[aria-label="Next product from ${products[1].title}"]`)!
      .click(),
  );
  expect(dialog.textContent).toContain(products[2].title);
  expect(dialog.textContent).toContain(products[3].title);
  await act(async () =>
    dialog.querySelector<HTMLButtonElement>(`[aria-label="View ${products[2].title}"]`)!.click(),
  );
  expect(dialog.querySelector(".commerce-product")?.textContent).toContain(products[2].title);
  await act(async () => button("Back to comparison").click());
  expect(dialog.querySelector(".commerce-comparison")).toBeTruthy();
  await act(async () => dialog.dispatchEvent(new Event("cancel", { cancelable: true })));
  expect(element.querySelector("dialog[open]")).toBeNull();
  expect(client.sendLive).toHaveBeenCalledTimes(1);
  expect(element.querySelectorAll(".chat-turn.assistant .commerce-product")).toHaveLength(4);
});

it.each(["compare", "basket"] as const)(
  "renders a %s reply as an inline comparison table",
  async (action) => {
    const products = SAMPLE_PRODUCTS.slice(0, 2);
    vi.mocked(client.sendLive).mockResolvedValueOnce({
      message_id: 2,
      reply: "Here is the comparison.",
      commerce: {
        action,
        products: action === "compare" ? products : [],
        basket_comparison: action === "basket" ? products : undefined,
        preferences: { active_task_id: 1, tasks: [{ id: 1, query: "moisturizer", filters: {} }] },
      },
    });
    await act(async () => root.render(<CommerceDemo />));
    await submitText("Compare these products");
    const table = element.querySelector(".chat-turn.assistant .commerce-comparison table");
    expect(table?.textContent).toContain(products[0].title);
    expect(table?.textContent).toContain(products[1].title);
    expect(element.textContent).not.toContain("Open comparison");
    expect(element.querySelector("dialog[open]")).toBeNull();
  },
);

it("keeps scoped routes live and sends every request with the selected section", async () => {
  sessionStorage.setItem("querix-commerce-mode-v1", "sample");
  vi.mocked(client.sendLive).mockResolvedValue({
    message_id: 2,
    reply: "Who is this for?",
    commerce: { action: "clarify", products: [], preferences: { tasks: [] } },
  });
  await act(async () => root.render(<CommerceDemo storefront="clothing" />));
  expect(client.liveStatus).toHaveBeenCalledWith("clothing");
  expect(client.connectLive).toHaveBeenCalledWith("clothing");
  expect(client.loadCatalog).toHaveBeenCalledWith("clothing");
  expect(element.querySelector('a[aria-current="page"]')?.getAttribute("href")).toBe("/clothing");
  expect(element.textContent).not.toContain("Try sample");
  const button = [...element.querySelectorAll<HTMLButtonElement>("button")].find((item) =>
    item.textContent?.includes("A cotton shirt"),
  )!;
  await act(async () => button.click());
  expect(client.sendLive).toHaveBeenCalledWith(
    "A cotton shirt for men under $40",
    expect.any(String),
    expect.any(Function),
    expect.any(AbortSignal),
    "clothing",
    "test-session",
  );
});
it("offers a handoff with only the literal request and prefills the destination", async () => {
  vi.mocked(client.connectLive).mockResolvedValue({
    sessionId: "beauty-session",
    preferences: { tasks: [] },
    messages: [
      {
        id: 2,
        role: "assistant",
        content: "Continue in clothing.",
        commerce: {
          action: "handoff",
          products: [],
          preferences: { tasks: [] },
          handoff: {
            targets: [
              {
                storefront_id: "clothing",
                label: "Clothing",
                href: "/clothing",
                message: "shirt under $40",
              },
            ],
          },
        },
      },
    ],
  });
  await act(async () => root.render(<CommerceDemo storefront="beauty" />));
  const link = element.querySelector<HTMLAnchorElement>(".chat-handoffs a")!;
  expect(link.getAttribute("href")).toBe("/clothing");
  link.addEventListener("click", (event) => event.preventDefault());
  await act(async () => link.click());
  const transfer = JSON.parse(sessionStorage.getItem("querix-transfer-clothing")!);
  expect(Object.keys(transfer).sort()).toEqual(["expires", "message"]);
  expect(transfer.message).toBe("shirt under $40");
  vi.mocked(client.connectLive).mockResolvedValue({
    sessionId: "clothing-session",
    preferences: { tasks: [] },
    messages: [],
  });
  await act(async () => root.render(<CommerceDemo key="clothing" storefront="clothing" />));
  expect(element.querySelector("textarea")?.value).toBe("shirt under $40");
  expect(element.textContent).toContain("Review it below");
  expect(client.sendLive).not.toHaveBeenCalled();
});
it("does not restore a pending message from another section", async () => {
  sessionStorage.setItem(
    "querix-commerce-pending-v1-beauty",
    JSON.stringify({ sessionId: "test-session", key: "beauty-request", message: "shampoo" }),
  );
  await act(async () => root.render(<CommerceDemo storefront="footwear" />));
  expect(element.querySelector(".chat-turn.user")).toBeNull();
  expect(element.textContent).not.toContain("Recover response");
});

const testUser = {
  id: "user-1",
  name: "Test shopper",
  role: "user" as const,
  enabled: 1,
  must_change_password: 0,
  storefronts: ["clothing", "footwear"] as const,
  created_at: 0,
  last_login: null,
};
const savedChat = (id: string, title = `Chat ${id}`) => ({
  id,
  title,
  updated_at: new Date().toISOString(),
  storefront_id: "clothing" as const,
});
const restoredChat = (id: string, content = `Message in ${id}`): Conversation => ({
  sessionId: `browser-${id}`,
  conversationId: id,
  preferences: { tasks: [] },
  messages: [
    { id: `${id}-1`, role: "user", content },
    { id: `${id}-2`, role: "assistant", content: "Here are some ideas." },
  ],
});
async function renderPortal(openHistory = true) {
  await act(async () =>
    root.render(
      <PortalContext.Provider value={{ ...testUser, storefronts: [...testUser.storefronts] }}>
        <CommerceDemo storefront="clothing" />
      </PortalContext.Provider>,
    ),
  );
  if (openHistory) await act(async () => button("Show history").click());
}
function button(label: string) {
  const match = [...element.querySelectorAll<HTMLButtonElement>("button")].find(
    (item) =>
      item.getAttribute("aria-label") === label ||
      (item.textContent?.trim() === label && !item.closest(".chat-history-menu")),
  );
  if (!match) throw new Error(`Button not found: ${label}`);
  return match;
}
async function chooseConversationOption(label: string) {
  const menu = element.querySelector<HTMLDetailsElement>(".shop-results-header .store-chat-menu")!;
  await act(async () => menu.querySelector("summary")!.click());
  expect(menu.open).toBe(true);
  await act(async () => button(label).click());
  expect(menu.open).toBe(false);
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

it("loads account history automatically, groups dates and marks the restored chat", async () => {
  vi.mocked(client.connectLive).mockResolvedValue(restoredChat("active"));
  vi.mocked(client.listLive).mockResolvedValue({
    conversations: [
      savedChat("active", "Cotton shirts"),
      { ...savedChat("older"), updated_at: "2020-01-01T12:00:00Z" },
    ],
  });
  await renderPortal();
  expect(client.listLive).toHaveBeenCalledWith("clothing", 0);
  expect(button("Open chat: Cotton shirts").getAttribute("aria-current")).toBe("true");
  expect(element.querySelector('[aria-label="Today"]')).not.toBeNull();
  expect(element.querySelector('[aria-label="Older"]')).not.toBeNull();
  expect(element.querySelector('a[href="/beauty"]')).toBeNull();
  expect(element.querySelector('a[href="/footwear"]')).not.toBeNull();
  const departments = element.querySelector('[aria-label="History by department"]')!;
  expect(departments.querySelector("[aria-current=page]")?.textContent).toBe("Clothing");
  expect(departments.querySelector('a[href="/footwear?history=open"]')).not.toBeNull();
  expect(departments.querySelector('a[href="/beauty?history=open"]')).toBeNull();
  await act(async () => button("Hide history").click());
  expect(element.querySelector(".chat-history-sidebar")).toBeNull();
  await act(async () => button("Show history").click());
  expect(button("Open chat: Cotton shirts")).toBeTruthy();
});

it("opens the selected department’s history from a history link", async () => {
  const previous = window.location.href;
  window.history.replaceState(null, "", "/footwear?history=open");
  try {
    vi.mocked(client.listLive).mockResolvedValue({
      conversations: [{ ...savedChat("shoes", "Running shoes"), storefront_id: "footwear" }],
    });
    await act(async () =>
      root.render(
        <PortalContext.Provider value={{ ...testUser, storefronts: [...testUser.storefronts] }}>
          <CommerceDemo storefront="footwear" />
        </PortalContext.Provider>,
      ),
    );
    expect(button("Open chat: Running shoes")).toBeTruthy();
    expect(client.listLive).toHaveBeenCalledWith("footwear", 0);
  } finally {
    window.history.replaceState(null, "", previous);
  }
});

it("shows history loading and errors locally, then retries without replacing the chat", async () => {
  const page = deferred<Awaited<ReturnType<typeof client.listLive>>>();
  vi.mocked(client.listLive).mockReturnValueOnce(page.promise);
  vi.mocked(client.connectLive).mockResolvedValue(restoredChat("active"));
  await renderPortal();
  expect(element.querySelector(".chat-history-status")?.textContent).toContain("Loading");
  expect(element.textContent).not.toContain("A place for your finds");
  await act(async () => page.reject(new Error("History unavailable")));
  expect(element.querySelector(".chat-history-error")?.textContent).toContain(
    "History unavailable",
  );
  expect(element.querySelector(".chat-composer .commerce-error")).toBeNull();
  expect(element.querySelector(".chat-user-bubble")?.textContent).toBe("Message in active");
  vi.mocked(client.listLive).mockResolvedValue({ conversations: [savedChat("active")] });
  await act(async () => button("Try again").click());
  expect(element.querySelector(".chat-history-error")).toBeNull();
  expect(button("Open chat: Chat active")).toBeTruthy();
});

it("prevents overlapping pagination, deduplicates rows and advances by server row count", async () => {
  const first = Array.from({ length: 50 }, (_, i) => savedChat(String(i)));
  const second = [first[49], ...Array.from({ length: 49 }, (_, i) => savedChat(String(i + 50)))];
  const page = deferred<Awaited<ReturnType<typeof client.listLive>>>();
  vi.mocked(client.listLive)
    .mockResolvedValueOnce({ conversations: first })
    .mockReturnValueOnce(page.promise);
  await renderPortal();
  const more = button("Load older conversations");
  await act(async () => {
    more.click();
    more.click();
  });
  expect(client.listLive).toHaveBeenCalledTimes(2);
  expect(client.listLive).toHaveBeenLastCalledWith("clothing", 50);
  await act(async () => page.resolve({ conversations: second }));
  expect(element.querySelectorAll(".chat-history-item")).toHaveLength(99);
  vi.mocked(client.listLive).mockResolvedValueOnce({ conversations: [] });
  await act(async () => button("Load older conversations").click());
  expect(client.listLive).toHaveBeenLastCalledWith("clothing", 100);
  expect(element.querySelector(".chat-history-more")).toBeNull();
});

it("switches chats once, clears temporary UI and scrolls even for equal message counts", async () => {
  vi.mocked(client.connectLive).mockResolvedValue(restoredChat("active"));
  vi.mocked(client.listLive).mockResolvedValue({
    conversations: [savedChat("active"), savedChat("other")],
  });
  const opening = deferred<unknown>();
  vi.mocked(client.openLive).mockReturnValueOnce(opening.promise);
  await renderPortal();
  await chooseConversationOption("Saved searches");
  await act(async () =>
    element.querySelector(".chat-thread")!.dispatchEvent(new Event("scroll", { bubbles: true })),
  );
  await act(async () => {
    button("Open chat: Chat other").click();
    button("Open chat: Chat active").click();
  });
  expect(client.openLive).toHaveBeenCalledTimes(1);
  expect(element.querySelector(".chat-opening")?.textContent).toContain("Opening conversation");
  vi.mocked(client.connectLive).mockResolvedValueOnce(restoredChat("other"));
  await act(async () => opening.resolve({}));
  expect(element.querySelector(".chat-user-bubble")?.textContent).toBe("Message in other");
  expect(element.querySelector(".shop-workspace")?.getAttribute("data-view")).toBe("results");
  expect(button("Open chat: Chat other").getAttribute("aria-current")).toBe("true");
  expect(element.querySelector(".chat-context")).toBeNull();
  expect(document.activeElement).toBe(element.querySelector(".store-turn-query"));
  expect(element.querySelector(".chat-history-sidebar")).not.toBeNull();
});

it("ignores history responses from before a chat transition", async () => {
  vi.mocked(client.connectLive).mockResolvedValueOnce(restoredChat("active"));
  const stale = deferred<Awaited<ReturnType<typeof client.listLive>>>();
  vi.mocked(client.listLive)
    .mockReturnValueOnce(stale.promise)
    .mockResolvedValue({ conversations: [savedChat("fresh")] });
  await renderPortal();
  vi.mocked(client.connectLive).mockResolvedValueOnce(restoredChat("new"));
  await chooseConversationOption("New chat");
  await act(async () => stale.resolve({ conversations: [savedChat("stale")] }));
  expect(element.textContent).not.toContain("Chat stale");
  expect(button("Open chat: Chat fresh")).toBeTruthy();
  expect(client.newLive).toHaveBeenCalledWith("clothing");
  expect(client.deleteLive).not.toHaveBeenCalled();
});

it("refreshes history after sending, starting a chat and confirmed deletion", async () => {
  await renderPortal();
  vi.mocked(client.sendLive).mockResolvedValue({
    message_id: 2,
    reply: "What size?",
    commerce: { action: "clarify", products: [], preferences: { tasks: [] } },
  });
  vi.mocked(client.listLive).mockResolvedValue({
    conversations: [savedChat("test-session", "Cotton shirt")],
  });
  const starter = [...element.querySelectorAll<HTMLButtonElement>(".chat-starters button")][0];
  await act(async () => starter.click());
  expect(button("Open chat: Cotton shirt").getAttribute("aria-current")).toBe("true");
  vi.mocked(client.connectLive).mockResolvedValue(restoredChat("new"));
  await chooseConversationOption("New chat");
  expect(client.newLive).toHaveBeenCalledTimes(1);
  await chooseConversationOption("Delete chat");
  expect(client.deleteLive).not.toHaveBeenCalled();
  expect(element.querySelector("dialog")?.open).toBe(true);
  await act(async () => button("Keep conversation").click());
  expect(client.deleteLive).not.toHaveBeenCalled();
  await chooseConversationOption("Delete chat");
  vi.mocked(client.listLive).mockResolvedValue({ conversations: [] });
  vi.mocked(client.connectLive).mockResolvedValue({
    sessionId: "empty",
    messages: [],
    preferences: { tasks: [] },
  });
  await act(async () => element.querySelector<HTMLButtonElement>("dialog .portal-danger")!.click());
  expect(client.deleteLive).toHaveBeenCalledWith("clothing");
  expect(element.querySelector(".chat-history-item")).toBeNull();
  expect(element.querySelector(".chat-history-empty")).not.toBeNull();
  expect(client.listLive).toHaveBeenCalledTimes(4);
});

it("prevents sending to an unseen conversation when restoration fails after opening", async () => {
  vi.mocked(client.connectLive)
    .mockResolvedValueOnce(restoredChat("active"))
    .mockRejectedValueOnce(new Error("Restore interrupted"));
  vi.mocked(client.listLive).mockResolvedValue({ conversations: [savedChat("other")] });
  await renderPortal();
  await act(async () => button("Open chat: Chat other").click());
  expect(element.querySelector("textarea")?.disabled).toBe(true);
  expect(element.querySelector(".chat-user-bubble")).toBeNull();
  expect(element.textContent).toContain("Restore interrupted");
  vi.mocked(client.connectLive).mockResolvedValueOnce(restoredChat("other"));
  await act(async () => button("Reconnect & restore").click());
  expect(element.querySelector("textarea")?.disabled).toBe(false);
  expect(element.querySelector(".chat-user-bubble")?.textContent).toBe("Message in other");
});

it("opens mobile history as a modal drawer and closes it after selecting a chat", async () => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query.includes("max-width"),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  vi.mocked(client.listLive).mockResolvedValue({ conversations: [savedChat("other")] });
  await renderPortal(false);
  expect(element.querySelector(".chat-history-sidebar")).toBeNull();
  await act(async () => button("Show history").click());
  expect(element.querySelector<HTMLDialogElement>(".chat-history-drawer")?.open).toBe(true);
  await act(async () =>
    element.querySelector("dialog")!.dispatchEvent(new Event("cancel", { cancelable: true })),
  );
  expect(element.querySelector(".chat-history-drawer")).toBeNull();
  expect(document.activeElement).toBe(button("Show history"));
  await act(async () => button("Show history").click());
  vi.mocked(client.connectLive).mockResolvedValueOnce(restoredChat("other"));
  await act(async () => button("Open chat: Chat other").click());
  expect(element.querySelector(".chat-history-drawer")).toBeNull();
  expect(element.querySelector(".chat-user-bubble")?.textContent).toBe("Message in other");
});

it("retries the failed history page and retries refresh from the first page", async () => {
  const first = Array.from({ length: 50 }, (_, i) => savedChat(String(i)));
  vi.mocked(client.listLive)
    .mockResolvedValueOnce({ conversations: first })
    .mockRejectedValueOnce(new Error("Page unavailable"));
  await renderPortal();
  await act(async () => button("Load older conversations").click());
  expect(element.querySelectorAll(".chat-history-item")).toHaveLength(50);
  vi.mocked(client.listLive).mockResolvedValueOnce({
    conversations: Array.from({ length: 50 }, (_, i) => savedChat(String(i + 50))),
  });
  await act(async () => button("Try again").click());
  expect(client.listLive).toHaveBeenLastCalledWith("clothing", 50);
  expect(element.querySelectorAll(".chat-history-item")).toHaveLength(100);
  vi.mocked(client.listLive).mockRejectedValueOnce(new Error("Refresh unavailable"));
  await act(async () => button("Refresh history").click());
  vi.mocked(client.listLive).mockResolvedValueOnce({ conversations: [savedChat("fresh")] });
  await act(async () => button("Try again").click());
  expect(client.listLive).toHaveBeenLastCalledWith("clothing", 0);
  expect(element.querySelectorAll(".chat-history-item")).toHaveLength(1);
});

it("keeps a conversation from an older page visible and selected after opening it", async () => {
  const conversations = Array.from({ length: 52 }, (_, i) => savedChat(String(i)));
  vi.mocked(client.listLive).mockImplementation(async (_storefront, offset = 0) => ({
    conversations: conversations.slice(offset, offset + 50),
  }));
  await renderPortal();
  await act(async () => button("Load older conversations").click());
  vi.mocked(client.connectLive).mockResolvedValueOnce(restoredChat("51"));
  await act(async () => button("Open chat: Chat 51").click());
  expect(element.querySelectorAll(".chat-history-item")).toHaveLength(52);
  expect(button("Open chat: Chat 51").getAttribute("aria-current")).toBe("true");
  expect(client.listLive).toHaveBeenLastCalledWith("clothing", 50);
});

it("keeps repeated New chat clicks local while the current chat is empty", async () => {
  await renderPortal();
  const menu = element.querySelector<HTMLDetailsElement>(".shop-results-header .store-chat-menu")!;
  const summary = menu.querySelector("summary")!;
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
  try {
    for (let i = 0; i < 4; i++) {
      await act(async () => {
        summary.focus();
        summary.click();
        // A pending focus change must leave the reopened menu open.
        vi.advanceTimersToNextFrame();
      });
      expect(menu.open).toBe(true);
      await act(async () => button("New chat").click());
      expect(menu.open).toBe(false);
    }
  } finally {
    vi.useRealTimers();
  }
  expect(client.newLive).not.toHaveBeenCalled();
  expect(client.startLive).not.toHaveBeenCalled();
  expect(client.connectLive).toHaveBeenCalledTimes(1);
  expect(element.querySelector(".chat-welcome")).not.toBeNull();
});

it("lists the saved prompts and jumps to their original results without reopening the session", async () => {
  const first = shoeReply(2, "79.99");
  const second = shoeReply(4, "49.99");
  first.commerce.products = [
    { ...SAMPLE_PRODUCTS[0], price: { currency: "USD", amount: "79.99" } },
  ];
  second.commerce.products = [
    { ...SAMPLE_PRODUCTS[1], price: { currency: "USD", amount: "49.99" } },
  ];
  const saved = restoredChat("active");
  vi.mocked(client.connectLive).mockResolvedValue({
    ...saved,
    preferences: second.commerce.preferences,
    messages: [
      { id: 1, role: "user", content: "Running shoes under $80" },
      { id: 2, role: "assistant", content: first.reply, commerce: first.commerce },
      { id: 3, role: "user", content: "Under $50 instead" },
      { id: 4, role: "assistant", content: second.reply, commerce: second.commerce },
    ],
  });
  vi.mocked(client.listLive).mockResolvedValue({ conversations: [savedChat("active")] });
  await renderPortal();

  const requests = element.querySelector(".chat-history-requests")!;
  expect([...requests.querySelectorAll("button")].map((item) => item.textContent)).toEqual([
    "Running shoes under $80",
    "Under $50 instead",
  ]);
  await act(async () => button("Hide requests in Chat active").click());
  expect(requests.hasAttribute("hidden")).toBe(true);
  await act(async () => button("Show requests in Chat active").click());
  await act(async () => button("Running shoes under $80").click());
  const early = element.querySelector("#shopping-turn-1")!;
  const current = element.querySelector("#shopping-turn-3")!;
  expect(document.activeElement).toBe(early.querySelector("h3"));
  expect(early.querySelector(".commerce-product")?.textContent).toContain("$79.99");
  expect(current.querySelector(".commerce-product")?.textContent).toContain("$49.99");
  expect(button("Running shoes under $80").getAttribute("aria-current")).toBe("location");
  expect(client.connectLive).toHaveBeenCalledTimes(1);
  expect(client.openLive).not.toHaveBeenCalled();
  expect(client.sendLive).not.toHaveBeenCalled();

  const scroll = element.querySelector(".shop-results-scroll")!;
  vi.spyOn(scroll, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 100, 900, 500));
  const earlyBox = vi.spyOn(early, "getBoundingClientRect");
  const currentBox = vi.spyOn(current, "getBoundingClientRect");
  earlyBox.mockReturnValue(new DOMRect(0, -660, 900, 815));
  currentBox.mockReturnValue(new DOMRect(0, 155, 900, 800));
  await act(async () => scroll.dispatchEvent(new Event("scroll")));
  expect(button("Under $50 instead").getAttribute("aria-current")).toBe("location");
  expect(button("Running shoes under $80").hasAttribute("aria-current")).toBe(false);
  expect(current.hasAttribute("data-current")).toBe(true);
  expect(document.activeElement).toBe(early.querySelector("h3"));

  earlyBox.mockReturnValue(new DOMRect(0, 110, 900, 750));
  currentBox.mockReturnValue(new DOMRect(0, 860, 900, 800));
  await act(async () => scroll.dispatchEvent(new Event("scroll")));
  expect(button("Running shoes under $80").getAttribute("aria-current")).toBe("location");
  expect(button("Under $50 instead").hasAttribute("aria-current")).toBe(false);

  await act(async () => button("Jump to latest request").click());
  expect(document.activeElement).toBe(current.querySelector("h3"));
});

it("recognizes the current saved chat even though its browser session ID differs", async () => {
  vi.mocked(client.connectLive).mockResolvedValue(restoredChat("active"));
  vi.mocked(client.listLive).mockResolvedValue({ conversations: [savedChat("active")] });
  await renderPortal();
  await act(async () => button("Open chat: Chat active").click());
  expect(client.openLive).not.toHaveBeenCalled();
  expect(client.connectLive).toHaveBeenCalledTimes(1);
  expect(button("Open chat: Chat active").getAttribute("aria-current")).toBe("true");
});

it("separates verified empty chats and confirms row deletion without switching the current chat", async () => {
  const blank = { ...savedChat("blank", "Querix shopping demo"), is_empty: true };
  vi.mocked(client.connectLive).mockResolvedValue(restoredChat("active"));
  vi.mocked(client.listLive).mockResolvedValue({
    conversations: [savedChat("active", "Querix shopping demo"), blank],
  });
  await renderPortal();
  expect(element.querySelector(".chat-empty-conversations")).toBeNull();
  await act(async () => button("Manage history").click());
  const emptySection = element.querySelector<HTMLDetailsElement>(".chat-empty-conversations")!;
  expect(emptySection.open).toBe(true);
  expect(emptySection.textContent).toContain("Empty chats (1)");
  expect(element.querySelectorAll(".chat-history-group .chat-history-item")).toHaveLength(1);
  expect(element.querySelector(".chat-history-group .chat-history-label")?.textContent).toContain(
    "Untitled chat",
  );
  const removeBlank = emptySection.querySelector<HTMLButtonElement>(".chat-history-menu button")!;
  await act(async () => removeBlank.click());
  expect(client.deleteSavedLive).not.toHaveBeenCalled();
  await act(async () => button("Keep conversation").click());
  expect(client.deleteSavedLive).not.toHaveBeenCalled();
  await act(async () => removeBlank.click());
  vi.mocked(client.listLive).mockResolvedValue({ conversations: [savedChat("active")] });
  await act(async () => element.querySelector<HTMLButtonElement>("dialog .portal-danger")!.click());
  expect(client.deleteSavedLive).toHaveBeenCalledWith("blank", "clothing");
  expect(client.openLive).not.toHaveBeenCalled();
  expect(client.newLive).not.toHaveBeenCalled();
  expect(client.connectLive).toHaveBeenCalledTimes(1);
  expect(element.querySelector(".chat-user-bubble")?.textContent).toBe("Message in active");
  expect(element.querySelector(".chat-empty-conversations")).toBeNull();
});

it("deletes the active saved chat into an unsaved draft without creating a replacement", async () => {
  vi.mocked(client.connectLive).mockResolvedValue(restoredChat("active"));
  vi.mocked(client.listLive).mockResolvedValue({ conversations: [savedChat("active")] });
  await renderPortal();
  await act(async () => button("Delete chat: Chat active").click());
  vi.mocked(client.deleteSavedLive).mockResolvedValueOnce({ deleted: true, active: true });
  vi.mocked(client.connectLive).mockResolvedValueOnce({
    sessionId: "new-draft",
    messages: [],
    preferences: { tasks: [] },
  });
  vi.mocked(client.listLive).mockResolvedValue({ conversations: [] });
  await act(async () => element.querySelector<HTMLButtonElement>("dialog .portal-danger")!.click());
  expect(element.querySelector(".chat-welcome")).not.toBeNull();
  await chooseConversationOption("New chat");
  expect(client.startLive).not.toHaveBeenCalled();
  expect(client.newLive).not.toHaveBeenCalled();
  expect(client.deleteLive).not.toHaveBeenCalled();
});

it("keeps chats and their messages when row deletion fails", async () => {
  vi.mocked(client.connectLive).mockResolvedValue(restoredChat("active"));
  vi.mocked(client.listLive).mockResolvedValue({
    conversations: [savedChat("active"), savedChat("older")],
  });
  vi.mocked(client.deleteSavedLive).mockRejectedValueOnce(new Error("Delete unavailable"));
  await renderPortal();
  await act(async () => button("Delete chat: Chat older").click());
  await act(async () => element.querySelector<HTMLButtonElement>("dialog .portal-danger")!.click());
  expect(element.querySelector("dialog")).toBeNull();
  expect(element.querySelector(".commerce-error")?.textContent).toContain("Delete unavailable");
  expect(button("Open chat: Chat older")).toBeTruthy();
  expect(element.querySelector(".chat-user-bubble")?.textContent).toBe("Message in active");
});

it("reuses the first saved conversation and message key after a failed first turn", async () => {
  vi.mocked(client.sendLive)
    .mockRejectedValueOnce(new Error("Temporary interruption"))
    .mockResolvedValueOnce({
      message_id: 2,
      reply: "Which size?",
      commerce: { action: "clarify", products: [], preferences: { tasks: [] } },
    });
  await renderPortal();
  await act(async () => element.querySelector<HTMLButtonElement>(".chat-starters button")!.click());
  expect(client.startLive).toHaveBeenCalledTimes(1);
  const operation = vi.mocked(client.sendLive).mock.calls[0];
  await act(async () => button("Retry").click());
  expect(client.startLive).toHaveBeenCalledTimes(1);
  expect(vi.mocked(client.sendLive).mock.calls[1].slice(0, 2)).toEqual(operation.slice(0, 2));
  expect(element.querySelectorAll(".chat-turn.user")).toHaveLength(1);
  expect(element.querySelectorAll(".chat-turn.assistant")).toHaveLength(1);
});

async function submitText(text: string) {
  const input = element.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    input.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}
function shoeReply(id: number, budget: string) {
  return {
    message_id: id,
    reply: `Shoes at ${budget}`,
    commerce: {
      action: "recommend",
      products: SAMPLE_PRODUCTS.slice(0, 1),
      preferences: {
        active_task_id: 1,
        tasks: [
          {
            id: 1,
            query: "Running shoes",
            filters: { max_price: budget, attributes: { size: "US 9" } },
          },
        ],
      },
    },
  };
}
it("accepts a correction while finding products, suppresses stale cards and preserves the size", async () => {
  let finish!: (reply: client.LiveReply) => void;
  let corrected!: (reply: client.LiveReply) => void;
  vi.mocked(client.sendLive)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          corrected = resolve;
        }),
    );
  await act(async () => root.render(<CommerceDemo storefront="footwear" />));
  await submitText("Running shoes under $100 in size US 9");
  expect(element.querySelector("textarea")!.disabled).toBe(false);
  await submitText("Wait, under $50, same size");
  expect(element.textContent).toContain("You · Queued");
  expect(client.sendLive).toHaveBeenCalledTimes(1);
  const pending = JSON.parse(sessionStorage.getItem("querix-commerce-pending-v1-footwear")!);
  await act(async () => finish(shoeReply(2, "99.99")));
  expect(client.sendLive).toHaveBeenCalledTimes(2);
  expect(vi.mocked(client.sendLive).mock.calls[1].slice(0, 2)).toEqual([
    "Wait, under $50, same size",
    pending.following[0].key,
  ]);
  expect(
    element.querySelector(".chat-turn.assistant details:not([open]) summary")?.textContent,
  ).toBe("Earlier response");
  await act(async () => corrected(shoeReply(4, "49.99")));
  expect(element.querySelector('[aria-label="Edit maximum price: 49.99"]')).toBeTruthy();
  expect(element.querySelector('[aria-label="Edit size: US 9"]')).toBeTruthy();
  expect(sessionStorage.getItem("querix-commerce-pending-v1-footwear")).toBeNull();
  vi.mocked(client.sendLive).mockResolvedValueOnce(shoeReply(6, "99.99"));
  await act(async () => button("Undo maximum price change").click());
  expect(vi.mocked(client.sendLive).mock.calls.at(-1)?.[0]).toBe(
    "For task 1, set maximum price to $99.99",
  );
});
it("pins queued references beyond option five to the visible cards in task seven", async () => {
  let finish!: (reply: client.LiveReply) => void;
  const first = shoeReply(2, "99.99");
  const provisional = {
    ...first.commerce,
    preferences: {
      ...first.commerce.preferences,
      active_task_id: 7,
      tasks: [{ ...first.commerce.preferences.tasks[0], id: 7 }],
    },
    products: Array.from({ length: 10 }, (_, index) => ({
      ...SAMPLE_PRODUCTS[0],
      product_id: "amazon:B" + String(index + 1).padStart(9, "0"),
      title: "Running shoe " + (index + 1),
      display_position: index + 1,
    })),
  };
  vi.mocked(client.sendLive)
    .mockImplementationOnce(
      (_text, _key, emit) =>
        new Promise((resolve) => {
          finish = resolve;
          emit({ type: "commerce", commerce: provisional });
        }),
    )
    .mockResolvedValueOnce(shoeReply(4, "79.99"))
    .mockResolvedValueOnce(shoeReply(6, "79.99"));
  await act(async () => root.render(<CommerceDemo storefront="footwear" />));
  await submitText("Show 10 running shoes");
  expect(element.querySelectorAll(".commerce-product")).toHaveLength(10);
  await submitText("Details about option 7 in task 7");
  await submitText("Compare 8 and 10 in task 7");
  await act(async () => finish({ ...first, commerce: provisional }));
  expect(vi.mocked(client.sendLive).mock.calls.map((call) => call[0])).toEqual([
    "Show 10 running shoes",
    "Details about option 7 in task 7 (referring to amazon:B000000007 in task 7)",
    "Compare 8 and 10 in task 7 (referring to amazon:B000000008 and amazon:B000000010 in task 7)",
  ]);
});
it("shows every card and sends the chosen batch size and a similar-item follow-up to the right task", async () => {
  const products = Array.from({ length: 20 }, (_, index) => ({
    ...SAMPLE_PRODUCTS[0],
    product_id: "amazon:B" + String(index + 1).padStart(9, "0"),
    title: "Jacket " + (index + 1),
    display_position: index + 1,
  }));
  const preferences = {
    active_task_id: 7,
    tasks: [
      { id: 2, query: "shirts", filters: {} },
      { id: 7, query: "jackets", filters: {} },
    ],
  };
  const initial = {
    action: "multi",
    preferences,
    products: products.slice(0, 13),
    groups: [
      {
        task_id: 2,
        query: "shirts",
        action: "recommend",
        products: products.slice(10, 13),
        reply: "Shirt results",
      },
      {
        task_id: 7,
        query: "jackets",
        action: "recommend",
        products: products.slice(0, 10),
        reply: "Jacket results",
        search: { page_size: 10 },
      },
    ],
  };
  vi.mocked(client.connectLive).mockResolvedValueOnce({
    sessionId: "test-session",
    conversationId: "test-chat",
    preferences,
    messages: [{ id: 2, role: "assistant", content: "First results", commerce: initial }],
  });
  const next = { action: "recommend", preferences, products, search: { page_size: 20 } };
  vi.mocked(client.sendLive)
    .mockResolvedValueOnce({ message_id: 4, reply: "More jackets", commerce: next })
    .mockResolvedValueOnce({
      message_id: 8,
      reply: "Similar jackets",
      commerce: { ...next, products: products.slice(13) },
    });
  await act(async () => root.render(<CommerceDemo storefront="clothing" />));
  const jackets = element.querySelector('section[aria-label="jackets"]')!;
  expect(jackets.querySelectorAll(".chat-product-grid .commerce-product")).toHaveLength(10);
  expect(jackets.textContent).toContain("10 options in this batch");
  expect(element.querySelector('section[aria-label="shirts"]')?.textContent).toContain(
    "3 options in this batch",
  );
  const select = jackets.querySelector<HTMLSelectElement>("select")!;
  expect(select.value).toBe("10");
  expect(select.options).toHaveLength(20);
  await act(async () => {
    select.value = "20";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await act(async () => button("Show 20 more").click());
  expect(vi.mocked(client.sendLive).mock.calls[0][0]).toBe("Show me 20 more options for task 7");
  const latest = [...element.querySelectorAll('section[aria-label="jackets"]')].at(-1)!;
  expect(latest.querySelectorAll(".chat-product-grid .commerce-product")).toHaveLength(20);
  expect(latest.textContent).toContain("20 options in this batch");
  expect(element.querySelector(".chat-user-bubble")?.textContent).toBe(
    "Show me 20 more options for jackets.",
  );
  await act(async () =>
    latest.querySelector<HTMLButtonElement>('[aria-label="View Jacket 7"]')!.click(),
  );
  const dialog = element.querySelector("dialog[open]")!;
  expect(dialog.querySelector(".commerce-product")?.textContent).toContain("Jacket 7");
  await act(async () =>
    dialog.querySelector<HTMLButtonElement>('[aria-label="Next product from Jacket 7"]')!.click(),
  );
  expect(dialog.querySelector(".commerce-product")?.textContent).toContain("Jacket 8");
  expect(client.sendLive).toHaveBeenCalledTimes(1);
  await act(async () =>
    dialog
      .querySelector<HTMLButtonElement>('[aria-label="Find products similar to Jacket 8"]')!
      .click(),
  );
  expect(vi.mocked(client.sendLive).mock.calls[1][0]).toBe("More like amazon:B000000008 in task 7");
  expect([...element.querySelectorAll(".chat-user-bubble")].at(-1)?.textContent).toBe(
    "Show me options like Jacket 8.",
  );
});
it("recovers the original key before draining queued edits after a reload", async () => {
  sessionStorage.setItem(
    "querix-commerce-pending-v1-footwear",
    JSON.stringify({
      sessionId: "test-session",
      key: "first-key",
      message: "Shoes",
      following: [{ message: "Under $50", key: "follow-key" }],
    }),
  );
  vi.mocked(client.sendLive)
    .mockResolvedValueOnce(shoeReply(2, "99.99"))
    .mockResolvedValueOnce(shoeReply(4, "49.99"));
  await act(async () => root.render(<CommerceDemo storefront="footwear" />));
  expect(element.textContent).not.toContain("Recover response");
  expect(vi.mocked(client.sendLive).mock.calls.map((c) => c[1])).toEqual([
    "first-key",
    "follow-key",
  ]);
});

it.each(["beauty", "clothing", "fashion", "footwear"] as const)(
  "removes one saved preference and offers undo in %s",
  async (section) => {
    const previous = shoeReply(2, "49.99");
    vi.mocked(client.connectLive).mockResolvedValueOnce({
      sessionId: "test-session",
      conversationId: "test-chat",
      preferences: previous.commerce.preferences,
      messages: [
        { id: 2, role: "assistant", content: "Earlier results", commerce: previous.commerce },
      ],
    });
    const updated = shoeReply(4, "49.99");
    Reflect.deleteProperty(updated.commerce.preferences.tasks[0].filters.attributes, "size");
    vi.mocked(client.sendLive)
      .mockResolvedValueOnce(updated)
      .mockResolvedValueOnce(shoeReply(6, "49.99"));
    await act(async () => root.render(<CommerceDemo storefront={section} />));
    await act(async () => button("Edit size: US 9").click());
    await act(async () => button("Remove").click());
    expect(vi.mocked(client.sendLive).mock.calls[0][0]).toBe("For task 1, remove size");
    expect(element.querySelector('[aria-label="Edit size: US 9"]')).toBeNull();
    await act(async () => button("Undo size change").click());
    expect(vi.mocked(client.sendLive).mock.calls[1][0]).toBe("For task 1, set size to US 9");
    expect(element.querySelector('[aria-label="Edit maximum price: 49.99"]')).toBeTruthy();
  },
);
it("keeps the visible card identity when a shopper refers to a position during an update", async () => {
  const first = shoeReply(2, "49.99");
  first.commerce.products = [
    { ...SAMPLE_PRODUCTS[0], product_id: "amazon:B000000001" },
    { ...SAMPLE_PRODUCTS[1], product_id: "amazon:B000000002" },
  ];
  vi.mocked(client.connectLive).mockResolvedValueOnce({
    sessionId: "test-session",
    conversationId: "test-chat",
    preferences: first.commerce.preferences,
    messages: [{ id: 2, role: "assistant", content: "Two options", commerce: first.commerce }],
  });
  let finish!: (reply: client.LiveReply) => void;
  vi.mocked(client.sendLive)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockResolvedValueOnce(shoeReply(6, "24.99"));
  await act(async () => root.render(<CommerceDemo storefront="footwear" />));
  await submitText("Under $25 instead");
  await submitText("Does the second one come in wide?");
  await act(async () => finish(shoeReply(4, "24.99")));
  expect(vi.mocked(client.sendLive).mock.calls[1][0]).toContain("amazon:B000000002 in task 1");
});

it("clears comparison choices when a new batch replaces the displayed products", async () => {
  const preferences = { active_task_id: 1, tasks: [{ id: 1, query: "moisturizer", filters: {} }] };
  const reply = (offset: number) => ({
    message_id: offset + 2,
    reply: "Here are your options.",
    commerce: {
      action: "recommend",
      products: SAMPLE_PRODUCTS.slice(offset, offset + 3),
      preferences,
    },
  });
  vi.mocked(client.sendLive).mockResolvedValueOnce(reply(0)).mockResolvedValueOnce(reply(3));
  await act(async () => root.render(<CommerceDemo storefront="beauty" />));
  await submitText("Moisturizer");
  await act(async () =>
    element.querySelector<HTMLInputElement>(".shop-results .product-compare-choice input")!.click(),
  );
  expect(element.querySelector(".product-compare-tray")?.textContent).toContain("1 of 5 selected");
  await submitText("Show me more");
  expect(element.querySelector(".product-compare-tray")).toBeNull();
  expect(element.querySelectorAll(".shop-results input:checked")).toHaveLength(0);
});

it("opens and archives saved searches using their stable task IDs", async () => {
  const preferences = {
    active_task_id: 7,
    tasks: [{ id: 7, query: "shirt", filters: { max_price: "39.99" } }],
    archived_tasks: [{ id: 2, query: "jacket" }],
  };
  vi.mocked(client.connectLive).mockResolvedValue({
    sessionId: "test-session",
    messages: [],
    preferences,
  });
  vi.mocked(client.sendLive).mockResolvedValue({
    message_id: 2,
    reply: "Archived.",
    commerce: { action: "preferences", products: [], preferences },
  });
  await act(async () => root.render(<CommerceDemo storefront="clothing" />));
  await chooseConversationOption("Saved searches · 1");
  expect(element.querySelector(".saved-search-archive")?.textContent).toContain("jacket");
  await act(async () => button("Archive search for shirt").click());
  expect(vi.mocked(client.sendLive).mock.calls[0][0]).toBe("Archive task 7");
  await chooseConversationOption("Saved searches · 1");
  await act(async () =>
    element.querySelector<HTMLButtonElement>(".saved-search-archive button")!.click(),
  );
  expect(vi.mocked(client.sendLive).mock.calls[1][0]).toBe("Back to task 2");
});

it("adds a missing budget from the filter controls without losing task identity", async () => {
  const preferences = { active_task_id: 7, tasks: [{ id: 7, query: "shirt", filters: {} }] };
  vi.mocked(client.connectLive).mockResolvedValue({
    sessionId: "test-session",
    messages: [],
    preferences,
  });
  vi.mocked(client.sendLive).mockResolvedValue({
    message_id: 2,
    reply: "Updated.",
    commerce: { action: "preferences", products: [], preferences },
  });
  await act(async () => root.render(<CommerceDemo storefront="clothing" />));
  const select = element.querySelector<HTMLSelectElement>('[aria-label="Add a shopping filter"]')!;
  await act(async () => {
    select.value = "maximum price";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  const input = element.querySelector<HTMLInputElement>(".shopping-filter-edit input")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "35");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () =>
    element
      .querySelector(".shopping-filter-edit")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );
  expect(vi.mocked(client.sendLive).mock.calls[0][0]).toBe("For task 7, set maximum price to $35");
});

it("preserves earlier cards and details when a refined search has no matches", async () => {
  const first = shoeReply(2, "49.99");
  vi.mocked(client.sendLive)
    .mockResolvedValueOnce(first)
    .mockResolvedValueOnce({
      ...first,
      message_id: 4,
      commerce: { ...first.commerce, action: "details" },
    })
    .mockResolvedValueOnce({
      message_id: 6,
      reply: "No listings match that budget. Try a higher maximum.",
      commerce: { ...first.commerce, products: [] },
    });
  await act(async () => root.render(<CommerceDemo storefront="footwear" />));
  await submitText("Running shoes");
  await submitText("Details about the first");
  await act(async () => button("View listing details").click());
  expect(element.querySelector("dialog[open] .commerce-product")).not.toBeNull();
  await act(async () =>
    element.querySelector<HTMLButtonElement>('[aria-label="Close product details"]')!.click(),
  );
  await submitText("Under $1 instead");
  const turns = element.querySelectorAll(".store-timeline > .store-turn");
  expect(turns).toHaveLength(3);
  expect(turns[0].querySelectorAll(".commerce-product")).toHaveLength(1);
  expect(turns[1].textContent).toContain("View listing details");
  expect(turns[2].querySelectorAll(".commerce-product")).toHaveLength(0);
  expect(turns[2].textContent).toContain("No listings match that budget");
});

it("shows real browse products on the home view and only the assigned department links", async () => {
  await act(async () =>
    root.render(
      <PortalContext.Provider value={{ ...testUser, storefronts: ["clothing", "beauty"] }}>
        <CommerceDemo storefront="clothing" homeDepartments={["clothing", "beauty"]} />
      </PortalContext.Provider>,
    ),
  );
  expect(element.querySelector(".store-hero h1")?.textContent).toBe("Shop everyday essentials");
  expect(
    [...element.querySelectorAll<HTMLAnchorElement>(".store-departments a")].map(
      (link) => link.pathname,
    ),
  ).toEqual(["/clothing", "/beauty"]);
  expect(element.querySelectorAll(".store-browse .commerce-product")).toHaveLength(4);
  expect(element.querySelector(".store-navigation [aria-current=page]")?.getAttribute("href")).toBe(
    "/demo/commerce",
  );
  expect(client.startLive).not.toHaveBeenCalled();
});

it("starts with browsing and collapsed history, then connects store search to the assistant", async () => {
  await renderPortal(false);
  expect(element.querySelector(".chat-history-sidebar")).toBeNull();
  expect(element.querySelector(".shop-workspace")?.getAttribute("data-view")).toBe("results");
  expect(element.querySelectorAll(".store-browse .commerce-product")).toHaveLength(4);
  expect(client.startLive).not.toHaveBeenCalled();
  expect(client.sendLive).not.toHaveBeenCalled();
  vi.mocked(client.sendLive).mockResolvedValue(shoeReply(2, "49.99"));
  const input = element.querySelector<HTMLInputElement>('[aria-label="Search the store"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
      input,
      "Cotton shirts under $40",
    );
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () =>
    element
      .querySelector(".store-search")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );
  expect(client.sendLive).toHaveBeenCalledWith(
    "Cotton shirts under $40",
    expect.any(String),
    expect.any(Function),
    expect.any(AbortSignal),
    "clothing",
    "test-session",
  );
  expect(element.querySelector(".shop-workspace")?.getAttribute("data-view")).toBe("results");
  expect(input.value).toBe("Cotton shirts under $40");
  expect(element.querySelectorAll(".shop-results .commerce-product").length).toBeGreaterThan(0);
});

it("keeps cart commands from entering product search through either input", async () => {
  const products = SAMPLE_PRODUCTS.slice(0, 4);
  const preferences = {
    tasks: [{ id: 1, query: "cotton shirts for men", filters: {} }],
    active_task_id: 1,
  };
  const searchResult = { action: "recommend", products, preferences };
  vi.mocked(client.sendLive).mockResolvedValue({
    message_id: 2,
    reply: "Four cotton shirts.",
    commerce: searchResult,
  });
  const changes: Record<string, unknown>[] = [];
  const initialCart = [products[0], products[2]].map((product, index) => ({
    product_id: product.product_id,
    title: product.title,
    storefront: "clothing",
    product,
    sku: `DEMO-${product.product_id.slice(7)}-${index.toString().padStart(16, "0")}`,
    quantity: 1,
    available_quantity: 2,
    options: { size: "S" },
    unit_price: "20.00",
    line_total: "20.00",
  }));
  let cart: typeof initialCart = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/shop/chat")) {
        const body = JSON.parse(String(init?.body));
        changes.push(body);
        cart = body.empty_cart ? [] : initialCart;
        return Response.json({
          message_id: body.empty_cart ? 6 : 4,
          reply: body.empty_cart ? "Your cart is empty." : "Added to your cart.",
          commerce: {
            action: "basket",
            products: [],
            preferences,
            basket_source: "cart",
            basket_items: cart,
          },
        });
      }
      if (url.endsWith("/shop"))
        return Response.json({
          cart,
          wishlist: [],
          cart_count: cart.length,
          subtotal: cart.length ? "40.00" : "0.00",
          currency: "USD",
        });
      return Response.json({ products });
    }),
  );

  await renderPortal(false);
  await submitText("Cotton shirts for men");
  await submitText("add 1 and 3 to the cart");
  expect(changes[0]).toMatchObject({
    changes: initialCart.map(({ product_id }) => ({ action: "add", product_id })),
  });
  expect(button("Open cart, 2 items")).toBeTruthy();
  await submitText("empty 1,2,3,4 items in teh cart remoe it");
  expect(element.textContent).toContain("Your cart has 2 items.");
  expect(changes).toHaveLength(1);

  const search = element.querySelector<HTMLInputElement>('[aria-label="Search the store"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
      search,
      "empty the cart ",
    );
    search.dispatchEvent(new Event("input", { bubbles: true }));
    element
      .querySelector(".store-search")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  expect(element.querySelector("dialog h2")?.textContent).toBe("Empty your cart?");
  expect(changes).toHaveLength(1);
  await act(async () => button("Cancel").click());
  expect(button("Open cart, 2 items")).toBeTruthy();
  await submitText("empty the cart ");
  await act(async () => button("Empty cart").click());
  expect(changes[1]).toMatchObject({ empty_cart: true, message: "empty the cart" });
  expect(button("Open cart, 0 items")).toBeTruthy();
  expect(client.sendLive).toHaveBeenCalledTimes(1);
  expect(element.textContent).toContain("Four cotton shirts.");
});

it("lets the shopper click Send after a clarification and adds the three shown products", async () => {
  const products = SAMPLE_PRODUCTS.slice(0, 3);
  const preferences = {
    active_task_id: 1,
    tasks: [
      { id: 1, query: "shampoo", filters: {} },
      { id: 2, query: "moisturizer", filters: {} },
    ],
  };
  const groups = [
    {
      task_id: 1,
      query: "Add 1 product from shampoo",
      action: "recommend",
      reply: "",
      products: products.slice(0, 1),
    },
    {
      task_id: 2,
      query: "2 from moisturizer",
      action: "recommend",
      reply: "",
      products: products.slice(1),
    },
  ];
  vi.mocked(client.connectLive).mockResolvedValueOnce({
    sessionId: "browser-beauty",
    conversationId: "beauty",
    preferences,
    messages: [
      { role: "user", id: 1, content: "add 1 product from shampoo and 2 from moisturizer" },
      {
        role: "assistant",
        id: 2,
        content: "I found three results.",
        commerce: { action: "multi", products, groups, preferences },
      },
      { role: "user", id: 3, content: "add them to teh car" },
      {
        role: "assistant",
        id: 4,
        content: "Which product do you mean?",
        commerce: { action: "clarify", products: [], preferences },
      },
    ],
  });
  const cartRequests: Record<string, unknown>[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/shop/chat")) {
        cartRequests.push(JSON.parse(String(init?.body)));
        return Response.json({
          message_id: 6,
          reply: "Added to your cart.",
          commerce: { action: "basket", products: [], preferences, basket_source: "cart" },
        });
      }
      if (url.endsWith("/shop"))
        return Response.json({
          cart: [],
          wishlist: [],
          cart_count: 0,
          subtotal: "0.00",
          currency: "USD",
        });
      return Response.json({ products });
    }),
  );
  await act(async () =>
    root.render(
      <PortalContext.Provider value={{ ...testUser, storefronts: ["beauty"] }}>
        <CommerceDemo storefront="beauty" />
      </PortalContext.Provider>,
    ),
  );

  await submitText("add the other product to the cart");
  expect(element.querySelector(".store-basket-alert")?.textContent).toContain("Which product");
  const input = element.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(
      input,
      "add them to the cart",
    );
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(element.querySelector(".store-basket-alert")).toBeNull();
  const send = button("Send message");
  expect(send.disabled).toBe(false);
  await act(async () => send.click());
  expect(cartRequests).toEqual([
    expect.objectContaining({
      result_id: 2,
      changes: products.map(({ product_id }) => ({ action: "add", product_id })),
    }),
  ]);
  expect(client.sendLive).not.toHaveBeenCalled();
  expect(element.textContent).toContain("Added to your cart.");
  expect(input.disabled).toBe(false);
  expect(element.querySelector('[aria-label="Result groups"]')).toBeNull();
});

it("renders clarifications in their own turns without moving earlier cards", async () => {
  const clarify = {
    message_id: 2,
    reply: "The catalog counts customer ratings.",
    commerce: { action: "clarify", products: [], preferences: { tasks: [] } },
  };
  vi.mocked(client.sendLive)
    .mockResolvedValueOnce(clarify)
    .mockResolvedValueOnce(shoeReply(4, "49.99"))
    .mockResolvedValueOnce({ ...clarify, message_id: 6 });
  await renderPortal(false);
  const resultNote = () => element.querySelector(".shop-results .shop-update-note")?.textContent;
  await submitText("At least ten written reviews");
  expect(resultNote()).toBeUndefined();
  expect(
    element.querySelector(".store-turn:last-child .store-result-reply")?.textContent,
  ).toContain(clarify.reply);
  expect(element.querySelector(".store-turn:last-child .commerce-product")).toBeNull();
  await submitText("Cotton shirts");
  expect(resultNote()).toBeUndefined();
  await submitText("Only those with at least ten written reviews");
  expect(resultNote()).toContain("Showing your previous results.");
  expect(element.querySelector(".store-results-pane")?.hasAttribute("hidden")).toBe(false);
  expect(
    element.querySelector(".store-turn:last-child .store-result-reply")?.textContent,
  ).toContain(clarify.reply);
  expect(element.querySelector(".store-turn:last-child .commerce-product")).toBeNull();
  expect(element.querySelectorAll(".store-search-results .commerce-product")).toHaveLength(1);
});

it("operates the in-page conversation from the results header and restores focus when closed", async () => {
  await renderPortal(false);
  const toggle = button("Expand conversation");
  const composer = element.querySelector("textarea")!;
  expect(composer.closest("[hidden]")).toBeNull();
  expect(composer.disabled).toBe(false);
  const results = element.querySelector(".shop-results")!;
  const scroll = results.querySelector(".shop-results-scroll")!;
  scroll.scrollTop = 140;
  expect(results.querySelector(".chat-composer-dock")?.contains(composer)).toBe(true);
  expect(results.querySelector("#shop-chat")?.contains(composer)).toBe(false);
  expect(composer.closest("main")).toBe(results);
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  const header = results.querySelector(".shop-results-header")!;
  const menu = header.querySelector<HTMLDetailsElement>(".store-chat-menu")!;
  const menuTrigger = menu.querySelector("summary")!;
  expect(results.querySelector("#shop-chat")?.getAttribute("aria-label")).toBe("Shopping chat");
  expect(results.querySelector("#shop-chat h2")?.textContent).not.toContain("Interactive Commerce");
  await act(async () => menuTrigger.click());
  expect(menu.open).toBe(true);
  await act(async () =>
    menuTrigger.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Escape" })),
  );
  expect(menu.open).toBe(false);
  expect(document.activeElement).toBe(menuTrigger);

  expect(header.contains(toggle)).toBe(true);
  await act(async () => toggle.click());
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(element.querySelector(".shop-results")).toBe(results);
  expect(results.querySelector(".store-results-pane")?.hasAttribute("hidden")).toBe(true);
  await act(async () => button("Back to results").click());
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(results.querySelector(".store-results-pane")?.hasAttribute("hidden")).toBe(false);
  expect(scroll.scrollTop).toBe(140);
  await act(async () => toggle.click());
  await act(async () =>
    composer.dispatchEvent(
      new KeyboardEvent("keydown", {
        bubbles: true,
        key: "Escape",
      }),
    ),
  );
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(toggle);
  expect(scroll.scrollTop).toBe(140);
  expect(element.querySelector("textarea")).toBe(composer);
  expect(composer.closest("[hidden]")).toBeNull();
});

it("automatically displays every retrieved card and offers catalog filter values", async () => {
  const products = Array.from({ length: 16 }, (_, index) => ({
    product_id: `amazon:B${String(index + 1).padStart(9, "0")}`,
    title: `Cotton shirt ${index + 1}`,
    price: { amount: String(14 + index), currency: "USD" },
    attributes: {
      size: { value: index % 2 ? "M" : "S" },
      color: { value: index % 2 ? "Blue" : "White" },
    },
  }));
  const task = { id: 7, query: "cotton shirt", filters: { max_price: "29.99" } };
  const first = {
    action: "recommend",
    products,
    preferences: { tasks: [task], active_task_id: 7 },
  };
  const message = "Cotton shirts under $30";
  vi.mocked(client.sendLive)
    .mockResolvedValueOnce({ message_id: 2, reply: "Here are 16 options.", commerce: first })
    .mockResolvedValueOnce({
      message_id: 4,
      reply: "Here are the blue shirts.",
      commerce: {
        ...first,
        products: products.filter((item) => item.attributes.color.value === "Blue"),
        preferences: {
          active_task_id: 7,
          tasks: [{ ...task, filters: { ...task.filters, attributes: { color: "Blue" } } }],
        },
      },
    });
  await renderPortal(false);
  expect(element.querySelector(".shop-workspace")?.getAttribute("data-view")).toBe("results");
  await submitText(message);
  expect(element.querySelector(".shop-workspace")?.getAttribute("data-view")).toBe("results");
  expect(element.querySelectorAll(".store-search-results .commerce-product")).toHaveLength(16);
  expect(element.textContent).not.toContain("View 16 results");
  expect(element.querySelector(".shop-results-header")?.textContent).toContain("16 results");
  const dropdown = (name: string) =>
    [...element.querySelectorAll<HTMLSelectElement>(".store-facets select")].find((select) =>
      select.labels?.[0]?.textContent?.startsWith(name),
    )!;
  expect(element.querySelector('button[aria-label="Remove maximum price 29.99"]')).toBeTruthy();
  expect(dropdown("Minimum rating").value).toBe("");
  const colorOptions = () => [...dropdown("Color").options].map((option) => option.value);
  expect(colorOptions()).toEqual(["", "Blue", "White"]);
  expect([...dropdown("Size").options].map((option) => option.value)).toEqual(["", "M", "S"]);
  expect(dropdown("Maximum price").value).toBe("29.99");
  expect(dropdown("Scent")).toBeUndefined();
  const filters = element.querySelector<HTMLButtonElement>(".store-filter-toggle")!;
  expect(filters.getAttribute("aria-expanded")).toBe("false");
  await act(async () => filters.click());
  expect(filters.getAttribute("aria-expanded")).toBe("true");

  const sort = element.querySelector<HTMLSelectElement>(".store-result-sort select")!;
  await act(async () => {
    sort.value = "price-desc";
    sort.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(element.querySelector(".store-search-results .commerce-product h3")?.textContent).toBe(
    "Cotton shirt 16",
  );
  expect(client.sendLive).toHaveBeenCalledTimes(1);

  await act(async () => {
    const color = dropdown("Color");
    color.value = "Blue";
    color.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(client.sendLive).toHaveBeenLastCalledWith(
    "For task 7, set color to Blue",
    expect.any(String),
    expect.any(Function),
    expect.any(AbortSignal),
    "clothing",
    "test-session",
  );
  expect(element.querySelectorAll(".store-turn:first-child .commerce-product")).toHaveLength(16);
  expect(element.querySelectorAll(".store-turn:last-child .commerce-product")).toHaveLength(8);
  expect(dropdown("Color").value).toBe("Blue");
  expect(colorOptions()).toEqual(["", "Blue"]);
});

it("keeps the server rating order visible after a manual price sort", async () => {
  const [expensive, topRated] = SAMPLE_PRODUCTS.slice(0, 2).map((product, index) => ({
    ...product,
    price: { amount: index ? "10.00" : "40.00", currency: "USD" },
    rating: { average: index ? 4.9 : 3.8, count: index ? 129 : 17 },
  }));
  const preferences = {
    active_task_id: 7,
    tasks: [{ id: 7, query: "shirts", filters: {} }],
  };
  vi.mocked(client.sendLive)
    .mockResolvedValueOnce({
      message_id: 2,
      reply: "Here are two shirts.",
      commerce: { action: "recommend", products: [expensive, topRated], preferences },
    })
    .mockResolvedValueOnce({
      message_id: 4,
      reply: "Sorted by highest customer rating.",
      commerce: {
        action: "recommend",
        batch_operation: "sort_rating",
        products: [topRated, expensive],
        preferences,
      },
    });
  await renderPortal(false);
  await submitText("Show me shirts");
  const sort = element.querySelector<HTMLSelectElement>(".store-result-sort select")!;
  await act(async () => {
    sort.value = "price-desc";
    sort.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await act(async () => {
    sort.value = "rating-desc";
    sort.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(element.querySelector(".store-search-results .commerce-product h3")?.textContent).toBe(
    topRated.title,
  );
  await submitText("Sort them by highest customer rating.");
  const cards = element.querySelectorAll(".store-turn:last-child .commerce-product");
  expect(cards[0]?.querySelector("h3")?.textContent).toBe(topRated.title);
  expect(cards[0]?.textContent).toContain("4.9 / 5 · 129 historical ratings");
  expect(element.textContent).toContain("Sorted by highest customer rating.");
});

it("summarizes plain recommendations without dropping listing cautions or missing items", async () => {
  const products = SAMPLE_PRODUCTS.slice(0, 3);
  const preferences = {
    active_task_id: 2,
    tasks: [
      { id: 1, query: "shampoo", filters: { max_price: "14.99" } },
      { id: 2, query: "moisturizer", filters: { max_price: "24.99" } },
    ],
  };
  const groups = [
    {
      task_id: 1,
      query: "shampoo",
      action: "recommend",
      reply:
        "Here are 2 options for shampoo. Budget: up to $14.99.\nPrices are historical USD. Inventory is simulated.",
      products: products.slice(0, 2),
    },
    {
      task_id: 2,
      query: "moisturizer",
      action: "recommend",
      reply:
        "Here is 1 option for moisturizer. Budget: up to $24.99.\nPrices are historical USD. Inventory is simulated.",
      products: products.slice(2),
    },
  ];
  const reply = (id: number, matches: typeof groups) => ({
    message_id: id,
    reply: matches
      .map((group) => `Task ${group.task_id} — ${group.query}\n${group.reply}`)
      .join("\n\n"),
    commerce: {
      action: "multi",
      products: matches.flatMap((group) => group.products),
      groups: matches,
      preferences,
    },
  });
  vi.mocked(client.sendLive)
    .mockResolvedValueOnce(reply(2, groups))
    .mockResolvedValueOnce(
      reply(4, [
        {
          ...groups[0],
          reply: "These are partial matches. The listings do not confirm fragrance-free.",
        },
        { ...groups[1], action: "clarify", reply: "Which skin type?", products: [] },
      ]),
    );
  await act(async () => root.render(<CommerceDemo storefront="beauty" />));
  await submitText("Shampoo under $15 and moisturizer under $25");
  const log = element.querySelector(".chat-feed")!;
  expect(log.textContent).toContain(
    "I found 2 options for shampoo up to $14.99 and 1 option for moisturizer up to $24.99.",
  );
  expect(log.textContent).not.toContain("Inventory is simulated");
  expect(element.querySelectorAll(".shop-results .commerce-product")).toHaveLength(3);
  const latest = () => element.querySelector(".store-turn:last-child .store-result-reply");
  expect(latest()?.textContent).toContain("I found 2 options for shampoo");
  await submitText("Make the shampoo fragrance-free and find a moisturizer for my skin");
  expect(latest()?.textContent).toContain("The listings do not confirm fragrance-free.");
  expect(latest()?.textContent).toContain("Which skin type?");
  expect(latest()?.textContent).not.toContain("Inventory is simulated");
});

it("keeps the Beauty conversation connected to its result groups and restores the grid position", async () => {
  const products = SAMPLE_PRODUCTS.slice(0, 4);
  const preferences = {
    active_task_id: 1,
    tasks: [
      { id: 1, query: "moisturizer", filters: { max_price: "24.99" } },
      { id: 2, query: "shampoo", filters: { max_price: "14.99" } },
    ],
  };
  const response = (id: number, cards: typeof products) => ({
    message_id: id,
    reply: "Two groups of products.",
    commerce: {
      action: "multi",
      products: cards,
      preferences,
      groups: [
        {
          task_id: 1,
          query: "moisturizer",
          action: "recommend",
          reply: "Moisturizer results.",
          products: cards.slice(0, 2),
        },
        {
          task_id: 2,
          query: "shampoo",
          action: "recommend",
          reply: "Shampoo results.",
          products: cards.slice(2),
        },
      ],
    },
  });
  vi.mocked(client.sendLive)
    .mockResolvedValueOnce(response(2, products))
    .mockResolvedValueOnce(response(4, products.slice().reverse()));
  await act(async () =>
    root.render(
      <PortalContext.Provider value={{ ...testUser, storefronts: ["beauty"] }}>
        <CommerceDemo storefront="beauty" />
      </PortalContext.Provider>,
    ),
  );
  await submitText("moisturizer and shampoo");
  const scroll = element.querySelector(".shop-results-scroll")!;
  const groups = () =>
    element.querySelectorAll(".store-turn:last-child .chat-product-response:not([hidden])");
  expect(groups()).toHaveLength(2);
  expect(element.querySelector('[aria-label="Result groups"]')).toBeNull();
  expect([...groups()].map((group) => group.getAttribute("aria-label"))).toEqual([
    "moisturizer",
    "shampoo",
  ]);
  scroll.scrollTop = 120;
  const navigation = element.querySelector(".store-result-navigation")!;
  expect(navigation.contains(button("Browse collections"))).toBe(true);
  await act(async () => button("Browse collections").click());
  expect(element.querySelector(".store-browse")).not.toBeNull();
  expect(navigation.contains(button("Back to search results"))).toBe(true);
  expect(navigation.querySelector("summary[aria-label='Conversation options']")).not.toBeNull();
  expect(navigation.contains(button("Expand conversation"))).toBe(true);
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
  try {
    await act(async () => button("Back to search results").click());
    expect(document.activeElement).toBe(element.querySelector(".store-search-heading h2"));
    const input = element.querySelector("textarea")!;
    input.focus();
    await act(async () => vi.advanceTimersToNextFrame());
    expect(document.activeElement).toBe(input);
  } finally {
    vi.useRealTimers();
  }
  expect(scroll.scrollTop).toBe(120);
  expect(element.querySelector(".shop-workspace")?.getAttribute("data-view")).toBe("results");
  await act(async () => button("Browse collections").click());
  await submitText("both with natural ingredients");
  expect(element.querySelector(".store-browse")).toBeNull();
  expect(groups()).toHaveLength(2);
  expect(groups()[0].textContent).toContain(products[3].title);
  expect(client.sendLive).toHaveBeenCalledTimes(2);
});

it("keeps key caveats visible without repeating the answer in a disclosure", async () => {
  const match = shoeReply(2, "49.99");
  const content =
    "The listing calls the upper water-resistant. The sole is made from rubber. " +
    "A padded collar and removable insole are also listed. " +
    "The listing does not confirm that the shoes are waterproof.";
  vi.mocked(client.sendLive)
    .mockResolvedValueOnce(match)
    .mockResolvedValueOnce({
      message_id: 4,
      reply: content,
      commerce: { ...match.commerce, action: "answer" },
    });
  await renderPortal(false);
  await submitText("Running shoes");
  await submitText("Are these waterproof?");
  const answer = element.querySelector(
    ".store-turn:last-child .store-result-reply .chat-response-content",
  )!;
  const short = answer.querySelector(":scope > p")!;
  expect(answer.querySelector("details")).toBeNull();
  expect(short.textContent).toContain("The listing calls the upper water-resistant.");
  expect(short.textContent).toContain("does not confirm that the shoes are waterproof");
  expect(short.textContent).not.toContain("removable insole");
});

it("shows the selected listing quote in the short recommendation with its caveat", async () => {
  const match = shoeReply(2, "49.99");
  const highlight = "Option 2's listing says: “Water-resistant upper. Not waterproof.”";
  const caveat = "These are partial matches; not every listing confirms all your preferences.";
  const reply = `Here are your options. ${highlight} ${caveat}`;
  vi.mocked(client.sendLive).mockResolvedValueOnce({
    ...match,
    reply,
    commerce: {
      ...match.commerce,
      reply,
      answer_generation: {
        method: "selected_listing_highlight",
        evidence: { text: highlight },
      },
    },
  });
  await renderPortal(false);
  await submitText("Running shoes");
  const short = element.querySelector(
    ".store-turn:last-child .store-result-reply .chat-response-content > p",
  )?.textContent;
  expect(short).toContain(caveat);
  expect(short?.split(highlight)).toHaveLength(2);
});

it("loads products while the assistant is still restoring chat history", async () => {
  const history = deferred<Conversation>();
  vi.mocked(client.connectLive).mockReturnValueOnce(history.promise);
  await renderPortal(false);
  expect(element.querySelectorAll(".store-browse .commerce-product")).toHaveLength(4);
  expect(client.startLive).not.toHaveBeenCalled();
  await act(async () =>
    history.resolve({
      sessionId: "test-session",
      messages: [],
      preferences: { tasks: [] },
    }),
  );
});
it("attaches a product question to its stable ID while showing a human-readable message", async () => {
  const first = shoeReply(2, "49.99");
  vi.mocked(client.sendLive)
    .mockResolvedValueOnce(first)
    .mockResolvedValueOnce(shoeReply(4, "49.99"));
  await act(async () => root.render(<CommerceDemo storefront="footwear" />));
  await submitText("Running shoes");
  const product = first.commerce.products[0];
  await act(async () =>
    element.querySelector<HTMLButtonElement>(".store-product-question")!.click(),
  );
  expect(element.querySelector(".store-question-context")?.textContent).toContain(product.title);
  expect(button("Expand conversation").getAttribute("aria-expanded")).toBe("false");
  await submitText("What material is it?");
  expect(vi.mocked(client.sendLive).mock.calls[1][0]).toBe(
    `What material is it? (referring to ${product.product_id} in task ${first.commerce.preferences.active_task_id})`,
  );
  expect([...element.querySelectorAll(".chat-user-bubble")].at(-1)?.textContent).toBe(
    `About ${product.title}: What material is it?`,
  );
  expect(element.querySelector(".store-question-context")).toBeNull();
});
it("keeps shortlist choices after a results update and allows removal", async () => {
  vi.mocked(client.sendLive)
    .mockResolvedValueOnce(shoeReply(2, "49.99"))
    .mockResolvedValueOnce(shoeReply(4, "39.99"));
  await act(async () => root.render(<CommerceDemo storefront="footwear" />));
  await submitText("Running shoes");
  await act(async () => element.querySelector<HTMLButtonElement>(".store-save")!.click());
  await submitText("Cheaper options");
  await act(async () => button("Open shortlist, 1 items").click());
  expect(element.querySelector("dialog .commerce-product")).not.toBeNull();
  await act(async () => element.querySelector<HTMLButtonElement>("dialog .store-save")!.click());
  expect(element.querySelector("dialog")?.textContent).toContain("No saved products yet");
  expect(element.querySelector("dialog .commerce-product")).toBeNull();
});

it("sends shortlist cart requests and selected variants through the conversation", async () => {
  const products = SAMPLE_PRODUCTS.slice(0, 3);
  const product = products[1];
  const sku = "DEMO-B000000001-0000000000000001";
  const withVariant = {
    ...product,
    demo_inventory: {
      source: "simulated_demo" as const,
      version: 1,
      status: "in_stock" as const,
      quantity: 2,
      variants: [{ sku, options: { size: "M" }, quantity: 2, status: "in_stock" as const }],
    },
  };
  const preferences = { tasks: [{ id: 1, query: "shampoo and moisturizer", filters: {} }] };
  vi.mocked(client.liveStatus).mockResolvedValue({ available: true, sales_shortlists: true });
  vi.mocked(client.sendLive)
    .mockResolvedValueOnce({
      message_id: 2,
      reply: "I shortlisted three options.",
      commerce: { action: "multi", products, preferences, sales_shortlist: true },
    })
    .mockResolvedValueOnce({
      message_id: 4,
      reply: "Choose the available variants and I’ll add these items.",
      commerce: {
        action: "clarify",
        products: [],
        preferences,
        sales_variants: [{ product: withVariant, units: 1 }],
      },
    })
    .mockResolvedValueOnce({
      message_id: 6,
      reply: "Added the three products to your cart.",
      commerce: { action: "basket", products: [], preferences, basket_source: "cart" },
    });

  await renderPortal(false);
  await submitText("Show me one shampoo and two moisturizers");
  await submitText("Add all three from my shortlist");
  expect(client.sendLive).toHaveBeenCalledTimes(2);
  const picker = element.querySelector<HTMLSelectElement>("dialog .store-basket-select select")!;
  expect(picker).not.toBeNull();
  await act(async () => {
    picker.value = sku;
    picker.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await act(async () => button("Add selected items").click());
  expect(vi.mocked(client.sendLive).mock.calls.at(-1)?.[6]).toEqual({
    turn_id: 4,
    choices: { [product.product_id]: sku },
  });
  expect(element.textContent).toContain("Added the three products to your cart.");
  expect(element.querySelector("dialog .store-basket-select")).toBeNull();
});

it("sends a cart correction, resolves the line in chat, and refreshes the cart with the results", async () => {
  const [product, alternative] = SAMPLE_PRODUCTS;
  const preferences = { tasks: [{ id: 1, query: "moisturizer", filters: {} }], active_task_id: 1 };
  const line = {
    product_id: product.product_id,
    title: product.title,
    sku: "DEMO-B000000001-0000000000000001",
    storefront: "clothing",
    product,
    quantity: 1,
    available_quantity: 2,
    options: {},
    unit_price: "20.00",
    line_total: "20.00",
  };
  let cart = [line];
  const shop = vi.fn(async (url: string) => {
    if (url.endsWith("/shop"))
      return Response.json({
        cart,
        cart_count: cart.length,
        wishlist: [],
        currency: "USD",
        subtotal: cart.length ? "20.00" : "0.00",
      });
    return Response.json({ products: [product] });
  });
  vi.stubGlobal("fetch", shop);
  vi.mocked(client.liveStatus).mockResolvedValue({ available: true, sales_shortlists: true });
  vi.mocked(client.sendLive)
    .mockResolvedValueOnce({
      message_id: 2,
      reply: "Which cart item should I remove? Reply with its number from your cart.",
      commerce: {
        action: "clarify",
        products: [],
        preferences,
        sales_cart_correction: { color: false },
      },
    })
    .mockImplementationOnce(async () => {
      cart = [];
      return {
        message_id: 4,
        reply: "Removed the moisturizer from your cart. I found a lightweight alternative.",
        commerce: { action: "recommend", products: [alternative], preferences, cart_updated: true },
      };
    });
  await renderPortal(false);
  expect(button("Open cart, 1 items")).toBeTruthy();
  await submitText("Remove it from my cart and show me something lighter");
  expect(button("Open cart, 1 items")).toBeTruthy();
  await submitText("Cart item 1");
  expect(vi.mocked(client.sendLive).mock.calls.map(([message]) => message)).toEqual([
    "Remove it from my cart and show me something lighter",
    "Cart item 1",
  ]);
  expect(button("Open cart, 0 items")).toBeTruthy();
  expect(element.querySelector(".shop-results")?.textContent).toContain(alternative.title);
  expect(shop.mock.calls.some(([url]) => url.endsWith("/shop/chat"))).toBe(false);
});

it("sends the active comparison marks after returning from the table and reports only exhausted photos", async () => {
  const products = SAMPLE_PRODUCTS.slice(0, 4).map((p, i) => ({
    ...p,
    product_id: "amazon:B00000000" + i,
    image_urls: ["https://example.org/a.jpg", "https://example.org/b.jpg"],
  }));
  const preferences = { active_task_id: 1, tasks: [{ id: 1, query: "shirts", filters: {} }] };
  vi.mocked(client.liveStatus).mockResolvedValue({ available: true, sales_shortlists: true });
  vi.mocked(client.sendLive)
    .mockResolvedValueOnce({
      message_id: 2,
      reply: "I found shirts.",
      commerce: { action: "recommend", products, preferences },
    })
    .mockResolvedValueOnce({
      message_id: 4,
      reply: "Here are the selected options.",
      commerce: { action: "compare", products: products.slice(0, 3), preferences },
    });
  await renderPortal(false);
  await submitText("Show me shirts");
  const boxes = element.querySelectorAll<HTMLInputElement>(
    ".store-turn .product-compare-choice input",
  );
  for (const i of [0, 1]) await act(async () => boxes[i].click());
  await act(async () => button("Compare selected products").click());
  const dialog = element.querySelector("dialog[open]")!;
  await act(async () => dialog.dispatchEvent(new Event("cancel", { cancelable: true })));
  await act(async () => boxes[2].click());
  expect(boxes[2].checked).toBe(true);
  const photo = element.querySelector<HTMLImageElement>(".store-turn .commerce-product-image img")!;
  await act(async () => photo.dispatchEvent(new Event("error")));
  expect(photo.src).toBe("https://example.org/b.jpg");
  await act(async () => photo.dispatchEvent(new Event("error")));
  await submitText("Compare the products I marked");
  expect(vi.mocked(client.sendLive).mock.calls.at(-1)?.[8]).toEqual({
    turn_id: 2,
    marked: products.slice(0, 3).map((p) => p.product_id),
    failed_images: [products[0].product_id],
  });
});

it("opens a fresh authorized section search once after a shopper clicks the transfer", async () => {
  sessionStorage.setItem(
    "querix-transfer-beauty",
    JSON.stringify({
      owner: testUser.id,
      message: "can you show some beauty products ?",
      search: true,
      expires: Date.now() + 60000,
    }),
  );
  vi.mocked(client.sendLive).mockResolvedValueOnce({
    message_id: 2,
    reply: "Beauty",
    commerce: { action: "recommend", products: [], preferences: { tasks: [] } },
  });
  await act(async () =>
    root.render(
      <PortalContext.Provider value={{ ...testUser, storefronts: ["clothing", "beauty"] }}>
        <CommerceDemo storefront="beauty" />
      </PortalContext.Provider>,
    ),
  );
  expect(client.sendLive).toHaveBeenCalledTimes(1);
  expect(vi.mocked(client.sendLive).mock.calls[0][0]).toBe("can you show some beauty products ?");
  expect(sessionStorage.getItem("querix-transfer-beauty")).toBeNull();
});

it("requires review for account changes and deduplicates unverified historical fragrance notes", async () => {
  const { sectionSearch } = await import("@/features/commerce/storefronts");
  const { listingNotes } = await import("@/features/commerce/listing-notes");
  expect(sectionSearch("beauty", "Can we switch to Beauty?")).toBe(true);
  expect(sectionSearch("beauty", "Could we move over to the Beauty section please")).toBe(true);
  expect(sectionSearch("beauty", "no beauty products")).toBe(false);
  expect(sectionSearch("beauty", "add these products to my cart")).toBe(false);
  expect(sectionSearch("beauty", "can i have some moisturizers for men...")).toBe(true);
  expect(
    listingNotes(
      ["I hate fragrances", "I hate fragrances and want no smell"].map(
        (x) =>
          "For your concern ‘" +
          x +
          "’: the available listing fields do not explicitly confirm suitability; no matching evidence was found.",
      ),
    ),
  ).toEqual([{ label: "The listing doesn’t confirm a fragrance-free formula.", caution: true }]);
});

it("automatically retries a dropped stream once with the original key", async () => {
  vi.mocked(client.sendLive)
    .mockRejectedValueOnce(new TypeError("Failed to fetch"))
    .mockResolvedValueOnce(shoeReply(2, "34.99"));
  await renderPortal();
  await submitText("Show shoes");
  const attempts = vi.mocked(client.sendLive).mock.calls;
  expect(attempts).toHaveLength(2);
  expect(attempts[0].slice(0, 2)).toEqual(attempts[1].slice(0, 2));
  expect(client.startLive).toHaveBeenCalledTimes(1);
  expect(element.textContent).not.toContain("Recover response");
});
it("stops replaying a broken connection and offers a single retry", async () => {
  vi.mocked(client.sendLive).mockRejectedValue(new TypeError("Failed to fetch"));
  await renderPortal();
  await submitText("Show shirts");
  expect(client.sendLive).toHaveBeenCalledTimes(2);
  expect(button("Retry")).toBeTruthy();
});
it("removes old browse actions when the current page has no more items", async () => {
  const final = shoeReply(4, "34.99");
  vi.mocked(client.sendLive)
    .mockResolvedValueOnce(shoeReply(2, "49.99"))
    .mockResolvedValueOnce({
      ...final,
      commerce: { ...final.commerce, search: { has_more: false } },
    });
  await renderPortal();
  await submitText("Show shoes");
  await act(async () => button("Show more products").click());
  expect(element.textContent).not.toContain("Show more products");
  expect(element.querySelectorAll(".store-turn:first-child .chat-suggestions button")).toHaveLength(
    0,
  );
});

it("waits for an in-flight reply with the same key and no warning", async () => {
  vi.mocked(client.sendLive)
    .mockRejectedValueOnce(new client.CommerceError("Pending", 409, 0.001))
    .mockResolvedValueOnce(shoeReply(2, "34.99"));
  await renderPortal();
  await submitText("Show shoes");
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 25));
  });
  const attempts = vi.mocked(client.sendLive).mock.calls;
  expect(attempts).toHaveLength(2);
  expect(attempts[0].slice(0, 2)).toEqual(attempts[1].slice(0, 2));
  expect(element.querySelector(".commerce-error")).toBeNull();
  expect(client.startLive).toHaveBeenCalledTimes(1);
});
it("lets shoppers dismiss a conflict without replaying or losing the pending operation", async () => {
  vi.mocked(client.sendLive)
    .mockRejectedValueOnce(new client.CommerceError("Changed", 409, 0))
    .mockResolvedValueOnce(shoeReply(2, "34.99"));
  await renderPortal();
  await submitText("Show shoes");
  await act(async () =>
    element.querySelector<HTMLButtonElement>('[aria-label="Dismiss warning"]')!.click(),
  );
  expect(element.querySelector(".commerce-error")).toBeNull();
  expect(client.sendLive).toHaveBeenCalledTimes(1);
  await act(async () => button("Retry pending message").click());
  const attempts = vi.mocked(client.sendLive).mock.calls;
  expect(attempts).toHaveLength(2);
  expect(attempts[0].slice(0, 2)).toEqual(attempts[1].slice(0, 2));
});
