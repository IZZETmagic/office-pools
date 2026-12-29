// The Home banner's one read (web: GET /api/me/banner). Its pure half is `homeBanner.ts`.

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { apiFetch } from './api';
import type { HomeBannerData } from './homeBanner';

export const homeBannerKey = ['home-banner'] as const;

/**
 * ⚠ ANY ERROR IS "NO BANNER". A website that doesn't have the route yet answers 404, and Home must
 * not show a fault for a message nobody is waiting for.
 */
export function useHomeBanner() {
  const client = useQueryClient();
  const { data, refetch } = useQuery({
    queryKey: homeBannerKey,
    queryFn: async () => (await apiFetch<{ banner: HomeBannerData | null }>('/api/me/banner')).banner,
    retry: false,
  });

  const mark = useCallback(
    async (id: string, closed: boolean) => {
      // A read already on its way would bring a closed banner back.
      if (closed) await client.cancelQueries({ queryKey: homeBannerKey });
      client.setQueryData<HomeBannerData | null>(homeBannerKey, (now) =>
        now?.id !== id ? now : closed ? null : { ...now, seen: true },
      );
      try {
        await apiFetch('/api/me/banner', { method: 'POST', body: { id, closed } });
      } catch (err) {
        console.warn('[useHomeBanner] not saved', err);
      }
    },
    [client],
  );

  return { banner: data ?? null, refetch, mark };
}
