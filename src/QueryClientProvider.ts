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

export const useQueryClientResolver = (
  queryClient?: Accessor<QueryClient | undefined>,
): Accessor<QueryClient> => {
  const contextClient = QueryClientContext();

  return () => {
    const resolvedClient = queryClient?.();
    if (resolvedClient) {
      return resolvedClient;
    }
    if (!contextClient) {
      throw new Error(queryClientContextError);
    }
    return contextClient();
  };
};

export type QueryClientProviderProps = {
  client: QueryClient;
  children?: JSX.Element;
};

/** Provides a `QueryClient` to descendant components and manages its `mount()`/`unmount()` lifecycle. */
export const QueryClientProvider = (
  props: QueryClientProviderProps,
): JSX.Element => {
  let mountedClient: QueryClient | undefined;
  effect(() => {
    const client = props.client;
    untracked(() => {
      if (mountedClient && mountedClient !== client) {
        mountedClient.unmount();
      }
      if (mountedClient !== client) {
        client.mount();
        mountedClient = client;
      }
    });
  });

  cleanup(() => {
    mountedClient?.unmount();
    mountedClient = undefined;
  });

  return untracked(() =>
    QueryClientContext.Provider({
      value: () => props.client,
      get children() {
        return props.children;
      },
    }),
  );
};
