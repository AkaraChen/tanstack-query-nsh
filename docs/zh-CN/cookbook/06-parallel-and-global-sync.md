[← README](../../../README.zh-CN.md) / [实战指南](../../../README.zh-CN.md#文档与实战指南) · [English](../../cookbook/06-parallel-and-global-sync.md) · **简体中文**

# 示例 6 — 并行聚合仪表盘与全局同步指示器（`useQueries` `combine` + `useIsFetching` / `useMutationState`）

通过 `useQueries` + `combine` 并发订阅异构查询元组（内置 `replaceEqualDeep` 结构共享，聚合结果无变化时不触发多余更新），并使用 `useIsFetching()` 和 `useMutationState()` 在全局顶栏实时显示同步状态：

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

> 本示例核心模式已在 [`test/docs-readme.test.tsx`](../../../test/docs-readme.test.tsx) 中挂载验证（`bun run test`）。

---

[← 上一篇：示例 5 — 分页与无限滚动列表](./05-infinite-feeds.md) · [下一篇：示例 7 — 声明式错误恢复与假值数据 →](./07-error-boundary-and-falsy-data.md)
