# Twiggy Genie architecture

Twiggy Genie is a Next.js TypeScript application deployed on Vercel. It uses Gemini for chat and tool selection and Neon Postgres for the commerce data. The web app and external MCP clients share the same commerce functions.

## Request flow

```mermaid
flowchart TB
    User["Genie web chat"] --> Chat["Chat route and controller"]
    Chat <-->|"Tool definitions, calls, and results"| Gemini["Gemini"]
    Chat -->|"Authenticated tool call"| MCP["Streamable HTTP /mcp"]
    Client["External MCP client"] -->|"Bearer token"| MCP
    MCP --> Commerce["Search, menu, cart, checkout, and tracking"]
    Commerce --> DB[("Neon Postgres")]
```

The chat route streams text and tool activity as NDJSON and supports JSON responses for the eval runner. Browser order updates use `/api/orders/stream`. The separate `/api/transcribe` route handles voice input. The chat controller keeps pending actions in signed conversation state and checks the user's reply before executing them.

## Data model

| Tables | Purpose and relationships |
| --- | --- |
| `restaurants`, `dishes` | One restaurant has many dishes. The seed script preserves the organizer's IDs and loads 120 restaurants and 3,000 dishes. |
| `users` | Holds diet, allergens, delivery profile, budget, and password and token hashes. `POST /api/eval/token` creates an isolated evaluation user. |
| `cart_items` | The dish and quantity per user. The app checks city, restaurant, opening hours, and compatibility on cart changes. |
| `confirmations`, `orders` | A preview stores a user ID, a hash of the cart, and a five-minute expiry. An order stores the checkout items, total, and status. The confirmation ID is unique on orders. |
| `group_carts`, `group_members`, `group_items`, `group_shares`, `order_viewers` | A code joins users to a host's group. Item and share records keep track of each member's portion. Order viewers allow members to follow a placed group order. |

## Why confirmation lives in code

`preview_order` validates the cart before issuing an ID. `place_order` checks the authenticated user, the current cart hash, the expiry, and whether the ID has been used. Postgres consumes the confirmation and creates the order in one statement. This prevents replay and requires a fresh preview when the cart changes. Genie chat asks for a second affirmative reply above ₹2,000. That approval is restricted to the web chat.

## Trade-offs and gaps

- **ETA and restaurant hours.** Search combines preparation time with an estimated travel time from the delivery coordinates. Evaluation users start from the centre of their city's restaurant locations. The estimate uses straight-line distance and a fixed travel rate. Opening hours use IST.
- **Prompt injection.** The catalogue contains untrusted descriptions. The search and menu tools return selected fields and omit those descriptions. Commerce checks and checkout authorization run outside the model.
- **Allergens.** External MCP clients cannot add a dish that conflicts with the user's saved allergens. The web chat has a warning and explicit override, which is a gap against the brief's strict requirement.
- **MCP schemas.** Tool inputs use Zod. The current responses contain JSON in MCP text content. Explicit output schemas remain outstanding.
- **Simulation and evaluation.** Order status advances in a simulator. The dated 38/40 eval in the README predates the dessert fix and the bonus features. Refusal scoring is permissive, so the dated result gives limited evidence about refusal quality.
