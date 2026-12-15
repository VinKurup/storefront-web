#!/usr/bin/env bash
# SEO canary — verifies per-tenant SEO is being served end-to-end.
#
# Runs against a live storefront and fails loudly if anything in the pipeline
# (Cloudflare route, edge worker, courier-api /v1/seo/head, Render shell) is
# broken. Safe to run anytime — pure HTTP reads, no side effects.
#
# Usage:
#   ./scripts/canary.sh                                    # checks saigon-taste
#   ./scripts/canary.sh some-other.runyourtable.com        # specific host
#   ./scripts/canary.sh pizzaplace.com                     # custom domain works too
#
# Exit codes:
#   0 — all checks passed
#   1 — at least one check failed (CI-friendly)
#   2 — fundamental fetch failure (network, DNS, TLS)

set -uo pipefail

HOST="${1:-saigon-taste.runyourtable.com}"
API_HOST="${API_HOST:-api.runyourtable.com}"
BASE="https://${HOST}"
fail=0

# ── ANSI helpers ─────────────────────────────────────────────────────────────
if [[ -t 1 ]] && [[ "${NO_COLOR:-}" == "" ]]; then
  GREEN=$'\033[32m'; RED=$'\033[31m'; YELLOW=$'\033[33m'; DIM=$'\033[2m'; RESET=$'\033[0m'
else
  GREEN=""; RED=""; YELLOW=""; DIM=""; RESET=""
fi
pass() { printf '  %s✓%s %s\n' "$GREEN" "$RESET" "$1"; }
err()  { printf '  %s✗%s %s\n' "$RED"   "$RESET" "$1"; fail=$((fail + 1)); }
note() { printf '    %s%s%s\n' "$DIM"   "$1"    "$RESET"; }

printf 'SEO canary — %s\n\n' "$HOST"

# ── 1. Home page must serve injected SEO over an HTML request ────────────────
# Cache-bust so we don't get a stale Cloudflare edge response from before
# whatever deploy we're testing.
html=$(curl -sfL -m 15 -H "Accept: text/html" "${BASE}/?cb=$(date +%s%N)") || {
  err "could not fetch ${BASE}/ (network/DNS/TLS)"
  exit 2
}

if printf '%s' "$html" | grep -qF "<!-- SEO_HEAD -->"; then
  err "marker still present — worker isn't splicing"
  note "check: Cloudflare route *.runyourtable.com/* → rt-storefront-edge"
  note "check: wrangler tail for runtime errors"
else
  pass "marker replaced (worker is splicing)"
fi

# Title: must exist, must not be a generic placeholder.
title=$(printf '%s' "$html" | grep -oE '<title>[^<]+</title>' | head -1 | sed -E 's|</?title>||g')
if [[ -z "$title" ]]; then
  err "no <title> tag in response"
elif [[ "$title" =~ ^(Order\ Online|Storefront|Vite\ \+\ React|RunYourTable)$ ]]; then
  err "title is a generic placeholder: $title"
  note "/v1/seo/head probably returned 204 (host not a live tenant) and the shell's default title is showing"
else
  pass "title: $title"
fi

canonical=$(printf '%s' "$html" | grep -oE '<link rel="canonical" href="[^"]+"' \
            | head -1 | sed -E 's|.*href="([^"]+)".*|\1|')
if [[ -z "$canonical" ]]; then
  err "no <link rel=canonical>"
elif [[ "$canonical" != *"$HOST"* ]]; then
  err "canonical does not include host: $canonical"
else
  pass "canonical: $canonical"
fi

# OG tag for shared-link previews — the critical surface.
if printf '%s' "$html" | grep -q 'property="og:title"'; then
  pass "Open Graph tags present"
else
  err "no og:title — shared-link previews will be generic"
fi

# Restaurant JSON-LD for Google Knowledge Panel + structured data.
if printf '%s' "$html" | grep -qE '"@type":"Restaurant"'; then
  pass "Restaurant JSON-LD present"
else
  err "Restaurant JSON-LD missing"
fi

# ── 2. robots.txt must be tenant-friendly, not blanket Disallow ──────────────
robots=$(curl -sfL -m 10 "${BASE}/robots.txt") || {
  err "robots.txt fetch failed"
  fail=$((fail + 1))
  robots=""
}
if [[ -n "$robots" ]]; then
  if printf '%s' "$robots" | grep -qF "Allow: /"; then
    pass "robots.txt allows crawling"
  else
    err "robots.txt is blanket disallow (host not resolving as tenant)"
    note "$(printf '%s' "$robots" | head -3 | tr '\n' ' ')"
  fi
fi

# ── 3. sitemap.xml must return XML, not the SPA shell ────────────────────────
sitemap_ct=$(curl -sfLI -m 10 "${BASE}/sitemap.xml" | awk -F': ' 'tolower($1)=="content-type"{print tolower($2)}' | tr -d '\r')
if [[ "$sitemap_ct" == *xml* ]]; then
  pass "sitemap.xml returns XML"
else
  err "sitemap.xml content-type is '$sitemap_ct' (expected XML)"
  note "if this is text/html the request hit Render's SPA fallback, not the API"
fi

# ── 4. API endpoint independently reachable (isolates CF-vs-API breakage) ────
api_status=$(curl -s -o /dev/null -w '%{http_code}' -m 10 \
  "https://${API_HOST}/v1/seo/head?host=${HOST}&path=/")
if [[ "$api_status" == "200" ]]; then
  pass "API /v1/seo/head returns 200 for ${HOST}"
elif [[ "$api_status" == "204" ]]; then
  err "API returned 204 — ${HOST} is not a live tenant in courier-api"
  note "check Storefront.isLive and findByHost resolution"
else
  err "API /v1/seo/head returned HTTP ${api_status} (expected 200)"
fi

# ── 5. Worker fingerprint on the response (detects silent route removal) ─────
# The worker sets s-maxage=60; Render direct sends s-maxage=300 and rndr-id.
# Use -D - on a real GET (not -I/HEAD — the worker's HTML branch is GET-only).
headers=$(curl -sfL -m 10 -D - -o /dev/null -H "Accept: text/html" "${BASE}/?cb=$(date +%s%N)")
if printf '%s' "$headers" | grep -qi 'rndr-id:'; then
  err "rndr-id header present — request bypassed worker (route gone?)"
elif printf '%s' "$headers" | grep -qiE 'cache-control:.*s-maxage=60'; then
  pass "worker fingerprint confirmed (s-maxage=60, no rndr-id)"
else
  err "no worker fingerprint on response headers"
  note "expected s-maxage=60; got: $(printf '%s' "$headers" | grep -i cache-control)"
fi

echo
if [[ $fail -eq 0 ]]; then
  printf '%sAll checks passed.%s\n' "$GREEN" "$RESET"
  exit 0
else
  printf '%s%d check(s) failed.%s\n' "$RED" "$fail" "$RESET"
  exit 1
fi
