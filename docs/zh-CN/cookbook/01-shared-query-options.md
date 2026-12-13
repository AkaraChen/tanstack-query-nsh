[← 返回 README](../../../README.zh-CN.md) · [实战指南](./README.md) · **示例 01** · [English](../../cookbook/01-shared-query-options.md)

# 示例 01 — 共享 `queryOptions` 与零重复请求去重

使用 `queryOptions` 统一定义 `userOptions(userId)`。当 `<HeaderAvatar />` 与 `<ProfileCard />` 同时挂载并传入相同的 `userId` 时，只会触发 **1 次**网络请求、共享同一份 `QueryCache` 缓存，并且 `queryClient.getQueryData(...)` 能自动借助 `DataTag` 推导出 `User | undefined`。

```tsx
import { Text, View } from "nsh";
import { queryOptions, useQuery, useQueryClient } from "tanstack-query-nsh";

interface User {
  id: string;
  name: string;
  role: string;
}

const userOptions = (userId: string) =>
  queryOptions({
    queryKey: ["user", userId] as const,
    queryFn: async ({ signal }): Promise<User> => {
      const res = await fetch(`https://example.com/users/${userId}`, { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as User;
    },
    staleTime: 30_000,
  });

function HeaderAvatar(props: { userId: () => string }) {
  const user = useQuery(() => userOptions(props.userId()));

  return (
    <If when={user()} else={<Text>Avatar: ...</Text>}>
      {(u) => <Text>Avatar: {u().name}</Text>}
    </If>
  );
}

function ProfileCard(props: { userId: () => string }) {
  const queryClient = useQueryClient();
  const user = useQuery(() => userOptions(props.userId()));

  // DataTag 根据 userOptions(...).queryKey 自动推导返回类型为 `User | undefined`
  const cached = () => queryClient.getQueryData(userOptions(props.userId()).queryKey);

  return (
    <If when={user()} else={<Text>Loading profile...</Text>}>
      {(u) => (
        <View>
          <Text>
            {u().name} ({u().role})
          </Text>
          <Text>Cached id: {cached()?.id ?? "none"}</Text>
        </View>
      )}
    </If>
  );
}
```

## 关键要点

- **单一配置源**：`queryOptions` 把 `queryKey`、`queryFn` 与 `staleTime` 绑定在一起，消费与失效永远使用同一键值。
- **缓存读写零手写类型断言**：`DataTag<TQueryKey, TQueryFnData>` 将 `User` 类型直接附着到 `queryKey` 上，使 `getQueryData` 与 `setQueryData` 自动获得精确类型提示。
- **兄弟组件自动去重**：多个组件并发挂载或缓存仍处于 `staleTime` 新鲜期内时，底层 `QueryObserver` 只会发起一次网络请求。

---

[← 实战指南目录](./README.md) · [下一篇：示例 02 — 无闪烁筛选与搜索 →](./02-flicker-free-filtering.md)
