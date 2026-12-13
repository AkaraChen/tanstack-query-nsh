[← README](../../../README.zh-CN.md) / [实战指南](../../../README.zh-CN.md#文档与实战指南) · [English](../../cookbook/05-infinite-feeds.md) · **简体中文**

# 示例 5 — 分页与无限滚动列表（`infiniteQueryOptions` + `useInfiniteQuery`）

将 `infiniteQueryOptions` / `useInfiniteQuery` 与 `nsh` 原生虚拟列表 `<List>` 结合（配合 `onLoadMore`、`refreshing` 与 `footer`），如果是非滚动的普通内联列表，也可直接配合 `<Each of={...}>`：

```tsx
import { List, Text, View } from "nsh";
import { infiniteQueryOptions, useInfiniteQuery } from "tanstack-query-nsh";

interface FeedItem {
  id: string;
  title: string;
}

interface FeedPage {
  items: FeedItem[];
  nextCursor: number | null;
}

const feedOptions = infiniteQueryOptions({
  queryKey: ["feed"] as const,
  initialPageParam: 0,
  queryFn: async ({ pageParam, signal }): Promise<FeedPage> => {
    const res = await fetch(`https://example.com/feed?cursor=${pageParam}`, { signal });
    return (await res.json()) as FeedPage;
  },
  getNextPageParam: (lastPage) => lastPage.nextCursor,
});

function ActivityFeed() {
  const feed = useInfiniteQuery(() => feedOptions);

  return (
    <If when={feed()} else={<Text>Loading feed...</Text>}>
      {(data) => (
        <List
          each={data().pages.flatMap((page) => page.items)}
          keyExtractor={(item) => item.id}
          style={{ flex: 1 }}
          refreshing={feed.isRefetching()}
          onRefresh={() => feed.refetch()}
          onLoadMore={() => {
            if (feed.hasNextPage() && !feed.isFetchingNextPage()) {
              feed.fetchNextPage();
            }
          }}
          footer={() => (
            <View>
              <If when={feed.hasNextPage()} else={<Text>End of feed</Text>}>
                <Text onPress={() => feed.fetchNextPage()}>
                  {feed.isFetchingNextPage() ? "Loading more..." : "Load more"}
                </Text>
              </If>
            </View>
          )}
        >
          {(item) => <Text>{item().title}</Text>}
        </List>
      )}
    </If>
  );
}
```

> 本示例核心模式已在 [`test/docs-readme.test.tsx`](../../../test/docs-readme.test.tsx) 中挂载验证（`bun run test`）。

---

[← 上一篇：示例 4 — 依赖查询（`skipToken`）](./04-dependent-queries.md) · [下一篇：示例 6 — 并行聚合仪表盘与全局同步指示器 →](./06-parallel-and-global-sync.md)
