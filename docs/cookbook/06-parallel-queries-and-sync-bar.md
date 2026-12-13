[← README](../../README.md) · [Cookbook](./README.md) · **Recipe 06** · [简体中文](../zh-CN/cookbook/06-parallel-queries-and-sync-bar.md)

# Recipe 06 — Parallel Dashboard Aggregation & Global Sync Bar

Run heterogeneous parallel queries with `useQueries` + `combine` (backed by `replaceEqualDeep` structural sharing so unchanged combined outputs do not trigger downstream updates), and render an app-wide sync bar using `useIsFetching()` and `useMutationState()`.

```tsx
import { Text, View } from "nsh";
import {
  queryOptions,
  useIsFetching,
  useMutationState,
  useQueries,
} from "tanstack-query-nsh";

interface User {
  id: string;
  name: string;
}

const userOptions = (userId: string) =>
  queryOptions({
    queryKey: ["user", userId] as const,
    queryFn: async ({ signal }): Promise<User> => {
      const res = await fetch(`https://example.com/users/${userId}`, { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as User;
    },
  });

function DashboardHeader(props: { userId: () => string }) {
  const summary = useQueries(() => ({
    queries: [
      userOptions(props.userId()),
      queryOptions({
        queryKey: ["unread-count", props.userId()] as const,
        queryFn: async ({ signal }): Promise<number> => {
          const res = await fetch(`https://example.com/users/${props.userId()}/unread`, { signal });
          const body = (await res.json()) as { count: number };
          return body.count;
        },
      }),
    ] as const,
    combine: ([user, unread]) => ({
      name: user()?.name ?? "...",
      unread: unread() ?? 0,
      isPending: user.isPending() || unread.isPending(),
    }),
  }));

  return (
    <If when={!summary().isPending} else={<Text>Loading dashboard...</Text>}>
      <Text>
        Dashboard: {summary().name} ({summary().unread} unread)
      </Text>
    </If>
  );
}

function GlobalSyncBar() {
  const fetchingCount = useIsFetching();
  const pendingRenames = useMutationState(() => ({
    filters: { mutationKey: ["rename-post"], status: "pending" },
    select: (mutation) => String(mutation.state.variables ?? ""),
  }));

  return (
    <View>
      <If when={fetchingCount() > 0}>
        <Text>Syncing ({fetchingCount()})...</Text>
      </If>
      <If when={pendingRenames().length > 0}>
        <Text>Saving: {pendingRenames().join(", ")}</Text>
      </If>
    </View>
  );
}
```

## Key Takeaways

- **Tuple type inference**: Using `as const` on `queries` preserves distinct result types in `combine: ([user, unread]) => ...`.
- **Structural sharing on `combine`**: `useQueries` applies `replaceEqualDeep` so unchanged summaries do not churn JSX bindings.
- **Global cache observability**: `useIsFetching()` and `useMutationState()` reactively subscribe to `QueryCache` and `MutationCache` without prop drilling.

---

[← Recipe 05: Infinite Feeds](./05-infinite-feeds.md) · [Next: Recipe 07 — Error Boundaries & Falsy Data →](./07-error-boundaries-and-falsy-data.md)
