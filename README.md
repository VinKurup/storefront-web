# storefront-web

Customer-facing storefront app. Resolves the current hostname to a tenant via
`GET /v1/storefronts/by-host`, applies that tenant's theme, and renders the
section-based home page (`/`) plus a standalone ordering surface (`/menu`).

Part of RunYourTable — **start with [courier-api](https://github.com/VinKurup/courier-api)**
for the product overview and the AI assistant.

## Layout

- `src/` — the React 19 SPA, deployed as a static site.
- [`edge/`](edge) — the Cloudflare Worker that sits in front of every storefront
  host (subdomains and custom domains). It proxies API calls same-origin so
  cookies work on custom domains, and splices per-restaurant SEO tags into the
  HTML shell. See [`edge/README.md`](edge/README.md).

## Local dev

1. `cp .env.example .env` and fill in `VITE_SHOPPER_CLERK_PUBLISHABLE_KEY`.
2. Add a hosts-file entry so subdomain routing works locally:
   ```
   127.0.0.1 pierre.localhost.runyourtable.com
   ```
   (Replace `pierre` with whatever `Storefront.subdomain` you want to test.)
3. In `courier-api`, set `ALLOW_LOCALHOST_CORS=true` and start the API on `:4000`.
4. `yarn install && yarn dev` — runs on `:5174`.
5. Visit `http://pierre.localhost.runyourtable.com:5174`.

The API's CORS allowlist accepts `*.localhost.runyourtable.com:<port>` when
`ALLOW_LOCALHOST_CORS=true`, so the same code path that handles real subdomains
in production also handles local dev.

## Testing

```bash
yarn test        # Vitest
yarn typecheck   # tsc --noEmit (includes the Worker in edge/)
```
