[← README](../../README.md) · **Cookbook** · [Architecture & Parity](../architecture-and-parity.md) · [API Reference](../api-reference.md) · [简体中文](../zh-CN/cookbook/README.md)

# Real-World `nsh` Cookbook

Seven focused, idiomatic Native Shell (`nsh`) recipes backed by [`test/docs-readme.test.tsx`](../../test/docs-readme.test.tsx).

## Recipes

| # | Recipe | Key APIs | Problem Solved |
| --- | --- | --- | --- |
| 01 | [Shared `queryOptions` & Zero-Fetch Deduplication](./01-shared-query-options.md) | `queryOptions`, `useQuery`, `useQueryClient`, `DataTag` | Eliminates duplicate sibling network requests and preserves cache type inference |
| 02 | [Flicker-Free Filter, Tab & Search Switching](./02-flicker-free-filtering.md) | `keepPreviousData`, `isPlaceholderData()`, `AbortSignal` | Keeps previous rows visible across key changes and cancels superseded requests |
| 03 | [Instant Optimistic UI & Automatic Error Rollback](./03-optimistic-mutations.md) | `useMutation`, `cancelQueries`, `setQueryData`, `invalidateQueries` | Applies immediate UI updates with destructuring-safe accessors and error rollback |
| 04 | [Dependent Queries Without `effect` Waterfalls](./04-dependent-queries.md) | `skipToken`, `useQuery` | Types dependent parameters safely and triggers downstream fetches automatically |
| 05 | [Paginated & Infinite Feeds](./05-infinite-feeds.md) | `infiniteQueryOptions`, `useInfiniteQuery`, `<List>` | Drives `nsh` virtualized lists with `onRefresh`, `onLoadMore`, and pagination footers |
| 06 | [Parallel Dashboard Aggregation & Global Sync Bar](./06-parallel-queries-and-sync-bar.md) | `useQueries` (`combine`), `useIsFetching`, `useMutationState` | Combines heterogeneous queries with structural sharing and tracks app-wide activity |
| 07 | [Declarative Error Recovery & Falsy Data (`0`)](./07-error-boundaries-and-falsy-data.md) | `<ErrorBoundary>`, `throwOnError`, `query.isSuccess()` | Recovers via `reset()` and prevents `0`, `""`, `false`, or `null` from flashing skeletons |

## `nsh` Ground Rules Recap

1. **Component bodies run once.** Branch reactively in JSX with `<If when={...} else={...}>`, `<Each of={...}>`, and `<List each={...}>`—never use imperative early `if (...) return` statements.
2. **Signals read with `()` and write with `.set()` / `.update()`.** Call `post()`, `post.isPending()`, and `id()` to read; call `id.set(2)` or `id.update((n) => n + 1)` to mutate local signals.
3. **Gate falsy server payloads with `query.isSuccess()`.** `<If when={query()}>` tests truthiness, so payloads like `0`, `""`, `false`, or `null` require `<If when={query.isSuccess()}>`.

---

[← README](../../README.md) · [Recipe 01: Shared `queryOptions` →](./01-shared-query-options.md)
