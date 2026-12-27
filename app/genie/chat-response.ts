export type CartItem = {
  dish_id: string;
  name: string;
  quantity: number;
  price: number;
  line_total?: number;
  safe?: boolean;
};

export type Cart = {
  restaurant_name?: string | null;
  items: CartItem[];
  total: number;
};

export type ToolTrace = {
  tool: string;
  args?: unknown;
  result?: unknown;
  ms?: number;
  ok?: boolean;
  id?: number;
};

type Result = {
  reply: string;
  state?: string;
  trace: ToolTrace[];
  ms?: number;
};

type Packet =
  | { type: "start"; id: number; tool: string; args: unknown }
  | { type: "end"; id: number; ok: boolean; ms: number; result: string }
  | { type: "delta"; text: string }
  | { type: "reset" }
  | { type: "error"; error: string }
  | ({ type: "done" } & Envelope);

type Envelope = {
  reply: string;
  state?: string;
  trace?: ToolTrace[];
  stats?: { ms?: number };
};

type Progress = { draft: string; steps: ToolTrace[] };

export const emptyCart: Cart = { items: [], total: 0 };

export function asCart(value: unknown): Cart | undefined {
  if (typeof value === "string") {
    try { return asCart(JSON.parse(value)); } catch { return undefined; }
  }
  const cart = value as Partial<Cart> | null;
  if (!cart || !Array.isArray(cart.items) || typeof cart.total !== "number") return undefined;
  return cart as Cart;
}

export function fromTrace(trace: ToolTrace[]): Cart | undefined {
  let cart: Cart | undefined;
  for (const step of trace) {
    if (step.ok === false) continue;
    if (["add_to_cart", "view_cart", "preview_order"].includes(step.tool)) {
      cart = asCart(step.result) ?? cart;
    } else if (step.tool === "place_order" && step.result && typeof step.result === "object") {
      const result = step.result as { id?: string; error?: unknown };
      if (result.id && !result.error) cart = emptyCart;
    }
  }
  return cart;
}

function finish(envelope: Envelope, steps: ToolTrace[]): Result {
  const trace = envelope.trace ?? [];
  const timed = trace.map((step, index) => ({
    ...step,
    ms: steps[index]?.tool === step.tool ? steps[index].ms : step.ms,
    ok: steps[index]?.tool === step.tool ? steps[index].ok : step.ok,
  }));
  return { reply: envelope.reply, state: envelope.state, trace: timed.length ? timed : steps, ms: envelope.stats?.ms };
}

export async function readChatResponse(response: Response, onProgress: (progress: Progress) => void): Promise<Result> {
  if (!response.ok || !response.headers.get("content-type")?.includes("ndjson")) {
    const data = await response.json().catch(() => ({}));
    if (!response.ok || typeof data.reply !== "string") {
      throw new Error(data.error ?? "Genie couldn’t finish that request.");
    }
    return finish(data, []);
  }
  if (!response.body) throw new Error("Genie’s reply did not reach this tab.");

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let draft = "";
  let steps: ToolTrace[] = [];

  function receive(line: string): Result | undefined {
    if (!line.trim()) return;
    const packet: Packet = JSON.parse(line);
    switch (packet.type) {
      case "start":
        steps = [...steps, { id: packet.id, tool: packet.tool, args: packet.args }];
        break;
      case "end":
        steps = steps.map((step) => step.id === packet.id
          ? { ...step, ok: packet.ok, ms: packet.ms, result: packet.result }
          : step);
        break;
      case "delta":
        draft += packet.text;
        break;
      case "reset":
        draft = "";
        break;
      case "error":
        throw new Error(packet.error);
      case "done":
        return finish(packet, steps);
    }
    onProgress({ draft, steps });
  }

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const lines = (buffer + value).split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const result = receive(line);
        if (result) return result;
      }
    }
    const result = receive(buffer);
    if (result) return result;
    throw new Error("The reply was cut off. Check your cart or order before retrying.");
  } finally {
    reader.releaseLock();
  }
}

export async function loadCart(token: string): Promise<Cart> {
  const response = await fetch("/mcp", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "view_cart", arguments: {} } }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Your cart is unavailable.");
  const raw = await response.text();
  const json = raw.trimStart().startsWith("{")
    ? raw
    : raw.split("\n").findLast((line) => line.startsWith("data:"))?.slice(5);
  const result = JSON.parse(json ?? "{}").result;
  const cart = asCart(result?.structuredContent ?? result?.content?.[0]?.text);
  if (!cart || result?.isError) throw new Error("Your cart is unavailable.");
  return cart;
}
