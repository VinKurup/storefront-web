/**
 * Stable category slug used for in-page anchors (`/menu#category-{slug}`).
 *
 * Must match the slug the storefront agent generates when authoring CTAs on
 * carousel slides — see `storefront.prompt.ts` carousel section. Both sides
 * lowercase + replace non-alphanumerics with single hyphens, trimming any
 * leading/trailing hyphen.
 */
export function slugifyCategory(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function categoryAnchorId(name: string): string {
  return `category-${slugifyCategory(name)}`;
}
