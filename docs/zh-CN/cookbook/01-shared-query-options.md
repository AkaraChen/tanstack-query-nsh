[← README](../../../README.zh-CN.md) / [实战指南](../../../README.zh-CN.md#文档与实战指南) · [English](../../cookbook/01-shared-query-options.md) · **简体中文**

# 示例 1 — 共享 `queryOptions` 与零重复请求去重

使用 `queryOptions` 统一定义 `userOptions(userId)`。当 `<HeaderAvatar />` 与 `<ProfileCard />` 同时挂载并传入相同的 `userId` 时，只会触发 **1 次**网络请求、共享同一份缓存，并且 `queryClient.getQueryData(...)` 能自动借助 `DataTag` 推导出 `User | undefined`：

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

> 本示例核心模式已在 [`test/docs-readme.test.tsx`](../../../test/docs-readme.test.tsx) 中挂载验证（`bun run test`）。

---

[← README](../../../README.zh-CN.md) · [下一篇：示例 2 — 无闪烁筛选与搜索切换 →](./02-keep-previous-data.md)
