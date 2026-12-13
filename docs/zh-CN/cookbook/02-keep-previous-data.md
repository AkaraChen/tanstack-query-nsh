[← README](../../../README.zh-CN.md) / [实战指南](../../../README.zh-CN.md#文档与实战指南) · [English](../../cookbook/02-keep-previous-data.md) · **简体中文**

# 示例 2 — 无闪烁筛选 / Tab / 搜索切换（`keepPreviousData` + `{ signal }`）

将 `placeholderData: keepPreviousData` 与 `queryFn: async ({ signal }) => ...` 搭配使用。切换 Tab 或搜索关键字时，旧数据继续保留在屏幕上避免回退到骨架屏闪烁，`<If when={issues.isPlaceholderData()}>` 可展示轻量刷新提示，同时被新请求替代的旧请求会通过 `signal` 自动取消：

```tsx
import { Text, View, signal } from "nsh";
import { keepPreviousData, useQuery } from "tanstack-query-nsh";

interface Issue {
  id: number;
  title: string;
  state: "open" | "closed";
}

function IssueBrowser() {
  const tab = signal<"open" | "closed">("open");
  const search = signal("");

  const issues = useQuery(() => ({
    queryKey: ["issues", tab(), search()] as const,
    queryFn: async ({ signal }): Promise<Issue[]> => {
      const params = new URLSearchParams({ state: tab(), q: search() });
      const res = await fetch(`https://example.com/issues?${params}`, { signal });
      return (await res.json()) as Issue[];
    },
    placeholderData: keepPreviousData,
  }));

  return (
    <View>
      <View>
        <Text onPress={() => tab.set("open")}>Open</Text>
        <Text onPress={() => tab.set("closed")}>Closed</Text>
        <Text onPress={() => search.set("race")}>Filter: race</Text>
        <Text onPress={() => search.set("")}>Clear filter</Text>
      </View>

      <If when={issues.isPlaceholderData()}>
        <Text>Refreshing results...</Text>
      </If>

      <If when={issues()} else={<Text>Loading issues...</Text>}>
        {(items) => (
          <Each of={items()} key={(item) => item.id}>
            {(issue) => (
              <Text>
                #{issue().id} [{issue().state}] {issue().title}
              </Text>
            )}
          </Each>
        )}
      </If>
    </View>
  );
}
```

> 本示例核心模式已在 [`test/docs-readme.test.tsx`](../../../test/docs-readme.test.tsx) 中挂载验证（`bun run test`）。

---

[← 上一篇：示例 1 — 共享 `queryOptions`](./01-shared-query-options.md) · [下一篇：示例 3 — 乐观更新与失败回滚 →](./03-optimistic-mutations.md)
