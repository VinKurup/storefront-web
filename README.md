# storefront-web

Customer-facing storefront app. Resolves the current hostname to a tenant via
`GET /v1/storefronts/by-host`, applies that tenant's theme, and renders the
section-based home page (`/`) plus a standalone ordering surface (`/menu`).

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
