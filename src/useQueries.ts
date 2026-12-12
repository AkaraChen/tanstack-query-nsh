import { QueriesObserver, notifyManager } from "@tanstack/query-core";
import { cleanup, effect, signal, untracked } from "nsh";
import type { Accessor } from "nsh";
import type {
  DefaultError,
  OmitKeyof,
  QueriesObserverOptions,
  QueriesPlaceholderDataFunction,
  QueryClient,
  QueryFunction,
  QueryKey,
  QueryObserverOptions,
  QueryObserverResult,
  ThrowOnError,
} from "@tanstack/query-core";
import { useQueryClientResolver } from "./QueryClientProvider";
import { useIsRestoring } from "./isRestoring";
import { createReactiveResult } from "./reactiveResult";
import type { ReactiveResultController } from "./reactiveResult";
import type { QueryOptions, UseQueryResult } from "./types";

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
): TCombinedResult {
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
  let lastDefaulted = defaultQueries(
    activeClient,
    initialInput.queries,
    untracked(isRestoring),
  );
  let observer = new QueriesObserver(
    activeClient,
    lastDefaulted,
    lastCombine
      ? ({ combine: lastCombine } as QueriesObserverOptions<TCombinedResult>)
      : undefined,
  );

  const [initialRaw, initialCombineFn] = observer.getOptimisticResult(
    lastDefaulted,
    lastCombine as any,
  );
  let latestRaw: readonly QueryObserverResult[] = initialRaw;
  let latestCombined: any = lastCombine ? initialCombineFn() : initialRaw;

  const slotControllers: ReactiveResultController<QueryObserverResult>[] = [];
  const backingSlots: any[] = [];

  const isCombineObject =
    typeof latestCombined === "object" &&
    latestCombined !== null &&
    !Array.isArray(latestCombined);

  const slotsVersion = isCombineObject ? undefined : signal(0);

  const bindSlotTracker = (index: number) => (prop: PropertyKey) => {
    if (typeof prop === "string") {
      observer.getObservers()[index]?.trackProp(prop as keyof QueryObserverResult);
    }
  };

  const syncBackingArray = (items: readonly unknown[]) => {
    backingSlots.length = items.length;
    for (let i = 0; i < items.length; i += 1) {
      backingSlots[i] = items[i];
    }
  };

  const syncSlots = (nextRaw: readonly QueryObserverResult[], rebindTrackers = false) => {
    latestRaw = nextRaw;
    const prevLen = backingSlots.length;
    const nextLen = nextRaw.length;
    for (let i = 0; i < nextLen; i += 1) {
      let controller = slotControllers[i];
      if (!controller) {
        controller = createReactiveResult<QueryObserverResult>(
          () => latestRaw[i]!,
          bindSlotTracker(i),
        );
        slotControllers[i] = controller;
      } else if (rebindTrackers) {
        controller.bindTracker(bindSlotTracker(i));
      }
      controller.update(nextRaw[i]!);
      backingSlots[i] = controller.proxy;
    }
    if (nextLen < slotControllers.length) slotControllers.length = nextLen;
    if (nextLen !== prevLen) {
      backingSlots.length = nextLen;
      slotsVersion?.update((v) => v + 1);
    }
  };

  const combinedController = isCombineObject
    ? createReactiveResult<Record<string, unknown>>(
        () => latestCombined as Record<string, unknown>,
      )
    : undefined;

  const applyUpdate = (
    nextRaw: readonly QueryObserverResult[],
    combineFn?: (r?: QueryObserverResult[]) => any,
    rebindTrackers = false,
  ) => {
    latestRaw = nextRaw;
    if (lastCombine) {
      const compute =
        combineFn ??
        observer.getOptimisticResult(lastDefaulted, lastCombine as any)[1];
      latestCombined = compute(nextRaw as QueryObserverResult[]);
      if (combinedController) {
        combinedController.update(latestCombined as Record<string, unknown>);
      } else {
        if (Array.isArray(latestCombined)) syncBackingArray(latestCombined);
        slotsVersion?.update((v) => v + 1);
      }
    } else {
      syncSlots(nextRaw, rebindTrackers);
    }
  };

  if (lastCombine) {
    if (!combinedController && Array.isArray(latestCombined)) {
      syncBackingArray(latestCombined);
    }
  } else {
    syncSlots(initialRaw);
  }

  let unsub: (() => void) | undefined;
  const subscribe = () => {
    unsub?.();
    unsub = observer.subscribe(
      notifyManager.batchCalls((nextRaw) => {
        applyUpdate(nextRaw);
      }),
    );
  };

  effect(() => {
    const nextClient = resolveClient();
    const restoring = isRestoring();
    const nextInput = queriesOptions();
    const defaulted = defaultQueries(nextClient, nextInput.queries, restoring);
    const combineOpt = nextInput.combine
      ? ({ combine: nextInput.combine } as QueriesObserverOptions<TCombinedResult>)
      : undefined;

    untracked(() => {
      lastDefaulted = defaulted;
      lastCombine = nextInput.combine;
      const switchedClient = nextClient !== activeClient;
      if (switchedClient) {
        unsub?.();
        observer.destroy();
        activeClient = nextClient;
        observer = new QueriesObserver(nextClient, defaulted, combineOpt);
        if (!restoring) subscribe();
      } else {
        observer.setQueries(defaulted, combineOpt);
        if (restoring) {
          unsub?.();
          unsub = undefined;
        } else if (!unsub) {
          subscribe();
        }
      }

      const [optRaw, optCombineFn] = observer.getOptimisticResult(
        defaulted,
        nextInput.combine as any,
      );
      applyUpdate(optRaw, optCombineFn, switchedClient);
    });
  });

  cleanup(() => {
    unsub?.();
    observer.destroy();
  });

  if (combinedController) {
    return combinedController.proxy as unknown as TCombinedResult;
  }

  const getCurrentArray = () => {
    slotsVersion?.();
    return backingSlots;
  };

  return new Proxy(backingSlots, {
    get(_target, prop) {
      const current = getCurrentArray();
      const value = Reflect.get(current, prop);
      return typeof value === "function" ? value.bind(current) : value;
    },
    has(_target, prop) {
      return prop in getCurrentArray();
    },
    ownKeys() {
      return Reflect.ownKeys(getCurrentArray());
    },
    getOwnPropertyDescriptor(_target, prop) {
      const current = getCurrentArray();
      const desc = Object.getOwnPropertyDescriptor(current, prop);
      if (!desc) return undefined;
      return prop === "length" ? desc : { ...desc, configurable: true };
    },
  }) as unknown as TCombinedResult;
}
