import { notifyManager, shouldThrowError } from "@tanstack/query-core";
import { cleanup, effect, signal, untracked } from "nsh";
import type { Accessor, Signal } from "nsh";
import type {
  QueryClient,
  QueryKey,
  QueryObserver,
  QueryObserverOptions,
  QueryObserverResult,
} from "@tanstack/query-core";
import { useQueryClientResolver } from "./QueryClientProvider";
import { useIsRestoring } from "./isRestoring";
import { createReactiveResult } from "./reactiveResult";
import type { UseBaseQueryOptions } from "./types";

/**
 * Creates a shared `@tanstack/query-core` observer subscription powering `useQuery`
 * and `useInfiniteQuery`, normalizing `defaultQueryOptions` and `<ErrorBoundary>` errors.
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
): QueryObserverResult<TData, TError> {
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

  let activeClient = untracked(resolveClient);
  const initialDefaulted = untracked(() =>
    resolveDefaulted(activeClient, options(), isRestoring()),
  );
  let observer = new Observer<TQueryFnData, TError, TData, TQueryData, TQueryKey>(
    activeClient,
    initialDefaulted,
  );

  let latestResult = observer.getOptimisticResult(initialDefaulted);
  const controller = createReactiveResult<QueryObserverResult<TData, TError>>(
    () => observer.getCurrentResult() ?? latestResult,
    (prop) => {
      if (typeof prop === "string") {
        observer.trackProp(prop as keyof QueryObserverResult);
      }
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

  effect(() => {
    if (pendingError) {
      const err = pendingError.value;
      pendingError = undefined;
      throw err;
    }
    const nextClient = resolveClient();
    const restoring = isRestoring();
    const resolved = resolveDefaulted(nextClient, options(), restoring);
    if (resolved.throwOnError) {
      (throwTick ??= signal(0, { equals: false }))();
    }

    let syncResult!: QueryObserverResult<TData, TError>;
    untracked(() => {
      if (nextClient !== activeClient) {
        unsub?.();
        observer.destroy();
        activeClient = nextClient;
        observer = new Observer(nextClient, resolved);
        controller.bindTracker((prop) => {
          if (typeof prop === "string") {
            observer.trackProp(prop as keyof QueryObserverResult);
          }
        });
        syncResult = observer.getOptimisticResult(resolved);
        if (!restoring) subscribe();
      } else {
        observer.setOptions(resolved);
        syncResult = observer.getOptimisticResult(resolved);
        if (restoring) {
          unsub?.();
          unsub = undefined;
        } else if (!unsub) {
          subscribe();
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

  return controller.proxy;
}
