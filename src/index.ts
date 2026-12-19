import "./runtime.js";

import { useInfiniteQuery } from "./useInfiniteQuery.js";
import { useMutation } from "./useMutation.js";
import { useQueries } from "./useQueries.js";
import { useQuery } from "./useQuery.js";

export * from "@tanstack/query-core";

export type {
  DefinedUseBaseQueryResult,
  DefinedUseInfiniteQueryResult,
  DefinedUseQueryResult,
  InfiniteQueryOptions,
  MutationOptions,
  QueryOptions,
  ReactiveResultFields,
  UseBaseMutationResult,
  UseBaseQueryOptions,
  UseBaseQueryResult,
  UseInfiniteQueryOptions,
  UseInfiniteQueryResult,
  UseMutateAsyncFunction,
  UseMutateFunction,
  UseMutationOptions,
  UseMutationResult,
  UseQueryOptions,
  UseQueryResult,
  UseBaseQueryOptions as CreateBaseQueryOptions,
  UseBaseQueryResult as CreateBaseQueryResult,
  UseInfiniteQueryOptions as CreateInfiniteQueryOptions,
  UseInfiniteQueryResult as CreateInfiniteQueryResult,
  UseMutateAsyncFunction as CreateMutateAsyncFunction,
  UseMutateFunction as CreateMutateFunction,
  UseMutationOptions as CreateMutationOptions,
  UseMutationResult as CreateMutationResult,
  UseBaseMutationResult as CreateBaseMutationResult,
  UseQueryOptions as CreateQueryOptions,
  UseQueryResult as CreateQueryResult,
  DefinedUseBaseQueryResult as DefinedCreateBaseQueryResult,
  DefinedUseInfiniteQueryResult as DefinedCreateInfiniteQueryResult,
  DefinedUseQueryResult as DefinedCreateQueryResult,
} from "./types.js";

export {
  bindFocusSource,
  bindOnlineSource,
  installQueryRuntime,
} from "./runtime.js";

export { createBaseQuery, createBaseQuery as useBaseQuery } from "./createBaseQuery.js";
export { useQuery } from "./useQuery.js";
export const createQuery = useQuery;
export { queryOptions } from "./queryOptions.js";
export type {
  DefinedInitialDataOptions,
  UndefinedInitialDataOptions,
} from "./queryOptions.js";

export {
  QueryClientContext,
  QueryClientProvider,
  useQueryClient,
  useQueryClientAccessor,
} from "./QueryClientProvider.js";
export type { QueryClientProviderProps } from "./QueryClientProvider.js";

export { useIsFetching } from "./useIsFetching.js";
export { useIsFetching as createIsFetching } from "./useIsFetching.js";
export { useInfiniteQuery };
export const createInfiniteQuery = useInfiniteQuery;
export { infiniteQueryOptions } from "./infiniteQueryOptions.js";
export type {
  DefinedInitialDataInfiniteOptions,
  UndefinedInitialDataInfiniteOptions,
} from "./infiniteQueryOptions.js";

export { useMutation } from "./useMutation.js";
export { mutationOptions } from "./mutationOptions.js";
export const createMutation = useMutation;
export { useIsMutating } from "./useIsMutating.js";
export { useIsMutating as createIsMutating } from "./useIsMutating.js";
export { useMutationState } from "./useMutationState.js";
export type { MutationStateOptions } from "./useMutationState.js";
export { useMutationState as createMutationState } from "./useMutationState.js";
export { useQueries } from "./useQueries.js";
export type { QueriesOptions, QueriesResults } from "./useQueries.js";
export const createQueries = useQueries;
export { IsRestoringProvider, useIsRestoring } from "./isRestoring.js";
