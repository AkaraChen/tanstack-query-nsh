[← 返回 README](../../../README.zh-CN.md) · [实战指南](./README.md) · **示例 06** · [English](../../cookbook/06-parallel-queries-and-sync-bar.md)

# 示例 06 — 并行聚合仪表盘与全局同步指示器

通过 `useQueries` + `combine` 并发订阅异构查询元组（内置 `replaceEqualDeep` 结构共享，聚合结果无变化时不触发多余更新），并使用 `useIsFetching()` 和 `useMutationState()` 在全局顶栏实时显示同步状态。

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

## 关键要点

- **元组精确推导**：对 `queries` 数组添加 `as const` 后，`combine: ([user, unread]) => ...` 中的每个参数都能获得独立的返回类型。
- **`combine` 结构共享**：底层自动执行 `replaceEqualDeep`，合并对象字段值未发生变化时不触发下游视图更新。
- **全局缓存可观测性**：`useIsFetching()` 与 `useMutationState()` 直接订阅全局缓存，无需任何 props 透传即可驱动全局状态栏。

---

[← 示例 05：分页与无限滚动列表](./05-infinite-feeds.md) · [下一篇：示例 07 — 错误恢复与假值数据 →](./07-error-boundaries-and-falsy-data.md)
