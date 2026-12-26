import { verifyToken } from "../../../../lib/auth";
import { trackOrder } from "../../../../lib/track";

export const maxDuration = 60;

// Server-Sent Events: pushes an order's status each time it changes.
export async function GET(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /i, "");
  const info = await verifyToken(req, token);
  if (!info) return Response.json({ error: "Sign in first." }, { status: 401 });
  const id = new URL(req.url).searchParams.get("order_id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "Bad order id" }, { status: 400 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const end = Date.now() + 50_000; // the page reconnects after this
      let last = "";
      try {
        while (!req.signal.aborted && Date.now() < end) {
          const order: any = await trackOrder({ order_id: id }, info.extra.profile);
          if (order.error) break;
          if (order.status !== last) {
            last = order.status;
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ status: last })}\n\n`));
          }
          if (last === "DELIVERED" || last === "CANCELLED") break;
          await new Promise((r) => setTimeout(r, 5000));
        }
        controller.close();
      } catch (e) {
        console.error(e);
        try { controller.error(e); } catch {}
      }
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" },
  });
}
