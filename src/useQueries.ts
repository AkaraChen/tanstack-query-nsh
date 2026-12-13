import {
  QueriesObserver,
  notifyManager,
  replaceEqualDeep,
  shouldThrowError,
} from "@tanstack/query-core";
import { cleanup, effect, signal, untracked } from "nsh";
import type { Accessor, Signal } from "nsh";
import type {
  DefaultError,
  OmitKeyof,
  QueriesPlaceholderDataFunction,
  QueryClient,
  QueryFunction,
  QueryKey,
  QueryObserverOptions,
  QueryObserverResult,
  ThrowOnError,
} from "@tanstack/query-core";
import { useQueryClientResolver } from "./QueryClientProvider.js";
import { useIsRestoring } from "./isRestoring.js";
import { createCallableFacade, createReactiveResult } from "./reactiveResult.js";
import type { ReactiveResultController } from "./reactiveResult.js";
import type { QueryOptions, UseQueryResult } from "./types.js";

type UseQueryOptionsForUseQueries<
  TQueryFnData = unknown,
  TError = DefaultError,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
> = OmitKeyof<
  QueryOptions<TQueryFnData, TError, TData, TQueryKey>,
  "placeholderData"
> & {
  placeholderData?: TQueryFnData | QueriesPlaceholderDataFunction<TQueryFnData>;
};

type MAXIMUM_DEPTH = 20;
type SkipTokenForUseQueries = symbol;

type GetOptions<T> = T extends {
  queryFnData: infer TQueryFnData;
  error?: infer TError;
  data: infer TData;
}
  ? UseQueryOptionsForUseQueries<TQueryFnData, TError, TData>
  : T extends { queryFnData: infer TQueryFnData; error?: infer TError }
    ? UseQueryOptionsForUseQueries<TQueryFnData, TError>
    : T extends { data: infer TData; error?: infer TError }
      ? UseQueryOptionsForUseQueries<unknown, TError, TData>
      : T extends [infer TQueryFnData, infer TError, infer TData]
        ? UseQueryOptionsForUseQueries<TQueryFnData, TError, TData>
        : T extends [infer TQueryFnData, infer TError]
          ? UseQueryOptionsForUseQueries<TQueryFnData, TError>
          : T extends [infer TQueryFnData]
            ? UseQueryOptionsForUseQueries<TQueryFnData>
            : T extends {
                  queryFn?:
                    | QueryFunction<infer TQueryFnData, infer TQueryKey>
                    | SkipTokenForUseQueries;
                  select?: (data: any) => infer TData;
                  throwOnError?: ThrowOnError<any, infer TError, any, any>;
                }
              ? UseQueryOptionsForUseQueries<
                  TQueryFnData,
                  unknown extends TError ? DefaultError : TError,
                  unknown extends TData ? TQueryFnData : TData,
                  TQueryKey
                >
              : UseQueryOptionsForUseQueries;

type GetResults<T> = T extends {
  queryFnData: any;
  error?: infer TError;
  data: infer TData;
}
  ? UseQueryResult<TData, TError>
  : T extends { queryFnData: infer TQueryFnData; error?: infer TError }
    ? UseQueryResult<TQueryFnData, TError>
    : T extends { data: infer TData; error?: infer TError }
      ? UseQueryResult<TData, TError>
      : T extends [any, infer TError, infer TData]
        ? UseQueryResult<TData, TError>
        : T extends [infer TQueryFnData, infer TError]
          ? UseQueryResult<TQueryFnData, TError>
          : T extends [infer TQueryFnData]
            ? UseQueryResult<TQueryFnData>
            : T extends {
                  queryFn?:
                    | QueryFunction<infer TQueryFnData, any>
                    | SkipTokenForUseQueries;
                  select?: (data: any) => infer TData;
                  throwOnError?: ThrowOnError<any, infer TError, any, any>;
                }
              ? UseQueryResult<
                  unknown extends TData ? TQueryFnData : TData,
                  unknown extends TError ? DefaultError : TError
                >
              : UseQueryResult;

export type QueriesOptions<
  T extends Array<any>,
  TResult extends Array<any> = [],
  TDepth extends ReadonlyArray<number> = [],
> = TDepth["length"] extends MAXIMUM_DEPTH
  ? Array<UseQueryOptionsForUseQueries>
  : T extends []
    ? []
    : T extends [infer Head]
      ? [...TResult, GetOptions<Head>]
      : T extends [infer Head, ...infer Tail]
        ? QueriesOptions<
            [...Tail],
            [...TResult, GetOptions<Head>],
            [...TDepth, 1]
          >
        : ReadonlyArray<unknown> extends T
          ? T
          : T extends Array<
                UseQueryOptionsForUseQueries<
                  infer TQueryFnData,
                  infer TError,
                  infer TData,
                  infer TQueryKey
                >
              >
            ? Array<
                UseQueryOptionsForUseQueries<
                  TQueryFnData,
                  TError,
                  TData,
                  TQueryKey
                >
              >
            : Array<UseQueryOptionsForUseQueries>;

export type QueriesResults<
  T extends Array<any>,
  TResult extends Array<any> = [],
  TDepth extends ReadonlyArray<number> = [],
> = TDepth["length"] extends MAXIMUM_DEPTH
  ? Array<UseQueryResult>
  : T extends []
    ? []
    : T extends [infer Head]
      ? [...TResult, GetResults<Head>]
      : T extends [infer Head, ...infer Tail]
        ? QueriesResults<
            [...Tail],
            [...TResult, GetResults<Head>],
            [...TDepth, 1]
          >
        : { [K in keyof T]: GetResults<T[K]> };

/** Subscribes to a dynamic or heterogeneous tuple of queries with per-slot signal isolation. */
export function useQueries<
  T extends Array<any>,
  TCombinedResult = QueriesResults<T>,
>(
  queriesOptions: Accessor<{
    queries:
      | readonly [...QueriesOptions<T>]
      | readonly [...{ [K in keyof T]: GetOptions<T[K]> }];
    combine?: (result: QueriesResults<T>) => TCombinedResult;
  }>,
  queryClient?: Accessor<QueryClient>,
): Accessor<TCombinedResult> {
  const resolveClient = useQueryClientResolver(queryClient);
  const isRestoring = useIsRestoring();

  const defaultQueries = (c: QueryClient, raw: readonly any[], restoring: boolean) =>
    raw.map((q) => {
      const defaulted = c.defaultQueryOptions(q as QueryObserverOptions);
      defaulted._optimisticResults = restoring ? "isRestoring" : "optimistic";
      return defaulted;
    });

  let activeClient = untracked(resolveClient);
  const initialInput = untracked(queriesOptions);
  let lastCombine = initialInput.combine;
  const initialDefaulted = defaultQueries(
    activeClient,
    initialInput.queries,
    untracked(isRestoring),
  );
  let observer = new QueriesObserver(activeClient, initialDefaulted);
  let latestRaw: readonly QueryObserverResult[] = observer.getOptimisticResult(
    initialDefaulted,
    undefined,
  )[0];

  const slotControllers: ReactiveResultController<
    QueryObserverResult,
    UseQueryResult
  >[] = [];
  const backingSlots: UseQueryResult[] = [];
  const combineTrackedProps: Set<string>[] = [];
  const combineFacades: UseQueryResult[] = [];

  const bindSlotTracker = (index: number) => (prop: string) => {
    observer.getObservers()[index]?.trackProp(prop as keyof QueryObserverResult);
  };

  const getCombineFacade = (index: number, sample: QueryObserverResult): UseQueryResult => {
    let facade = combineFacades[index];
    let tracked = combineTrackedProps[index];
    if (!tracked) {
      tracked = new Set();
      combineTrackedProps[index] = tracked;
    }
    if (!facade) {
      facade = createCallableFacade<QueryObserverResult, UseQueryResult>(
        sample,
        () => latestRaw[index]!,
        (prop) => {
          tracked.add(prop);
          bindSlotTracker(index)(prop);
          return Reflect.get(latestRaw[index]!, prop);
        },
      );
      combineFacades[index] = facade;
    }
    return facade;
  };

  const syncCombineFacades = (
    nextRaw: readonly QueryObserverResult[],
    rebind = false,
  ) => {
    latestRaw = nextRaw;
    const observers = observer.getObservers();
    const list: UseQueryResult[] = [];
    for (let i = 0; i < nextRaw.length; i += 1) {
      const facade = getCombineFacade(i, nextRaw[i]!);
      if (rebind) {
        for (const prop of combineTrackedProps[i]!) {
          observers[i]?.trackProp(prop as keyof QueryObserverResult);
        }
      }
      list.push(facade);
    }
    if (nextRaw.length < combineFacades.length) {
      combineFacades.length = nextRaw.length;
      combineTrackedProps.length = nextRaw.length;
    }
    return list;
  };

  const syncSlots = (nextRaw: readonly QueryObserverResult[], rebind = false) => {
    latestRaw = nextRaw;
    const prevLen = backingSlots.length;
    const nextLen = nextRaw.length;
    for (let i = 0; i < nextLen; i += 1) {
      let controller = slotControllers[i];
      if (!controller) {
        controller = createReactiveResult<QueryObserverResult, UseQueryResult>(
          () => latestRaw[i]!,
          bindSlotTracker(i),
        );
        slotControllers[i] = controller;
      } else if (rebind) {
        controller.bindTracker(bindSlotTracker(i));
      }
      controller.update(nextRaw[i]!);
      backingSlots[i] = controller.result;
    }
    if (nextLen < slotControllers.length) slotControllers.length = nextLen;
    if (nextLen !== prevLen) backingSlots.length = nextLen;
    return nextLen !== prevLen;
  };

  const computeCombined = (
    nextRaw: readonly QueryObserverResult[],
    rebind = false,
  ): TCombinedResult => {
    const facades = syncCombineFacades(nextRaw, rebind);
    const nextValue = lastCombine!(facades as unknown as QueriesResults<T>);
    return previousCombined !== undefined
      ? replaceEqualDeep(previousCombined, nextValue)
      : nextValue;
  };

  let previousCombined: TCombinedResult | undefined;
  let initialOutput: TCombinedResult;
  if (lastCombine) {
    initialOutput = computeCombined(latestRaw);
    previousCombined = initialOutput;
  } else {
    syncSlots(latestRaw);
    initialOutput = backingSlots.slice() as unknown as TCombinedResult;
  }

  const outputSignal: Signal<TCombinedResult> = signal(initialOutput);

  const applyUpdate = (nextRaw: readonly QueryObserverResult[], rebind = false) => {
    latestRaw = nextRaw;
    if (lastCombine) {
      const nextCombined = computeCombined(nextRaw, rebind);
      if (!Object.is(previousCombined, nextCombined)) {
        previousCombined = nextCombined;
        outputSignal.set(nextCombined);
      }
    } else {
      const lenChanged = syncSlots(nextRaw, rebind);
      if (lenChanged) {
        outputSignal.set(backingSlots.slice() as unknown as TCombinedResult);
      }
    }
  };

  let pendingError: { value: unknown } | undefined;
  let throwTick: Signal<number> | undefined;

  const findErrorToThrow = (
    results: readonly QueryObserverResult[],
    restoring: boolean,
  ): { value: unknown } | undefined => {
    if (restoring) return undefined;
    const observers = observer.getObservers();
    for (let i = 0; i < results.length; i += 1) {
      const res = results[i]!;
      const slotObserver = observers[i];
      if (
        res.isError &&
        !res.isFetching &&
        slotObserver &&
        shouldThrowError(slotObserver.options.throwOnError, [
          res.error,
          slotObserver.getCurrentQuery(),
        ])
      ) {
        return { value: res.error };
      }
    }
    return undefined;
  };

  let unsub: (() => void) | undefined;
  const subscribe = () => {
    unsub?.();
    unsub = observer.subscribe(
      notifyManager.batchCalls((nextRaw) => {
        applyUpdate(nextRaw);
        const toThrow = findErrorToThrow(nextRaw, untracked(isRestoring));
        if (toThrow) {
          pendingError = toThrow;
          throwTick?.set(1);
        }
      }),
    );
  };

  effect(() => {
    if (pendingError) {
      const err = pendingError.value;
      pendingError = undefined;
      throw err;
    }
    const nextClient = resolveClient();
    const restoring = isRestoring();
    const nextInput = queriesOptions();
    const defaulted = defaultQueries(nextClient, nextInput.queries, restoring);
    if (defaulted.some((q) => Boolean(q.throwOnError))) {
      (throwTick ??= signal(0, { equals: false }))();
    }

    let syncRaw!: readonly QueryObserverResult[];
    untracked(() => {
      const hadCombine = Boolean(lastCombine);
      lastCombine = nextInput.combine;
      if (!hadCombine && lastCombine) {
        previousCombined = undefined;
      }
      if (nextClient !== activeClient) {
        unsub?.();
        observer.destroy();
        activeClient = nextClient;
        observer = new QueriesObserver(nextClient, defaulted);
        if (!restoring) subscribe();
      } else {
        observer.setQueries(defaulted);
        if (restoring) {
          unsub?.();
          unsub = undefined;
        } else if (!unsub) {
          subscribe();
        }
      }

      const [optRaw] = observer.getOptimisticResult(defaulted, undefined);
      syncRaw = optRaw;
      applyUpdate(optRaw, true);
    });

    const syncThrow = findErrorToThrow(syncRaw, restoring);
    if (syncThrow) {
      throw syncThrow.value;
    }
  });

  cleanup(() => {
    unsub?.();
    observer.destroy();
  });

  return outputSignal;
}
