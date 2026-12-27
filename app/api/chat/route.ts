import { neon } from "@neondatabase/serverless";
import { saidAllergens } from "../../../lib/allergy";
import { verifyToken } from "../../../lib/auth";
import { runGenie } from "../../../lib/genie";
import { hostReply } from "../../../lib/hostOrder";

export const maxDuration = 60;

export async function POST(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /i, "");
  if (!token) return Response.json({ error: "Sign in first." }, { status: 401 });
  const body = await req.json().catch(() => null);
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (!message || message.length > 1000) {
    return Response.json({ error: "Send a message of up to 1000 characters." }, { status: 400 });
  }
  // A group member asking about the host or the restaurant is answered from the database.
  if ((/\bhost\b/i.test(message) && !/\badd\b/i.test(message)) || /^\s*(from )?which restaurant\b[^a-z]*$/i.test(message)) {
    const who = await verifyToken(req, token);
    const reply = who && (await hostReply(who.clientId));
    if (reply) return Response.json({ reply, state: body.state, trace: [] });
  }

  // An allergy said in chat is saved to the profile.
  const heard = saidAllergens(message);
  const info = heard.length ? await verifyToken(req, token) : undefined;
  if (info) {
    const sql = neon(process.env.DATABASE_URL!);
    await sql`UPDATE users SET allergens = ARRAY(SELECT DISTINCT unnest(allergens || ${heard}::text[])) WHERE id = ${info.clientId}`;
  }
  const opts = { url: new URL("/mcp", req.url).toString(), token, message, state: body.state };
  const fail = (e: unknown) => {
    console.error(e);
    return e instanceof Error ? e.message : "Chat failed";
  };

  // The chat page asks for a stream. Evals and curl still get one JSON reply.
  if (!req.headers.get("accept")?.includes("application/x-ndjson")) {
    try {
      return Response.json(await runGenie(opts));
    } catch (e) {
      return Response.json({ error: fail(e) }, { status: 502 });
    }
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      // If the browser leaves, keep running so an order is not cut off halfway.
      const send = (data: object) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(data) + "\n"));
        } catch {}
      };
      try {
        send({ type: "done", ...(await runGenie({ ...opts, onStep: send })) });
      } catch (e) {
        send({ type: "error", error: fail(e) });
      }
      try {
        controller.close();
      } catch {}
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-cache, no-transform" },
  });
}
