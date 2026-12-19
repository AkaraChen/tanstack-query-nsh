import { cleanup, context, effect, untracked } from "nsh";
import type { Accessor, JSX } from "nsh";
import type { QueryClient } from "@tanstack/query-core";

/** Context holding the nearest `QueryClient` accessor. */
export const QueryClientContext = context<(() => QueryClient) | undefined>(
  undefined,
);

const queryClientContextError =
  "No QueryClient set, use QueryClientProvider to set one";

/** Returns the nearest `QueryClient` from `QueryClientProvider` or the explicit override. */
export const useQueryClient = (queryClient?: QueryClient): QueryClient => {
  if (queryClient) {
    return queryClient;
  }
  const client = QueryClientContext();
  if (!client) {
    throw new Error(queryClientContextError);
  }
  return client();
};

/**
 * Returns a reactive `Accessor<QueryClient>` reading the nearest `QueryClientProvider`
 * or an explicit `QueryClient` / `Accessor<QueryClient>` override.
 */
export const useQueryClientAccessor = (
  queryClient?: QueryClient | Accessor<QueryClient | undefined>,
): Accessor<QueryClient> => {
  const contextClient = QueryClientContext();

  if (!queryClient && !contextClient) {
    throw new Error(queryClientContextError);
  }

  return () => {
    const resolvedClient =
      typeof queryClient === "function" ? queryClient() : queryClient;
    if (resolvedClient) {
      return resolvedClient;
    }
    if (!contextClient) {
      throw new Error(queryClientContextError);
    }
    return contextClient();
  };
};

export const useQueryClientResolver = useQueryClientAccessor;

export type QueryClientProviderProps = {
  client: QueryClient | Accessor<QueryClient>;
  children?: JSX.Element;
};

/** Provides a `QueryClient` to descendant components and manages its `mount()`/`unmount()` lifecycle. */
export const QueryClientProvider = (
  props: QueryClientProviderProps,
): JSX.Element => {
  const resolveClient: Accessor<QueryClient> = () => {
    const raw = props.client;
    return typeof raw === "function" ? raw() : raw;
  };

  let mountedClient: QueryClient | undefined;
  effect(() => {
    const nextClient = resolveClient();
    untracked(() => {
      if (mountedClient !== nextClient) {
        const prevClient = mountedClient;
        // Mount next before unmounting previous so manager listener refcounts do not dip to 0.
        nextClient.mount();
        mountedClient = nextClient;
        prevClient?.unmount();
      }
    });
  });

  cleanup(() => {
    mountedClient?.unmount();
    mountedClient = undefined;
  });

  return untracked(() =>
    QueryClientContext.Provider({
      value: resolveClient,
      get children() {
        return props.children;
      },
    }),
  );
};
