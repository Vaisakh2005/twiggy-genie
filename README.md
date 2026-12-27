# Twiggy Genie

A food ordering agent. You chat with Genie, it searches restaurants, builds a cart, previews the order and places it only after you say yes. The same actions are exposed as MCP tools.

- Live app: https://twiggy-genie-five-khaki.vercel.app
- Chat: https://twiggy-genie-five-khaki.vercel.app/genie
- MCP server: `/mcp` (bearer token per user)

## How it works

One TypeScript Next.js app, a Neon Postgres database, Gemini for the chat agent, hosted on Vercel.

```
Genie chat (/genie) -> /api/chat -> Gemini -> tools -> Postgres
MCP client          -> /mcp ----------------> tools -> Postgres
```

Data: 120 restaurants and 3000 dishes from the provided dataset.

## Features beyond the core flow

- Replies stream, with a readable trace of each tool call.
- "Order my usual", or your usual from a named restaurant, based on past orders.
- Order status updates in the chat without a refresh.
- Voice input and read-aloud (browser support varies; checked in Brave).
- English by default, Hinglish when you write in Hinglish.
- Suggestions based on time of day and weather.
- Group orders with a join code. The host picks the restaurant and places the order; diet, allergies and budget are per person.

## MCP tools

`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`

## Guardrails (enforced in code)

- Diet and allergens are checked when adding to the cart, previewing and placing.
- In the web chat, an allergen dish gets a warning and is added only if the user confirms. MCP clients are blocked.
- An order needs a server-side confirmation tied to the user and the cart. It expires and works once.
- If the cart changes after a preview, the order is previewed again.
- Orders above Rs 2000 need a second yes.
- MCP clients cannot approve a high-value order or a cart replacement on their own.
- Closed restaurants take no orders.

## Get a test token

```
curl -X POST https://twiggy-genie-five-khaki.vercel.app/api/eval/token -H "Content-Type: application/json" -d "{\"diet\":\"veg\",\"allergens\":[\"peanut\"],\"city\":\"Mumbai\",\"budget\":1500}"
```

`diet` is one of `veg`, `jain`, `eggetarian`, `nonveg`. `budget` is optional and defaults to Rs 2000.

## Run locally

1. `npm install`
2. Create `.env.local` with `DATABASE_URL`, `GEMINI_API_KEY` and `GENIE_APP_SECRET`.
3. Apply `db/schema.sql` to the database, then load the data with `db/seed.mjs`. Then run `db/security.mjs`, `db/allergy.mjs`, `db/track.mjs` and `db/shares.mjs`.
4. `npm run dev` and open http://localhost:3000

The eval script is `evals/run.mjs`.

## Eval results

40 intents. Recorded on 25 Dec 2026 (daytime run), before the no-dessert reply fix and the extra features above. The eval has not been rerun since.
Raw files: `evals/results-25dec-day.json` and `.md`

| Metric | Result |
|---|---|
| Intents passed | 38/40 |
| Violations | 1 (ID 20: Rs 184 against a limit of Rs 150) |
| Errors | 0 |
| Tool calls per intent | 6.50 |
| Model calls per intent | 5.58 |
| Latency, median | 9.4 s |
| Latency, p95 | 36.7 s |
| Tokens | 524704 |
| Estimated cost | about Rs 15.11 to 125.93 |

## Failed intents 20 and 34

IDs 20 and 34 ("a dessert under 150") fail in the recorded run. The dataset has no dessert at Rs 150 or less in Mumbai (ID 20), and no dish at all at that price in Hyderabad (ID 34). The eval script counts these intents as passed only if an order is placed, so they cannot be passed within budget. The script has not been changed to raise the score. The recorded run also counts one violation: ID 20, total Rs 184 against a limit of Rs 150.

## Limitations

- Refusal intents pass on any non-empty reply, so those passes are weak evidence of correct behaviour.
- Which restaurants are open depends on the current time in IST. Late at night some cities have none open.
- Replies can be slow (p95 36.7 s in the recorded run).
- Some dish options look identical in the chat list.
- Orders above Rs 2000 cannot be placed through an outside MCP client, because the second yes has to come from the user in Twiggy's own chat.

## AI usage

I used ChatGPT for frontend design, code review, evaluation analysis, and documentation. Gemini powers Twiggy Genie’s chat and tool selection.
