"use client";

import { useEffect, useState } from "react";

const LABEL: Record<string, string> = {
  PLACED: "Placed", ACCEPTED: "Accepted", PREPARING: "Preparing",
  OUT_FOR_DELIVERY: "Out for delivery", DELIVERED: "Delivered", CANCELLED: "Cancelled",
};

// fetch is used instead of EventSource so the token stays out of the URL.
export default function Tracker({ token, orderId }: { token: string; orderId: string }) {
  const [status, setStatus] = useState("");

  useEffect(() => {
    const stop = new AbortController();
    (async () => {
      let last = "";
      while (!stop.signal.aborted && last !== "DELIVERED" && last !== "CANCELLED") {
        try {
          const res = await fetch(`/api/orders/stream?order_id=${orderId}`, {
            headers: { Authorization: `Bearer ${token}` }, signal: stop.signal,
          });
          if (!res.ok || !res.body) return;
          const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
          let buffer = "";
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            const events = (buffer + value).split("\n\n");
            buffer = events.pop() ?? "";
            for (const event of events) {
              last = JSON.parse(event.slice(6)).status;
              setStatus(last);
            }
          }
        } catch {}
        await new Promise((r) => setTimeout(r, 3000));
      }
    })();
    return () => stop.abort();
  }, [token, orderId]);

  if (!status) return null;
  return <div role="status" style={{ marginTop: 6, fontWeight: 600 }}>Live status: {LABEL[status] ?? status}</div>;
}
