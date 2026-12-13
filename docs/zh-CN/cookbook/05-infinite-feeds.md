[← 返回 README](../../../README.zh-CN.md) · [实战指南](./README.md) · **示例 05** · [English](../../cookbook/05-infinite-feeds.md)

# 示例 05 — 分页与无限滚动列表

将 `infiniteQueryOptions` / `useInfiniteQuery` 与 `nsh` 原生虚拟列表 `<List>` 结合（配合 `refreshing`、`onRefresh`、`onLoadMore` 与 `footer`），如果是非滚动的普通内联列表，也可直接配合 `<Each of={...}>`。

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
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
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

## 关键要点

- **细粒度列表属性订阅**：`feed.isRefetching()`、`feed.hasNextPage()` 与 `feed.isFetchingNextPage()` 各自按字段独立追踪，互不干扰。
- **防重复翻页守卫**：在 `onLoadMore` 中检查 `feed.hasNextPage() && !feed.isFetchingNextPage()`，避免快速滑动时重复请求同一页。

---

[← 示例 04：依赖查询（`skipToken`）](./04-dependent-queries.md) · [下一篇：示例 06 — 并行聚合与全局同步条 →](./06-parallel-queries-and-sync-bar.md)
