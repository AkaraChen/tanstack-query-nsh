import type { Accessor } from "nsh";
import type { QueryClient, QueryFilters } from "@tanstack/query-core";
import { createCacheAccessor } from "./createCacheAccessor.js";

/** Returns a reactive accessor counting currently fetching queries matching `filters`. */
export function useIsFetching(
  filters?: Accessor<Omit<QueryFilters, "fetchStatus">>,
  queryClient?: Accessor<QueryClient>,
): Accessor<number> {
  return createCacheAccessor(
    queryClient,
    (client) => client.getQueryCache(),
    (client) => client.isFetching(filters?.()),
  );
}
