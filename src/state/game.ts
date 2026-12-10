/**
 * React hooks for the game API. Every mutation returns the new full state
 * from the server, which replaces the cached state, so screens never have to
 * patch data by hand.
 *
 *   const { data: state } = useGameState();
 *   const start = useStartActivity();
 *   start.mutate({ actionId: 'chop_birch', durationSeconds: 3600 });
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { api } from '@/api/game';
import type { GameError } from '@/api/errors';
import type { GameState, Portrait } from '@/api/schemas';

import { syncClock } from './clock';
import { useLastResult } from './last-result';
import { useSession } from './session';

const CHRONICLE_PAGE = 40;

function useUserId(): string | undefined {
  return useSession().session?.user.id;
}

export const gameStateKey = (userId: string | undefined) => ['game-state', userId] as const;
const chronicleKey = (userId: string | undefined) => ['chronicle', userId] as const;

export function useGameState() {
  const userId = useUserId();
  return useQuery<GameState, GameError>({
    queryKey: gameStateKey(userId),
    queryFn: async () => {
      const state = await api.getState();
      syncClock(state.server_now);
      return state;
    },
    enabled: !!userId,
    staleTime: 30_000,
  });
}

/** Stores a fresh state from any mutation. */
function useApplyState() {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useCallback(
    (state: GameState) => {
      syncClock(state.server_now);
      queryClient.setQueryData(gameStateKey(userId), state);
    },
    [queryClient, userId],
  );
}

function useInvalidateChronicle() {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useCallback(() => queryClient.invalidateQueries({ queryKey: chronicleKey(userId) }), [queryClient, userId]);
}

export function useCreateCharacter() {
  const apply = useApplyState();
  return useMutation<GameState, GameError, { name: string; portrait: Portrait; primaryPath: string; secondaryPath: string }>({
    mutationFn: ({ name, portrait, primaryPath, secondaryPath }) => api.createCharacter(name, portrait, primaryPath, secondaryPath),
    onSuccess: apply,
  });
}

/** Chooses the character's paths: the first choice, or a free change in the first days. */
export function useChoosePath() {
  const apply = useApplyState();
  const invalidateChronicle = useInvalidateChronicle();
  return useMutation<GameState, GameError, { primaryPath: string; secondaryPath: string }>({
    mutationFn: ({ primaryPath, secondaryPath }) => api.choosePath(primaryPath, secondaryPath),
    onSuccess: (state) => {
      apply(state);
      invalidateChronicle();
    },
  });
}

export function useStartActivity() {
  const apply = useApplyState();
  return useMutation<GameState, GameError, { actionId: string; durationSeconds?: number; quantity?: number }>({
    mutationFn: ({ actionId, durationSeconds, quantity }) => api.startActivity(actionId, { durationSeconds, quantity }),
    onSuccess: apply,
  });
}

export function useClaimActivity() {
  const apply = useApplyState();
  const invalidateChronicle = useInvalidateChronicle();
  const { setLast } = useLastResult();
  return useMutation({
    mutationFn: (activityId: string) => api.claimActivity(activityId),
    onSuccess: ({ result, state }) => {
      apply(state);
      setLast({ kind: 'activity', result });
      invalidateChronicle();
    },
  });
}

export function useEquipTool() {
  const apply = useApplyState();
  return useMutation<GameState, GameError, string>({
    mutationFn: (instanceId) => api.equipTool(instanceId),
    onSuccess: apply,
  });
}

export function useFulfilContract() {
  const apply = useApplyState();
  const invalidateChronicle = useInvalidateChronicle();
  const { setLast } = useLastResult();
  return useMutation({
    mutationFn: (contractId: string) => api.fulfilContract(contractId),
    onSuccess: ({ result, state }) => {
      apply(state);
      setLast({ kind: 'contract', result });
      invalidateChronicle();
    },
  });
}

export function useSetAsideContract() {
  const apply = useApplyState();
  return useMutation<GameState, GameError, string>({
    mutationFn: (contractId) => api.setAsideContract(contractId),
    onSuccess: apply,
  });
}

export function useChooseWords() {
  const apply = useApplyState();
  return useMutation<GameState, GameError, string | null>({
    mutationFn: (templateId) => api.chooseWords(templateId),
    onSuccess: apply,
  });
}

export function useSetTitlesHidden() {
  const apply = useApplyState();
  return useMutation<GameState, GameError, boolean>({
    mutationFn: (hidden) => api.setTitlesHidden(hidden),
    onSuccess: apply,
  });
}

export function useChronicle() {
  const userId = useUserId();
  return useInfiniteQuery({
    queryKey: chronicleKey(userId),
    queryFn: ({ pageParam }) => api.getChronicle(pageParam, CHRONICLE_PAGE),
    initialPageParam: null as number | null,
    getNextPageParam: (last) => (last.length === CHRONICLE_PAGE ? (last[last.length - 1]?.seq ?? null) : null),
    enabled: !!userId,
  });
}

/** Local backend only: skips time for the running activity, then reloads. */
export function useFastForward() {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: (seconds: number) => api.fastForward(seconds),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: gameStateKey(userId) }),
  });
}
