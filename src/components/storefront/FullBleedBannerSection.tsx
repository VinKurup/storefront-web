import { useId } from 'react';
import type { StorefrontTheme } from '#/lib/api';
import { borderRadiusClass } from './theme-utils';

interface FullBleedBannerSectionProps {
  props: Record<string, unknown>;
  theme?: StorefrontTheme;
}

type EdgeStyle = 'none' | 'rounded' | 'curve-top' | 'curve-bottom' | 'curve-both';

const EDGE_STYLES: ReadonlySet<EdgeStyle> = new Set([
  'none',
  'rounded',
  'curve-top',
  'curve-bottom',
  'curve-both',
]);

// SVG paths in objectBoundingBox units (0..1). 0.12 ≈ 12% of banner height
// for the curve depth — visible at any banner size, never overwhelming.
const CURVE_PATHS: Record<EdgeStyle, string | null> = {
  none: null,
  rounded: null,
  'curve-top': 'M0,0.12 Q0.5,0 1,0.12 L1,1 L0,1 Z',
  'curve-bottom': 'M0,0 L1,0 L1,0.88 Q0.5,1 0,0.88 Z',
  'curve-both': 'M0,0.12 Q0.5,0 1,0.12 L1,0.88 Q0.5,1 0,0.88 Z',
};

/**
 * Edge-to-edge banner image with NO text overlay. Use when the source site
 * leads with an illustration or photo that should sit on its own — separate
 * text sections come below this one. Distinct from `hero` (gradient with
 * text) and `split_hero` (side-by-side image+text).
 *
 * `edgeStyle` shapes the banner edges for use as a visual section divider:
 * none (default), rounded (theme-aware), curve-top, curve-bottom, curve-both.
 */
export function FullBleedBannerSection({ props, theme }: FullBleedBannerSectionProps) {
  const reactId = useId();
  const image = props.image as string | undefined;
  const alt = (props.alt as string) || (props.headline as string) || '';
  const rawEdgeStyle = props.edgeStyle as EdgeStyle | undefined;
  const edgeStyle: EdgeStyle = rawEdgeStyle && EDGE_STYLES.has(rawEdgeStyle) ? rawEdgeStyle : 'none';
  if (!image) return null;

  const path = CURVE_PATHS[edgeStyle];
  const rounded = edgeStyle === 'rounded' ? borderRadiusClass(theme) : '';
  const clipId = `banner-clip-${reactId.replace(/:/g, '')}`;

  return (
    <section
      className="w-full"
      style={{ backgroundColor: theme?.backgroundColor }}
    >
      {path && (
        <svg width="0" height="0" className="absolute" aria-hidden="true">
          <defs>
            <clipPath id={clipId} clipPathUnits="objectBoundingBox">
              <path d={path} />
            </clipPath>
          </defs>
        </svg>
      )}
      <img
        src={image}
        alt={alt}
        className={`block h-auto w-full object-cover ${rounded}`.trim()}
        style={path ? { clipPath: `url(#${clipId})` } : undefined}
      />
    </section>
  );
}
