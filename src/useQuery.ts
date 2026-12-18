import { QueryObserver } from "@tanstack/query-core";
import type { Accessor } from "nsh";
import type {
  DefaultError,
  InferDataFromTag,
  InferErrorFromTag,
  InitialDataFunction,
  QueryClient,
  QueryFunction,
  QueryKey,
  SkipToken,
  ThrowOnError,
} from "@tanstack/query-core";
import { createBaseQuery } from "./createBaseQuery.js";
import type {
  DefinedInitialDataOptions,
  UndefinedInitialDataOptions,
} from "./queryOptions.js";
import type {
  DefinedUseQueryResult,
  QueryOptions,
  UseQueryOptions,
  UseQueryResult,
} from "./types.js";

type InferBranchData<T> = T extends unknown
  ? "select" extends keyof T
    ? T extends { select?: ((data: any) => infer TData) | undefined }
      ? TData
      : never
    : "queryFn" extends keyof T
      ? T extends { queryFn: SkipToken }
        ? T extends { queryKey: infer TQueryKey extends QueryKey }
          ? InferDataFromTag<never, TQueryKey>
          : never
        : T extends {
              queryFn?:
                | QueryFunction<infer TQueryFnData, any, any>
                | SkipToken
                | undefined;
            }
          ? TQueryFnData
          : unknown
      : "initialData" extends keyof T
        ? T extends {
            initialData?:
              | InitialDataFunction<infer TInitialData>
              | (infer TInitialData)
              | undefined;
          }
          ? TInitialData
          : unknown
        : T extends { queryKey: infer TQueryKey extends QueryKey }
          ? InferDataFromTag<unknown, TQueryKey>
          : unknown
  : never;

type InferUnionQueryData<T> = [InferBranchData<T>] extends [never]
  ? unknown
  : InferBranchData<T>;

type InferBranchError<T> = T extends unknown
  ? "throwOnError" extends keyof T
    ? T extends {
        throwOnError?: ThrowOnError<any, infer TError, any, any> | undefined;
      }
      ? unknown extends TError
        ? DefaultError
        : TError
      : DefaultError
    : T extends { queryKey: infer TQueryKey extends QueryKey }
      ? InferErrorFromTag<DefaultError, TQueryKey>
      : DefaultError
  : never;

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

/** Subscribes to a distributive union of query option branches and returns a lazily tracked `UseQueryResult`. */
export function useQuery<
  TOptions extends QueryOptions<any, any, any, any>,
>(
  options: Accessor<TOptions>,
  queryClient?: Accessor<QueryClient>,
): UseQueryResult<InferUnionQueryData<TOptions>, InferBranchError<TOptions>>;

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
