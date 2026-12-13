import { QueryObserver } from "@tanstack/query-core";
import type { Accessor } from "nsh";
import type { DefaultError, QueryClient, QueryKey } from "@tanstack/query-core";
import { createBaseQuery } from "./createBaseQuery.js";
import type {
  DefinedInitialDataOptions,
  UndefinedInitialDataOptions,
} from "./queryOptions.js";
import type {
  DefinedUseQueryResult,
  UseQueryOptions,
  UseQueryResult,
} from "./types.js";

/** Subscribes to a query and returns a lazily tracked `UseQueryResult`. */
export function useQuery<
  TQueryFnData = unknown,
  TError = DefaultError,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
>(
  options: DefinedInitialDataOptions<TQueryFnData, TError, TData, TQueryKey>,
  queryClient?: Accessor<QueryClient>,
): DefinedUseQueryResult<TData, TError>;

/** Subscribes to a query and returns a lazily tracked `UseQueryResult`. */
export function useQuery<
  TQueryFnData = unknown,
  TError = DefaultError,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
>(
  options: UndefinedInitialDataOptions<TQueryFnData, TError, TData, TQueryKey>,
  queryClient?: Accessor<QueryClient>,
): UseQueryResult<TData, TError>;

/** Subscribes to a query and returns a lazily tracked `UseQueryResult`. */
export function useQuery<
  TQueryFnData = unknown,
  TError = DefaultError,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
>(
  options: UseQueryOptions<TQueryFnData, TError, TData, TQueryKey>,
  queryClient?: Accessor<QueryClient>,
): UseQueryResult<TData, TError>;

/** Subscribes to a query and returns a lazily tracked `UseQueryResult`. */
export function useQuery<
  TQueryFnData = unknown,
  TError = DefaultError,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
>(
  options: UseQueryOptions<TQueryFnData, TError, TData, TQueryKey>,
  queryClient?: Accessor<QueryClient>,
): UseQueryResult<TData, TError> {
  return createBaseQuery(options, QueryObserver, queryClient);
}
