import { sectionSearch } from "@/features/commerce/storefronts";
import { usePortalUser } from "@/features/commerce/portal-context";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  ArrowRight,
  ArrowUp,
  ArrowDown,
  ChevronDown,
  History,
  Maximize2,
  MessageCircle,
  Minimize2,
  MoreHorizontal,
  ShoppingBag,
  LoaderCircle,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Trash2,
  X,
} from "lucide-react";
import {
  connectLive,
  loadCatalog,
  deleteLive,
  deleteSavedLive,
  startLive,
  type SavedConversation,
  newLive,
  openLive,
  liveStatus,
  sendLive,
  CommerceError,
} from "@/features/commerce/client";
import {
  EMPTY_CONVERSATION,
  type CatalogSummary,
  type Commerce,
  STARTERS,
  latestGroups,
  type Conversation,
  type Group,
  type Message,
} from "@/features/commerce/model";
import { sampleTurn } from "@/features/commerce/sample";
import { PortalAccountBar } from "./Portal";
import { CommerceHeader } from "./CommerceChrome";
import { Brand } from "@/components/marketing/Brand";
import { ShoppingFacets, ShoppingFilters } from "./ShoppingFilters";
import { AssistantResponse } from "./AssistantResponse";
import type { ProductSort } from "@/features/commerce/model";
import { SavedSearches } from "./SavedSearches";
import { pinReference, shopperMessage } from "@/features/commerce/display-references";
import { ConversationHistory } from "./ConversationHistory";
import { useConversationHistory } from "./use-conversation-history";
import { PortalDialog } from "./PortalDialog";
import "./commerce.css";
import "./chat.css";
import "./shopping-workspace.css";
import "./storefront.css";
import { StoreHeader, CatalogBrowse, Shortlist } from "./Storefront";
import { ShopContext } from "./ShopContext";
import { BasketDialog, ChatVariantDialog, EmptyCartDialog, VariantDialog } from "./ShopBasket";
import {
  sendShopTurn,
  useShopBasket,
  type VariantRequirement,
} from "@/features/commerce/shop-basket";
import {
  cartCorrectionCommand,
  cartRemovalCommand,
  interpretShopTurn,
  priceBasedCartRemoval,
  type ShopTurn,
} from "@/features/commerce/shop-conversation";
import {
  isCartVariantSelection,
  isSalesResultSort,
  isResultContext,
  type ResultContext,
  type SalesResultSort,
  type CartVariantSelection,
  type Product,
} from "@/features/commerce/model";
import { STOREFRONTS, type StorefrontID } from "@/features/commerce/storefronts";

type Mode = "sample" | "live";
type ProductQuestion = { product: Product; taskId: number };
type Operation = {
  key: string;
  message: string;
  requestText?: string;
  cartVariants?: CartVariantSelection;
  salesResultSort?: SalesResultSort;
  resultContext?: ResultContext;
};
type Pending = Operation & { sessionId?: string; following?: Operation[] };
type ShoppingTurn = {
  id: Message["id"];
  prompt?: string;
  reply?: Message;
  previousGroups: Group[];
};

function turnAnchor(id: Message["id"]) {
  return `shopping-turn-${id}`;
}

const MODE_KEY = "querix-commerce-mode-v1"; // gitleaks:allow -- non-secret browser storage name
function restorePending(sessionId?: string, storageKey = PENDING_KEY): Pending | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
    return value &&
      value.sessionId === sessionId &&
      typeof value.key === "string" &&
      typeof value.message === "string" &&
      (value.requestText === undefined || typeof value.requestText === "string") &&
      (value.cartVariants === undefined || isCartVariantSelection(value.cartVariants)) &&
      (value.resultContext === undefined || isResultContext(value.resultContext)) &&
      (value.salesResultSort === undefined || isSalesResultSort(value.salesResultSort)) &&
      (value.following === undefined ||
        (Array.isArray(value.following) &&
          value.following.every(
            (item: Operation) =>
              item &&
              typeof item.key === "string" &&
              typeof item.message === "string" &&
              (item.requestText === undefined || typeof item.requestText === "string"),
          )))
      ? value
      : null;
  } catch {
    return null;
  }
}
const SAVE_KEY = "querix-commerce-sample-v1";
const PENDING_KEY = "querix-commerce-pending-v1"; // gitleaks:allow -- non-secret browser storage name
function storedSample(): Conversation {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw || raw.length > 1_000_000) return EMPTY_CONVERSATION;
    const value = JSON.parse(raw);
    if (
      value.expires < Date.now() ||
      !Array.isArray(value.state?.messages) ||
      !Array.isArray(value.state?.preferences?.tasks)
    )
      return EMPTY_CONVERSATION;
    // Only restore snapshots created by this version of the sample application.
    if (
      value.state.messages.some(
        (m: { role?: string; content?: string }) =>
          !["user", "assistant"].includes(m.role ?? "") || typeof m.content !== "string",
      )
    )
      return EMPTY_CONVERSATION;
    return value.state;
  } catch {
    return EMPTY_CONVERSATION;
  }
}
// Only the in-flight conflict carries Retry-After. Keep the operation key and
// session unchanged so the server can return the already committed response.
async function checkPending<T>(attempt: () => Promise<T>, signal: AbortSignal) {
  for (let checks = 0; ; checks++) {
    signal.throwIfAborted();
    try {
      return await attempt();
    } catch (error) {
      if (!(
        error instanceof CommerceError &&
        error.status === 409 &&
        error.retryAfter > 0 &&
        error.retryAfter <= 5 &&
        checks < 2
      ))
        throw error;
      signal.throwIfAborted();
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          signal.removeEventListener("abort", abort);
          resolve();
        }, error.retryAfter * 1000);
        function abort() {
          clearTimeout(timer);
          reject(signal.reason);
        }
        signal.addEventListener("abort", abort, { once: true });
      });
    }
  }
}

export function CommerceDemo({
  storefront,
  homeDepartments,
}: {
  storefront?: StorefrontID;
  homeDepartments?: StorefrontID[];
} = {}) {
  const portalUser = usePortalUser();
  const [showHistory, setShowHistory] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("history") === "open",
  );
  const [saved, setSaved] = useState<Product[]>([]);
  const [showSaved, setShowSaved] = useState(false);
  const [resultSort, setResultSort] = useState<ProductSort>("relevance");
  const [question, setQuestion] = useState<ProductQuestion | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const section = storefront ? STOREFRONTS[storefront] : undefined;
  const Workspace = section ? "main" : "div";
  const Thread = section ? "div" : "main";
  const pendingKey = PENDING_KEY + (storefront ? `-${storefront}` : "");
  const starters = section
    ? section.prompts.map((text) => ({ text, label: text, kind: section.label }))
    : STARTERS;
  const [mode, setMode] = useState<Mode>("live");
  const persistentShop = Boolean(section && portalUser && mode === "live");
  const [shopPrompt, setShopPrompt] = useState("");
  const [salesShortlists, setSalesShortlists] = useState(false);
  const [dismissedSalesPicker, setDismissedSalesPicker] = useState<number | null>(null);
  const shopTurnRetry = useRef<{ signature: string; operationId: string } | null>(null);
  const [chatVariantPick, setChatVariantPick] = useState<{
    message: string;
    turn: Extract<ShopTurn, { changes: unknown }>;
    variants: VariantRequirement[];
  } | null>(null);
  const [basketPanel, setBasketPanel] = useState<"cart" | "wishlist" | null>(null);
  const [emptyCart, setEmptyCart] = useState<{ message?: string } | null>(null);
  const [variantPick, setVariantPick] = useState<{ product: Product; move: boolean } | null>(null);
  const [loadingVariant, setLoadingVariant] = useState(false);
  const variantRequest = useRef(false);
  const [state, setState] = useState<Conversation>(EMPTY_CONVERSATION);
  const basket = useShopBasket(persistentShop ? portalUser?.id : undefined, state.conversationId);
  const loadBasket = basket.load;
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(true);
  const [catalog, setCatalog] = useState<CatalogSummary | null>(null);
  const [incoming, setIncoming] = useState<string>();
  const [initialized, setInitialized] = useState(false);
  const [error, setErrorText] = useState("");
  const [dismissed, setDismissed] = useState(false);
  const setError = useCallback((message: string) => {
    setErrorText(message);
    setDismissed(false);
  }, []);
  const [storageNote, setStorageNote] = useState("");
  const [available, setAvailable] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [retryAt, setRetryAt] = useState(0);
  const [streamText, setStreamText] = useState("");
  const [streamCommerce, setStreamCommerce] = useState<Commerce | null>(null);
  const [progress, setProgress] = useState("");
  const [showContext, setShowContext] = useState(false);
  const viewportRoot = useRef<HTMLDivElement>(null);
  const conversationToggle = useRef<HTMLButtonElement>(null);
  const conversationMenu = useRef<HTMLDetailsElement>(null);
  const menuTrigger = useRef<HTMLElement>(null);
  const closePreferences = useRef<HTMLButtonElement>(null);
  const [workspaceView, setWorkspaceView] = useState<"chat" | "results">(
    storefront ? "results" : "chat",
  );
  const [catalogView, setCatalogView] = useState(Boolean(homeDepartments && portalUser));
  const [turnJump, setTurnJump] = useState<{ id: Message["id"] } | null>(null);
  const handledTurnJump = useRef<typeof turnJump>(null);
  const [activeRequestId, setActiveRequestId] = useState<Message["id"]>();
  const [awayFromLatestResult, setAwayFromLatestResult] = useState(false);
  const [awayFromBottom, setAwayFromBottom] = useState(false);
  const inFlight = useRef<Pending | null>(null);
  const queuedReference = useRef<Commerce | null>(null);
  const controller = useRef<AbortController | null>(null);
  const thread = useRef<HTMLDivElement>(null);
  const followTail = useRef(true);
  const landOnReply = useRef(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SavedConversation | null>(null);
  const lock = useRef(true);

  const input = useRef<HTMLTextAreaElement>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const focusResultsHeading = useRef(false);
  const resultsScroll = useRef<HTMLDivElement>(null);
  const pendingResultTurn = useRef<Message["id"] | null>(null);
  const historyReading = useRef(false);
  const resultPositions = useRef(new Map<string, number>());
  const newestFirst = [...state.messages].reverse();
  const latestAssistant = newestFirst.find(
    (message) => message.role === "assistant" && !message.superseded,
  );
  const salesPicker =
    typeof latestAssistant?.id === "number" &&
    latestAssistant.id !== dismissedSalesPicker &&
    latestAssistant.commerce?.sales_variants?.length
      ? { id: latestAssistant.id, variants: latestAssistant.commerce.sales_variants }
      : null;
  const lastResponse = newestFirst.find(
    (message) => message.commerce && message.commerce.action !== "basket",
  );
  const tasks = state.preferences.tasks;
  const visibleContext = useRef<ResultContext | null>(null);
  const resetIndex = newestFirst.findIndex(
    (m) => m.commerce?.shopping_reset || m.commerce?.intent?.intent === "reset",
  );
  const currentTurns = resetIndex < 0 ? newestFirst : newestFirst.slice(0, resetIndex + 1);
  const lastProductResponse = currentTurns.find((message) => message.commerce?.products.length);
  const lastBatch = currentTurns.find(
    (message) =>
      !message.superseded &&
      (message.commerce?.action === "recommend" || message.commerce?.action === "multi"),
  );
  const provisionalBatch =
    streamCommerce?.products.length &&
    (streamCommerce.action === "recommend" || streamCommerce.action === "multi")
      ? streamCommerce
      : null;
  const resultBatch = provisionalBatch ?? lastBatch?.commerce;
  const resultHeading =
    resultBatch?.groups?.length === 1
      ? resultBatch.groups[0].query
      : resultBatch?.groups?.length
        ? undefined
        : resultBatch?.preferences.tasks.find(
            (task) => task.id === resultBatch.preferences.active_task_id,
          )?.query;
  const resultCount = resultBatch?.products.length ?? 0;
  const showCatalog = catalogView || (!state.messages.length && !pending);
  const showCollections = showCatalog && Boolean(portalUser || (initialized && state.sessionId));
  const resultView = showCatalog ? "catalog" : "results";
  const browsingFromChat = showCatalog && Boolean(state.messages.length || pending);
  const searchNeedsReply =
    !busy && Boolean(error || pending || lastResponse?.commerce?.action === "clarify");
  const latestTaskIds = new Set(
    lastBatch ? latestGroups([lastBatch]).map((group) => group.task_id) : [],
  );
  const facetPreferences = {
    ...state.preferences,
    tasks: tasks.filter((task) => latestTaskIds.has(task.id)),
  };
  const showFacets = Boolean(
    portalUser && !showCatalog && resultBatch && facetPreferences.tasks.length,
  );

  function rememberResultPosition() {
    if (workspaceView === "results" && resultsScroll.current && !resultsScroll.current.hidden)
      resultPositions.current.set(resultView, resultsScroll.current.scrollTop);
  }

  function updateResultPosition() {
    rememberResultPosition();
    const scroll = resultsScroll.current;
    if (!scroll || scroll.hidden || showCatalog || workspaceView !== "results") return;

    const viewport = scroll.getBoundingClientRect();
    const latest =
      latestVisibleTurnId == null ? null : document.getElementById(turnAnchor(latestVisibleTurnId));
    const readingOlder = Boolean(
      latest && latest.getBoundingClientRect().top >= viewport.bottom - 24,
    );
    historyReading.current = readingOlder;
    setAwayFromLatestResult(readingOlder);

    // Keep the request active while its reply and product grid pass the reading line.
    const readingLine = viewport.top + Math.min(72, viewport.height * 0.2);
    let lower = 0;
    let upper = requests.length;
    while (lower < upper) {
      const middle = Math.floor((lower + upper) / 2);
      const top = document
        .getElementById(turnAnchor(requests[middle].id))
        ?.getBoundingClientRect().top;
      if (top !== undefined && top <= readingLine) lower = middle + 1;
      else upper = middle;
    }
    setActiveRequestId(requests[Math.max(0, lower - 1)]?.id);
  }

  function openResults() {
    rememberResultPosition();
    focusResultsHeading.current = true;
    setCatalogView(false);
  }

  useLayoutEffect(() => {
    if (resultsScroll.current && workspaceView === "results" && !resultsScroll.current.hidden)
      resultsScroll.current.scrollTop = resultPositions.current.get(resultView) ?? 0;
    if (focusResultsHeading.current) {
      focusResultsHeading.current = false;
      resultsHeading.current?.focus({ preventScroll: true });
    }
  }, [resultView, openingId, workspaceView]);

  function focusComposer() {
    requestAnimationFrame(() => {
      if (!window.matchMedia?.("(pointer: coarse)").matches) {
        input.current?.focus({ preventScroll: true });
      }
    });
  }
  function returnToChat() {
    rememberResultPosition();
    setWorkspaceView("chat");
    focusComposer();
  }

  function closeAssistant() {
    setWorkspaceView("results");
    setShowContext(false);
    if (conversationMenu.current) conversationMenu.current.open = false;
    conversationToggle.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    const viewport = window.visualViewport;
    const root = viewportRoot.current;
    if (!storefront || !viewport || !root) return;
    // The software keyboard can resize the visible viewport without changing dvh.
    const fit = () => {
      if (viewport.scale === 1 && viewport.height < window.innerHeight) {
        root.style.setProperty("--store-visible-height", `${viewport.height}px`);
        root.toggleAttribute("data-keyboard", window.innerHeight - viewport.height > 100);
      } else {
        root.removeAttribute("data-keyboard");
        root.style.removeProperty("--store-visible-height");
      }
    };
    fit();
    viewport.addEventListener("resize", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      root.style.removeProperty("--store-visible-height");
      root.removeAttribute("data-keyboard");
    };
  }, [storefront]);

  const { beforeTurn, latestChoices, requests, turns } = useMemo(() => {
    const choicesByTask = new Map<number, Group>();
    const turns: ShoppingTurn[] = [];
    const beforeTurn = state.messages.map((message) => {
      const previous = [...choicesByTask.values()];
      const turn = turns.at(-1);
      if (message.role === "user") {
        turns.push({
          id: message.id,
          prompt: shopperMessage(message.content, previous),
          previousGroups: previous,
        });
      } else if (turn?.prompt !== undefined && !turn.reply) {
        turn.reply = message;
      } else {
        turns.push({ id: message.id, reply: message, previousGroups: previous });
      }
      if (message.commerce) {
        for (const group of latestGroups([message])) {
          if (group.products.length && group.action !== "compare" && group.action !== "details")
            choicesByTask.set(group.task_id, group);
        }
      }
      return previous;
    });
    const requests = turns.flatMap(({ id, prompt }) =>
      prompt === undefined ? [] : [{ id, label: prompt }],
    );
    return { beforeTurn, latestChoices: [...choicesByTask.values()], requests, turns };
  }, [state.messages]);

  const latestTurnId = turns.at(-1)?.id;
  const pendingKeyForScroll = pending?.key;
  const latestVisibleTurnId = pendingKeyForScroll ?? latestTurnId;
  useLayoutEffect(() => {
    const scroll = resultsScroll.current;
    const jump = turnJump !== handledTurnJump.current ? turnJump : null;
    const id = jump?.id ?? pendingResultTurn.current;
    if (!scroll || openingId || showCatalog || workspaceView !== "results" || id == null) return;
    const turn = document.getElementById(turnAnchor(id));
    if (!turn || !scroll.contains(turn)) return;
    scroll.scrollTop = Math.max(
      0,
      scroll.scrollTop + turn.getBoundingClientRect().top - scroll.getBoundingClientRect().top - 12,
    );
    resultPositions.current.set(resultView, scroll.scrollTop);
    pendingResultTurn.current = null;
    handledTurnJump.current = turnJump;
    if (jump) turn.querySelector<HTMLElement>(".store-turn-query")?.focus({ preventScroll: true });
  }, [
    latestTurnId,
    openingId,
    pendingKeyForScroll,
    resultView,
    showCatalog,
    turnJump,
    workspaceView,
  ]);

  const history = useConversationHistory(
    storefront,
    Boolean(portalUser && initialized && !busy && mode === "live"),
    `${state.sessionId}:${state.conversationId}:${state.messages.length}:${state.messages.at(-1)?.id}`,
  );
  const historyToggle = useRef<HTMLButtonElement>(null);
  function closeHistory() {
    setShowHistory(false);
    historyToggle.current?.focus();
  }
  function resetChatView(closeMobileHistory = true) {
    followTail.current = true;
    landOnReply.current = false;
    setAwayFromBottom(false);
    setDraft("");
    setShopPrompt("");
    setChatVariantPick(null);
    setStreamText("");
    setStreamCommerce(null);
    setProgress("");
    setElapsed(0);
    setRetryAt(0);
    setConfirmDelete(false);
    setShowContext(false);
    setResultSort("relevance");
    resultPositions.current.clear();
    pendingResultTurn.current = null;
    historyReading.current = false;
    setAwayFromLatestResult(false);
    setActiveRequestId(undefined);
    setTurnJump(null);
    setQuestion(null);
    if (closeMobileHistory && window.matchMedia?.("(max-width: 899px)").matches) closeHistory();
  }

  useEffect(() => {
    let disposed = false;
    async function initialize() {
      let requestedSearch: string | undefined;
      try {
        const status = await liveStatus(storefront);
        if (disposed) return;
        setAvailable(status.available);
        setSalesShortlists(status.sales_shortlists === true);
        if (storefront) {
          if (window.location.hash === "#assistant") {
            setCatalogView(false);
            setWorkspaceView("chat");
          }
          try {
            const transfer = JSON.parse(
              sessionStorage.getItem(`querix-transfer-${storefront}`) ?? "null",
            );
            if (
              transfer &&
              typeof transfer.message === "string" &&
              transfer.expires > Date.now() &&
              (!transfer.owner || transfer.owner === portalUser?.id)
            ) {
              setCatalogView(false);
              setWorkspaceView("chat");
              if (
                transfer.search === true &&
                transfer.owner &&
                portalUser?.storefronts.includes(storefront) &&
                sectionSearch(storefront, transfer.message) &&
                !sessionStorage.getItem(pendingKey)
              ) {
                requestedSearch = transfer.message;
              } else {
                setDraft(transfer.message);
                setStorageNote(
                  "Request from another section. Review it below, then send when ready.",
                );
              }
              sessionStorage.removeItem(`querix-transfer-${storefront}`);
            }
          } catch {
            /* Optional browser storage. */
          }
        }

        let preferSample = false;
        try {
          preferSample = sessionStorage.getItem(MODE_KEY) === "sample";
        } catch {
          /* optional storage */
        }
        if (storefront && !status.available)
          throw new Error(
            "Connect the local backend to shop this section. The sample walkthrough is available in the legacy demo.",
          );
        if (!storefront && (!status.available || preferSample)) {
          setMode("sample");
          setState(storedSample());
        } else {
          void loadCatalog(storefront)
            .then((summary) => {
              if (!disposed) setCatalog(summary);
            })
            .catch(() => {
              // The overview count is optional to both browsing and the assistant.
            });
          let restored = await connectLive(storefront);
          if (disposed) return;
          if (requestedSearch && storefront) {
            if (restored.conversationId || restored.messages.length) {
              await newLive(storefront);
              if (disposed) return;
              restored = await connectLive(storefront);
              if (disposed) return;
            }
            if (!restored.messages.length && restored.sessionId) setIncoming(requestedSearch);
            else setDraft(requestedSearch);
          }
          if (storefront) {
            const latestPrompt = [...restored.messages]
              .reverse()
              .find((message) => message.role === "user");
            pendingResultTurn.current = latestPrompt?.id ?? null;
            setActiveRequestId(latestPrompt?.id);
          }
          setState(restored);
          setPending(restorePending(restored.sessionId, pendingKey));
        }
      } catch (cause) {
        if (!disposed)
          setError(
            cause instanceof Error ? cause.message : "Could not connect to the local backend.",
          );
      } finally {
        if (!disposed) {
          lock.current = false;
          setBusy(false);
          setInitialized(true);
        }
      }
    }
    void initialize();
    return () => {
      disposed = true;
    };
  }, [storefront, pendingKey, portalUser, setError]);
  useLayoutEffect(() => {
    const el = thread.current;
    if (!el || (storefront && workspaceView !== "chat") || !followTail.current) return;
    if (!busy && landOnReply.current && state.messages.at(-1)?.role === "assistant") {
      landOnReply.current = false;
      const turns = el.querySelectorAll<HTMLElement>(".chat-turn.assistant");
      const last = turns[turns.length - 1];
      // Short exchanges stay together above the composer. For a long reply,
      // reveal its start and let the shopper read through it.
      if (last && (!storefront || last.offsetHeight > el.clientHeight)) {
        el.scrollTo({
          top:
            el.scrollTop + last.getBoundingClientRect().top - el.getBoundingClientRect().top - 12,
        });
        followTail.current = el.scrollHeight - el.scrollTop - el.clientHeight < 100;
        setAwayFromBottom(!followTail.current);
        return;
      }
    }
    el.scrollTo({ top: el.scrollHeight });
  }, [
    state.sessionId,
    state.messages,
    busy,
    pending,
    streamText,
    streamCommerce,
    storefront,
    workspaceView,
    browsingFromChat,
  ]);
  useEffect(() => {
    const el = thread.current;
    if (!storefront || workspaceView !== "chat" || !el || typeof ResizeObserver === "undefined")
      return;
    const observer = new ResizeObserver(() => {
      if (followTail.current) el.scrollTo({ top: el.scrollHeight });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [storefront, workspaceView]);
  useEffect(() => {
    if (input.current) {
      input.current.style.height = "auto";
      input.current.style.height = `${Math.min(input.current.scrollHeight, 180)}px`;
    }
  }, [draft]);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (!busy || storefront) return;
    const started = Date.now();
    const timer = window.setInterval(
      () => setElapsed(Math.floor((Date.now() - started) / 1000)),
      1000,
    );
    return () => clearInterval(timer);
  }, [busy, storefront]);
  const savePending = useCallback(
    (value: Pending | null) => {
      inFlight.current = value;
      setPending(value);
      try {
        if (value) sessionStorage.setItem(pendingKey, JSON.stringify(value));
        else sessionStorage.removeItem(pendingKey);
      } catch {
        setStorageNote("Retry recovery is available in this tab, but browser storage is disabled.");
      }
    },
    [pendingKey, setPending, setStorageNote],
  );
  async function changeMode(next: Mode) {
    if (lock.current || next === mode) return;
    lock.current = true;
    setBusy(true);
    setElapsed(0);
    setError("");
    setConfirmDelete(false);
    try {
      if (next === "sample") {
        setState(storedSample());
        setPending(null);
      } else {
        const [restored, summary] = await Promise.all([
          connectLive(storefront),
          loadCatalog(storefront),
        ]);
        setState(restored);
        setCatalog(summary);
        setPending(restorePending(restored.sessionId, pendingKey));
      }
      setMode(next);
      try {
        sessionStorage.setItem(MODE_KEY, next);
      } catch {
        /* optional storage */
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not connect to live mode.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const send = useCallback(
    async (
      text: string,
      retry?: Pending,
      subject?: ProductQuestion | null,
      cartVariants?: CartVariantSelection,
      salesResultSort?: SalesResultSort,
    ) => {
      const attachedRequest = subject
        ? `${text} (referring to ${subject.product.product_id} in task ${subject.taskId})`
        : undefined;
      if (attachedRequest && new TextEncoder().encode(attachedRequest).length > 4000) {
        setError("Please shorten your question so the selected product can be included.");
        return;
      }
      if (!text.trim()) return;
      if (new TextEncoder().encode(text).length > 4000) {
        setError("Please keep your message within 4,000 UTF-8 bytes.");
        return;
      }
      if (lock.current) {
        const active = inFlight.current;
        if (
          retry ||
          cartVariants ||
          salesResultSort ||
          !active ||
          !controller.current ||
          controller.current.signal.aborted
        )
          return;
        const visible = streamCommerce?.products.length
          ? streamCommerce
          : (queuedReference.current ?? lastProductResponse?.commerce);
        const requestText = attachedRequest ?? pinReference(text, visible);
        if (!requestText || new TextEncoder().encode(requestText).length > 4000) {
          setError("Name the item or task you mean before sending this follow-up.");
          return;
        }
        queuedReference.current = visible ?? null;
        const next = {
          key: crypto.randomUUID(),
          message: subject ? `About ${subject.product.title}: ${text}` : text,
          requestText,
        };
        if (subject) setQuestion(null);
        savePending({ ...active, following: [...(active.following ?? []), next] });
        followTail.current = true;
        setAwayFromBottom(false);
        setDraft("");
        setStreamText("");
        setStreamCommerce(null);
        setError("");
        return;
      }
      if (pending && !retry) return;
      if (mode === "live" && !state.sessionId) {
        setError("The live session is not connected. Use Reconnect before sending.");
        return;
      }
      if (mode === "live" && Date.now() < retryAt) {
        setError("Please wait a moment before retrying.");
        return;
      }
      lock.current = true;
      followTail.current = true;
      setAwayFromBottom(false);
      setStreamText("");
      setStreamCommerce(null);
      landOnReply.current = true;
      setProgress("One moment…");
      setBusy(true);
      setElapsed(0);
      setError("");
      if (!retry) setDraft("");
      const context = visibleContext.current;
      let operation: Pending = retry ?? {
        ...(context && context.turn_id === lastBatch?.id && isResultContext(context)
          ? { resultContext: context }
          : {}),
        message: subject ? `About ${subject.product.title}: ${text}` : text,
        ...(attachedRequest ? { requestText: attachedRequest } : {}),
        ...(cartVariants ? { cartVariants } : {}),
        ...(salesResultSort ? { salesResultSort } : {}),
        key: crypto.randomUUID(),
        sessionId: state.sessionId,
      };
      if (subject) setQuestion(null);
      if (storefront) {
        setCatalogView(false);
        setWorkspaceView("results");
        setTurnJump(null);
        historyReading.current = false;
        pendingResultTurn.current = operation.key;
      }
      try {
        if (mode === "sample") {
          const next = sampleTurn(state, text);
          pendingResultTurn.current = next.messages.at(-2)?.id ?? null;
          if (storefront) setActiveRequestId(pendingResultTurn.current ?? undefined);
          setState(next);
          try {
            localStorage.setItem(
              SAVE_KEY,
              JSON.stringify({ expires: Date.now() + 86_400_000, state: next }),
            );
          } catch {
            setStorageNote(
              "Browser storage is unavailable. This sample will reset when you refresh.",
            );
          }
        } else {
          savePending(operation);
          controller.current = new AbortController();
          if (!state.conversationId) {
            const started = await startLive(
              operation.message,
              storefront,
              controller.current.signal,
              state.sessionId,
            );
            setState((current) => ({ ...current, conversationId: started.conversation_id }));
          }
          const signal = controller.current.signal;
          while (true) {
            const sendingKey = operation.key;
            const salesOptions: [CartVariantSelection?, SalesResultSort?, ResultContext?] =
              operation.resultContext
                ? [operation.cartVariants, operation.salesResultSort, operation.resultContext]
                : operation.salesResultSort
                  ? [operation.cartVariants, operation.salesResultSort]
                  : operation.cartVariants
                    ? [operation.cartVariants]
                    : [];
            const result = await checkPending(
              () =>
                sendLive(
                  operation.requestText ?? operation.message,
                  operation.key,
                  (event) => {
                    if (
                      signal.aborted ||
                      inFlight.current?.key !== sendingKey ||
                      inFlight.current.following?.length
                    )
                      return;
                    if (event.type === "status" && !storefront) setProgress(event.text);
                    if (event.type === "delta") setStreamText((current) => current + event.text);
                    if (event.type === "commerce") setStreamCommerce(event.commerce);
                  },
                  signal,
                  storefront,
                  state.sessionId,
                  ...salesOptions,
                ),
              signal,
            );
            if (signal.aborted) throw new DOMException("Stopped waiting", "AbortError");
            if (result.commerce.action === "basket" || result.commerce.cart_updated)
              void loadBasket();
            const completed = operation;
            const [next, ...remaining] = inFlight.current?.following ?? [];
            setState((current) =>
              current.messages.some((message) => message.id === result.message_id)
                ? next
                  ? {
                      ...current,
                      messages: current.messages.map((m) =>
                        m.id === result.message_id ? { ...m, superseded: true } : m,
                      ),
                    }
                  : current
                : {
                    sessionId: current.sessionId,
                    conversationId: current.conversationId,
                    preferences: result.commerce.preferences,
                    messages: [
                      ...current.messages,
                      {
                        id: completed.key,
                        role: "user",
                        content: completed.message,
                      },
                      {
                        id: result.message_id,
                        role: "assistant",
                        content: result.reply,
                        commerce: result.commerce,
                        superseded: Boolean(next),
                      },
                    ],
                  },
            );
            if (!next) {
              if (result.commerce.batch_operation) setResultSort("relevance");
              if (storefront && !historyReading.current) {
                pendingResultTurn.current = completed.key;
                setActiveRequestId(completed.key);
              }
              break;
            }
            operation = { ...next, sessionId: completed.sessionId, following: remaining };
            if (storefront && !historyReading.current) pendingResultTurn.current = next.key;
            savePending(operation);
            setStreamText("");
            setStreamCommerce(null);
            setElapsed(0);
            setProgress("Updating your search…");
          }
          savePending(null);
        }
      } catch (cause) {
        // A dropped stream may already have committed. Replay once with the
        // exact same session, body and key, including any queued follow-ups.
        if (
          !retry &&
          !controller.current?.signal.aborted &&
          (cause instanceof TypeError ||
            (cause instanceof CommerceError &&
              [502, 503, 504].includes(cause.status) &&
              !cause.retryAfter))
        ) {
          return;
        }
        if (
          cause instanceof CommerceError &&
          cause.status === 422 &&
          cartRemovalCommand(operation.requestText ?? operation.message)
        )
          savePending(null);
        setError(
          cause instanceof Error && cause.name === "AbortError"
            ? "Stopped waiting. Retry to check your reply."
            : cause instanceof Error
              ? cause.message
              : "Could not complete this message. Please retry.",
        );
        if (cause instanceof CommerceError && cause.retryAfter)
          setRetryAt(Date.now() + cause.retryAfter * 1000);
      } finally {
        lock.current = false;
        setBusy(false);
        controller.current = null;
        queuedReference.current = null;
        setStreamText("");
        setStreamCommerce(null);
        setProgress("");
        if (!storefront) input.current?.focus({ preventScroll: true });
      }
    },
    [
      pending,
      streamCommerce,
      lastProductResponse,
      lastBatch,
      mode,
      retryAt,
      state,
      storefront,
      savePending,
      setError,
      setStreamText,
      setStreamCommerce,
      setProgress,
      setBusy,
      setElapsed,
      setDraft,
      setState,
      setStorageNote,
      setRetryAt,
      setCatalogView,
      loadBasket,
    ],
  );
  useEffect(() => {
    if (!initialized || !incoming || busy || !state.sessionId || pending || lock.current) return;
    setIncoming(undefined);
    void send(incoming);
  }, [initialized, incoming, busy, state.sessionId, pending, send]);
  const recoveredKey = useRef<string | null>(null);
  useEffect(() => {
    if (
      !initialized ||
      busy ||
      error ||
      lock.current ||
      mode !== "live" ||
      !pending ||
      !state.sessionId ||
      pending.sessionId !== state.sessionId ||
      recoveredKey.current === pending.key
    )
      return;
    recoveredKey.current = pending.key;
    void send(pending.message, pending);
  }, [initialized, busy, error, mode, pending, state.sessionId, send]);
  const acceptingFollowups = busy && Boolean(pending);
  const composerDisabled =
    ((busy || Boolean(pending)) && !acceptingFollowups) || (mode === "live" && !state.sessionId);
  const previousPreferences = state.messages
    .filter((m) => m.commerce && m.commerce.action !== "basket")
    .at(-2)?.commerce?.preferences;
  async function reset(remove = true) {
    if (lock.current) return;
    if (
      !remove &&
      mode === "live" &&
      state.sessionId &&
      !state.conversationId &&
      !state.messages.length &&
      !pending
    ) {
      resetChatView();
      return;
    }
    lock.current = true;
    setBusy(true);
    setElapsed(0);
    setError("");
    try {
      if (mode === "live") {
        if (remove) await deleteLive(storefront);
        else await newLive(storefront);
        savePending(null);
        resetChatView();
        // The server's active chat has changed. Do not leave the old chat sendable
        // if restoring the new one fails.
        setState(EMPTY_CONVERSATION);
        const restored = await connectLive(storefront);
        if (!remove && state.conversationId && restored.conversationId === state.conversationId)
          throw new Error("Couldn’t start a new chat. Please try again.");
        setState(restored);
      } else {
        localStorage.removeItem(SAVE_KEY);
      }
      if (mode === "sample") setState(EMPTY_CONVERSATION);
      resetChatView();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not reset the conversation.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function jumpToTurn(id: Message["id"]) {
    rememberResultPosition();
    historyReading.current = id !== latestVisibleTurnId;
    setAwayFromLatestResult(historyReading.current);
    setActiveRequestId(id);
    setTurnJump({ id });
    setCatalogView(false);
    setWorkspaceView("results");
  }
  async function resume(id: string, keepHistoryOpen = false) {
    if (!storefront || lock.current) return;
    if (id === state.conversationId) {
      if (!keepHistoryOpen && window.matchMedia?.("(max-width: 899px)").matches) closeHistory();
      if (latestTurnId != null) jumpToTurn(latestTurnId);
      else returnToChat();
      return;
    }
    lock.current = true;
    setOpeningId(id);
    setBusy(true);
    setElapsed(0);
    setError("");
    try {
      await openLive(id, storefront);
      setCatalogView(false);
      savePending(null);
      resetChatView(!keepHistoryOpen);
      setState(EMPTY_CONVERSATION);
      const restored = await connectLive(storefront);
      setState(restored);
      const latestPrompt = [...restored.messages]
        .reverse()
        .find((message) => message.role === "user");
      if (latestPrompt && !keepHistoryOpen) jumpToTurn(latestPrompt.id);
      else if (restored.messages.length) {
        pendingResultTurn.current = latestPrompt?.id ?? restored.messages.at(-1)?.id ?? null;
        setActiveRequestId(latestPrompt?.id);
        setWorkspaceView("results");
      } else returnToChat();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not open conversation");
    } finally {
      lock.current = false;
      setBusy(false);
      setOpeningId(null);
    }
  }
  async function removeSaved() {
    if (!storefront || !deleteTarget || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await deleteSavedLive(deleteTarget.id, storefront);
      setDeleteTarget(null);
      if (result.active || deleteTarget.id === state.conversationId) {
        savePending(null);
        resetChatView();
        setState(EMPTY_CONVERSATION);
        setState(await connectLive(storefront));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete this chat.");
      // Keep errors visible outside the confirmation dialog; the row remains retryable.
      setDeleteTarget(null);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function runBasketTurn(message: string, turn: ShopTurn) {
    if (lock.current || pending || basket.busy) {
      setShopPrompt("Wait for the latest result to finish, then send this request again.");
      return;
    }
    if (!storefront || !portalUser || !state.sessionId) return;
    lock.current = true;
    setBusy(true);
    setShopPrompt("");
    setError("");
    const storageKey = `querix-commerce-basket-${portalUser.id}-${state.sessionId}-${storefront}`;
    try {
      const cid =
        state.conversationId ??
        (await startLive(message, storefront, undefined, state.sessionId)).conversation_id;
      setState((current) => ({ ...current, conversationId: cid }));
      const signature = JSON.stringify({ cid, message, turn });
      let operationId =
        shopTurnRetry.current?.signature === signature
          ? shopTurnRetry.current.operationId
          : crypto.randomUUID();
      try {
        const stored = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
        if (stored?.signature === signature && typeof stored.operationId === "string")
          operationId = stored.operationId;
        sessionStorage.setItem(storageKey, JSON.stringify({ signature, operationId }));
      } catch {
        // The request is still idempotent while this operation is in flight.
      }
      shopTurnRetry.current = { signature, operationId };
      const result = await sendShopTurn(turn, cid, message, operationId);
      if ("needs_variants" in result && "changes" in turn) {
        setChatVariantPick({ message, turn, variants: result.needs_variants });
        return;
      }
      if ("needs_variants" in result) throw new Error("Choose a variant and try again.");
      try {
        sessionStorage.removeItem(storageKey);
      } catch {
        // Storage may be disabled.
      }
      shopTurnRetry.current = null;
      setCartResponse(result, message, operationId);
      if ("changes" in turn || "empty_cart" in turn) await basket.load();
      return true;
    } catch (cause) {
      setShopPrompt(
        cause instanceof Error ? cause.message : "Could not complete the shopping request.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function confirmEmptyCart() {
    if (!emptyCart || basket.busy || lock.current) return;
    const cleared = emptyCart.message
      ? await runBasketTurn(emptyCart.message, { empty_cart: true })
      : await basket.change({ action: "empty_cart" }, "Your cart is empty.");
    if (cleared) setEmptyCart(null);
  }

  function setCartResponse(
    result: Awaited<ReturnType<typeof sendLive>>,
    message: string,
    id: string,
  ) {
    pendingResultTurn.current = id;
    setActiveRequestId(id);
    setTurnJump(null);
    setCatalogView(false);
    setWorkspaceView("results");
    setDraft("");
    setQuestion(null);
    setChatVariantPick(null);
    setState((current) =>
      current.messages.some((item) => item.id === result.message_id)
        ? current
        : {
            ...current,
            preferences: result.commerce.preferences,
            messages: [
              ...current.messages,
              { id, role: "user", content: message },
              {
                id: result.message_id,
                role: "assistant",
                content: result.reply,
                commerce: result.commerce,
              },
            ],
          },
    );
  }

  function submitMessage(message = draft, fromSearch = false) {
    if (composerDisabled || !message.trim()) return;
    setShopPrompt("");
    const normalizedMessage = message.toLowerCase();
    const shortlistCart =
      lastBatch?.commerce?.sales_shortlist &&
      /\b(?:add|put|place)\s+(?:them|both|all|these|those)\b/.test(normalizedMessage);
    const compareAndAct = /\bcompare\b.*(?:\band|\bthen)\s+(?:add|put|save|wishlist)\b/s.test(
      normalizedMessage,
    );
    const saveComparison =
      latestAssistant?.commerce?.sales_comparison_selection &&
      /^(?:(?:please|can you|could you|would you)\s+)*(?:save|wishlist)\b/.test(
        normalizedMessage.trim(),
      );
    const cartCorrection =
      salesShortlists &&
      (cartCorrectionCommand(message) ||
        (latestAssistant?.commerce?.sales_cart_correction &&
          /^(?:the )?(?:(?:cart )?(?:item|number)\s*#?\s*)?[1-9][0-9]?[.!?]*$/.test(
            normalizedMessage.trim(),
          )));
    if (cartCorrection && (busy || pending)) {
      setShopPrompt("Wait for the current reply before changing your cart.");
      return;
    }
    const salesAction =
      salesShortlists &&
      (/\bshortlist\b/.test(normalizedMessage) ||
        shortlistCart ||
        /\b(?:add|put|place) all (?:the |these |those )?(?:\d+|[a-z]+) (?:items|products|options|results) (?:to|in|into) (?:my |the )?(?:shopping )?cart\b/.test(
          normalizedMessage,
        ) ||
        compareAndAct ||
        saveComparison ||
        cartCorrection ||
        priceBasedCartRemoval(message));
    if (persistentShop && !salesAction) {
      const batches = [...currentTurns].reverse().flatMap((message) =>
        typeof message.id === "number" &&
        message.commerce &&
        !message.superseded &&
        ["recommend", "multi"].includes(message.commerce.action)
          ? [
              {
                id: message.id,
                commerce: message.commerce,
                sort: (message === lastBatch ? resultSort : "relevance") as ProductSort,
              },
            ]
          : [],
      );
      const intent = interpretShopTurn(
        message,
        batches,
        basket.data,
        latestAssistant,
        fromSearch ? undefined : question?.product.product_id,
        storefront,
      );
      if (intent) {
        if (busy || pending) {
          setShopPrompt("Wait for the latest result to finish, then send this request again.");
        } else if ("clarify" in intent) {
          setShopPrompt(intent.clarify);
        } else if ("empty_cart" in intent) {
          setEmptyCart({ message: message.trim() });
        } else {
          void runBasketTurn(message.trim(), intent);
        }
        return;
      }
    }
    if (fromSearch) {
      setCatalogView(false);
      setResultSort("relevance");
    }
    const sortedSalesResult =
      salesShortlists &&
      !fromSearch &&
      /\b(?:compare|ratings?|rated|reviews?|stars?|add|put|place|stock|offers?|deals?|discounts?|sold out|available (?:size|colou?r|variant))\b/.test(
        normalizedMessage,
      ) &&
      isSalesResultSort(resultSort)
        ? resultSort
        : undefined;
    void send(message, undefined, fromSearch ? undefined : question, undefined, sortedSalesResult);
  }

  function handleConversationEscape(event: KeyboardEvent) {
    if (!section || event.key !== "Escape" || event.defaultPrevented) return;
    if (showContext) dismissPreferences();
    else if (conversationMenu.current?.open) dismissConversationMenu();
    else if (workspaceView === "chat") closeAssistant();
    else return;
    event.preventDefault();
  }

  function dismissPreferences() {
    setShowContext(false);
    if (section) menuTrigger.current?.focus();
  }

  function dismissConversationMenu() {
    if (conversationMenu.current) conversationMenu.current.open = false;
    menuTrigger.current?.focus();
  }

  const savedSearches = showContext && (
    <aside
      className="chat-context"
      id={section ? "store-saved-searches" : undefined}
      aria-label="Saved shopping preferences"
    >
      <div>
        <strong>Your saved searches</strong>
        <button ref={closePreferences} aria-label="Close preferences" onClick={dismissPreferences}>
          <X size={17} />
        </button>
      </div>
      <p>
        {catalog && mode === "live"
          ? `${catalog.product_count.toLocaleString()} products · ${catalog.categories.length} categories`
          : "An illustrative shopping walkthrough"}
      </p>
      <SavedSearches
        preferences={state.preferences}
        disabled={busy || Boolean(pending)}
        live={mode === "live"}
        onSend={(text) => {
          dismissPreferences();
          void send(text);
        }}
      />
    </aside>
  );
  const savedIds = persistentShop
    ? new Set(basket.data.wishlist.map((item) => item.product_id))
    : undefined;

  async function addToBasket(product: Product, move = false, sku?: string) {
    if (basket.busy || !basket.ready || variantRequest.current) return;
    if (!sku && (product.demo_inventory?.variants.length ?? 0) !== 1) {
      variantRequest.current = true;
      setLoadingVariant(true);
      basket.setNotice("");
      basket.setError("");
      try {
        product = await basket.findProduct(product.product_id);
        const variants = product.demo_inventory?.variants ?? [];
        if (!variants.some((variant) => variant.quantity > 0)) {
          basket.setError("No variants are currently available for this product.");
          return;
        }
        if (variants.length > 1) {
          setVariantPick({ product, move });
          return;
        }
      } catch (cause) {
        basket.setError(
          cause instanceof Error ? cause.message : "Could not check product availability.",
        );
        return;
      } finally {
        setLoadingVariant(false);
        variantRequest.current = false;
      }
    }
    const changed = await basket.change(
      { action: move ? "move" : "add", product_id: product.product_id, sku },
      move ? "Moved to cart." : "Added to cart.",
    );
    if (changed) setVariantPick(null);
  }

  return (
    <ShopContext.Provider
      value={{
        saved,
        savedIds,
        busy: persistentShop ? basket.busy || loadingVariant || !basket.ready : undefined,
        add: persistentShop ? (product, sku) => void addToBasket(product, false, sku) : undefined,
        ask: section
          ? (product, taskId) => {
              setQuestion({ product, taskId });
              focusComposer();
            }
          : undefined,
        toggleSaved: (product) => {
          if (savedIds) {
            const remove = savedIds.has(product.product_id);
            void basket.change(
              { action: remove ? "unsave" : "save", product_id: product.product_id },
              remove ? "Removed from wishlist." : "Saved to wishlist.",
            );
          } else {
            setSaved((current) =>
              current.some((p) => p.product_id === product.product_id)
                ? current.filter((p) => p.product_id !== product.product_id)
                : [...current, product],
            );
          }
        },
      }}
    >
      <div
        ref={viewportRoot}
        className={`commerce-app commerce-demo commerce-chat-page${section ? " store-page" : ""}`}
      >
        {section ? (
          <StoreHeader
            storefront={storefront}
            home={Boolean(homeDepartments)}
            history={
              portalUser && (
                <button
                  ref={historyToggle}
                  className="store-history-toggle"
                  type="button"
                  aria-label={showHistory ? "Hide history" : "Show history"}
                  aria-expanded={showHistory}
                  aria-controls="conversation-history"
                  onClick={() => setShowHistory(!showHistory)}
                >
                  <History size={16} aria-hidden="true" />
                  <span>History</span>
                </button>
              )
            }
            allowed={portalUser?.storefronts ?? (Object.keys(STOREFRONTS) as StorefrontID[])}
            account={
              portalUser ? (
                <PortalAccountBar user={portalUser} />
              ) : (
                <a href="/commerce/login">Sign in</a>
              )
            }
            disabled={composerDisabled}
            searchBusy={busy && Boolean(pending)}
            onSearch={(text) => submitMessage(text, true)}
            onSaved={() => (persistentShop ? setBasketPanel("wishlist") : setShowSaved(true))}
            onCart={persistentShop ? () => setBasketPanel("cart") : undefined}
            cartCount={basket.data.cart_count}
          />
        ) : (
          <CommerceHeader
            demo
            account={portalUser ? <PortalAccountBar user={portalUser} /> : undefined}
          />
        )}
        {showSaved && <Shortlist onClose={() => setShowSaved(false)} />}
        {basketPanel && (
          <BasketDialog
            key={basketPanel}
            panel={basketPanel}
            basket={basket}
            onClose={() => setBasketPanel(null)}
            onCart={() => setBasketPanel("cart")}
            onMove={(product) => void addToBasket(product, true)}
            onEmpty={() => {
              basket.setError("");
              setEmptyCart({});
            }}
          />
        )}
        {persistentShop && emptyCart && (
          <EmptyCartDialog
            busy={basket.busy || Boolean(emptyCart.message && busy)}
            error={emptyCart.message ? shopPrompt : basket.error}
            onClose={() => setEmptyCart(null)}
            onConfirm={() => void confirmEmptyCart()}
          />
        )}
        {salesPicker && (
          <ChatVariantDialog
            key={salesPicker.id}
            variants={salesPicker.variants}
            busy={busy}
            error={error}
            onClose={() => setDismissedSalesPicker(salesPicker.id)}
            onApply={(choices) => {
              void send("Use these variants for my cart", undefined, undefined, {
                turn_id: salesPicker.id,
                choices,
              });
            }}
          />
        )}
        {chatVariantPick && (
          <ChatVariantDialog
            key={chatVariantPick.message}
            variants={chatVariantPick.variants}
            busy={busy}
            error={shopPrompt}
            onClose={() => {
              setShopPrompt("");
              setChatVariantPick(null);
            }}
            onApply={(choices) => {
              const { message, turn } = chatVariantPick;
              const changes = turn.changes.map((item) =>
                (item.action === "add" || item.action === "move") && choices[item.product_id]
                  ? { ...item, sku: choices[item.product_id] }
                  : item,
              );
              void runBasketTurn(message, { ...turn, changes });
            }}
          />
        )}
        {variantPick && (
          <VariantDialog
            key={variantPick.product.product_id}
            product={variantPick.product}
            move={variantPick.move}
            busy={basket.busy}
            error={basket.error}
            onClose={() => setVariantPick(null)}
            onAdd={(sku) => void addToBasket(variantPick.product, variantPick.move, sku)}
          />
        )}
        {persistentShop && !basketPanel && !variantPick && (basket.notice || basket.error) && (
          <div className="store-basket-feedback">
            <span role={basket.error ? "alert" : "status"}>{basket.error || basket.notice}</span>
            {basket.error && (
              <button type="button" onClick={() => void basket.load()}>
                Refresh
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss shopping update"
              onClick={() => {
                basket.setNotice("");
                basket.setError("");
              }}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}
        <div className="chat-workspace">
          {portalUser && storefront && showHistory && (
            <ConversationHistory
              items={history.items}
              loading={history.loading || !initialized}
              error={history.error}
              hasMore={history.hasMore}
              activeId={state.conversationId}
              openingId={openingId}
              disabled={busy}
              storefront={storefront}
              departments={portalUser.storefronts}
              requests={requests}
              selectedRequestId={activeRequestId}
              onOpen={(id, keepHistoryOpen) => void resume(id, keepHistoryOpen)}
              onJump={(id) => {
                if (window.matchMedia?.("(max-width: 899px)").matches) setShowHistory(false);
                jumpToTurn(id);
              }}
              onDelete={(item) => {
                setDeleteTarget(item);
                if (window.matchMedia?.("(max-width: 899px)").matches) closeHistory();
              }}
              onClose={closeHistory}
              onRefresh={() => void history.refresh()}
              onRetry={() => void history.retry()}
              onLoadMore={() => void history.loadMore()}
            />
          )}
          <div className="chat-main-column">
            {!section && (
              <div className="chat-toolbar">
                <div className="chat-toolbar-heading">
                  <details className="chat-category-picker">
                    <summary>
                      <span>Shopping companion</span>
                      <ChevronDown size={15} />
                    </summary>
                    <nav className="chat-sections" aria-label="Shopping sections">
                      {Object.entries(STOREFRONTS)
                        .filter(
                          ([id]) =>
                            !portalUser || portalUser.storefronts.includes(id as StorefrontID),
                        )
                        .map(([id, item]) => (
                          <a
                            key={id}
                            href={`/${id}`}
                            aria-current={storefront === id ? "page" : undefined}
                          >
                            {item.label}
                          </a>
                        ))}
                    </nav>
                  </details>
                  <span className="chat-connection" role="status">
                    <i />
                    {mode === "sample"
                      ? "Sample"
                      : state.sessionId
                        ? "Live catalog"
                        : initialized
                          ? "Not connected"
                          : "Connecting…"}
                  </span>
                </div>
                <div className="chat-toolbar-actions">
                  {!storefront && (
                    <button
                      disabled={busy}
                      onClick={() => void changeMode(mode === "live" ? "sample" : "live")}
                      title={
                        mode === "live" ? "Switch to sample walkthrough" : "Connect to live catalog"
                      }
                    >
                      {mode === "live" ? "Try sample" : "Use live catalog"}
                      {!available && mode === "sample" ? " · offline" : ""}
                    </button>
                  )}
                  <button
                    aria-expanded={showContext}
                    aria-label="Conversation preferences"
                    onClick={() => setShowContext(!showContext)}
                  >
                    <SlidersHorizontal size={17} />
                    <span>Saved searches{tasks.length > 0 ? ` · ${tasks.length}` : ""}</span>
                  </button>
                  {portalUser && (
                    <button
                      className="chat-delete-current"
                      aria-label="Delete chat"
                      disabled={busy || !state.messages.length}
                      onClick={() => setConfirmDelete(true)}
                    >
                      <Trash2 size={17} />
                    </button>
                  )}
                  <button
                    aria-label={section ? "New shopping session" : "New chat"}
                    disabled={busy}
                    onClick={() => (portalUser ? void reset(false) : setConfirmDelete(true))}
                  >
                    <Plus size={18} />
                    <span>{section ? "Start fresh" : "New chat"}</span>
                  </button>
                </div>
              </div>
            )}
            {!section && savedSearches}
            {(confirmDelete || deleteTarget) && (
              <PortalDialog
                busy={busy}
                onClose={() => {
                  setConfirmDelete(false);
                  setDeleteTarget(null);
                }}
              >
                <h2 id="portal-dialog-title">Delete this conversation?</h2>
                <p>
                  {deleteTarget
                    ? `“${deleteTarget.title || "Untitled chat"}” will be permanently deleted.`
                    : "This chat will be permanently deleted. You can then start a new conversation."}
                </p>
                <div className="chat-delete-dialog-actions">
                  <button
                    disabled={busy}
                    onClick={() => {
                      setConfirmDelete(false);
                      setDeleteTarget(null);
                    }}
                  >
                    Keep conversation
                  </button>
                  <button
                    className="portal-danger"
                    disabled={busy}
                    onClick={() => (deleteTarget ? void removeSaved() : void reset())}
                  >
                    <Trash2 size={15} /> Delete chat
                  </button>
                </div>
              </PortalDialog>
            )}
            <Workspace
              className={section ? "shop-workspace shop-results" : "shop-inline"}
              id={section ? "shop-results" : undefined}
              aria-label={section ? "Shopping results" : undefined}
              data-view={workspaceView}
              data-has-facets={showFacets || undefined}
              onKeyDown={section ? handleConversationEscape : undefined}
            >
              {section && (
                <>
                  <div
                    className="shop-results-header"
                    data-collections={showCollections || undefined}
                  >
                    {!showCollections && (
                      <div className="store-search-heading">
                        <h2 ref={resultsHeading} tabIndex={-1}>
                          {resultHeading ||
                            (resultBatch ? "Search results" : "Shopping conversation")}
                        </h2>
                        {resultBatch && (
                          <p>
                            {resultCount} {resultCount === 1 ? "result" : "results"} · Historical
                            prices in USD
                          </p>
                        )}
                      </div>
                    )}
                    {busy && pending && !openingId && (
                      <span className="shop-results-status" role="status">
                        <LoaderCircle size={14} className="commerce-spin" />
                        {provisionalBatch ? "Finishing response" : "Updating results"}
                      </span>
                    )}
                    {workspaceView === "results" &&
                      portalUser &&
                      !showCatalog &&
                      resultCount > 1 && (
                        <label className="store-result-sort">
                          <span aria-hidden="true">Sort by</span>
                          <select
                            aria-label="Sort by"
                            value={resultSort}
                            onChange={(event) => setResultSort(event.target.value as ProductSort)}
                          >
                            <option value="relevance">
                              {resultBatch?.batch_operation === "sort_rating"
                                ? "Highest rated first"
                                : resultBatch?.batch_operation === "cheapest"
                                  ? "Lowest prices first"
                                  : "Relevance"}
                            </option>
                            {resultBatch?.batch_operation !== "sort_rating" && (
                              <option value="rating-desc">Highest rated first</option>
                            )}
                            <option value="price-asc">Price: low to high</option>
                            <option value="price-desc">Price: high to low</option>
                          </select>
                        </label>
                      )}
                    <div className="store-result-navigation">
                      {workspaceView === "chat" ? null : browsingFromChat ? (
                        <button type="button" className="shop-return-chat" onClick={openResults}>
                          Back to search results
                        </button>
                      ) : portalUser && !showCatalog ? (
                        <button
                          type="button"
                          className="shop-return-chat"
                          onClick={() => {
                            rememberResultPosition();
                            setCatalogView(true);
                          }}
                        >
                          Browse collections
                        </button>
                      ) : null}
                      <div className="store-conversation-actions">
                        <details
                          className="store-chat-menu"
                          ref={conversationMenu}
                          onBlur={(event) => {
                            if (!event.currentTarget.contains(event.relatedTarget)) {
                              event.currentTarget.open = false;
                            }
                          }}
                        >
                          <summary
                            ref={menuTrigger}
                            aria-label="Conversation options"
                            title="Conversation options"
                          >
                            <MoreHorizontal size={18} aria-hidden="true" />
                          </summary>
                          <div className="store-chat-menu-items">
                            <button
                              type="button"
                              aria-expanded={showContext}
                              aria-controls={showContext ? "store-saved-searches" : undefined}
                              onClick={() => {
                                dismissConversationMenu();
                                setShowContext(!showContext);
                                if (!showContext)
                                  requestAnimationFrame(() => closePreferences.current?.focus());
                              }}
                            >
                              <SlidersHorizontal size={15} aria-hidden="true" />
                              Saved searches{tasks.length > 0 ? ` · ${tasks.length}` : ""}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                dismissConversationMenu();
                                setWorkspaceView("chat");
                                void reset(false);
                              }}
                            >
                              <Plus size={15} aria-hidden="true" />
                              New chat
                            </button>
                            {portalUser && (
                              <button
                                type="button"
                                aria-label="Delete chat"
                                disabled={busy || !state.messages.length}
                                onClick={() => {
                                  dismissConversationMenu();
                                  setConfirmDelete(true);
                                }}
                              >
                                <Trash2 size={15} aria-hidden="true" />
                                Delete chat
                              </button>
                            )}
                          </div>
                        </details>
                        <button
                          type="button"
                          ref={conversationToggle}
                          className="store-chat-size"
                          aria-label={
                            workspaceView === "chat" ? "Back to results" : "Expand conversation"
                          }
                          title={
                            workspaceView === "chat" ? "Back to results" : "Expand conversation"
                          }
                          aria-controls="shop-chat"
                          aria-expanded={workspaceView === "chat"}
                          onClick={() => {
                            if (workspaceView === "chat") closeAssistant();
                            else {
                              rememberResultPosition();
                              setWorkspaceView("chat");
                            }
                          }}
                        >
                          {workspaceView === "chat" ? (
                            <Minimize2 size={16} aria-hidden="true" />
                          ) : (
                            <Maximize2 size={16} aria-hidden="true" />
                          )}
                        </button>
                        {savedSearches}
                      </div>
                    </div>
                  </div>
                  <div className="store-results-pane" hidden={workspaceView === "chat"}>
                    {!catalogView && busy && pending && resultBatch && !provisionalBatch && (
                      <p className="shop-update-note" role="status">
                        Showing your previous results while we find your next matches.
                      </p>
                    )}
                    {searchNeedsReply && (showCatalog || resultCount > 0) && (
                      <p className="shop-update-note" role="status">
                        {showCatalog ? "Showing the catalog." : "Showing your previous results."}{" "}
                        {lastResponse?.commerce?.action === "clarify" &&
                          !error &&
                          "Reply below to continue your search."}
                      </p>
                    )}
                    {!portalUser && !catalogView && mode === "live" && tasks.length > 0 && (
                      <ShoppingFilters
                        key={`${state.sessionId}:${state.preferences.active_task_id}:${lastResponse?.id}`}
                        current={state.preferences}
                        messages={state.messages}
                        previous={previousPreferences}
                        previousEdit={state.messages.at(-2)?.content}
                        disabled={busy || Boolean(pending)}
                        onSend={(text) => void send(text)}
                      />
                    )}
                    <div className="shop-results-body">
                      <div
                        ref={resultsScroll}
                        className="shop-results-scroll"
                        onScroll={updateResultPosition}
                        hidden={Boolean(openingId)}
                      >
                        {!showCatalog ? (
                          <div className="store-timeline" role="log" aria-label="Shopping timeline">
                            {turns.map((turn) => {
                              const reply = turn.reply;
                              const activeBatch = Boolean(
                                reply && reply === lastBatch && !provisionalBatch,
                              );
                              const showFilters = activeBatch && showFacets;
                              const response = reply && (
                                <div className={portalUser ? "store-search-results" : undefined}>
                                  {showFilters && (
                                    <ShoppingFacets
                                      current={facetPreferences}
                                      messages={lastBatch ? [lastBatch] : []}
                                      disabled={busy || Boolean(pending)}
                                      onSend={(text) => void send(text)}
                                    />
                                  )}
                                  <div className="store-result-products">
                                    <AssistantResponse
                                      content={reply.content}
                                      commerce={reply.commerce}
                                      placement="timeline"
                                      onContext={
                                        activeBatch && typeof reply.id === "number"
                                          ? (patch) => {
                                              const id = reply.id;
                                              if (typeof id !== "number") return;
                                              const previous = visibleContext.current;
                                              const current =
                                                previous?.turn_id === id
                                                  ? previous
                                                  : { turn_id: id, marked: [], failed_images: [] };
                                              const { photo, ...updates } = patch;
                                              const failed = new Set(current.failed_images);
                                              if (photo) {
                                                if (photo[1]) failed.add(photo[0]);
                                                else failed.delete(photo[0]);
                                              }
                                              visibleContext.current = {
                                                ...current,
                                                ...updates,
                                                failed_images: [...failed],
                                              };
                                            }
                                          : undefined
                                      }
                                      previousGroups={turn.previousGroups}
                                      sort={activeBatch ? resultSort : "relevance"}
                                      actionable={activeBatch && !busy}
                                      prioritize={activeBatch}
                                      sample={mode === "sample"}
                                      disabled={busy || Boolean(pending)}
                                      onSend={(text) => void send(text)}
                                    />
                                  </div>
                                </div>
                              );
                              return (
                                <article
                                  key={turn.id}
                                  id={turnAnchor(turn.id)}
                                  className="store-turn"
                                  data-current={turn.id === activeRequestId || undefined}
                                >
                                  {turn.prompt !== undefined && (
                                    <h3 className="store-turn-query" tabIndex={-1}>
                                      {turn.prompt}
                                    </h3>
                                  )}
                                  {reply?.superseded ? (
                                    <details className="chat-full-response">
                                      <summary>Earlier response</summary>
                                      {response}
                                    </details>
                                  ) : (
                                    response
                                  )}
                                </article>
                              );
                            })}
                            {pending && (
                              <article id={turnAnchor(pending.key)} className="store-turn">
                                <h3 className="store-turn-query" tabIndex={-1}>
                                  {shopperMessage(pending.message, latestChoices)}
                                </h3>
                                {busy &&
                                  (streamText || streamCommerce ? (
                                    <div
                                      className={
                                        portalUser
                                          ? "store-search-results store-result-products"
                                          : "store-result-products"
                                      }
                                    >
                                      <AssistantResponse
                                        content={streamText}
                                        commerce={streamCommerce}
                                        placement="timeline"
                                        sort={resultSort}
                                        sample={false}
                                        actionable={false}
                                        disabled
                                        onSend={() => undefined}
                                      />
                                    </div>
                                  ) : (
                                    <p className="chat-progress" role="status">
                                      <LoaderCircle size={15} className="commerce-spin" />
                                      {progress || "Connecting to your conversation…"}
                                    </p>
                                  ))}
                                {pending.following?.map((item) => (
                                  <p key={item.key} className="store-turn-queued">
                                    <strong>Queued</strong> ·{" "}
                                    {shopperMessage(item.message, latestChoices)}
                                  </p>
                                ))}
                              </article>
                            )}
                          </div>
                        ) : showCollections ? (
                          <CatalogBrowse
                            homeDepartments={homeDepartments}
                            storefront={storefront!}
                            disabled={composerDisabled || Boolean(pending)}
                            onSearch={(text) => submitMessage(text, true)}
                          />
                        ) : (
                          <div className="store-empty" role="status">
                            <ShoppingBag size={28} />
                            <h3>{busy ? "Opening the shop…" : "Let’s get you connected"}</h3>
                            <p>
                              {busy
                                ? "Preparing your shopping session."
                                : "Open chat to reconnect and browse the catalog."}
                            </p>
                            {!busy && <button onClick={returnToChat}>Open chat</button>}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </>
              )}
              {openingId && workspaceView === "results" && (
                <div className="chat-opening" role="status">
                  <LoaderCircle size={18} className="commerce-spin" /> Opening conversation…
                </div>
              )}
              <div
                className="shop-chat"
                id={section ? "shop-chat" : undefined}
                role={section ? "region" : undefined}
                aria-label={section ? "Shopping chat" : undefined}
                hidden={Boolean(section && workspaceView === "results")}
              >
                <Thread
                  className="chat-thread"
                  role={section ? "group" : undefined}
                  aria-label={section ? "Conversation transcript" : undefined}
                  tabIndex={section ? 0 : undefined}
                  ref={thread}
                  onScroll={() => {
                    const element = thread.current;
                    if (!element) return;
                    followTail.current =
                      element.scrollHeight - element.scrollTop - element.clientHeight < 100;
                    setAwayFromBottom(!followTail.current);
                  }}
                  onLoadCapture={() => {
                    if (followTail.current)
                      thread.current?.scrollTo({ top: thread.current.scrollHeight });
                  }}
                >
                  {openingId && (
                    <div className="chat-opening" role="status">
                      <LoaderCircle size={18} className="commerce-spin" /> Opening conversation…
                    </div>
                  )}
                  <div
                    className="chat-feed"
                    hidden={Boolean(openingId)}
                    role="log"
                    aria-label="Shopping conversation"
                    aria-live="polite"
                  >
                    {state.messages.length === 0 && !pending && (
                      <div className="chat-welcome">
                        {!section && (
                          <span className="chat-welcome-mark">
                            <Brand light={!section} markOnly />
                          </span>
                        )}
                        {section ? (
                          <h2>What are you shopping for?</h2>
                        ) : (
                          <h1>What are you looking for?</h1>
                        )}
                        <p>
                          {section
                            ? "Tell me what you need or choose a search below."
                            : "Tell me what matters to you. We’ll find a few good options together."}
                        </p>
                        <div className="chat-starters">
                          {starters.map((starter) => (
                            <button
                              key={starter.text}
                              disabled={busy}
                              onClick={() => void send(starter.text)}
                            >
                              {!section && <small>{starter.kind} · Send example</small>}
                              <strong>{starter.label}</strong>
                              {section && <ArrowRight size={15} aria-hidden="true" />}
                              {starter.label !== starter.text && (
                                <span>
                                  {starter.text}
                                  <ArrowRight size={14} />
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                        {catalog && mode === "live" && (
                          <small>
                            Explore {catalog.product_count.toLocaleString()} products in your
                            catalog
                          </small>
                        )}
                      </div>
                    )}
                    {state.messages.map((message, index) => (
                      <article key={message.id} className={`chat-turn ${message.role}`}>
                        <div className="chat-speaker">
                          {message.role === "user" ? (
                            "You"
                          ) : (
                            <>
                              <span className="chat-avatar">
                                <Brand light={!section} markOnly />
                              </span>{" "}
                              Querix
                            </>
                          )}
                        </div>
                        {message.role === "user" ? (
                          <p className="chat-user-bubble">
                            {shopperMessage(message.content, beforeTurn[index])}
                          </p>
                        ) : message.superseded ? (
                          <details className="chat-full-response">
                            <summary>Earlier response</summary>
                            <AssistantResponse
                              content={message.content}
                              commerce={message.commerce}
                              placement={section ? "chat" : "inline"}
                              sample={false}
                              actionable={false}
                              disabled
                              onSend={() => undefined}
                            />
                          </details>
                        ) : (
                          <AssistantResponse
                            commerce={message.commerce}
                            content={message.content}
                            sample={mode === "sample"}
                            previousGroups={beforeTurn[index]}
                            placement={section ? "chat" : "inline"}
                            actionable={message === lastResponse}
                            disabled={busy || Boolean(pending)}
                            onSend={(text) => void send(text)}
                          />
                        )}
                      </article>
                    ))}
                    {pending && (
                      <article className="chat-turn user">
                        <div className="chat-speaker">You</div>
                        <p className="chat-user-bubble">
                          {shopperMessage(pending.message, latestChoices)}
                        </p>
                      </article>
                    )}
                    {pending?.following?.map((item) => (
                      <article key={item.key} className="chat-turn user">
                        <div className="chat-speaker">You · Queued</div>
                        <p className="chat-user-bubble">
                          {shopperMessage(item.message, latestChoices)}
                        </p>
                      </article>
                    ))}
                    {busy && !openingId && (pending || !initialized) && (
                      <article className="chat-turn assistant chat-incoming">
                        <div className="chat-speaker">
                          <span className="chat-avatar">
                            <Brand light={!section} markOnly />
                          </span>{" "}
                          Querix
                        </div>
                        {streamText || streamCommerce ? (
                          <AssistantResponse
                            content={streamText}
                            commerce={streamCommerce}
                            placement={section ? "chat" : "inline"}
                            sample={false}
                            actionable={false}
                            disabled
                            onSend={() => undefined}
                          />
                        ) : (
                          <div className="chat-progress" role="status">
                            <LoaderCircle size={15} className="commerce-spin" />
                            {pending?.following?.length
                              ? "Your follow-up is queued."
                              : progress || "Connecting to your conversation…"}
                            {!storefront && elapsed > 0 && <span>{elapsed}s</span>}
                          </div>
                        )}
                      </article>
                    )}
                  </div>
                </Thread>
              </div>
              <div className="chat-composer-dock">
                {section &&
                  workspaceView === "results" &&
                  !showCatalog &&
                  latestVisibleTurnId != null &&
                  awayFromLatestResult && (
                    <button
                      className="chat-jump"
                      aria-label="Jump to latest request"
                      onClick={() => jumpToTurn(latestVisibleTurnId)}
                    >
                      <ArrowDown size={12} aria-hidden="true" /> Latest
                    </button>
                  )}
                {awayFromBottom && (!section || workspaceView === "chat") && (
                  <button
                    className="chat-jump"
                    aria-label="Jump to latest message"
                    onClick={() => {
                      followTail.current = true;
                      landOnReply.current = false;
                      thread.current?.scrollTo({
                        top: thread.current.scrollHeight,
                        behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
                          ? "instant"
                          : "smooth",
                      });
                    }}
                  >
                    <ArrowDown size={section ? 12 : 18} aria-hidden="true" />
                    {section && "Latest"}
                  </button>
                )}
                {!section && mode === "live" && tasks.length > 0 && (
                  <ShoppingFilters
                    key={`${state.sessionId}:${state.preferences.active_task_id}:${lastResponse?.id}`}
                    current={state.preferences}
                    messages={state.messages}
                    previous={previousPreferences}
                    previousEdit={state.messages.at(-2)?.content}
                    disabled={busy || Boolean(pending)}
                    onSend={(text) => void send(text)}
                  />
                )}
                <div className="commerce-composer chat-composer">
                  {error && (
                    <div
                      className={dismissed ? "chat-progress" : "commerce-error"}
                      role={dismissed ? "group" : "alert"}
                    >
                      {!dismissed && (
                        <>
                          {error}
                          <button
                            type="button"
                            className="commerce-dismiss"
                            aria-label="Dismiss warning"
                            onClick={() => {
                              if (pending || (mode === "live" && !state.sessionId))
                                setDismissed(true);
                              else setError("");
                            }}
                          >
                            <X size={15} />
                          </button>
                        </>
                      )}
                      {mode === "live" && !busy && (!dismissed || !pending) && (
                        <button
                          onClick={() => {
                            void (async () => {
                              if (lock.current) return;
                              lock.current = true;
                              setBusy(true);
                              setError("");
                              try {
                                const restored = await connectLive(storefront);
                                setState(restored);
                                setPending(restorePending(restored.sessionId, pendingKey));
                                setAvailable(true);
                                setCatalog(await loadCatalog(storefront));
                              } catch (cause) {
                                setError(
                                  cause instanceof Error ? cause.message : "Connection unavailable",
                                );
                              } finally {
                                lock.current = false;
                                setBusy(false);
                              }
                            })();
                          }}
                        >
                          <RotateCcw size={13} /> Reconnect & restore
                        </button>
                      )}
                      {pending && (
                        <button disabled={busy} onClick={() => void send(pending.message, pending)}>
                          <RotateCcw size={13} /> {dismissed ? "Retry pending message" : "Retry"}
                        </button>
                      )}
                    </div>
                  )}
                  {pending && !busy && !error && (
                    <div role="status" className="chat-progress">
                      Checking your reply…
                    </div>
                  )}
                  {question && (
                    <div className="store-question-context">
                      <span>About: {question.product.title}</span>
                      <button
                        type="button"
                        aria-label="Remove selected product"
                        onClick={() => setQuestion(null)}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )}
                  {shopPrompt && !chatVariantPick && (
                    <p className="store-basket-alert" role="alert">
                      {shopPrompt}
                    </p>
                  )}
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      submitMessage();
                    }}
                  >
                    {section && (
                      <MessageCircle className="store-composer-icon" size={17} aria-hidden="true" />
                    )}
                    <label htmlFor="commerce-message" className="commerce-sr-only">
                      Your shopping message
                    </label>
                    <textarea
                      ref={input}
                      id="commerce-message"
                      value={draft}
                      onChange={(event) => {
                        setDraft(event.target.value);
                        if (shopPrompt) setShopPrompt("");
                      }}
                      placeholder={
                        section
                          ? workspaceView === "chat"
                            ? "Message Querix…"
                            : showCatalog
                              ? "Ask Querix what to shop for…"
                              : "Ask Querix about these results…"
                          : "Ask for a product, or tell me what to change…"
                      }
                      rows={1}
                      maxLength={4000}
                      disabled={composerDisabled}
                      onKeyDown={(event) => {
                        if (
                          event.key === "Enter" &&
                          !event.shiftKey &&
                          !event.nativeEvent.isComposing
                        ) {
                          event.preventDefault();
                          submitMessage();
                        }
                      }}
                    />
                    {busy && pending && !draft.trim() ? (
                      <button
                        type="button"
                        aria-label="Stop waiting for response"
                        title="Stop waiting; the response can be recovered"
                        onClick={() => controller.current?.abort()}
                      >
                        <Square size={16} />
                      </button>
                    ) : (
                      <button
                        type="submit"
                        aria-label="Send message"
                        disabled={composerDisabled || !draft.trim()}
                      >
                        <ArrowUp size={18} />
                      </button>
                    )}
                  </form>
                  {!section && (
                    <p>
                      {mode === "sample"
                        ? "Sample chat saved in this browser for 24 hours."
                        : "Historical prices. Listing details can be incomplete."}{" "}
                      <span>↵ Send</span>
                    </p>
                  )}
                  {storageNote && <p role="status">{storageNote}</p>}
                </div>
              </div>
            </Workspace>
          </div>
        </div>
      </div>
    </ShopContext.Provider>
  );
}
