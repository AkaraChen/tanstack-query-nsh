import { notifyManager, shouldThrowError } from "@tanstack/query-core";
import { cleanup, computed, effect, signal, untracked } from "nsh";
import type { Accessor, Signal } from "nsh";
import type {
  QueryClient,
  QueryKey,
  QueryObserver,
  QueryObserverOptions,
  QueryObserverResult,
} from "@tanstack/query-core";
import { useQueryClientResolver } from "./QueryClientProvider.js";
import { useIsRestoring } from "./isRestoring.js";
import { createReactiveResult } from "./reactiveResult.js";
import type { UseBaseQueryOptions, UseBaseQueryResult } from "./types.js";

/**
 * Creates a shared `@tanstack/query-core` observer subscription powering `useQuery`
 * and `useInfiniteQuery`, returning a callable `Accessor` with bound lazy property signals.
 */
export function createBaseQuery<
  TQueryFnData,
  TError,
  TData,
  TQueryData,
  TQueryKey extends QueryKey,
>(
  options: Accessor<
    UseBaseQueryOptions<TQueryFnData, TError, TData, TQueryData, TQueryKey>
  >,
  Observer: typeof QueryObserver,
  queryClient?: Accessor<QueryClient>,
): UseBaseQueryResult<TData, TError> {
  const resolveClient = useQueryClientResolver(queryClient);
  const isRestoring = useIsRestoring();

  const resolveDefaulted = (c: QueryClient, raw: unknown, restoring: boolean) => {
    const defaulted = c.defaultQueryOptions(
      raw as QueryObserverOptions<
        TQueryFnData,
        TError,
        TData,
        TQueryData,
        TQueryKey
      >,
    );
    defaulted._optimisticResults = restoring ? "isRestoring" : "optimistic";
    return defaulted;
  };

  const resolvedInput = computed(() => {
    const client = resolveClient();
    const restoring = isRestoring();
    const defaulted = resolveDefaulted(client, options(), restoring);
    return { client, restoring, defaulted };
  });

  const initialInput = untracked(resolvedInput);
  let activeClient = initialInput.client;
  let observer = new Observer<TQueryFnData, TError, TData, TQueryData, TQueryKey>(
    activeClient,
    initialInput.defaulted,
  );

  let latestResult = observer.getOptimisticResult(initialInput.defaulted);
  const controller = createReactiveResult<
    QueryObserverResult<TData, TError>,
    UseBaseQueryResult<TData, TError>
  >(
    () => observer.getCurrentResult() ?? latestResult,
    (prop) => {
      observer.trackProp(prop as keyof QueryObserverResult);
    },
  );

  let pendingError: { value: TError } | undefined;
  let throwTick: Signal<number> | undefined;
  let unsub: (() => void) | undefined;

  const shouldThrowNow = (
    res: QueryObserverResult<TData, TError>,
    restoring: boolean,
  ) =>
    res.isError &&
    !res.isFetching &&
    !restoring &&
    shouldThrowError(observer.options.throwOnError, [
      res.error,
      observer.getCurrentQuery(),
    ]);

  const subscribe = () => {
    unsub?.();
    unsub = observer.subscribe(
      notifyManager.batchCalls((next) => {
        latestResult = next;
        controller.update(next);
        if (shouldThrowNow(next, untracked(isRestoring))) {
          pendingError = { value: next.error as TError };
          throwTick?.set(1);
        }
      }),
    );
    observer.updateResult();
    latestResult = observer.getCurrentResult();
    controller.update(latestResult);
  };

  let isFirstEffectRun = true;
  effect(() => {
    if (pendingError) {
      const err = pendingError.value;
      pendingError = undefined;
      throw err;
    }
    const {
      client: nextClient,
      restoring,
      defaulted: resolved,
    } = resolvedInput();
    if (resolved.throwOnError) {
      (throwTick ??= signal(0, { equals: false }))();
    }

    const isInitialUnchanged =
      isFirstEffectRun &&
      nextClient === activeClient &&
      resolved === initialInput.defaulted;
    isFirstEffectRun = false;

    let syncResult!: QueryObserverResult<TData, TError>;
    untracked(() => {
      if (nextClient !== activeClient) {
        unsub?.();
        observer.destroy();
        activeClient = nextClient;
        observer = new Observer(nextClient, resolved);
        controller.bindTracker((prop) => {
          observer.trackProp(prop as keyof QueryObserverResult);
        });
        syncResult = observer.getOptimisticResult(resolved);
        if (!restoring) subscribe();
      } else {
        if (!isInitialUnchanged) {
          observer.setOptions(resolved);
        }
        if (restoring) {
          unsub?.();
          unsub = undefined;
          syncResult = observer.getOptimisticResult(resolved);
        } else if (!unsub) {
          subscribe();
          syncResult = latestResult;
        } else {
          syncResult = observer.getOptimisticResult(resolved);
        }
      }
      latestResult = syncResult;
      controller.update(syncResult);
    });

    if (shouldThrowNow(syncResult, restoring)) {
      throw syncResult.error;
    }
  });

  cleanup(() => {
    unsub?.();
    observer.destroy();
  });

  return controller.result;
}
