import { createFileRoute } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { queryOptions } from '@tanstack/react-query';
import { fetchStorefrontPreview } from '#/lib/api';
import { StorefrontView } from '#/components/storefront/StorefrontView';
import { useLivePreview } from '#/lib/preview-bridge';

const previewQuery = (token: string) =>
  queryOptions({
    queryKey: ['storefront', 'preview', token],
    queryFn: () => fetchStorefrontPreview(token),
    // The iframe loads once; live draft updates arrive via postMessage
    // (see useLivePreview). Data should always reflect the latest draft — no caching.
    staleTime: 0,
    gcTime: 0,
  });

interface PreviewSearch {
  token: string;
}

export const Route = createFileRoute('/preview')({
  validateSearch: (search: Record<string, unknown>): PreviewSearch => ({
    token: (search.token as string) ?? '',
  }),
  loaderDeps: ({ search }) => ({ token: search.token }),
  loader: async ({ context, deps }) => {
    if (!deps.token) throw new Error('Missing preview token');
    return context.queryClient.ensureQueryData(previewQuery(deps.token));
  },
  component: PreviewPage,
});

function PreviewPage() {
  const { token } = Route.useSearch();
  const { data } = useSuspenseQuery(previewQuery(token));
  const live = useLivePreview(data);
  return <StorefrontView data={live} previewMode />;
}
