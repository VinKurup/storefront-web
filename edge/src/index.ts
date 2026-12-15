/**
 * rt-storefront-edge — Cloudflare Worker
 *
 * Fronts every storefront host (wildcard subdomains + custom domains) and
 * enriches HTML document responses with per-tenant SEO (title, OG, canonical,
 * JSON-LD) by splicing in a <head> fragment from courier-api. Assets and the
 * SPA shell continue to come from the static Render storefront origin.
 *
 *
 * Bindings (wrangler.toml):
 *   RENDER_ORIGIN — public URL of the static storefront-web deploy on Render.
 */

interface Env {
  RENDER_ORIGIN?: string;
}

const API_ORIGIN = 'https://api.runyourtable.com';
const MARKER = '<!-- SEO_HEAD -->';

// Hosts under runyourtable.com that are NOT storefronts. The worker fails open
// (passes the request straight to its real origin) so a misconfigured route
// pattern can't break them. Add any new infra subdomain here before deploying it.
const NON_STOREFRONT_HOSTS = new Set([
  'api.runyourtable.com',
  'customer.runyourtable.com',
  'cname.runyourtable.com',
]);

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (!env.RENDER_ORIGIN) {
      return new Response('rt-storefront-edge misconfigured: RENDER_ORIGIN not bound', { status: 502 });
    }
    const url = new URL(req.url);
    if (NON_STOREFRONT_HOSTS.has(url.host)) return fetch(req);

    // Canonical host (without www) for downstream lookups + SEO. We deliberately
    // do NOT 301 www → apex here, even though that'd be tidier SEO. Tenants
    // migrating from prior platforms (Squarespace, Wix, etc.) often had a
    // cacheable apex → www 301 set by the old host, and many of their returning
    // customers' browsers have that cached for months. If we also redirect the
    // other direction, those browsers loop (ERR_TOO_MANY_REDIRECTS) until cache
    // expiry. Serving identical content on both apex and www breaks the loop
    // for every returning visitor instantly; canonicalization is handled via
    // the per-tenant <link rel="canonical"> in the SEO head fragment.
    const canonicalHost = url.host.startsWith('www.') ? url.host.slice(4) : url.host;

    // Same-origin SPA API calls from custom domains → API (cookie proxy).
    // Transparent prefix strip: `/api/v1/foo` → `${API_ORIGIN}/v1/foo`. The
    // SPA owns its versioned paths (`/v1/...`); the worker just removes the
    // same-origin `/api` shim it added so cookies travel.
    if (url.pathname.startsWith('/api/')) {
      const proxied = new Request(`${API_ORIGIN}${url.pathname.slice(4)}${url.search}`, req);
      proxied.headers.set('X-Forwarded-Host', canonicalHost);
      return fetch(proxied);
    }

    // Crawler discovery files are host-resolved by the API (served at root).
    if (['/robots.txt', '/sitemap.xml', '/sitemap-index.xml'].includes(url.pathname)) {
      const proxied = new Request(`${API_ORIGIN}${url.pathname}${url.search}`, req);
      proxied.headers.set('X-Forwarded-Host', canonicalHost);
      return fetch(proxied);
    }

    // Assets and any non-HTML request → Render static, unchanged.
    const wantsHtml = req.method === 'GET' && (req.headers.get('accept') || '').includes('text/html');
    if (!wantsHtml) return fetch(`${env.RENDER_ORIGIN}${url.pathname}${url.search}`, req);

    // HTML document: fetch the shell from Render + the per-tenant <head> from
    // the API in parallel, then splice. 204 from the API = not a live tenant
    // → shell as-is (marker left untouched, harmless comment).
    const [shellRes, headRes] = await Promise.all([
      fetch(`${env.RENDER_ORIGIN}${url.pathname}${url.search}`, req),
      fetch(`${API_ORIGIN}/v1/seo/head?host=${encodeURIComponent(canonicalHost)}&path=${encodeURIComponent(url.pathname)}`),
    ]);

    let html = await shellRes.text();
    if (headRes.status === 200) {
      html = html.replace(MARKER, await headRes.text());
    }
    return new Response(html, {
      status: shellRes.status,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        // Short shared-cache TTL — storefront edits surface within this window.
        'cache-control': 'public, max-age=0, s-maxage=60',
      },
    });
  },
};
