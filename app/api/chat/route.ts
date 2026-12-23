import { runGenie } from "../../../lib/genie";

export const maxDuration = 60;

export async function POST(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /i, "");
  if (!token) return Response.json({ error: "Sign in first." }, { status: 401 });
  const body = await req.json().catch(() => null);
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (!message || message.length > 1000) {
    return Response.json({ error: "Send a message of up to 1000 characters." }, { status: 400 });
  }
  try {
    const url = new URL("/mcp", req.url).toString();
    return Response.json(await runGenie({ url, token, message, state: body.state }));
  } catch (e) {
    console.error(e);
    return Response.json({ error: e instanceof Error ? e.message : "Chat failed" }, { status: 502 });
  }
}
