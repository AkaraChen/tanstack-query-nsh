[← 返回 README](../../../README.zh-CN.md) · [实战指南](./README.md) · **示例 02** · [English](../../cookbook/02-flicker-free-filtering.md)

# 示例 02 — 无闪烁筛选 / Tab / 搜索切换

将 `placeholderData: keepPreviousData` 与 `queryFn: async ({ signal }) => ...` 搭配使用。切换 Tab 或搜索关键字时，旧数据继续保留在屏幕上避免回退到骨架屏闪烁，`<If when={issues.isPlaceholderData()}>` 可展示轻量刷新提示，同时被新请求替代的旧请求会通过 `signal` 自动取消。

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
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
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

## 关键要点

- **切换键值不闪骨架屏**：`keepPreviousData` 在新请求完成前保留上一次成功数据，`issues()` 不会退回 `undefined`。
- **明确的过渡状态标志**：仅当界面正展示上一组键值的占位数据时，`issues.isPlaceholderData()` 才会为 `true`。
- **内置竞态取消**：把 `signal` 传入 `fetch` 后，用户连续输入或快速切换 Tab 时，过期请求会自动中止。

---

[← 示例 01：共享 `queryOptions`](./01-shared-query-options.md) · [下一篇：示例 03 — 即时乐观更新与回滚 →](./03-optimistic-mutations.md)
