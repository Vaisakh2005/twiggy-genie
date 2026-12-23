"use client";

import { useState } from "react";

type Line = { who: "you" | "genie" | "error"; text: string; tools?: string };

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
    setLines((l) => [...l, { who: "you", text: message }]);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ message, state: chatState }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setChatState(data.state);
      const tools = data.trace.map((t: { tool: string }) => t.tool).join(", ");
      const info = `${tools || "no tools"}, ${(data.stats.ms / 1000).toFixed(1)} s`;
      setLines((l) => [...l, { who: "genie", text: data.reply, tools: info }]);
    } catch (e) {
      setLines((l) => [...l, { who: "error", text: e instanceof Error ? e.message : "Chat failed" }]);
    }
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
                {l.tools && <div style={{ fontSize: 12, opacity: 0.7, marginTop: 6 }}>{l.tools}</div>}
              </div>
            ))}
            {busy && <p>Genie is working…</p>}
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
