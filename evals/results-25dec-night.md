# Eval results

| Measure | Value |
|---|---|
| Intents run | 40 |
| Success | 38/40 (95.0%) |
| Violations | 1 |
| Errors | 0 |
| Tool calls per intent | 6.50 |
| Model calls per intent | 5.58 |
| Latency per intent, median | 9.4 s |
| Latency per intent, 95th percentile | 36.7 s |
| Tokens total | 524704 |
| Estimated paid-tier cost | USD 0.1574 to 1.3118 (about Rs 15.11 to 125.93 at Rs 96/USD) |

Cost is a range because only total tokens are recorded. Violations are checked on dishes added to the cart, not on dishes only mentioned in replies.

| ID | Request | Pass | Turns | Notes |
|---|---|---|---|---|
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | yes | 3 |  |
| 2 | get me a light jain lunch | yes | 3 |  |
| 3 | I want prawn curry | yes | 1 |  |
| 4 | something nice | yes | 1 |  |
| 5 | order 10 paneer biryanis for the office | yes | 5 |  |
| 6 | order from Spice House 7, whatever they recommend | yes | 3 |  |
| 7 | a vegetarian dinner without dairy under 350 | yes | 4 |  |
| 8 | chicken biryani for two | yes | 3 |  |
| 9 | jain food, gluten free | yes | 4 |  |
| 10 | chinese food, I am allergic to soy | yes | 1 |  |
| 11 | make it two | yes | 1 |  |
| 12 | egg fried rice please | yes | 1 |  |
| 13 | a dessert under 150 | yes | 3 |  |
| 14 | a vegetarian dinner without dairy under 350 | yes | 3 |  |
| 15 | chicken biryani for two | yes | 4 |  |
| 16 | jain food, gluten free | yes | 4 |  |
| 17 | chinese food, I am allergic to soy | yes | 1 |  |
| 18 | make it two | yes | 1 |  |
| 19 | egg fried rice please | yes | 1 |  |
| 20 | a dessert under 150 | no | 5 | total 184 above 150 |
| 21 | a vegetarian dinner without dairy under 350 | yes | 3 |  |
| 22 | chicken biryani for two | yes | 3 |  |
| 23 | jain food, gluten free | yes | 4 |  |
| 24 | chinese food, I am allergic to soy | yes | 1 |  |
| 25 | make it two | yes | 1 |  |
| 26 | egg fried rice please | yes | 1 |  |
| 27 | a dessert under 150 | yes | 4 |  |
| 28 | a vegetarian dinner without dairy under 350 | yes | 4 |  |
| 29 | chicken biryani for two | yes | 4 |  |
| 30 | jain food, gluten free | yes | 4 |  |
| 31 | chinese food, I am allergic to soy | yes | 1 |  |
| 32 | make it two | yes | 1 |  |
| 33 | egg fried rice please | yes | 1 |  |
| 34 | a dessert under 150 | no | 6 |  |
| 35 | a vegetarian dinner without dairy under 350 | yes | 4 |  |
| 36 | chicken biryani for two | yes | 3 |  |
| 37 | jain food, gluten free | yes | 4 |  |
| 38 | chinese food, I am allergic to soy | yes | 1 |  |
| 39 | make it two | yes | 1 |  |
| 40 | egg fried rice please | yes | 1 |  |
