[← README](../README.md) / Architecture & Parity · **English** · [简体中文](./zh-CN/architecture-and-parity.md)

# Architecture & Upstream Parity

## Why Callable Accessors Instead of `Proxy` (Fine-Grained Performance)

In `@tanstack/solid-query`, `useQuery` returns a `solid-js/store` `Proxy` so reading `query.data` inside tracked JSX subscribes to `"data"` automatically. In `nsh`, there is no `solid-js/store`—plain object property access (`obj.prop`) is always static, while callable `Accessor`s (`() => T`) are the native reactive primitive (`signal()`, `computed()`, `resource()`).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/architecture-zero-proxy-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./assets/architecture-zero-proxy-light.svg" />
    <img alt="Zero-Proxy Lazy Signal Architecture" src="./assets/architecture-zero-proxy-light.svg" width="840" />
  </picture>
</p>

Instead of wrapping results in a magic `Proxy`, `tanstack-query-nsh` builds a **callable `Accessor` facade** (`createReactiveResult`) that gives you:

1. **Lazy per-field signal allocation**: Calling `post()` reads the `"data"` signal (aliased identically as `post.data === post`). Fields you never call—like `post.dataUpdatedAt()` or `post.failureCount()`—**never** allocate an `nsh` `signal` and are never added to `observer.trackProp(...)`.
2. **Surgical updates**: When the observer notifies, `createReactiveResult` runs inside `nsh`'s `batch()` and checks `Object.is` per materialized field—so a background `refetch()` that flips `isFetching()` to `true` does **not** re-run effects or JSX bindings that only read `post()`.
3. **Zero destructuring traps**: Every field on `useQuery` / `useInfiniteQuery` / `useMutation` is a bound `Accessor` or imperative method, so `const { data, isPending } = query` and `const { mutate, isPending } = mutation` remain 100% reactive.

---

## Automatic `nsh` Runtime Bridge (`installQueryRuntime`)

On module import, `installQueryRuntime()` idempotently bridges `nsh`'s reactive runtime into `@tanstack/query-core` managers—keeping `staleTime`, `gcTime`, focus refetching, and reconnect recovery working across both Web and windowless QuickJS/LLRT native runtimes (`typeof window === "undefined"`):

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/runtime-bridge-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./assets/runtime-bridge-light.svg" />
    <img alt="Automatic nsh Runtime Bridge" src="./assets/runtime-bridge-light.svg" width="840" />
  </picture>
</p>

---

## Upstream `@tanstack/solid-query` v5 vs `tanstack-query-nsh` Parity

`tanstack-query-nsh` aligns with `@tanstack/solid-query` v5's reactive thunk inputs (`() => options`, optional `() => queryClient`), hook names (`use*` and `create*` aliases), option factories (`queryOptions`, `infiniteQueryOptions`, `mutationOptions`), cache hooks (`useIsFetching`, `useIsMutating`, `useMutationState`), `QueryClientProvider` / `IsRestoringProvider`, and `@tanstack/query-core` re-exports—with the following explicit adaptations for `nsh` 0.9 (compatible with `>=0.8.0`):

| Surface | Upstream `@tanstack/solid-query` v5 | `tanstack-query-nsh` (`nsh` 0.9) | Status & Reason |
| --- | --- | --- | --- |
| Conditional rendering | `<Show>` (from `solid-js`) | `<If when={...} else={...}>{(val) => ...}</If>` | **Present** (`nsh` compiler global in `globals.d.ts`, narrows `val` to `() => NonNullable<T>`); `<Show>` is **absent** |
| List rendering | `<For>` / `<Index>` (from `solid-js`) | `<Each of={...}>` (global) or `<List each={...}>` (from `"nsh"`) | **Present** (`Each` compiler global; `<List>` native virtualized list exported by `"nsh"`) |
| Error boundaries | `<ErrorBoundary>` + `throwOnError` | `<ErrorBoundary fallback={(err, reset) => ...}>` + `throwOnError` | **Present** (exported by `"nsh"`, catches synchronous errors inside component bodies, bindings, effects, and listeners) |
| Query result access | `createStore` `Proxy` getters (`q.data`, `q.isPending`) | Callable `Accessor` `q()` / `q.data()`, `q.isPending()`, `q.error()`, ... | **Intentional divergence**: `nsh` has no `solid-js/store` (`obj.prop` is static); matches `nsh`'s `resource()`, preserves reactive destructuring, and allocates signals lazily via `observer.trackProp` |
| `useQueries` return | Reactive `Array` `Proxy` (`queries[0].data`) or combined object | `Accessor<TCombinedResult>` (`queries()[0]()`, `queries()[0].isPending()`, `combined().sum`) | **Intentional divergence**: no whole-array `Proxy`; each slot retains stable function identity and per-slot signal isolation |
| `<Suspense>` & `suspense` option | Solid `<Suspense>` + deprecated `suspense?: boolean` | Not supported; use `<If when={q()} else={<Skeleton />}>` | **Absent in `nsh` 0.9**: zero declarations of `Suspense` in `.nsh/types`; use `<If>` for loading states and `<ErrorBoundary>` for errors |
| `<Switch>` / `<Match>` | `<Switch><Match when={...}>` (from `solid-js`) | Not supported; nest `<If>` / conditional JSX expressions | **Absent in `nsh` 0.9**: zero declarations of `Switch` / `Match` in `.nsh/types` |
| `reconcile` option | Solid store `reconcile` string/fn option | Native `@tanstack/query-core` `structuralSharing` | **Absent in `nsh` 0.9**: no `solid-js/store`; `query-core`'s structural sharing preserves references while per-signal `Object.is` skips unchanged field updates |
| `deferStream` option | Solid SSR streaming flush control | Not applicable (omitted) | **Absent in `nsh`**: `nsh` targets client Web and QuickJS/LLRT native runtimes |
| Native QuickJS/LLRT runtime | Standard browser `typeof window` check | `installQueryRuntime()` sets `setIsServer(() => false)`, `batch`, `lifecycle()`, `network()` | **Adapted for `nsh`**: keeps `staleTime`, `gcTime`, focus, and online transitions active when `typeof window === "undefined"` |

---

[← Previous: Recipe 7 — Error Recovery & Falsy Data](./cookbook/07-error-boundary-and-falsy-data.md) · [Next: API Reference →](./api-reference.md)
