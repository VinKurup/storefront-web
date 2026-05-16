/**
 * Known Google Fonts — the top ~150 most-used families. The storefront's
 * theme can carry any font name (the ingestion pipeline forwards whatever
 * was extracted from the source site, including paid Adobe Fonts like
 * "omnes-pro" or system fonts like "Helvetica Neue"). At RENDER TIME we
 * check the name against this list:
 *
 *   - If it matches, we lazy-load it from fonts.googleapis.com and apply
 *     it as the heading/body font.
 *   - If it doesn't, we skip the load and let the section's CSS fallback
 *     chain take over (looks like the platform default).
 *
 * This keeps the theme record TRUTHFUL (the builder UI can show "your
 * original site used omnes-pro") while keeping rendering predictable.
 *
 * Maintenance: not exhaustive. Google has 1500+ fonts but the long tail is
 * rarely used by restaurants. Adding more is a one-line change.
 */
const GOOGLE_FONTS_CANONICAL: readonly string[] = [
  // Sans-serif — most common
  'Roboto',
  'Open Sans',
  'Lato',
  'Montserrat',
  'Source Sans 3',
  'Source Sans Pro',
  'Oswald',
  'Raleway',
  'PT Sans',
  'Roboto Condensed',
  'Ubuntu',
  'Noto Sans',
  'Inter',
  'Poppins',
  'Mukta',
  'Nunito',
  'Nunito Sans',
  'Work Sans',
  'Hind',
  'Mulish',
  'Karla',
  'Quicksand',
  'Rubik',
  'Dosis',
  'Barlow',
  'Manrope',
  'DM Sans',
  'IBM Plex Sans',
  'Public Sans',
  'Heebo',
  'Asap',
  'Catamaran',
  'Cabin',
  'Fira Sans',
  'Titillium Web',
  'Exo',
  'Exo 2',
  'Saira',
  'Saira Condensed',
  'Maven Pro',
  'Encode Sans',
  'Be Vietnam Pro',
  'Lexend',
  'Outfit',
  'Plus Jakarta Sans',
  'Onest',
  'Geist',
  'Geist Mono',

  // Serif
  'Playfair Display',
  'Merriweather',
  'Lora',
  'PT Serif',
  'Source Serif 4',
  'Source Serif Pro',
  'Noto Serif',
  'Crimson Text',
  'Crimson Pro',
  'Libre Baskerville',
  'EB Garamond',
  'Domine',
  'Bitter',
  'Cormorant Garamond',
  'Cormorant',
  'Cardo',
  'Bree Serif',
  'DM Serif Display',
  'DM Serif Text',
  'Vollkorn',
  'Libre Caslon Text',
  'Libre Caslon Display',
  'Spectral',
  'Old Standard TT',
  'Cinzel',

  // Display / decorative
  'Bebas Neue',
  'Anton',
  'Russo One',
  'Sigmar One',
  'Bowlby One',
  'Bowlby One SC',
  'Comfortaa',
  'Permanent Marker',
  'Pacifico',
  'Lobster',
  'Lobster Two',
  'Special Elite',
  'Press Start 2P',
  'Fjalla One',
  'Archivo Black',
  'Archivo Narrow',
  'Archivo',
  'Yanone Kaffeesatz',
  'Patua One',
  'Righteous',
  'Black Ops One',
  'Concert One',
  'Modak',
  'Chivo',
  'Abril Fatface',
  'Alfa Slab One',
  'Bangers',
  'Fredoka',
  'Fredoka One',
  'Lilita One',
  'Luckiest Guy',
  'Press Start 2P',
  'Staatliches',
  'Squada One',
  'Krona One',
  'Limelight',
  'Mate SC',
  'Sansita',
  'Sancreek',
  'Unica One',

  // Script / handwritten
  'Dancing Script',
  'Great Vibes',
  'Sacramento',
  'Satisfy',
  'Kalam',
  'Indie Flower',
  'Shadows Into Light',
  'Patrick Hand',
  'Caveat',
  'Cookie',
  'Allura',
  'Amatic SC',
  'Homemade Apple',
  'Marck Script',
  'Tangerine',
  'Yellowtail',
  'Berkshire Swash',
  'Bilbo',
  'Italianno',
  'Parisienne',

  // Monospace
  'Fira Code',
  'JetBrains Mono',
  'Inconsolata',
  'Roboto Mono',
  'Source Code Pro',
  'Space Mono',
  'IBM Plex Mono',
  'Cousine',
  'Cousteau',
];

const GOOGLE_FONTS_LOOKUP: Map<string, string> = new Map(
  GOOGLE_FONTS_CANONICAL.map((name) => [name.toLowerCase(), name]),
);

/**
 * Return the canonical Google Font name if `name` matches one we know about,
 * or undefined otherwise. Case-insensitive and tolerant of surrounding
 * whitespace and single/double quotes.
 *
 * Used at render time in useTheme and section components: when the theme's
 * font name (e.g. "omnes-pro" from a Squarespace site) isn't a known Google
 * Font, we skip lazy-loading the URL and skip applying the `font-family`
 * style, so the platform default takes over instead of producing an
 * unloadable font reference.
 */
export function canonicalGoogleFont(name: string | undefined): string | undefined {
  if (!name) return undefined;
  const cleaned = name.trim().replace(/^['"]|['"]$/g, '').trim();
  if (!cleaned) return undefined;
  return GOOGLE_FONTS_LOOKUP.get(cleaned.toLowerCase());
}
