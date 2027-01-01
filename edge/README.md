# rt-storefront-edge

Cloudflare Worker that fronts all storefront hosts (`*.runyourtable.com` and
custom domains) and enriches HTML document responses with per-tenant SEO from
courier-api's `/v1/seo/head` endpoint. The static Render storefront origin keeps
serving the SPA shell and all assets unchanged — the API is only a metadata
sidecar.

## Quick reference

```bash
npm install -g wrangler        # one-time
wrangler login                 # one-time, browser OAuth

# 1. Edit wrangler.toml → set RENDER_ORIGIN to your real Render URL.
# 2. Deploy. Routes are attached in the Cloudflare dashboard, not in
#    wrangler.toml, so a deploy alone doesn't change live traffic.
wrangler deploy

# Staging is a separate worker on its own domain (see courier-api/docs/staging.md).
wrangler deploy --env staging

# Tail live worker logs (useful during rollout / debugging).
wrangler tail
```

## Files

- `wrangler.toml` — worker config + `RENDER_ORIGIN` binding.
- `src/index.ts` — the worker. Single file, no dependencies; wrangler compiles the TypeScript on deploy.
- `scripts/canary.sh` — post-deploy SEO health check (see below).

## Post-deploy canary

Verifies per-tenant SEO is live end-to-end. Run after any deploy that touches
the worker, courier-api `/v1/seo/*`, or the storefront-web shell. Exits non-zero
on any failure, so it's CI-friendly.

```bash
./scripts/canary.sh                                  # default: saigontasteyeg.com
./scripts/canary.sh joes.runyourtable.com            # a different subdomain tenant
./scripts/canary.sh pizzaplace.com                   # a custom-domain tenant
```

Checks:
- `<!-- SEO_HEAD -->` marker has been replaced (worker is splicing).
- `<title>` is per-tenant, not a generic placeholder.
- `<link rel="canonical">` includes the tenant host.
- Open Graph tags present (shared-link previews).
- `Restaurant` JSON-LD present (Knowledge Panel, structured data).
- `robots.txt` allows crawling (not a blanket disallow).
- `sitemap.xml` returns XML (not the SPA shell fallback).
- API `/v1/seo/head` returns 200 for the tenant (isolates CF-vs-API breakage).
- Worker fingerprint on response headers (detects silent route removal).

## What it does, at a glance

| Request                                  | Routed to                                        |
| ---------------------------------------- | ------------------------------------------------ |
| `/api/*` (custom-domain SPA calls)       | `api.runyourtable.com/v1/*` (with `X-Forwarded-Host`) |
| `/robots.txt`, `/sitemap.xml`, `/sitemap-index.xml` | API (host-resolved)                       |
| HTML document (`Accept: text/html`)      | Render shell + API `<head>` fragment, spliced    |
| Anything else (assets, etc.)             | Render, untouched                                |
| `api.` / `customer.` / `cname.` subdomains | Pass-through to their real origin (safety guard) |
