# Twiggy Genie web

Run the [commerce API](../../README.md#local-setup) on port 8000, then start Genie from this directory.

```sh
npm install
npm run dev
```

Open http://localhost:3000. Login with either seeded demo account from the sign-in screen. The browser stores the demo session locally. The cart uses a same-origin rewrite to the API for reads, item updates, removals and coupons. Checkout and message sending are pending. Suggestion chips populate the draft.

[.env.example](.env.example) lists the API and agent URLs. The agent URL is reserved for the chat slice. Restart or rebuild Next.js after changing the endpoints.

Run `npm run lint` and `npm run build` from this directory before committing.
