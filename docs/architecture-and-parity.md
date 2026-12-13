[← README](../README.md) · [Cookbook](./cookbook/README.md) · **Architecture & Parity** · [API Reference](./api-reference.md) · [简体中文](./zh-CN/architecture-and-parity.md)

# Architecture & `@tanstack/solid-query` v5 Parity

<p align="center">
  <img src="./assets/fine-grained-accessors.svg" alt="Zero-Proxy reactive pipeline from nsh runtime to createReactiveResult and nsh JSX primitives" width="100%" />
</p>

## Why Callable Accessors Instead of `Proxy`

In `@tanstack/solid-query`, `useQuery` returns a `solid-js/store` `Proxy` so reading `query.data` inside tracked JSX subscribes to `"data"` automatically. In `nsh`, there is no `solid-js/store`—plain object property access (`obj.prop`) is always static, while callable `Accessor`s (`() => T`) are the native reactive primitive (`signal()`, `computed()`, `resource()`).

Instead of wrapping results in a `Proxy`, `tanstack-query-nsh` builds a **callable `Accessor` facade** (`createReactiveResult`) with four structural guarantees:

1. **Lazy per-field signal allocation**: Calling `post()` reads the `"data"` signal (`post.data === post` shares exact function identity). Fields you never invoke—such as `post.dataUpdatedAt()` or `post.failureCount()`—**never** allocate an `nsh` `signal` and are never registered with `observer.trackProp(...)`.
2. **Surgical batched updates**: When the observer notifies, `createReactiveResult` executes inside `nsh`'s `batch()` and checks `Object.is` per materialized signal. A background `refetch()` that flips `isFetching()` to `true` does **not** re-run effects or JSX bindings that only read `post()`.
3. **Zero destructuring traps**: Every property on `useQuery`, `useInfiniteQuery`, and `useMutation` is a bound `Accessor` or imperative method, so `const { data, isPending } = query` and `const { mutate, isPending } = mutation` remain 100% reactive.
4. **Automatic Web & LLRT runtime bridge**: Importing `tanstack-query-nsh` runs `installQueryRuntime()`, which wires `notifyManager.setBatchNotifyFunction(batch)`, `focusManager` via `lifecycle() === "active"`, `onlineManager` via `network().online`, and `environmentManager.setIsServer(() => false)` so `staleTime`, `gcTime`, and background refetching stay active even in windowless LLRT (`typeof window === "undefined"`).

## Upstream `@tanstack/solid-query` v5 vs `tanstack-query-nsh` Parity

`tanstack-query-nsh` aligns with `@tanstack/solid-query` v5's reactive thunk inputs (`() => options`, optional `() => queryClient`), hook names (`use*` and `create*` aliases), option factories (`queryOptions`, `infiniteQueryOptions`, `mutationOptions`), cache hooks (`useIsFetching`, `useIsMutating`, `useMutationState`), `QueryClientProvider` / `IsRestoringProvider`, and `@tanstack/query-core` re-exports—with explicit adaptations for `nsh` 0.8.0:

| Surface | Upstream `@tanstack/solid-query` v5 | `tanstack-query-nsh` (`nsh` 0.8.0) | Status & Reason |
| --- | --- | --- | --- |
| Conditional rendering | `<Show>` (from `solid-js`) | `<If when={...} else={...}>{(val) => ...}</If>` | **Present** (`nsh` compiler global in `globals.d.ts`, narrows `val` to `() => NonNullable<T>`); `<Show>` is **absent** |
| List rendering | `<For>` / `<Index>` (from `solid-js`) | `<Each of={...}>` (global) or `<List each={...}>` (from `"nsh"`) | **Present** (`Each` compiler global; `<List>` native virtualized list exported by `"nsh"`) |
| Error boundaries | `<ErrorBoundary>` + `throwOnError` | `<ErrorBoundary fallback={(err, reset) => ...}>` + `throwOnError` | **Present** (exported by `"nsh"`, catches synchronous errors inside component bodies, bindings, effects, and listeners) |
| Query result access | `createStore` `Proxy` getters (`q.data`, `q.isPending`) | Callable `Accessor` `q()` / `q.data()`, `q.isPending()`, `q.error()`, ... | **Intentional divergence**: `nsh` has no `solid-js/store` (`obj.prop` is static); matches `nsh`'s `resource()`, preserves reactive destructuring, and allocates signals lazily via `observer.trackProp` |
| `useQueries` return | Reactive `Array` `Proxy` (`queries[0].data`) or combined object | `Accessor<TCombinedResult>` (`queries()[0]()`, `queries()[0].isPending()`, `combined().sum`) | **Intentional divergence**: no whole-array `Proxy`; each slot retains stable function identity and per-slot signal isolation |
| `<Suspense>` & `suspense` option | Solid `<Suspense>` + deprecated `suspense?: boolean` | Not supported; use `<If when={q()} else={<Skeleton />}>` | **Absent in `nsh` 0.8.0**: zero declarations of `Suspense` in `.nsh/types`; use `<If>` for loading states and `<ErrorBoundary>` for errors |
| `<Switch>` / `<Match>` | `<Switch><Match when={...}>` (from `solid-js`) | Not supported; nest `<If>` / conditional JSX expressions | **Absent in `nsh` 0.8.0**: zero declarations of `Switch` / `Match` in `.nsh/types` |
| `reconcile` option | Solid store `reconcile` string/fn option | Native `@tanstack/query-core` `structuralSharing` | **Absent in `nsh` 0.8.0**: no `solid-js/store`; `query-core`'s structural sharing preserves references while per-signal `Object.is` skips unchanged field updates |
| `deferStream` option | Solid SSR streaming flush control | Not applicable (omitted) | **Absent in `nsh`**: `nsh` targets client Web and LLRT native runtimes |
| Native LLRT runtime | Standard browser `typeof window` check | `installQueryRuntime()` sets `setIsServer(() => false)`, `batch`, `lifecycle()`, `network()` | **Adapted for `nsh`**: keeps `staleTime`, `gcTime`, focus, and online transitions active when `typeof window === "undefined"` |

---

[← Recipe 07: Error Boundaries & Falsy Data](./cookbook/07-error-boundaries-and-falsy-data.md) · [Next: API Reference →](./api-reference.md)
