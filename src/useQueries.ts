import {
  QueriesObserver,
  notifyManager,
  replaceEqualDeep,
} from "@tanstack/query-core";
import { cleanup, computed, effect, signal, untracked } from "nsh";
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

  const resolvedInput = computed(() => {
    const client = resolveClient();
    const restoring = isRestoring();
    const input = queriesOptions();
    const defaulted = defaultQueries(client, input.queries, restoring);
    return {
      client,
      restoring,
      defaulted,
      combine: input.combine,
    };
  });

  const initialInput = untracked(resolvedInput);
  let activeClient = initialInput.client;
  let lastCombine = initialInput.combine;
  let observer = new QueriesObserver(activeClient, initialInput.defaulted);
  let latestRaw: readonly QueryObserverResult[] = observer.getOptimisticResult(
    initialInput.defaulted,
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

  const rebindCombineTrackedProps = (length: number) => {
    const observers = observer.getObservers();
    for (let i = 0; i < length; i += 1) {
      const props = combineTrackedProps[i];
      if (props) {
        for (const prop of props) {
          observers[i]?.trackProp(prop as keyof QueryObserverResult);
        }
      }
    }
  };

  const syncCombineFacades = (
    nextRaw: readonly QueryObserverResult[],
    rebind = false,
  ) => {
    latestRaw = nextRaw;
    const list: UseQueryResult[] = [];
    for (let i = 0; i < nextRaw.length; i += 1) {
      list.push(getCombineFacade(i, nextRaw[i]!));
    }
    if (rebind) {
      rebindCombineTrackedProps(nextRaw.length);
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

  type CombineFn = (result: QueriesResults<T>) => TCombinedResult;
  const hasCombineSignal = signal(Boolean(lastCombine));
  const combineSnapshotSignal = signal<{
    raw: readonly QueryObserverResult[];
    combine: CombineFn | undefined;
    rebind: boolean;
  }>(
    { raw: latestRaw, combine: lastCombine, rebind: false },
    { equals: false },
  );

  let previousCombined: TCombinedResult | undefined;
  const combinedMemo = computed<TCombinedResult>(() => {
    const snap = combineSnapshotSignal();
    if (!snap.combine) {
      previousCombined = undefined;
      return undefined as unknown as TCombinedResult;
    }
    const facades = syncCombineFacades(snap.raw, snap.rebind);
    const nextValue = snap.combine(facades as unknown as QueriesResults<T>);
    const shared =
      previousCombined !== undefined
        ? replaceEqualDeep(previousCombined, nextValue)
        : nextValue;
    previousCombined = shared;
    return shared;
  });

  let slotsOutputSignal: Signal<UseQueryResult[]>;
  if (lastCombine) {
    untracked(combinedMemo);
    slotsOutputSignal = signal<UseQueryResult[]>([]);
  } else {
    syncSlots(latestRaw);
    slotsOutputSignal = signal<UseQueryResult[]>(backingSlots.slice());
  }

  const applyUpdate = (
    nextRaw: readonly QueryObserverResult[],
    rebind = false,
    forceSlotsEmit = false,
  ) => {
    latestRaw = nextRaw;
    if (lastCombine) {
      if (rebind) {
        rebindCombineTrackedProps(nextRaw.length);
      }
      combineSnapshotSignal.set({
        raw: nextRaw,
        combine: lastCombine,
        rebind,
      });
    } else {
      const lenChanged = syncSlots(nextRaw, rebind);
      if (lenChanged || forceSlotsEmit) {
        slotsOutputSignal.set(backingSlots.slice());
      }
    }
  };

  let unsub: (() => void) | undefined;
  const subscribe = () => {
    unsub?.();
    unsub = observer.subscribe(
      notifyManager.batchCalls((nextRaw) => {
        applyUpdate(nextRaw);
      }),
    );
  };

  let isFirstEffectRun = true;
  effect(() => {
    const nextInput = resolvedInput();
    const isInitialUnchanged =
      isFirstEffectRun &&
      nextInput.client === activeClient &&
      nextInput.defaulted === initialInput.defaulted &&
      nextInput.combine === initialInput.combine;
    isFirstEffectRun = false;

    untracked(() => {
      if (isInitialUnchanged) {
        if (!nextInput.restoring) subscribe();
        return;
      }

      const hadCombine = Boolean(lastCombine);
      lastCombine = nextInput.combine;
      hasCombineSignal.set(Boolean(lastCombine));
      if (!hadCombine && lastCombine) {
        previousCombined = undefined;
      }
      if (nextInput.client !== activeClient) {
        unsub?.();
        observer.destroy();
        activeClient = nextInput.client;
        observer = new QueriesObserver(nextInput.client, nextInput.defaulted);
        if (!nextInput.restoring) subscribe();
      } else {
        observer.setQueries(nextInput.defaulted);
        if (nextInput.restoring) {
          unsub?.();
          unsub = undefined;
        } else if (!unsub) {
          subscribe();
        }
      }

      const [optRaw] = observer.getOptimisticResult(
        nextInput.defaulted,
        undefined,
      );
      applyUpdate(optRaw, true, hadCombine && !lastCombine);
    });
  });

  cleanup(() => {
    unsub?.();
    observer.destroy();
  });

  return () =>
    hasCombineSignal()
      ? combinedMemo()
      : (slotsOutputSignal() as unknown as TCombinedResult);
}
