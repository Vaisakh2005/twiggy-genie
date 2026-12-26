"use client";

import { useState } from "react";
import Tracker from "./Tracker";

type Step = { id: number; tool: string; args: unknown; ok?: boolean; ms?: number; result?: string };
type Line = { who: "you" | "genie" | "error"; text: string; steps?: Step[]; secs?: string };

function Steps({ steps }: { steps: Step[] }) {
  return steps.map((s) => (
    <details key={s.id} style={{ fontSize: 13 }}>
      <summary style={{ cursor: "pointer" }}>
        {s.ms === undefined ? "Running" : s.ok ? "Done" : "Blocked or failed"}: {s.tool}
        {s.ms !== undefined && ` (${(s.ms / 1000).toFixed(1)} s)`}
      </summary>
      <div style={{ opacity: 0.7, fontFamily: "monospace" }}>
        <div>Input: {JSON.stringify(s.args)}</div>
        {s.result && <div>Result: {s.result}</div>}
      </div>
    </details>
  ));
}

const field = { padding: 10, border: "1px solid #8a8f98", borderRadius: 6, font: "inherit", background: "transparent", color: "inherit" } as const;
const button = { ...field, background: "#0b6b50", borderColor: "#0b6b50", color: "#fff", cursor: "pointer" } as const;

export default function Genie() {
  const [token, setToken] = useState("");
  const [draftToken, setDraftToken] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [input, setInput] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [chatState, setChatState] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<Step[]>([]);
  const [error, setError] = useState("");

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (data.token) setToken(data.token);
    else setError(data.error ?? `Sign-in failed (${res.status})`);
  }

  async function send(message: string) {
    if (!message.trim() || busy) return;
    setInput("");
    setBusy(true);
    setLive([]);
    setLines((l) => [...l, { who: "you", text: message }]);
    let steps: Step[] = [];
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/x-ndjson", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ message, state: chatState }),
      });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error ?? `Chat failed (${res.status})`);
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let finished = false;
      while (!finished) {
        const { value, done } = await reader.read();
        if (done) break;
        const parts = (buffer + value).split("\n");
        buffer = parts.pop() ?? "";
        for (const part of parts) {
          const data = JSON.parse(part);
          if (data.type === "start") steps = [...steps, data];
          else if (data.type === "end") steps = steps.map((x) => (x.id === data.id ? { ...x, ok: data.ok, ms: data.ms, result: data.result } : x));
          else if (data.type === "error") throw new Error(data.error);
          else {
            finished = true;
            setChatState(data.state);
            const secs = (data.stats.ms / 1000).toFixed(1);
            setLines((l) => [...l, { who: "genie", text: data.reply, steps, secs }]);
          }
          setLive(steps);
        }
      }
      if (!finished) throw new Error("The reply was cut off. Check your cart or order before retrying.");
    } catch (e) {
      setLines((l) => [...l, { who: "error", text: e instanceof Error ? e.message : "Chat failed", steps }]);
    }
    setLive([]);
    setBusy(false);
  }

  return (
    <main style={{ maxWidth: 640, margin: "0 auto", padding: 16, display: "grid", gap: 12 }}>
      <h1 style={{ fontSize: 28, fontWeight: 700 }}>Twiggy Genie</h1>
      {!token ? (
        <>
          <form onSubmit={login} style={{ display: "grid", gap: 8 }}>
            <input style={field} type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <input style={field} type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <button style={button}>Sign in</button>
          </form>
          <form onSubmit={(e) => { e.preventDefault(); setToken(draftToken.trim()); }} style={{ display: "flex", gap: 8 }}>
            <input style={{ ...field, flex: 1 }} placeholder="Or paste a token" value={draftToken} onChange={(e) => setDraftToken(e.target.value)} />
            <button style={button}>Use token</button>
          </form>
          {error && <p role="alert">{error}</p>}
        </>
      ) : (
        <>
          <div aria-live="polite" style={{ display: "grid", gap: 10 }}>
            {!lines.length && <p>Try: “Find me a peanut-free dinner under Rs 400”.</p>}
            {lines.map((l, i) => (
              <div key={i} style={{ justifySelf: l.who === "you" ? "end" : "start", maxWidth: "85%", padding: 12, borderRadius: 10, border: `1px solid ${l.who === "error" ? "#c0362c" : "#8a8f98"}`, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                {l.text}
                {l.who === "genie" && /^Order placed\./.test(l.text) && (
                  <Tracker token={token} orderId={l.text.split("Order ID: ")[1]} />
                )}
                {l.steps && (
                  <div style={{ marginTop: 6 }}>
                    <Steps steps={l.steps} />
                    {l.secs && <div style={{ fontSize: 12, opacity: 0.7 }}>{l.steps.length ? "" : "No tools, "}{l.secs} s total</div>}
                  </div>
                )}
              </div>
            ))}
            {busy && (
              <div>
                <Steps steps={live} />
                <p>Genie is working…</p>
              </div>
            )}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); send(input); }} style={{ display: "flex", gap: 8 }}>
            <input style={{ ...field, flex: 1 }} aria-label="Message" placeholder="What would you like to eat?" value={input} onChange={(e) => setInput(e.target.value)} />
            <button style={button} disabled={busy}>Send</button>
          </form>
        </>
      )}
    </main>
  );
}
