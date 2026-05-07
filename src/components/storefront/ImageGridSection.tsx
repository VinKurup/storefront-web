import type { StorefrontTheme } from '#/lib/api';
import { sectionPadding, borderRadiusClass } from './theme-utils';

interface GridImage {
  url: string;
  alt?: string;
  caption?: string;
}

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

  if (images.length === 0) return null;

  const radius = borderRadiusClass(theme);
  const colsClass =
    columns === 2
      ? 'sm:grid-cols-2'
      : columns === 4
        ? 'sm:grid-cols-2 lg:grid-cols-4'
        : 'sm:grid-cols-2 lg:grid-cols-3';

  return (
    <section className={sectionPadding(theme)} style={{ backgroundColor: theme?.backgroundColor }}>
      <div className="mx-auto max-w-6xl">
        {(heading || subtitle) && (
          <div className="mb-8 text-center">
            {heading && (
              <h2
                className="text-3xl font-bold"
                style={{
                  color: theme?.primaryColor,
                  fontFamily: theme?.headingFont ? `"${theme.headingFont}", serif` : undefined,
                }}
              >
                {heading}
              </h2>
            )}
            {subtitle && (
              <p className="mt-2 text-lg" style={{ color: theme?.textColor ?? '#4A4A4A' }}>
                {subtitle}
              </p>
            )}
          </div>
        )}

        <div className={`grid grid-cols-1 gap-4 ${colsClass}`}>
          {images.map((img, i) => (
            <figure
              key={i}
              className={`overflow-hidden bg-white ${radius} ${
                featureFirst && i === 0 ? 'sm:col-span-2 sm:row-span-2' : ''
              }`}
            >
              <img
                src={img.url}
                alt={img.alt ?? ''}
                className={`w-full object-cover ${
                  featureFirst && i === 0 ? 'h-72 sm:h-full' : 'h-56'
                }`}
              />
              {img.caption && (
                <figcaption
                  className="px-3 py-2 text-sm"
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
