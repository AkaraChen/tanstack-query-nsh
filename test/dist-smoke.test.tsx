import { expect, open, test } from "nsh/test";
import * as distPkg from "../dist/index.js";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("dist/index.js exports the full public API surface and installs nsh runtime", () => {
  const ownFunctionExports = [
    "bindFocusSource",
    "bindOnlineSource",
    "installQueryRuntime",
    "createBaseQuery",
    "useBaseQuery",
    "useQuery",
    "createQuery",
    "queryOptions",
    "QueryClientContext",
    "QueryClientProvider",
    "useQueryClient",
    "useQueryClientAccessor",
    "useIsFetching",
    "createIsFetching",
    "useInfiniteQuery",
    "createInfiniteQuery",
    "infiniteQueryOptions",
    "useMutation",
    "mutationOptions",
    "createMutation",
    "useIsMutating",
    "createIsMutating",
    "useMutationState",
    "createMutationState",
    "useQueries",
    "createQueries",
    "IsRestoringProvider",
    "useIsRestoring",
  ] as const;

  for (const name of ownFunctionExports) {
    expect(typeof distPkg[name]).toBe("function");
  }

  expect(typeof distPkg.QueryClientContext.Provider).toBe("function");
  expect(distPkg.useBaseQuery).toBe(distPkg.createBaseQuery);
  expect(distPkg.createQuery).toBe(distPkg.useQuery);
  expect(distPkg.createInfiniteQuery).toBe(distPkg.useInfiniteQuery);
  expect(distPkg.createMutation).toBe(distPkg.useMutation);
  expect(distPkg.createQueries).toBe(distPkg.useQueries);
  expect(distPkg.createIsFetching).toBe(distPkg.useIsFetching);
  expect(distPkg.createIsMutating).toBe(distPkg.useIsMutating);
  expect(distPkg.createMutationState).toBe(distPkg.useMutationState);

  const coreFunctionExports = [
    "QueryClient",
    "QueryCache",
    "MutationCache",
    "QueryObserver",
    "InfiniteQueryObserver",
    "QueriesObserver",
    "MutationObserver",
    "keepPreviousData",
    "hashKey",
    "isCancelledError",
  ] as const;

  for (const name of coreFunctionExports) {
    expect(typeof distPkg[name]).toBe("function");
  }

  expect(typeof distPkg.skipToken).toBe("symbol");
  expect(typeof distPkg.environmentManager).toBe("object");
  expect(typeof distPkg.focusManager).toBe("object");
  expect(typeof distPkg.notifyManager).toBe("object");
  expect(typeof distPkg.onlineManager).toBe("object");
  expect(distPkg.environmentManager.isServer()).toBe(false);

  const disposeOnline = distPkg.bindOnlineSource(() => false);
  const disposeFocus = distPkg.bindFocusSource(() => false);
  expect(typeof disposeOnline).toBe("function");
  expect(typeof disposeFocus).toBe("function");
  disposeOnline();
  disposeFocus();
});

test("dist/index.js mounts a query against a real QueryClient and renders data in UI", async () => {
  const client = new distPkg.QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  client.mount();

  const directQuery = distPkg.useQuery(
    () =>
      distPkg.queryOptions({
        queryKey: ["dist-direct", 1] as const,
        queryFn: async () => ({ ok: true, value: "built-artifact" }),
      }),
    () => client,
  );

  try {
    expect(directQuery.data).toBe(directQuery);
    await sleep(25);
    expect(directQuery.isSuccess()).toBe(true);
    expect(directQuery()).toEqual({ ok: true, value: "built-artifact" });
  } finally {
    client.unmount();
    client.clear();
  }

  const app = await open("./fixtures/dist-smoke.tsx", {
    width: 640,
    height: 480,
    clock: { time: 1000 },
  });

  expect(app.shows("text:dist:loading")).toBe(true);
  await app.wait(100);
  await app.waitFor("text:dist:from-dist-1");
  expect(app.shows("text:distClientOk:true")).toBe(true);

  await app.press("text:Next dist item");
  expect(app.shows("text:dist:loading")).toBe(true);
  await app.wait(100);
  await app.waitFor("text:dist:from-dist-2");
});

test("dist/index.js export keys match src/index.ts (guards against stale dist)", async () => {
  const srcPkg = await import("../src/index.js");
  expect(Object.keys(distPkg).sort()).toEqual(Object.keys(srcPkg).sort());
});
