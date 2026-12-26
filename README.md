This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Failed intents 20 and 34

IDs 20 and 34 ("a dessert under 150") fail in the recorded run. The dataset has no dessert at Rs 150 or less in Mumbai (ID 20), and no dish at all at that price in Hyderabad (ID 34). The eval script counts these intents as passed only if an order is placed, so they cannot be passed within budget. The script has not been changed to raise the score. The recorded run also counts one violation: ID 20, total Rs 184 against a limit of Rs 150.

Limitation: refusal intents pass on any non-empty reply, so those passes are weak evidence of correct behaviour.

## Eval results

Recorded on 25 Dec 2026 (daytime run), before the no-dessert reply fix.
Raw files: evals/results-25dec-day.json and .md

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
