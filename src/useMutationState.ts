import { replaceEqualDeep } from "@tanstack/query-core";
import type { Accessor } from "nsh";
import type {
  Mutation,
  MutationFilters,
  MutationState,
  QueryClient,
} from "@tanstack/query-core";
import { createCacheAccessor } from "./createCacheAccessor.js";

type MutationTypeFromResult<TResult> = [TResult] extends [
  MutationState<
    infer TData,
    infer TError,
    infer TVariables,
    infer TOnMutateResult
  >,
]
  ? Mutation<TData, TError, TVariables, TOnMutateResult>
  : Mutation;

export type MutationStateOptions<
  TResult = MutationState,
  TMutation extends Mutation<any, any, any, any> = MutationTypeFromResult<TResult>,
> = {
  filters?: MutationFilters;
  select?: (mutation: TMutation) => TResult;
};

/** Subscribes to projected entries from the `MutationCache` matching `options().filters`. */
export function useMutationState<
  TResult = MutationState,
  TMutation extends Mutation<any, any, any, any> = MutationTypeFromResult<TResult>,
>(
  options: Accessor<MutationStateOptions<TResult, TMutation>> = () => ({}),
  queryClient?: Accessor<QueryClient>,
): Accessor<Array<TResult>> {
  return createCacheAccessor<Array<TResult>>(
    queryClient,
    (client) => client.getMutationCache(),
    (client, previous) => {
      const current = options();
      const next = client
        .getMutationCache()
        .findAll(current.filters)
        .map(
          (mutation): TResult =>
            (current.select
              ? current.select(mutation as TMutation)
              : mutation.state) as TResult,
        );
      return previous !== undefined ? replaceEqualDeep(previous, next) : next;
    },
  );
}
