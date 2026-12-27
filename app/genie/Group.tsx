"use client";

import { useEffect, useState } from "react";
import Tracker from "./Tracker";
import styles from "./genie.module.css";

type View = { code: string; host: boolean; items: { dish_id: string; name: string; quantity: number }[]; skipped: string[]; due?: number; overBudget?: boolean; owed?: { name: string; amount: number }[] };

export default function Group({ token, onCart }: { token: string; onCart: () => void }) {
  const [view, setView] = useState<View>();
  const [note, setNote] = useState("");
  const [ordered, setOrdered] = useState("");
  const [placed, setPlaced] = useState<{ restaurant: string; total: number; due?: number; items: View["items"] }>();
  const [entry, setEntry] = useState("");

  async function call(action: string, code = view?.code) {
    if (action !== "sync" && action !== "view") setNote("");
    const res = await fetch("/api/group", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ action, code }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 404 || res.status === 403) { setView(undefined); history.replaceState(null, "", location.pathname); }
      return setNote(data.error ?? "Group order failed.");
    }
    if (data.left) { setView(undefined); history.replaceState(null, "", location.pathname); return; }
    if (data.ordered) { setView(undefined); setNote(""); setPlaced(data.order); return setOrdered(data.ordered); }
    setOrdered("");
    setView(data);
    if (action === "sync") setNote(data.skipped[0] ?? "");
    history.replaceState(null, "", "?group=" + data.code);
    if (action === "take") {
      onCart();
      setNote(data.skipped.length ? "Not added: " + data.skipped.join("; ") : "Added to your cart. Review the order to place it.");
    }
  }

  useEffect(() => {
    const code = new URLSearchParams(location.search).get("group");
    if (code) void call("join", code);
  }, [token]);

  // A member's cart is sent to the host automatically; the host sees it arrive.
  useEffect(() => {
    if (!view) return;
    const timer = setInterval(() => void call(view.host ? "view" : "sync", view.code), 4000);
    return () => clearInterval(timer);
  }, [view?.code, view?.host]);

  const button = (label: string, onClick: () => void) => <button type="button" className={styles.secondary} onClick={onClick}>{label}</button>;
  return (
    <section className={styles.preferences} aria-label="Group order">
      <h3>Group order</h3>
      {ordered && <><p>The host placed the order.</p>
        {!!placed?.due && <p role="status"><strong>Please send Rs {placed.due} to the host.</strong></p>}
        {placed && <><p>{placed.restaurant}, total <strong>Rs {placed.total}</strong></p>
          <ul>{placed.items.map((i) => <li key={i.dish_id}>{i.name} × {i.quantity}</li>)}</ul></>}
        <Tracker token={token} orderId={ordered} /></>}
      {!view ? (
        <>
          {button("Start group order", () => void call("create"))}
          <form onSubmit={(e) => { e.preventDefault(); void call("join", entry); }}>
            <input aria-label="Group code" placeholder="Enter a code" value={entry} maxLength={8} size={10} onChange={(e) => setEntry(e.target.value.toUpperCase())} />
            {" "}<button type="submit" className={styles.secondary} disabled={entry.length !== 8}>Join</button>
          </form>
        </>
      ) : (
        <>
          <p>Code <strong>{view.code}</strong></p>
          {view.items.map((i) => <p key={i.dish_id}>{i.name} <strong>× {i.quantity}</strong></p>)}
          {view.host ? (
            <>
              {view.owed?.map((p) => <p key={p.name}>{p.name} owes you <strong>Rs {p.amount}</strong></p>)}
              {button("Copy code", () => void navigator.clipboard.writeText(view.code).then(() => setNote("Code copied.")))}
              {button("Copy invite link", () => void navigator.clipboard.writeText(location.href).then(() => setNote("Link copied.")))}
              {button("Move to my cart", () => void call("take"))}
            </>
          ) : (
            <>
              {!!view.due && <p>Your share <strong>Rs {view.due}</strong>. Send it to the host.{view.overBudget ? " This is above your budget." : ""}</p>}
              <p>Add dishes as usual. They reach the host automatically and leave your cart when the host takes them. Only the host can order.</p>
              {button("Leave group", () => void call("leave"))}
            </>
          )}
        </>
      )}
      {note && <p role="status">{note}</p>}
    </section>
  );
}
