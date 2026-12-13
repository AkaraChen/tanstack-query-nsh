import { notifyManager } from "@tanstack/query-core";
import { cleanup, effect, signal, untracked } from "nsh";
import type { Accessor } from "nsh";
import type { QueryClient } from "@tanstack/query-core";
import { useQueryClientResolver } from "./QueryClientProvider.js";

interface SubscribableCache {
  subscribe(listener: () => void): () => void;
}

/**
 * Subscribes a derived cache value (`useIsFetching`, `useIsMutating`, `useMutationState`)
 * to a `QueryClient` cache with batched notifications and reactive filter tracking.
 */
export function createCacheAccessor<T>(
  queryClient: Accessor<QueryClient> | undefined,
  getCache: (client: QueryClient) => SubscribableCache,
  readSnapshot: (client: QueryClient, previous?: T) => T,
): Accessor<T> {
  const resolveClient = useQueryClientResolver(queryClient);
  const state = signal<T>(untracked(() => readSnapshot(resolveClient())));

  effect(() => {
    const currentClient = resolveClient();
    const next = readSnapshot(currentClient, untracked(state));

    untracked(() => {
      if (!Object.is(untracked(state), next)) {
        state.set(next);
      }
      const unsubscribe = getCache(currentClient).subscribe(
        notifyManager.batchCalls(() => {
          const updated = readSnapshot(currentClient, untracked(state));
          if (!Object.is(untracked(state), updated)) {
            state.set(updated);
          }
        }),
      );
      cleanup(unsubscribe);
    });
  });

  return state;
}
