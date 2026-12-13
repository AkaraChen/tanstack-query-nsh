[← README](../../README.md) / [Cookbook](../../README.md#documentation--cookbook) · **English** · [简体中文](../zh-CN/cookbook/05-infinite-feeds.md)

# Recipe 5 — Paginated / Infinite Feeds (`infiniteQueryOptions` + `useInfiniteQuery`)

Pair `infiniteQueryOptions` and `useInfiniteQuery` with `nsh`'s native virtualized `<List>` (using `onLoadMore`, `refreshing`, and `footer`)—or `<Each of={...}>` for non-scrolling inline sections:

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

> Verified in [`test/docs-readme.test.tsx`](../../test/docs-readme.test.tsx) (`bun run test`).

---

[← Previous: Recipe 4 — Dependent Queries (`skipToken`)](./04-dependent-queries.md) · [Next: Recipe 6 — Parallel Aggregation & Global Sync →](./06-parallel-and-global-sync.md)
