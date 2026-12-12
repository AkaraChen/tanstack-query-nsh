import type {
  DefaultError,
  InfiniteQueryObserverBaseResult,
  InfiniteQueryObserverOptions,
  MutateFunction,
  MutationObserverBaseResult,
  MutationObserverOptions,
  OmitKeyof,
  Override,
  QueryKey,
  QueryObserverBaseResult,
  QueryObserverOptions,
} from "@tanstack/query-core";
import type { Accessor } from "nsh";

/**
 * Maps every non-function observer result property to an `nsh` `Accessor<T>` while
 * keeping imperative methods (`refetch`, `fetchNextPage`, `mutate`, ...) callable directly.
 */
export type ReactiveResultFields<TRaw> = {
  readonly [K in keyof TRaw]: TRaw[K] extends (...args: any[]) => any
    ? TRaw[K]
    : Accessor<TRaw[K]>;
};

export interface UseBaseQueryOptions<
  TQueryFnData = unknown,
  TError = DefaultError,
  TData = TQueryFnData,
  TQueryData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
> extends QueryObserverOptions<
    TQueryFnData,
    TError,
    TData,
    TQueryData,
    TQueryKey
  > {}

export interface QueryOptions<
  TQueryFnData = unknown,
  TError = DefaultError,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
> extends UseBaseQueryOptions<
    TQueryFnData,
    TError,
    TData,
    TQueryFnData,
    TQueryKey
  > {}

export type UseQueryOptions<
  TQueryFnData = unknown,
  TError = DefaultError,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
> = Accessor<QueryOptions<TQueryFnData, TError, TData, TQueryKey>>;

export type UseBaseQueryResult<
  TData = unknown,
  TError = DefaultError,
> = Accessor<TData | undefined> &
  ReactiveResultFields<QueryObserverBaseResult<TData, TError>>;

export type UseQueryResult<
  TData = unknown,
  TError = DefaultError,
> = UseBaseQueryResult<TData, TError>;

export type DefinedUseBaseQueryResult<
  TData = unknown,
  TError = DefaultError,
> = Accessor<TData> &
  ReactiveResultFields<
    Override<QueryObserverBaseResult<TData, TError>, { data: TData }>
  >;

export type DefinedUseQueryResult<
  TData = unknown,
  TError = DefaultError,
> = DefinedUseBaseQueryResult<TData, TError>;

export interface InfiniteQueryOptions<
  TQueryFnData = unknown,
  TError = DefaultError,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
  TPageParam = unknown,
> extends OmitKeyof<
    InfiniteQueryObserverOptions<
      TQueryFnData,
      TError,
      TData,
      TQueryKey,
      TPageParam
    >,
    "queryKey"
  > {
  queryKey: TQueryKey;
}

export type UseInfiniteQueryOptions<
  TQueryFnData = unknown,
  TError = DefaultError,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
  TPageParam = unknown,
> = Accessor<
  InfiniteQueryOptions<TQueryFnData, TError, TData, TQueryKey, TPageParam>
>;

export type UseInfiniteQueryResult<
  TData = unknown,
  TError = DefaultError,
> = Accessor<TData | undefined> &
  ReactiveResultFields<InfiniteQueryObserverBaseResult<TData, TError>>;

export type DefinedUseInfiniteQueryResult<
  TData = unknown,
  TError = DefaultError,
> = Accessor<TData> &
  ReactiveResultFields<
    Override<InfiniteQueryObserverBaseResult<TData, TError>, { data: TData }>
  >;

export interface MutationOptions<
  TData = unknown,
  TError = DefaultError,
  TVariables = void,
  TOnMutateResult = unknown,
> extends OmitKeyof<
    MutationObserverOptions<TData, TError, TVariables, TOnMutateResult>,
    "_defaulted"
  > {}

export type UseMutationOptions<
  TData = unknown,
  TError = DefaultError,
  TVariables = void,
  TOnMutateResult = unknown,
> = Accessor<MutationOptions<TData, TError, TVariables, TOnMutateResult>>;

export type UseMutateFunction<
  TData = unknown,
  TError = DefaultError,
  TVariables = void,
  TOnMutateResult = unknown,
> = (
  ...args: Parameters<
    MutateFunction<TData, TError, TVariables, TOnMutateResult>
  >
) => void;

export type UseMutateAsyncFunction<
  TData = unknown,
  TError = DefaultError,
  TVariables = void,
  TOnMutateResult = unknown,
> = MutateFunction<TData, TError, TVariables, TOnMutateResult>;

export type UseBaseMutationResult<
  TData = unknown,
  TError = DefaultError,
  TVariables = unknown,
  TOnMutateResult = unknown,
> = Accessor<TData | undefined> &
  ReactiveResultFields<
    Override<
      MutationObserverBaseResult<TData, TError, TVariables, TOnMutateResult>,
      { mutate: UseMutateFunction<TData, TError, TVariables, TOnMutateResult> }
    > & {
      mutateAsync: UseMutateAsyncFunction<
        TData,
        TError,
        TVariables,
        TOnMutateResult
      >;
    }
  >;

export type UseMutationResult<
  TData = unknown,
  TError = DefaultError,
  TVariables = unknown,
  TOnMutateResult = unknown,
> = UseBaseMutationResult<TData, TError, TVariables, TOnMutateResult>;
