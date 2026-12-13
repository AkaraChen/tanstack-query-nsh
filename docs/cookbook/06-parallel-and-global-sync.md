[← README](../../README.md) / [Cookbook](../../README.md#documentation--cookbook) · **English** · [简体中文](../zh-CN/cookbook/06-parallel-and-global-sync.md)

# Recipe 6 — Parallel Dashboard Aggregation & Global Sync Indicators (`useQueries` `combine` + `useIsFetching` / `useMutationState`)

Run heterogeneous parallel queries with `useQueries` + `combine` (backed by `replaceEqualDeep` structural sharing so unchanged combined outputs do not trigger updates), and render an app-wide sync bar using `useIsFetching()` and `useMutationState()`:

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
      return (await res.json()) as User;
    },
  });

function DashboardHeader(props: { userId: () => string }) {
  const summary = useQueries(() => ({
    queries: [
      userOptions(props.userId()),
      {
        queryKey: ["unread-count", props.userId()] as const,
        queryFn: async ({ signal }): Promise<number> => {
          const res = await fetch(`https://example.com/users/${props.userId()}/unread`, { signal });
          const body = (await res.json()) as { count: number };
          return body.count;
        },
      },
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

> Verified in [`test/docs-readme.test.tsx`](../../test/docs-readme.test.tsx) (`bun run test`).

---

[← Previous: Recipe 5 — Infinite Feeds](./05-infinite-feeds.md) · [Next: Recipe 7 — Error Recovery & Falsy Data →](./07-error-boundary-and-falsy-data.md)
