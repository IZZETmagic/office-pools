import { fetchPoolRounds, type PoolRound, type PoolRoundsResponse } from './api';
import { useScreenQuery } from './screenQuery';

const ROUND_ORDER: string[] = [
  'group',
  'round_32',
  'round_16',
  'quarter_final',
  'semi_final',
  'third_place',
  'final',
];

const ROUND_LABELS: Record<string, string> = {
  group: 'Group Stage',
  round_32: 'Round of 32',
  round_16: 'Round of 16',
  quarter_final: 'Quarter Finals',
  semi_final: 'Semi Finals',
  third_place: '3rd Place',
  final: 'Final',
};

export function roundLabel(key: string): string {
  return ROUND_LABELS[key] ?? key;
}

/**
 * The pool's rounds. ⚠ One cache entry per pool (screenQuery.ts): Predictions,
 * Info, Rounds and the progressive wizard all read it, and used to fetch it
 * once each.
 */
export function usePoolRounds(poolId: string | undefined) {
  return useScreenQuery<PoolRoundsResponse>({
    queryKey: ['pool-rounds', poolId],
    enabled: !!poolId,
    refetchOnMount: true,
    label: '[usePoolRounds]',
    errorMessage: 'Failed to load rounds',
    queryFn: async () => {
      const res = await fetchPoolRounds(poolId as string);
      const sortedRounds = [...res.rounds].sort(
        (a, b) => ROUND_ORDER.indexOf(a.round_key) - ROUND_ORDER.indexOf(b.round_key),
      );
      return { ...res, rounds: sortedRounds };
    },
  });
}

export type { PoolRound };
