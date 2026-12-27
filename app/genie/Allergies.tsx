"use client";
import { useEffect, useState } from "react";

const ALL = ["peanut", "shellfish", "dairy", "gluten", "soy", "tree_nut", "egg"];

export default function Allergies({ token, busy }: { token: string; busy: boolean }) {
  const [saved, setSaved] = useState<string[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const headers = { "Content-Type": "application/json", Authorization: "Bearer " + token };

  const show = (list: string[]) => {
    setSaved(list);
    setPicked(list);
  };

  // Reload after each chat reply, so a change made in chat shows here.
  useEffect(() => {
    if (busy) return;
    fetch("/api/profile", { headers: { Authorization: "Bearer " + token }, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((p) => show(p.allergens ?? []))
      .catch(() => setStatus("Could not load allergies."));
  }, [token, busy]);

  async function save() {
    setStatus("Saving…");
    const r = await fetch("/api/profile", { method: "PUT", headers, body: JSON.stringify({ allergens: picked }) }).catch(() => null);
    if (!r?.ok) return setStatus("Could not save. Try again.");
    show((await r.json()).allergens);
    setStatus("Saved.");
  }

  const changed = picked.length !== saved.length || picked.some((a) => !saved.includes(a));
  const label = (a: string) => a.replaceAll("_", " ");

  return (
    <details>
      <summary style={{ fontSize: ".76rem", cursor: "pointer", marginTop: 4 }}>
        Allergens: <strong>{saved.length ? saved.map(label).join(", ") : "none"}</strong> (edit)
      </summary>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 10px", margin: "6px 0", fontSize: ".76rem" }}>
        {ALL.map((a) => (
          <label key={a} style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <input type="checkbox" checked={picked.includes(a)} disabled={busy}
              onChange={(e) => { setStatus(""); setPicked(e.target.checked ? [...picked, a] : picked.filter((x) => x !== a)); }} />
            {label(a)}
          </label>
        ))}
      </div>
      <button type="button" disabled={!changed || busy} onClick={() => { void save(); }}>Save allergies</button>
      <span role="status" style={{ fontSize: ".72rem", marginLeft: 8 }}>{status}</span>
    </details>
  );
}
