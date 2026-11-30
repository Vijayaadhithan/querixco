import { PortalContext, usePortalUser } from "@/features/commerce/portal-context";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowRight,
  LockKeyhole,
  LogOut,
  ShieldCheck,
  UserRound,
  ShoppingBag,
  Sparkles,
  Footprints,
  Watch,
} from "lucide-react";
import { listLive, liveStatus, newLive, openLive } from "@/features/commerce/client";
import { CommerceHeader } from "./CommerceChrome";
import { STOREFRONTS, type StorefrontID } from "@/features/commerce/storefronts";
import {
  clearPrivateBrowserState,
  portalRequest,
  PortalError,
  type PortalUser,
} from "@/features/commerce/portal-client";
import "./commerce.css";
import "./portal.css";
import "./storefront.css";
import { StoreHeader } from "./Storefront";
import { COLLECTIONS } from "@/features/commerce/collections";

function Feedback({ error }: { error: string }) {
  return error ? (
    <p className="portal-error" role="alert">
      {error}
    </p>
  ) : null;
}
export function PortalFrame({ children }: { children: ReactNode }) {
  return (
    <div className="commerce-app portal-page">
      <CommerceHeader demo />
      <main className="portal-main">{children}</main>
    </div>
  );
}
export function PortalAccountBar({ user }: { user: PortalUser }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function logout() {
    setBusy(true);
    try {
      await portalRequest("auth/logout", "POST");
      clearPrivateBrowserState();
      window.location.assign("/commerce/login");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not sign out");
      setBusy(false);
    }
  }
  return (
    <>
      <div className="portal-account-bar">
        <a href="/demo/commerce">Workspace</a>
        <span className="portal-account-name">
          <UserRound size={15} />
          {user.name}
        </span>
        {user.role === "admin" && (
          <a href="/commerce/admin">
            <ShieldCheck size={15} />
            Admin panel
          </a>
        )}
        <a href="/commerce/account">Password</a>
        <button onClick={() => void logout()} disabled={busy}>
          <LogOut size={15} />
          Sign out
        </button>
      </div>
      <Feedback error={error} />
    </>
  );
}
export function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await portalRequest("auth/login", "POST", { username, password });
      setPassword("");
      clearPrivateBrowserState();
      window.location.assign("/demo/commerce");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not sign in");
      setBusy(false);
    }
  }
  return (
    <PortalFrame>
      <div className="portal-login-layout">
        <section className="portal-intro">
          <span className="portal-eyebrow">QUERIX / PRIVATE PREVIEW</span>
          <h1>
            Your catalog.
            <br />A better conversation.
          </h1>
          <p>
            Your space to try conversational shopping. Sign in with the account provided by your
            administrator.
          </p>
          <div className="portal-trust">
            <LockKeyhole size={18} />
            <span>Private accounts. Personal conversations.</span>
          </div>
        </section>
        <form className="portal-card portal-login" onSubmit={(e) => void submit(e)}>
          <span className="portal-icon">
            <LockKeyhole size={23} />
          </span>
          <h2>Welcome back</h2>
          <p>Sign in to your testing workspace.</p>
          <label>
            Username
            <input
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              minLength={3}
              maxLength={64}
              autoCapitalize="none"
              spellCheck={false}
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              maxLength={128}
            />
          </label>
          <Feedback error={error} />
          <button className="portal-primary" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
            <ArrowRight size={17} />
          </button>
          <small>Need an account or password reset? Contact your administrator.</small>
        </form>
      </div>
    </PortalFrame>
  );
}
function PasswordForm({ forced = false }: { forced?: boolean }) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("The new passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await portalRequest("auth/password", "POST", {
        current_password: current,
        new_password: password,
      });
      setCurrent("");
      setPassword("");
      setConfirm("");
      clearPrivateBrowserState();
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not change password");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="portal-card portal-password">
      <span className="portal-icon">
        <ShieldCheck size={24} />
      </span>
      <h1>{done ? "Password updated" : forced ? "Make this account yours" : "Change password"}</h1>
      {done ? (
        <>
          <p>All previous sessions have been signed out. Sign in with your new password.</p>
          <a className="portal-primary" href="/commerce/login">
            Return to sign in
            <ArrowRight size={17} />
          </a>
        </>
      ) : (
        <>
          <p>
            {forced
              ? "Replace your temporary password before opening your workspace."
              : "Updating your password signs you out on all devices."}
          </p>
          <form onSubmit={(e) => void submit(e)}>
            <label>
              {forced ? "Temporary password" : "Current password"}
              <input
                type="password"
                autoComplete="current-password"
                required
                maxLength={128}
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
              />
            </label>
            <label>
              New password
              <input
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <small>Use 12–128 characters. A memorable passphrase works well.</small>
            <label>
              Confirm new password
              <input
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                maxLength={128}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </label>
            <Feedback error={error} />
            <button className="portal-primary" disabled={busy}>
              {busy ? "Saving…" : "Save new password"}
            </button>
          </form>
        </>
      )}
    </div>
  );
}
export function PortalGate({
  children,
  storefront,
  admin = false,
}: {
  children: ReactNode;
  storefront?: StorefrontID;
  admin?: boolean;
}) {
  const [user, setUser] = useState<PortalUser | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    async function check() {
      try {
        const data = await portalRequest<{ user: PortalUser }>("auth/me");
        if (active) {
          setUser(data.user);
          setError("");
        }
      } catch (e) {
        if (!active) return;
        setUser(null);
        if (e instanceof PortalError && e.status === 401) {
          clearPrivateBrowserState();
          window.location.replace("/commerce/login");
        } else setError(e instanceof Error ? e.message : "Unable to check access");
      }
    }
    void check();
    const timer = window.setInterval(() => void check(), 30_000);
    const focus = () => void check();
    window.addEventListener("focus", focus);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", focus);
    };
  }, []);
  if (!user)
    return (
      <PortalFrame>
        <div className="portal-empty" role="status">
          {error || "Opening your workspace…"}
          {error && (
            <p>
              <a href="/commerce/login">Return to sign in</a>
            </p>
          )}
        </div>
      </PortalFrame>
    );
  if (user.must_change_password)
    return (
      <PortalFrame>
        <PortalAccountBar user={user} />
        <PasswordForm forced />
      </PortalFrame>
    );
  if ((admin && user.role !== "admin") || (storefront && !user.storefronts.includes(storefront)))
    return (
      <PortalFrame>
        <PortalAccountBar user={user} />
        <div className="portal-empty">
          <LockKeyhole size={32} />
          <h1>Access hasn’t been assigned</h1>
          <p>Your administrator controls which categories you can use.</p>
          <a href="/demo/commerce">Return to your workspace</a>
        </div>
      </PortalFrame>
    );
  return (
    <PortalContext.Provider key={user.id} value={user}>
      {children}
    </PortalContext.Provider>
  );
}
const ICONS = { clothing: ShoppingBag, beauty: Sparkles, footwear: Footprints, fashion: Watch };
function CategoryEntry({ id }: { id: StorefrontID }) {
  const [resume, setResume] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const category = STOREFRONTS[id];
  const Icon = ICONS[id];
  useEffect(() => {
    let mounted = true;
    async function checkHistory() {
      try {
        const status = await liveStatus(id);
        if (!mounted) return;
        if (status.active) setResume("active");
        else {
          const page = await listLive(id);
          if (mounted) setResume(page.conversations.find((item) => !item.is_empty)?.id ?? null);
        }
        if (mounted) setReady(true);
      } catch {
        // The category link still opens the normal reconnect flow.
      }
    }
    void checkHistory();
    return () => {
      mounted = false;
    };
  }, [id]);
  async function enter(fresh: boolean) {
    setBusy(true);
    setError("");
    try {
      if (fresh) await newLive(id);
      else if (resume && resume !== "active") await openLive(resume, id);
      window.location.assign("/" + id);
    } catch {
      setError("Could not open this chat. Try again.");
      setBusy(false);
    }
  }
  return (
    <article className={`portal-category store-department store-department-${id}`}>
      <a href={`/${id}`} className="store-department-image" aria-label={`Browse ${category.label}`}>
        {COLLECTIONS[id].image ? (
          <img src={COLLECTIONS[id].image} alt="" />
        ) : (
          <Icon size={90} strokeWidth={1} aria-hidden="true" />
        )}
      </a>
      <div className="portal-category-top">
        <span className="portal-icon">
          <Icon size={24} />
        </span>
      </div>
      <h2>{category.label}</h2>
      <p>{COLLECTIONS[id].description}</p>
      <div className="portal-category-actions">
        {ready ? (
          <>
            {resume && (
              <button disabled={busy} onClick={() => void enter(false)}>
                Continue shopping
              </button>
            )}
            <button disabled={busy} onClick={() => void enter(true)}>
              Browse collection
            </button>
          </>
        ) : (
          <a href={`/${id}`}>Browse {category.label}</a>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </article>
  );
}
export function Workspace() {
  const user = usePortalUser()!;
  return (
    <div className="commerce-app store-page store-home">
      <StoreHeader allowed={user.storefronts} account={<PortalAccountBar user={user} />} />
      <main className="store-home-main">
        <section className="store-home-hero">
          <div>
            <span className="store-eyebrow">WELCOME TO THE QUERIX SHOP</span>
            <h1>
              Good finds.
              <br />
              Made personal.
            </h1>
            <p>
              Explore the collections. Discover what you love. And when you need a little guidance,
              your shopping assistant is right there.
            </p>
            <a href="#departments">Explore the collections</a>
          </div>
          <div className="store-home-collage">
            <img src="/commerce/photos/blue-shirt.webp" alt="" />
            <img src="/commerce/photos/daily-cream.webp" alt="" />
            <span>A little more you.</span>
          </div>
        </section>
        <section className="portal-heading" id="departments">
          <h2>Find your next favorite</h2>
          <p>Your collections. A more personal way to shop.</p>
        </section>
        {user.storefronts.length ? (
          <div className="portal-category-grid">
            {(Object.keys(STOREFRONTS) as StorefrontID[])
              .filter((id) => user.storefronts.includes(id))
              .map((id) => (
                <CategoryEntry key={id} id={id} />
              ))}
          </div>
        ) : (
          <div className="portal-card portal-empty">
            <LockKeyhole size={28} />
            <h2>No categories assigned yet</h2>
            <p>Contact your administrator to enable access. Your account is ready.</p>
          </div>
        )}
        <p className="portal-footnote">
          Your shopping conversations are saved to your account. This demo uses historical catalog
          prices; stock and checkout are not available.
        </p>
      </main>
    </div>
  );
}
export function AccountPage() {
  const user = usePortalUser()!;
  return (
    <PortalFrame>
      <PortalAccountBar user={user} />
      <PasswordForm />
    </PortalFrame>
  );
}
