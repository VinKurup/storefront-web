import type { StorefrontTheme } from '#/lib/api';
import { sectionPadding, borderRadiusClass, headingFontFamily, typographyClass } from './theme-utils';

interface GridImage {
  url: string;
  alt?: string;
  caption?: string;
  width?: number;
  height?: number;
}

type GridLayout = 'uniform' | 'natural' | 'masonry';

interface ImageGridSectionProps {
  props: Record<string, unknown>;
  theme?: StorefrontTheme;
}

/**
 * Caption-aware image grid. Differs from GallerySection by surfacing per-image
 * captions and supporting a "feature" first image (spans 2 cols on desktop).
 */
export function ImageGridSection({ props, theme }: ImageGridSectionProps) {
  const heading = props.heading as string | undefined;
  const subtitle = props.subtitle as string | undefined;
  const images = (props.images as GridImage[] | undefined) ?? [];
  const featureFirst = props.featureFirst === true;
  const columns = Math.min(Math.max(Number(props.columns) || 3, 2), 4);
  const rawLayout = props.layout as GridLayout | undefined;

  if (images.length === 0) return null;

  // Default to 'natural' when any image has intrinsic dimensions; otherwise
  // 'uniform' to preserve legacy rendering for storefronts ingested before
  // dimension capture shipped.
  const hasDims = images.some((img) => isFiniteDim(img.width) && isFiniteDim(img.height));
  const layout: GridLayout = rawLayout ?? (hasDims ? 'natural' : 'uniform');

  const radius = borderRadiusClass(theme);
  const colsClass =
    columns === 2
      ? 'sm:grid-cols-2'
      : columns === 4
        ? 'sm:grid-cols-2 lg:grid-cols-4'
        : 'sm:grid-cols-2 lg:grid-cols-3';

  const header = (heading || subtitle) && (
    <div className="mb-8 text-center">
      {heading && (
        <h2
          className={typographyClass('sectionHeading', theme)}
          style={{
            color: theme?.primaryColor,
            fontFamily: headingFontFamily(theme),
          }}
        >
          {heading}
        </h2>
      )}
      {subtitle && (
        <p
          className={`mt-2 ${typographyClass('subtitle', theme)}`}
          style={{ color: theme?.textColor ?? '#4A4A4A' }}
        >
          {subtitle}
        </p>
      )}
    </div>
  );

  if (layout === 'masonry') {
    const masonryCols =
      columns === 2
        ? 'columns-2'
        : columns === 4
          ? 'columns-2 sm:columns-3 lg:columns-4'
          : 'columns-2 sm:columns-3';
    return (
      <section className={sectionPadding(theme)} style={{ backgroundColor: theme?.backgroundColor }}>
        <div className="mx-auto max-w-6xl">
          {header}
          <div className={`${masonryCols} gap-4`}>
            {images.map((img, i) => (
              <figure
                key={i}
                className={`mb-4 break-inside-avoid overflow-hidden bg-white ${radius}`}
              >
                <img src={img.url} alt={img.alt ?? ''} loading="lazy" decoding="async" className="block w-full" />
                {img.caption && (
                  <figcaption
                    className={`px-3 py-2 ${typographyClass('caption', theme)}`}
                    style={{ color: theme?.textColor ?? '#4A4A4A' }}
                  >
                    {img.caption}
                  </figcaption>
                )}
              </figure>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className={sectionPadding(theme)} style={{ backgroundColor: theme?.backgroundColor }}>
      <div className="mx-auto max-w-6xl">
        {header}

        <div className={`grid grid-cols-1 gap-4 ${colsClass}`}>
          {images.map((img, i) => {
            const isFeature = featureFirst && i === 0;
            const hasImgDims =
              layout === 'natural' && isFiniteDim(img.width) && isFiniteDim(img.height);

            // In 'natural' mode the feature image spans 2 columns but takes its
            // intrinsic aspect ratio (no forced row-span — that broke faces and
            // plated dishes when image shape diverged from a 2x2 cell).
            // In 'uniform' mode preserve the legacy 2x2 span behavior.
            const figureClass = isFeature
              ? hasImgDims
                ? 'sm:col-span-2'
                : 'sm:col-span-2 sm:row-span-2'
              : '';

            return (
              <figure
                key={i}
                className={`overflow-hidden bg-white ${radius} ${figureClass}`}
              >
                {hasImgDims ? (
                  <img
                    src={img.url}
                    alt={img.alt ?? ''}
                    width={img.width}
                    height={img.height}
                    loading="lazy"
                    decoding="async"
                    className="w-full object-cover"
                    style={{ aspectRatio: `${img.width} / ${img.height}` }}
                  />
                ) : (
                  <img
                    src={img.url}
                    alt={img.alt ?? ''}
                    loading="lazy"
                    decoding="async"
                    className={`w-full object-cover ${isFeature ? 'h-72 sm:h-full' : 'h-56'}`}
                  />
                )}
                {img.caption && (
                  <figcaption
                    className={`px-3 py-2 ${typographyClass('caption', theme)}`}
                    style={{ color: theme?.textColor ?? '#4A4A4A' }}
                  >
                    {img.caption}
                  </figcaption>
                )}
              </figure>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function isFiniteDim(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}
