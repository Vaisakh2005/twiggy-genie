"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Tracker from "./Tracker";
import Group from "./Group";
import { useVoice } from "../../lib/useVoice";
import { emptyCart, fromTrace, loadCart, readChatResponse, type Cart, type ToolTrace } from "./chat-response";
import styles from "./genie.module.css";

const icons = {
  spark: "M12 2c.7 5.3 2.7 7.3 8 8-5.3.7-7.3 2.7-8 8-.7-5.3-2.7-7.3-8-8 5.3-.7 7.3-2.7 8-8ZM20 14v6m-3-3h6M4 15v5m-2.5-2.5h5",
  pin: "M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0ZM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1",
  plus: "M12 5v14M5 12h14",
  chat: "M20 11.5a8 8 0 0 1-8 8H4l1.7-4A8 8 0 1 1 20 11.5ZM8 11.5h.01m4 0h.01m4 0h.01",
  route: "M7 6h9a3 3 0 1 1 0 6H8a3 3 0 1 0 0 6h9M5 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm14 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  link: "M10 13a4 4 0 0 0 6 .4l4-4a4 4 0 0 0-5.7-5.7L12 6m0 12-2.3 2.3A4 4 0 0 1 4 14.6l4-4A4 4 0 0 1 14 11",
  bag: "M4 8h16v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Zm4 1V6a4 4 0 1 1 8 0v3",
  flame: "M12 22c-4 0-7-2.7-7-6.3 0-3 2.5-5.6 4-7.3-.2 2.3.8 3.4 2 4 2-3 2.3-6.4 2-10.4 3.7 3.4 6 7.4 6 12.4 0 4.4-2.8 7.6-7 7.6Z",
  leaf: "M20 4c0 8-2 15-9 15a6 6 0 0 1-6-6C5 6 12 4 20 4ZM5 20l8-8",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2",
  up: "m5 12 7-7 7 7M12 5v14",
  right: "m12 5 7 7-7 7m7-7H5",
  diagonal: "m7 17 10-10M7 7h10v10",
  close: "m6 6 12 12M18 6 6 18",
  refresh: "M20 8a8 8 0 0 0-14-2L3 9m0-5v5h5m-4 7a8 8 0 0 0 14 2l3-3m0 5v-5h-5",
  shield: "m12 22 5-3a7 7 0 0 0 3-6V5l-8-3-8 3v8a7 7 0 0 0 3 6l5 3Zm-3-10 2 2 4-4",
  mic: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 11a7 7 0 0 0 14 0m-7 7v3",
  stop: "M7 7h10v10H7z",
  speaker: "M4 9v6h4l5 4V5L8 9zM16 8a6 6 0 0 1 0 8m2-10a9 9 0 0 1 0 12",
  mute: "M4 9v6h4l5 4V5L8 9zM17 9l5 6m0-6-5 6",
  check: "m5 12 4 4L19 6",
  code: "m8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18",
  alert: "M12 9v4m0 3h.01M10 4a2 2 0 0 1 4 0l7 13a2 2 0 0 1-2 3H5a2 2 0 0 1-2-3Z",
  chevron: "m9 6 6 6-6 6",
  exit: "M10 4H5v16h5m4-4 4-4-4-4m4 4h-9",
} as const;

type IconName = keyof typeof icons;
type Profile = { city?: string; diet?: string; allergens?: string[]; budget?: number; email?: string | null };
type Entry = { id: number; who: "you" | "genie" | "error"; text: string; steps?: ToolTrace[]; ms?: number };
type Mode = "login" | "signup" | "token";

const cities = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const allergens = ["peanut", "shellfish", "dairy", "gluten", "soy", "tree_nut", "egg"];
const diets = { all: "All", veg: "Vegetarian", jain: "Jain", eggetarian: "Eggetarian", nonveg: "Non-vegetarian" } as const;
const suggestions: { icon: IconName; title: string; hint: string; message: string }[] = [
  { icon: "flame", title: "Spicy under ₹300", hint: "Vegetarian · no peanuts", message: "Find me something spicy and vegetarian under ₹300, no peanuts." },
  { icon: "leaf", title: "Find a Jain lunch", hint: "Mild and light", message: "Find me a light, mild Jain lunch." },
  { icon: "clock", title: "Something quick", hint: "South Indian · within 30 min", message: "Find me South Indian food that arrives in 30 minutes." },
];
const toolLabels: Record<string, string> = {
  search_restaurants: "Search restaurants",
  get_menu: "Check menu",
  view_cart: "Check cart",
  add_to_cart: "Update cart",
  preview_order: "Prepare order preview",
  place_order: "Place order",
  track_order: "Track order",
  cancel_order: "Cancel order",
  whoami: "Check profile",
};
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0 });

function Icon({ name, className }: { name: IconName; className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]} /></svg>;
}

function Mark() {
  return <span className={styles.mark}><Icon name="spark" /></span>;
}

function ActionIcon({ icon, label, onClick, active, disabled }: {
  icon: IconName;
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button type="button" className={styles.iconButton} title={label} aria-label={label} aria-pressed={active}
      onClick={onClick} disabled={disabled}>
      <Icon name={icon} />
    </button>
  );
}

function printable(value: unknown) {
  if (typeof value === "string") return value;
  return JSON.stringify(value, null, 2);
}

function Activity({ steps, live = false, ms }: { steps: ToolTrace[]; live?: boolean; ms?: number }) {
  if (!steps.length && typeof ms !== "number") return null;
  return (
    <div className={styles.activity}>
      {steps.length > 0 && (
        <details className={styles.activityFold} open={live || undefined}>
          <summary><Icon name="code" /><span>Tool activity</span><span className={styles.activityCount}>{steps.length}</span><Icon name="chevron" /></summary>
          <ol className={styles.steps}>
            {steps.map((step, index) => {
              const running = live && step.ms === undefined && step.ok === undefined;
              return (
                <li key={step.id ?? index}>
                  <details className={styles.step}>
                    <summary>
                      <span className={styles.stepStatus} data-state={running ? "running" : step.ok === false ? "error" : "done"}>
                        {running ? <span /> : <Icon name={step.ok === false ? "alert" : "check"} />}
                      </span>
                      <span>{toolLabels[step.tool] ?? step.tool.replaceAll("_", " ")}</span>
                      <span className={styles.stepTime}>{running ? "Running" : step.ms === undefined ? "" : (step.ms / 1000).toFixed(1) + " s"}</span>
                    </summary>
                    <div className={styles.stepDetails}>
                      <code>{step.tool}</code>
                      {step.args !== undefined && <pre>{printable(step.args)}</pre>}
                      {step.result !== undefined && <pre>{printable(step.result)}</pre>}
                    </div>
                  </details>
                </li>
              );
            })}
          </ol>
        </details>
      )}
      {typeof ms === "number" && <span className={styles.elapsed}>{(ms / 1000).toFixed(1)} s total</span>}
    </div>
  );
}

function choicesOf(text: string) {
  const lines = text.split("\n");
  if (!lines.at(-1)?.trim().startsWith("Reply with the number")) return [];
  return lines.flatMap((line) => {
    const match = line.match(/^(\d+)\.\s+(.+?)\s+-\s+(?:Rs\.?\s*|₹\s*)([\d,.]+)\s*$/i);
    return match ? [{ id: match[1], name: match[2], price: Number(match[3].replaceAll(",", "")) }] : [];
  });
}

function AssistantEntry({ entry, actionable, token, voiceActive, onVoice, send }: {
  entry: Entry;
  actionable: boolean;
  token: string;
  voiceActive: boolean;
  onVoice: () => void;
  send: (text: string) => void;
}) {
  const options = choicesOf(entry.text);
  const order = entry.text.match(/^Order placed\.[\s\S]*?Order ID: ([-\w]+)/)?.[1];
  const approval = /Reply ["“]?yes["”]? (?:to place|once more|to cancel|to replace)/i.test(entry.text);
  const text = options.length ? entry.text.split("\n")[0] : entry.text;
  return (
    <article className={styles.assistant}>
      <Mark />
      <div className={styles.assistantBody}>
        <span className={styles.author}>Genie</span>
        <div className={styles.reply} data-error={entry.who === "error" || undefined}>
          <p>{text}</p>
          {options.length > 0 && (
            <div className={styles.variants}>
              {options.map((option) => (
                <button type="button" className={styles.variant} key={option.id} disabled={!actionable} onClick={() => send(option.id)}>
                  <span className={styles.optionNumber}>{option.id}</span>
                  <span>{option.name}</span><strong>{money.format(option.price)}</strong>
                </button>
              ))}
            </div>
          )}
          {approval && actionable && (
            <div className={styles.approval}>
              <button type="button" className={styles.primary} onClick={() => send("yes")}>Confirm</button>
              <button type="button" className={styles.secondary} onClick={() => send("no")}>Not now</button>
            </div>
          )}
          {order && <div className={styles.tracking}><Tracker token={token} orderId={order} /></div>}
        </div>
        <div className={styles.messageFooter}>
          {entry.who === "genie" && (
            <ActionIcon icon={voiceActive ? "stop" : "speaker"} label={voiceActive ? "Stop reading" : "Read this message aloud"} onClick={onVoice} />
          )}
          <Activity steps={entry.steps ?? []} ms={entry.ms} />
        </div>
      </div>
    </article>
  );
}

function CartPanel({ cart, cartError, profile, signedIn, onRefresh, onReview, open, onClose, busy, token, onPrefs }: {
  onPrefs: (change: Partial<Profile>) => void;
  token: string;
  cart: Cart; cartError: string; profile: Profile; signedIn: boolean; onRefresh: () => void;
  onReview: () => void; open: boolean; onClose: () => void; busy: boolean;
}) {
  const quantity = cart.items.reduce((sum, item) => sum + item.quantity, 0);
  const diet = diets[profile.diet as keyof typeof diets];
  return (
    <aside className={styles.orderPanel} data-open={open} aria-label="Your cart and delivery profile" id="genie-cart">
      <div className={styles.cartHeading}>
        <span className={styles.cartMark}><Icon name="bag" /></span>
        <div><h2>Your cart</h2><p>{quantity} {quantity === 1 ? "item" : "items"}</p></div>
        <div className={styles.cartActions}>
          {signedIn && <ActionIcon icon="refresh" label="Refresh cart" onClick={onRefresh} />}
          <div className={styles.cartClose}><ActionIcon icon="close" label="Close cart" onClick={onClose} /></div>
        </div>
      </div>
      <div className={styles.cartContent} aria-live="polite">
        {cartError && <p className={styles.formError}>{cartError}</p>}
        {!quantity ? (
          <div className={styles.cartEmpty}>
            <span><Icon name="bag" /></span>
            <h3>Your cart is empty</h3>
            <p>Ask Genie to add a dish to get started.</p>
          </div>
        ) : (
          <>
            {cart.restaurant_name && <h3 className={styles.merchant}>{cart.restaurant_name}</h3>}
            <ul className={styles.cartLines}>
              {cart.items.map((item) => (
                <li key={item.dish_id}><div><strong>{item.name}</strong><small>{item.quantity} × {money.format(item.price)}</small>
                  {item.safe === false && <small className={styles.formError}>Check dietary restrictions</small>}</div>
                  <strong>{money.format(item.line_total ?? item.price * item.quantity)}</strong>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {signedIn && (diet || profile.allergens?.length || profile.budget != null) && (
        <section className={styles.preferences} aria-label="Delivery preferences">
          <h3><Icon name="shield" /> Your preferences</h3>
          {diet && <p>Diet <select aria-label="Diet for this order" value={profile.diet} disabled={busy} onChange={(event) => { onPrefs({ diet: event.target.value }); }}>
            {Object.entries(diets).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></p>}
          {!!profile.allergens?.length && <p>Allergens <strong>{profile.allergens.map((item) => <button type="button" key={item} className={styles.secondary} disabled={busy} title="Remove allergy"
            onClick={() => onPrefs({ allergens: profile.allergens?.filter((a) => a !== item) })}>{item.replaceAll("_", " ")} ×</button>)}</strong></p>}
          {profile.budget != null && <p>Budget <strong>{money.format(profile.budget)}</strong></p>}
        </section>
      )}
      {signedIn && <Group key={token} token={token} onCart={onRefresh} />}
      <div className={styles.cartSummary}>
        <div className={styles.total}><span>Total</span><strong>{money.format(cart.total)}</strong></div>
        <button type="button" className={styles.review} disabled={!quantity || busy} onClick={onReview}>Review order <Icon name="right" /></button>
      </div>
    </aside>
  );
}

function Dialog({ dialog, title, children }: {
  dialog: { current: HTMLDialogElement | null }; title: string; children: ReactNode;
}) {
  return (
    <dialog ref={dialog} className={styles.dialog} aria-label={title}>
      <div className={styles.dialogHeading}>
        <h2>{title}</h2>
        <ActionIcon icon="close" label="Close dialog" onClick={() => dialog.current?.close()} />
      </div>
      {children}
    </dialog>
  );
}

export default function Genie() {
  const [token, setToken] = useState("");
  const [profile, setProfile] = useState<Profile>({});
  const [authMode, setAuthMode] = useState<Mode>("login");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [input, setInput] = useState("");
  const [lines, setLines] = useState<Entry[]>([]);
  const [chatState, setChatState] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<{ draft: string; steps: ToolTrace[] }>({ draft: "", steps: [] });
  const [cart, setCart] = useState<Cart>(emptyCart);
  const [cartError, setCartError] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const [endpoint, setEndpoint] = useState("");
  const [copied, setCopied] = useState(false);
  const [slide, setSlide] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setSlide((n) => (n + 1) % 4), 5000);
    return () => clearInterval(timer);
  }, []);
  const chatScroll = useRef<HTMLDivElement>(null);
  const messageInput = useRef<HTMLTextAreaElement>(null);
  const authDialog = useRef<HTMLDialogElement>(null);
  const mcpDialog = useRef<HTMLDialogElement>(null);
  const cartVersion = useRef(0);
  const turn = useRef(0);
  const sending = useRef(false);
  const voice = useVoice(token, (text) => { void send(text); });
  const quantity = cart.items.reduce((sum, item) => sum + item.quantity, 0);

  useEffect(() => {
    const view = chatScroll.current;
    if (view) view.scrollTop = view.scrollHeight;
  }, [lines.length, live.draft.length, live.steps.length]);

  // Stay signed in across reloads. sessionStorage is cleared when the tab closes.
  useEffect(() => {
    const saved = sessionStorage.getItem("genie-token");
    if (!saved) return;
    void fetch("/api/profile", { headers: { Authorization: "Bearer " + saved }, cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) sessionStorage.removeItem("genie-token");
        if (!response.ok) return;
        setProfile(await response.json());
        try {
          const chat = JSON.parse(sessionStorage.getItem("genie-chat") ?? "null");
          if (chat?.token === saved) {
            turn.current = Math.max(0, ...chat.lines.map((l: Entry) => l.id));
            setLines(chat.lines);
            setChatState(chat.state);
          }
        } catch { /* a damaged saved chat is ignored */ }
        setToken(saved);
        void refreshCart(saved);
      }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the conversation across reloads, in this tab only.
  useEffect(() => {
    if (!token || !lines.length) return;
    try {
      sessionStorage.setItem("genie-chat", JSON.stringify({ token, lines, state: chatState }));
    } catch { /* storage full: the chat still works */ }
  }, [token, lines, chatState]);

  function openAuth(mode: Mode = "login") {
    setAuthMode(mode);
    setAuthError("");
    authDialog.current?.showModal();
  }

  async function refreshCart(session: string) {
    if (!session) return;
    const version = ++cartVersion.current;
    setCartError("");
    try {
      const current = await loadCart(session);
      if (cartVersion.current === version) setCart(current);
    } catch {
      if (cartVersion.current === version) setCartError("Cart unavailable. Use Refresh cart to try again.");
    }
  }

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthError("");
    const element = event.currentTarget;
    const form = new FormData(element);
    try {
      let session = String(form.get("token") ?? "").trim();
      if (authMode !== "token") {
        const email = form.get("email");
        const password = form.get("password");
        const credentials = authMode === "signup"
          ? {
              email, password, city: form.get("city"), diet: form.get("diet"),
              allergens: form.getAll("allergens"), budget: Number(form.get("budget")),
              address: String(form.get("address") ?? "").trim() || null,
            }
          : { email, password };
        const response = await fetch("/api/auth/" + authMode, {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(credentials),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.token) throw new Error(data.error ?? "Couldn’t sign in.");
        session = data.token;
      }
      const response = await fetch("/api/profile", { headers: { Authorization: "Bearer " + session }, cache: "no-store" });
      if (!response.ok) throw new Error(response.status === 401 ? "That token is invalid or expired." : "Couldn’t load your profile.");
      setProfile(await response.json());
      setToken(session);
      sessionStorage.setItem("genie-token", session);
      element.reset();
      authDialog.current?.close();
      void refreshCart(session);
      messageInput.current?.focus();
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Couldn’t sign in.");
    } finally {
      setAuthBusy(false);
    }
  }

  function resetChat() {
    if (sending.current) return;
    voice.stop();
    sessionStorage.removeItem("genie-chat");
    setChatState(undefined);
    setLines([]);
    setInput("");
    messageInput.current?.focus();
  }

  async function changeCity(value: string) {
    const city = cities.find((c) => c.toLowerCase() === value.trim().toLowerCase());
    if (!city || city === profile.city || sending.current) return;
    const response = await fetch("/api/profile", {
      method: "PUT", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ city }),
    });
    if (!response.ok) return;
    setProfile(await response.json());
    resetChat();
    void refreshCart(token);
  }

  function signOut() {
    if (sending.current) return;
    void fetch("/api/auth/login", { method: "DELETE", headers: { Authorization: "Bearer " + token } });
    resetChat();
    cartVersion.current++;
    sessionStorage.removeItem("genie-token");
    setToken("");
    setProfile({});
    setCart(emptyCart);
    setCartError("");
  }

  async function changePrefs(change: Partial<Profile>) {
    const response = await fetch("/api/profile", {
      method: "PUT", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify(change),
    });
    if (!response.ok) return;
    setProfile(await response.json());
    resetChat();
    void refreshCart(token);
  }

  async function send(message: string) {
    const text = message.trim();
    if (!text || sending.current) return;
    if (!token) {
      setInput(text);
      openAuth();
      return;
    }
    sending.current = true;
    voice.unlock();
    voice.stop();
    const id = ++turn.current;
    setInput("");
    setBusy(true);
    setLive({ draft: "", steps: [] });
    setLines((current) => [...current, { id, who: "you", text }]);
    let steps: ToolTrace[] = [];
    try {
      const answer = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/x-ndjson", Authorization: "Bearer " + token },
        body: JSON.stringify({ message: text, state: chatState }),
      });
      const result = await readChatResponse(answer, (progress) => {
        setLive(progress);
        if (progress.steps !== steps) {
          steps = progress.steps;
          const updated = fromTrace(steps);
          if (updated) {
            cartVersion.current++;
            setCart(updated);
            setCartError("");
          }
        }
      });
      setChatState(result.state);
      setLines((current) => [...current, { id, who: "genie", text: result.reply, steps: result.trace, ms: result.ms }]);
      const updated = fromTrace(result.trace);
      if (updated) {
        cartVersion.current++;
        setCart(updated);
        setCartError("");
      } else if (result.trace.some((step) => ["add_to_cart", "preview_order", "place_order"].includes(step.tool))) {
        void refreshCart(token);
      }
      voice.autoSpeak(id, result.reply);
    } catch (error) {
      setLines((current) => [...current, { id, who: "error", text: error instanceof Error ? error.message : "Chat failed.", steps }]);
      void refreshCart(token);
    } finally {
      // Chat can add or remove an allergy, so reload the preferences after every message.
      void fetch("/api/profile", { headers: { Authorization: "Bearer " + token }, cache: "no-store" })
        .then(async (r) => { if (r.ok) setProfile(await r.json()); }).catch(() => {});
      setLive({ draft: "", steps: [] });
      setBusy(false);
      sending.current = false;
    }
  }

  function openMcp() {
    setEndpoint(window.location.origin + "/mcp");
    setCopied(false);
    mcpDialog.current?.showModal();
  }

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.brand}><Mark /><span>Twiggy<span className={styles.brandAccent}> Genie</span></span></div>
        <div className={styles.topActions}>
          {profile.city && <label className={styles.location}><Icon name="pin" />
            <input key={profile.city} list="genie-cities" defaultValue={profile.city} aria-label="Delivery city" size={11} disabled={busy}
              onFocus={(event) => { event.currentTarget.value = ""; }}
              onBlur={(event) => { event.currentTarget.value = profile.city ?? ""; }}
              onChange={(event) => { void changeCity(event.target.value); }} />
            <datalist id="genie-cities">{cities.map((city) => <option key={city} value={city} />)}</datalist>
          </label>}
          <button type="button" className={styles.mobileCart} aria-label={"Open cart, " + quantity + " items"} aria-expanded={cartOpen} aria-controls="genie-cart" onClick={() => setCartOpen((open) => !open)}>
            <Icon name="bag" /><span>{quantity}</span>
          </button>
          <button type="button" className={styles.secondary} onClick={token ? signOut : () => openAuth()} disabled={busy && !!token}>
            <Icon name={token ? "exit" : "user"} />{token ? "Sign out" : "Sign in"}
          </button>
        </div>
      </header>

      <div className={styles.workspace}>
        <nav className={styles.sidebar} aria-label="Genie navigation">
          <button className={styles.newChat} type="button" onClick={resetChat} disabled={busy}><Icon name="plus" /> <span>New chat</span></button>
          <div className={styles.navItems}>
            <button type="button" className={styles.navLink} data-active onClick={() => messageInput.current?.focus()}><Icon name="chat" /> <span>Conversation</span></button>
            <button type="button" className={styles.navLink} onClick={() => { const id = lines.map((entry) => entry.text.match(/^Order placed\.[\s\S]*?Order ID: ([-\w]+)/)?.[1]).filter(Boolean).at(-1);
              void send(id ? "Track order " + id : "Track my latest order."); }} disabled={busy}><Icon name="route" /> <span>Track an order</span></button>
          </div>
          <button type="button" className={styles.navLink + " " + styles.mcpLink} onClick={openMcp}><Icon name="link" /> <span>Connect via MCP</span></button>
        </nav>

        <main className={styles.conversation} aria-label="Genie chat">
          <div className={styles.chatScroll} ref={chatScroll}>
            {!lines.length ? (
              <div className={styles.welcome}>
                <section className={styles.hero}>
                  <div className={styles.heroPhoto} aria-hidden="true"
                    style={slide ? { backgroundImage: `url(/food-${slide}.webp)` } : undefined} />
                  <div className={styles.heroCopy}>
                    <h1>What are you<br />craving today?</h1>
                    <p>Tell Genie what sounds good and what you’d like to avoid.</p>
                  </div>
                </section>
                <section aria-labelledby="suggestion-title" className={styles.suggestions}>
                  <h2 id="suggestion-title">Try asking</h2>
                  <div className={styles.suggestionGrid}>
                    {suggestions.map((item) => (
                      <button type="button" key={item.title} className={styles.suggestion} onClick={() => { void send(item.message); }}>
                        <span className={styles.suggestionMark} data-icon={item.icon}><Icon name={item.icon} /></span>
                        <span><strong>{item.title}</strong><small>{item.hint}</small></span>
                        <Icon name="diagonal" className={styles.suggestionArrow} />
                      </button>
                    ))}
                  </div>
                </section>
              </div>
            ) : (
              <div className={styles.transcript} aria-label="Conversation messages">
                {lines.map((entry, index) => entry.who === "you" ? (
                  <div className={styles.userReply} key={entry.id + "-you"}><span className={styles.visuallyHidden}>You</span>{entry.text}</div>
                ) : (
                  <AssistantEntry key={entry.id + "-reply"} entry={entry} actionable={index === lines.length - 1 && !busy}
                    token={token} voiceActive={voice.speaking === entry.id}
                    onVoice={() => { voice.unlock(); if (voice.speaking === entry.id) voice.stop(); else void voice.speak(entry.id, entry.text); }}
                    send={(text) => { void send(text); }} />
                ))}
                {busy && (
                  <article className={styles.assistant}>
                    <Mark />
                    <div className={styles.assistantBody}>
                      <span className={styles.author}>Genie</span>
                      <div className={styles.reply} aria-live="polite">
                        {live.draft ? <p>{live.draft}</p> : <p className={styles.waiting}><span />Genie is working…</p>}
                      </div>
                      <Activity steps={live.steps} live />
                    </div>
                  </article>
                )}
              </div>
            )}
          </div>
          <div className={styles.composeArea}>
            <form className={styles.composer} onSubmit={(event) => { event.preventDefault(); void send(input); }}>
              <textarea aria-label="Message Genie" placeholder="What would you like to eat?" ref={messageInput} rows={1}
                maxLength={1000} value={input} onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    void send(input);
                  }
                }} />
              <div className={styles.composeActions}>
                <ActionIcon icon={voice.mic === "recording" ? "stop" : "mic"} label={voice.mic === "recording" ? "Stop recording" : "Speak"}
                  active={voice.mic === "recording"} onClick={() => { if (!token) openAuth(); else { voice.unlock(); void voice.toggleMic(); } }}
                  disabled={busy || voice.mic === "working"} />
                {token && <ActionIcon icon={voice.auto ? "speaker" : "mute"} label="Read all replies aloud" active={voice.auto} onClick={voice.toggleAuto} />}
                <button type="submit" className={styles.send} aria-label="Send message" disabled={busy || !input.trim()}><Icon name="up" /></button>
              </div>
            </form>
            <div className={styles.composerFoot}>
              {voice.error ? <span role="alert" className={styles.formError}>{voice.error}</span>
                : voice.mic === "recording" ? <span role="status">Listening. Select stop when you’re done.</span>
                : voice.mic === "working" ? <span role="status">Transcribing…</span>
                : <span>Genie asks before placing an order.</span>}
            </div>
          </div>
        </main>

        {cartOpen && <button type="button" className={styles.backdrop} aria-label="Dismiss cart" onClick={() => setCartOpen(false)} />}
        <CartPanel token={token} onPrefs={(change) => { void changePrefs(change); }} cart={cart} cartError={cartError} profile={profile} signedIn={!!token} busy={busy}
          open={cartOpen} onClose={() => setCartOpen(false)} onRefresh={() => { void refreshCart(token); }}
          onReview={() => {
            setCartOpen(false);
            const confirm = chatScroll.current?.querySelector<HTMLButtonElement>("." + styles.approval + " button");
            if (confirm) confirm.focus();
            else void send("Preview my order.");
          }} />
      </div>

      <Dialog dialog={authDialog} title={authMode === "signup" ? "Create an account" : "Sign in to Twiggy"}>
        <div className={styles.authTabs} aria-label="Sign-in method">
          {([["login", "Sign in"], ["signup", "Create account"], ["token", "Use token"]] as const).map(([mode, label]) => (
            <button type="button" key={mode} data-active={mode === authMode} onClick={() => { setAuthMode(mode); setAuthError(""); }}>{label}</button>
          ))}
        </div>
        <form key={authMode} className={styles.authForm} onSubmit={(event) => { void authenticate(event); }}>
          {authMode === "token" ? <label>MCP token<input name="token" type="password" autoComplete="off" required /></label> : (
            <>
              <label>Email<input name="email" type="email" autoComplete="email" required /></label>
              <label>Password<input name="password" type="password" minLength={authMode === "signup" ? 8 : undefined}
                autoComplete={authMode === "signup" ? "new-password" : "current-password"} required /></label>
              {authMode === "signup" && <div className={styles.authRow}>
                <label>City<select name="city">{cities.map((city) => <option key={city}>{city}</option>)}</select></label>
                <label>Diet<select name="diet">{Object.entries(diets).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
              </div>}
              {authMode === "signup" && <>
                <fieldset className={styles.allergens}>
                  <legend>Allergies</legend>
                  {allergens.map((item) => <label key={item}><input type="checkbox" name="allergens" value={item} />{item.replace("_", " ")}</label>)}
                </fieldset>
                <label>Delivery address<input name="address" autoComplete="street-address" required /></label>
                <label>Budget per order (₹)<input name="budget" type="number" min={1} step={1} defaultValue={2000} required /></label>
              </>}
            </>
          )}
          {authError && <p className={styles.formError} role="alert">{authError}</p>}
          <button className={styles.primary} type="submit" disabled={authBusy}>
            {authBusy ? "Working…" : authMode === "signup" ? "Create account" : authMode === "token" ? "Use token" : "Sign in"}
          </button>
        </form>
      </Dialog>

      <Dialog dialog={mcpDialog} title="Connect via MCP">
        <p className={styles.dialogText}>Use this Streamable HTTP endpoint with a bearer token in your MCP client.</p>
        <label className={styles.endpoint}>MCP endpoint<input readOnly value={endpoint} onFocus={(event) => event.currentTarget.select()} /></label>
        <button type="button" className={styles.secondary} onClick={() => {
          void navigator.clipboard?.writeText(endpoint).then(() => setCopied(true)).catch(() => setCopied(false));
        }}>{copied ? "Copied" : "Copy endpoint"}</button>
      </Dialog>
    </div>
  );
}
