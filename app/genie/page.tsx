"use client";

import { useState } from "react";
import Tracker from "./Tracker";
import { useVoice } from "../../lib/useVoice";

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
const button = { ...field, background: "#0b6b50", border: "1px solid #0b6b50", color: "#fff", cursor: "pointer" } as const;

const icon = { ...field, cursor: "pointer", display: "grid", placeItems: "center" } as const;
const on = { ...icon, background: "#0b6b50", border: "1px solid #0b6b50", color: "#fff" } as const;

function Icon({ d }: { d: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
const MIC = "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3";
const STOP = "M7 7h10v10H7z";
const SPEAKER = "M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7";
const MUTED = "M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6";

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
  const [draft, setDraft] = useState("");

  const voice = useVoice(token, (text) => send(text));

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
    voice.stop();
    const replyAt = lines.length + 1;
    setInput("");
    setBusy(true);
    setLive([]);
    setDraft("");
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
          else if (data.type === "delta") setDraft((d) => d + data.text);
          else if (data.type === "reset") setDraft("");
          else {
            finished = true;
            setDraft("");
            setChatState(data.state);
            const secs = (data.stats.ms / 1000).toFixed(1);
            setLines((l) => [...l, { who: "genie", text: data.reply, steps, secs }]);
            voice.autoSpeak(replyAt, data.reply);
          }
          setLive(steps);
        }
      }
      if (!finished) throw new Error("The reply was cut off. Check your cart or order before retrying.");
    } catch (e) {
      setLines((l) => [...l, { who: "error", text: e instanceof Error ? e.message : "Chat failed", steps }]);
    }
    setLive([]);
    setDraft("");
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
                {l.who !== "you" && (
                  <button type="button" style={{ ...(voice.speaking === i ? on : icon), padding: 6, marginTop: 6 }} aria-label={voice.speaking === i ? "Stop reading" : "Read this message aloud"} title={voice.speaking === i ? "Stop reading" : "Read aloud"} onClick={() => (voice.speaking === i ? voice.stop() : voice.speak(i, l.text))}>
                    <Icon d={voice.speaking === i ? STOP : SPEAKER} />
                  </button>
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
                {draft ? (
                  <div style={{ maxWidth: "85%", padding: 12, borderRadius: 10, border: "1px solid #8a8f98", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{draft}</div>
                ) : (
                  <p>Genie is working…</p>
                )}
              </div>
            )}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); voice.unlock(); send(input); }} style={{ display: "flex", gap: 8 }}>
            <input style={{ ...field, flex: 1, minWidth: 0 }} aria-label="Message" placeholder="What would you like to eat?" value={input} onChange={(e) => setInput(e.target.value)} />
            <button type="button" style={voice.mic === "recording" ? on : icon} disabled={busy || voice.mic === "working"} aria-label={voice.mic === "recording" ? "Stop recording" : "Speak"} title={voice.mic === "recording" ? "Stop recording" : "Speak"} onClick={() => { voice.unlock(); voice.toggleMic(); }}>
              <Icon d={voice.mic === "recording" ? STOP : MIC} />
            </button>
            <button style={button} disabled={busy}>Send</button>
            <button type="button" style={voice.auto ? on : icon} aria-pressed={voice.auto} aria-label="Read all replies aloud" title={voice.auto ? "Reading all replies: on" : "Reading all replies: off"} onClick={voice.toggleAuto}>
              <Icon d={voice.auto ? SPEAKER : MUTED} />
            </button>
          </form>
          {voice.mic === "recording" && <p role="status">Listening. Click the square when done.</p>}
          {voice.mic === "working" && <p role="status">Transcribing…</p>}
          {voice.error && <p role="alert">{voice.error}</p>}
        </>
      )}
    </main>
  );
}
