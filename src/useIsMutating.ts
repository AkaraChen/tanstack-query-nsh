import type { Accessor } from "nsh";
import type { MutationFilters, QueryClient } from "@tanstack/query-core";
import { createCacheAccessor } from "./createCacheAccessor.js";

/** Returns a reactive accessor counting currently pending mutations matching `filters`. */
export function useIsMutating(
  filters?: Accessor<Omit<MutationFilters, "status">>,
  queryClient?: Accessor<QueryClient>,
): Accessor<number> {
  return createCacheAccessor(
    queryClient,
    (client) => client.getMutationCache(),
    (client) => client.isMutating(filters?.()),
  );
}
