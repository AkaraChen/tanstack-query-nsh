[← README](../../README.md) · [Cookbook](./README.md) · **Recipe 05** · [简体中文](../zh-CN/cookbook/05-infinite-feeds.md)

# Recipe 05 — Paginated & Infinite Feeds

Pair `infiniteQueryOptions` and `useInfiniteQuery` with `nsh`'s native virtualized `<List>` using `refreshing`, `onRefresh`, `onLoadMore`, and `footer`—or use `<Each of={...}>` for non-scrolling inline sections.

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

## Key Takeaways

- **Fine-grained list props**: `feed.isRefetching()`, `feed.hasNextPage()`, and `feed.isFetchingNextPage()` each track their own observer property independently.
- **In-flight guard**: Checking `feed.hasNextPage() && !feed.isFetchingNextPage()` inside `onLoadMore` prevents duplicate page fetches during fast scrolls.

---

[← Recipe 04: Dependent Queries](./04-dependent-queries.md) · [Next: Recipe 06 — Parallel Queries & Sync Bar →](./06-parallel-queries-and-sync-bar.md)
