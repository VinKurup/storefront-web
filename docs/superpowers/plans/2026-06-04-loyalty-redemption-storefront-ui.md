# Loyalty Redemption — Storefront Checkout UI (Plan 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use `- [ ]` checkboxes.

**Goal:** Let a signed-in shopper redeem a loyalty reward at checkout — see the rewards they can afford, tap one to apply it (a "Redeemed · Free X · N pts" pill, no money change), and have the reward's free item arrive on the order. Consumes the backend's `GET /v1/shopper/loyalty-rewards` and passes `loyaltyRewardId` to checkout.

**Architecture:** The reward is held as a separate `appliedReward` state — NOT injected into `cart`. The server adds the $0 reward line at order creation; the client only needs to (a) show the reward is applied and (b) send `loyaltyRewardId`. Mirrors the existing coupon flow (`appliedPromo` + `CouponField`) and the loyalty-balance fetch effect.

**Tech Stack:** React + Vite + TypeScript + Tailwind (CSS-var theme). Tests: Vitest. Package manager: **yarn**. Repo: `storefront-web` (separate from courier-api), branch off `main`. NO `Co-Authored-By` in commits.

**Backend contract (already shipped):** `GET /v1/shopper/loyalty-rewards` (bridge-authed) → `{ loyaltyPoints: number, rewards: Array<{ id: string; name: string; pointCost: number; menuItemId: string; affordable: boolean }> }`. `POST /v1/payments/checkout` now accepts `loyaltyRewardId?: string` and re-validates server-side (signed-in only, paid-cart only, balance, etc.).

**Spec:** `../../courier-api/docs/superpowers/specs/2026-06-04-loyalty-redemption-design.md` (Client section).

---

### Task 1: API client — types, `loyaltyRewardId`, and `fetchShopperLoyaltyRewards`

**Files:**
- Modify: `src/lib/api.ts` (`CheckoutRequest` interface ~line 391-419; add types + fetch fn near `fetchShopperLoyalty` ~line 570-590)
- Test: `src/lib/api.test.ts` (create, or append if it exists)

- [ ] **Step 1:** In `src/lib/api.ts`, add `loyaltyRewardId?: string;` to the `CheckoutRequest` interface, right after the `couponCode?: string;` field:

```ts
  couponCode?: string;
  loyaltyRewardId?: string;
```

- [ ] **Step 2:** Near the existing `ShopperLoyaltyRow` interface and `fetchShopperLoyalty` function (~line 570-590), add the reward types and fetch function. Match the existing style of `fetchShopperLoyalty` (uses `apiFetch`, returns `null` on non-OK):

```ts
export interface RedeemableReward {
  id: string;
  name: string;
  pointCost: number;
  menuItemId: string;
  affordable: boolean;
}

export interface RedeemableRewardsResponse {
  loyaltyPoints: number;
  rewards: RedeemableReward[];
}

/**
 * Redeemable loyalty rewards for the signed-in shopper at this storefront's org,
 * with balance + affordability per reward. Bridge-authed. Null on failure / not
 * signed in — the caller treats that as "no rewards to show".
 */
export async function fetchShopperLoyaltyRewards(): Promise<RedeemableRewardsResponse | null> {
  const res = await apiFetch(`${API_URL}/v1/shopper/loyalty-rewards`);
  if (!res.ok) return null;
  return (await res.json()) as RedeemableRewardsResponse;
}
```

- [ ] **Step 3: Write a focused test.** First check whether `src/lib/api.test.ts` (or `api.spec.ts`) exists and how it mocks `fetch`/`apiFetch`. If a test file exists, mirror its mocking. Otherwise create `src/lib/api.test.ts`:

```ts
import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchShopperLoyaltyRewards } from './api';

afterEach(() => vi.restoreAllMocks());

describe('fetchShopperLoyaltyRewards', () => {
  it('returns parsed rewards on 200', async () => {
    const payload = { loyaltyPoints: 250, rewards: [{ id: 'rw_1', name: 'Free Fries', pointCost: 200, menuItemId: 'mi_1', affordable: true }] };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(payload) }));
    await expect(fetchShopperLoyaltyRewards()).resolves.toEqual(payload);
  });

  it('returns null on non-OK', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: () => Promise.resolve({}) }));
    await expect(fetchShopperLoyaltyRewards()).resolves.toBeNull();
  });
});
```

Note: `apiFetch` wraps `fetch` with credentials/CSRF; stubbing global `fetch` exercises it end-to-end. If `apiFetch` reads a CSRF token from a module the test must initialize, mirror whatever the existing api test does (read it first). If there is genuinely no fetch-mocking precedent and wiring one is involved, report it — a deferred test with a note is acceptable for this thin wrapper.

- [ ] **Step 4:** Run `yarn test src/lib/api.test.ts` → PASS. Then `yarn build` → clean.

- [ ] **Step 5: Commit:**
```bash
git add src/lib/api.ts src/lib/api.test.ts
git commit -m "feat(loyalty): add loyaltyRewardId + fetchShopperLoyaltyRewards to api client"
```

---

### Task 2: OrderFlow — reward state, fetch effect, checkout wiring

**Files:**
- Modify: `src/components/OrderFlow.tsx` (state block ~65-73; after the loyalty-balance effect ~337; checkout call ~394; success reset ~399)

- [ ] **Step 1:** Add reward state near the other cart/loyalty state. After the `loyaltyBalance` state (~line 322), add:

```ts
  // Redeemable rewards for the signed-in shopper (one reward per order). The
  // reward is NOT a cart item — the server adds the $0 line at order creation;
  // we only track the selection and send its id at checkout.
  const [availableRewards, setAvailableRewards] = useState<RedeemableReward[]>([]);
  const [appliedReward, setAppliedReward] = useState<RedeemableReward | null>(null);
```

- [ ] **Step 2:** Add a fetch effect modeled exactly on the existing `loyaltyBalance` effect (lines 323-337). Place it right after that effect:

```ts
  // Load redeemable rewards when signed in + program active. Mirrors the
  // balance fetch. Rewards are filtered server-side to active + ACTIVE menu
  // item; affordability is recomputed there against the live balance.
  useEffect(() => {
    if (!session || !loyaltyActive) {
      setAvailableRewards([]);
      setAppliedReward(null);
      return;
    }
    let cancelled = false;
    void fetchShopperLoyaltyRewards().then((data) => {
      if (cancelled || !data) return;
      setAvailableRewards(data.rewards);
    });
    return () => {
      cancelled = true;
    };
  }, [session, loyaltyActive]);
```

- [ ] **Step 3:** Clear an applied reward if the paid cart empties (a reward must ride a paid order). Add this effect after the one above:

```ts
  // A reward can't be the whole order; drop it if the paid cart goes empty.
  useEffect(() => {
    if (subtotalCents <= 0 && appliedReward) setAppliedReward(null);
  }, [subtotalCents, appliedReward]);
```

- [ ] **Step 4:** Pass the reward id at checkout. In the `checkout({ ... })` call (~line 394), add after `couponCode: appliedPromo?.code,`:

```ts
        couponCode: appliedPromo?.code,
        loyaltyRewardId: appliedReward?.id,
```

- [ ] **Step 5:** Reset the applied reward on a successful order. Everywhere the success path does `setCart([])` (there are paths for IN_STORE ~line 399 and ONLINE success ~line 643 inside the `PaymentStep` `onSuccess`), add `setAppliedReward(null);` alongside. Find each `setCart([])` and add the reset next to it.

- [ ] **Step 6:** Add the imports: in the `import { ... } from '../lib/api'` line, add `fetchShopperLoyaltyRewards` and the type `RedeemableReward` (type-only import is fine).

- [ ] **Step 7:** Typecheck/build: `yarn build` → clean (no unused-var or type errors; `availableRewards`/`appliedReward` are consumed in Task 3, so until then a temporary lint about unused may appear — if `yarn build` fails ONLY due to unused `availableRewards`/`setAppliedReward` before Task 3, proceed to Task 3 in the same working session and build at the end of Task 3. If you must commit Task 2 separately, add a `// eslint-disable-next-line` is NOT allowed — instead, land Tasks 2 and 3 together in one commit.)

> Because Task 2's new state is only rendered in Task 3, **commit Tasks 2 and 3 together** (skip a standalone Task 2 commit). Do Task 2 edits, then Task 3, then one commit at the end of Task 3.

---

### Task 3: RewardPicker component + cart-panel render

**Files:**
- Modify: `src/components/OrderFlow.tsx` (add `RewardPicker` component near `CouponField` ~line 1128-1193; render it in the cart panel after `CouponField` ~line 597; add a redeemed line in the totals/items area)

- [ ] **Step 1:** READ the existing `CouponField` component (around lines 1128-1193) to copy its exact styling tokens (the green applied-pill: `border border-green-200 bg-green-50`, the muted/primary CSS vars, button styles). Add a `RewardPicker` component in the same area of the file, modeled on it:

```tsx
function RewardPicker({
  rewards,
  applied,
  balance,
  disabled,
  onApply,
  onRemove,
}: {
  rewards: RedeemableReward[];
  applied: RedeemableReward | null;
  balance: number | null;
  disabled: boolean;
  onApply: (r: RedeemableReward) => void;
  onRemove: () => void;
}) {
  // Applied: green pill with the reward + cost + Remove (mirrors CouponField applied state).
  if (applied) {
    return (
      <div className="mt-4 flex items-center justify-between rounded border border-green-200 bg-green-50 px-3 py-2 text-sm">
        <div>
          <span className="font-semibold text-green-800">Redeemed</span>
          <span className="ml-2 text-green-700">Free {applied.name} · {applied.pointCost} pts</span>
        </div>
        {!disabled && (
          <button
            type="button"
            onClick={onRemove}
            className="text-xs font-semibold text-green-800 underline-offset-2 hover:underline"
          >
            Remove
          </button>
        )}
      </div>
    );
  }

  // Unapplied: only show affordable rewards as tappable chips. Hide entirely if none.
  const affordable = rewards.filter((r) => r.affordable);
  if (affordable.length === 0) return null;

  return (
    <div className="mt-4">
      <p className="mb-1 text-xs font-semibold text-[var(--color-muted)]">
        Redeem a reward{balance !== null ? ` (${balance} pts)` : ''}
      </p>
      <div className="flex flex-wrap gap-2">
        {affordable.map((r) => (
          <button
            key={r.id}
            type="button"
            disabled={disabled}
            onClick={() => onApply(r)}
            className="rounded border border-[var(--color-border)] px-3 py-1.5 text-sm text-[var(--color-primary)] transition hover:bg-[var(--color-surface)] disabled:opacity-50"
          >
            Free {r.name} · {r.pointCost} pts
          </button>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 2:** Render `RewardPicker` in the cart panel. It must only appear for a signed-in shopper with an active program and a non-empty paid cart. Place it right AFTER the `<CouponField .../>` block (~line 597), inside the `cart.length > 0` branch:

```tsx
          {isSignedIn && loyaltyActive && subtotalCents > 0 && (
            <RewardPicker
              rewards={availableRewards}
              applied={appliedReward}
              balance={loyaltyBalance}
              disabled={step.kind !== 'form'}
              onApply={(r) => setAppliedReward(r)}
              onRemove={() => setAppliedReward(null)}
            />
          )}
```

- [ ] **Step 3:** Show the free item in the totals breakdown so the shopper sees what they're getting. In the totals block (after the `Promo` row, ~line 620), add a redeemed row:

```tsx
            {appliedReward && (
              <div className="flex justify-between text-green-700">
                <span>Reward (Free {appliedReward.name})</span>
                <span>$0.00</span>
              </div>
            )}
```

- [ ] **Step 4:** Build: `yarn build` → clean (Task 2 state is now consumed; no unused vars).

- [ ] **Step 5:** Run the test suite: `yarn test` → existing tests pass (no regressions).

- [ ] **Step 6: Commit (Tasks 2 + 3 together):**
```bash
git add src/components/OrderFlow.tsx
git commit -m "feat(loyalty): redeem-a-reward picker in checkout"
```

---

### Task 4: Manual verification + final build

**Files:** none (verification)

- [ ] **Step 1:** `yarn build` clean, `yarn test` green.
- [ ] **Step 2:** Sanity self-check (read-through, no run needed): RewardPicker only renders when `isSignedIn && loyaltyActive && subtotalCents > 0`; applying sets `appliedReward`; `loyaltyRewardId` is sent at checkout; `appliedReward` resets on success and when the cart empties; a guest never sees the picker.
- [ ] **Step 3:** Note for human QA (the one thing unit tests can't cover): sign in as a shopper with enough points, add a paid item, redeem a reward, complete an online order, and confirm the order shows the free item and the points were debited (and that cancelling that order returns them).

---

## Self-review
- Spec Client-section coverage: signed-in-only gating ✓, paid-cart-only (`subtotalCents > 0`) ✓, one reward per order (single `appliedReward`) ✓, one-tap apply + Remove ✓, `loyaltyRewardId` sent to checkout ✓, balance shown ✓ (existing header + picker label), no standalone rewards page ✓.
- The reward is intentionally NOT added to `cart` (server adds the $0 line) — avoids a double line and keeps the `items` payload to paid items only.
- Server re-validates everything, so the client gating is UX-only, not a security boundary.

## Out of scope
- Storefront agent loyalty promotion (separate).
- Rewards that require modifier selection on the free item (backend v1 adds the base item only).
