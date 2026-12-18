import {
  MutationObserver,
  noop,
  notifyManager,
  shouldThrowError,
} from "@tanstack/query-core";
import { cleanup, computed, effect, signal, untracked } from "nsh";
import type { Accessor, Signal } from "nsh";
import type {
  DefaultError,
  Override,
  QueryClient,
} from "@tanstack/query-core";
import { useQueryClientResolver } from "./QueryClientProvider.js";
import { createReactiveResult } from "./reactiveResult.js";
import type {
  UseMutateFunction,
  UseMutationOptions,
  UseMutationResult,
} from "./types.js";

/** Creates a reactive `@tanstack/query-core` mutation observer with lazy result signals. */
export function useMutation<
  TData = unknown,
  TError = DefaultError,
  TVariables = void,
  TOnMutateResult = unknown,
>(
  options: UseMutationOptions<TData, TError, TVariables, TOnMutateResult>,
  queryClient?: Accessor<QueryClient>,
): UseMutationResult<TData, TError, TVariables, TOnMutateResult> {
  const resolveClient = useQueryClientResolver(queryClient);

  const resolvedInput = computed(() => ({
    client: resolveClient(),
    options: options(),
  }));

  const initialInput = untracked(resolvedInput);
  let activeClient = initialInput.client;
  let observer = new MutationObserver<TData, TError, TVariables, TOnMutateResult>(
    activeClient,
    initialInput.options,
  );

  const mutate: UseMutateFunction<TData, TError, TVariables, TOnMutateResult> = (
    ...args
  ) => {
    observer.mutate(args[0] as TVariables, args[1]).catch(noop);
  };

  type RawMutationResult = Override<
    ReturnType<
      MutationObserver<TData, TError, TVariables, TOnMutateResult>["getCurrentResult"]
    >,
    {
      mutate: UseMutateFunction<TData, TError, TVariables, TOnMutateResult>;
    }
  > & {
    mutateAsync: ReturnType<
      MutationObserver<TData, TError, TVariables, TOnMutateResult>["getCurrentResult"]
    >["mutate"];
  };

  const formatResult = (
    res: ReturnType<
      MutationObserver<TData, TError, TVariables, TOnMutateResult>["getCurrentResult"]
    >,
  ): RawMutationResult => ({
    ...res,
    mutate,
    mutateAsync: res.mutate,
  });

  let currentResult = formatResult(observer.getCurrentResult());
  const controller = createReactiveResult<
    RawMutationResult,
    UseMutationResult<TData, TError, TVariables, TOnMutateResult>
  >(() => currentResult);

  let pendingError: { value: TError } | undefined;
  let throwTick: Signal<number> | undefined;
  let unsub: (() => void) | undefined;

  const subscribe = () => {
    unsub?.();
    unsub = observer.subscribe(
      notifyManager.batchCalls((next) => {
        currentResult = formatResult(next);
        controller.update(currentResult);
        if (
          next.isError &&
          shouldThrowError(observer.options.throwOnError, [next.error])
        ) {
          pendingError = { value: next.error };
          throwTick?.set(1);
        }
      }),
    );
  };

  let isFirstEffectRun = true;
  effect(() => {
    if (pendingError) {
      const err = pendingError.value;
      pendingError = undefined;
      throw err;
    }
    const { client: nextClient, options: resolved } = resolvedInput();
    if (resolved.throwOnError) {
      (throwTick ??= signal(0, { equals: false }))();
    }

    const isInitialUnchanged =
      isFirstEffectRun &&
      nextClient === activeClient &&
      resolved === initialInput.options;
    isFirstEffectRun = false;

    untracked(() => {
      if (nextClient !== activeClient) {
        unsub?.();
        activeClient = nextClient;
        observer = new MutationObserver(nextClient, resolved);
        subscribe();
      } else {
        if (!unsub) subscribe();
        if (!isInitialUnchanged) {
          observer.setOptions(resolved);
        }
      }
      currentResult = formatResult(observer.getCurrentResult());
      controller.update(currentResult);
    });
  });

  cleanup(() => {
    unsub?.();
  });

  return controller.result;
}
