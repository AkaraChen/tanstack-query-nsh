import { ErrorBoundary, List, Text, View, mount, signal } from "nsh";
import {
  QueryClient,
  QueryClientProvider,
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  skipToken,
  useInfiniteQuery,
  useIsFetching,
  useMutation,
  useMutationState,
  useQueries,
  useQuery,
  useQueryClient,
} from "../../src/index";

interface Post {
  id: number;
  title: string;
}

interface PostSummary {
  id: number;
  title: string;
}

interface User {
  id: string;
  name: string;
  role: string;
}

interface Issue {
  id: number;
  title: string;
  state: "open" | "closed";
}

interface Session {
  userId: string;
  orgId: string;
}

interface Project {
  id: string;
  name: string;
}

interface FeedItem {
  id: string;
  title: string;
}

interface FeedPage {
  items: FeedItem[];
  nextCursor: number | null;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// --- Quick Start + Core Showcase (Test 1) ---

const serverTitles = new Map<number, string>([
  [1, "Hello nsh"],
  [2, "Reactive key"],
  [99, "Recovered"],
]);

let failPostId: number | null = null;

const postOptions = (id: number) =>
  queryOptions({
    queryKey: ["post", id] as const,
    queryFn: async (): Promise<Post> => {
      await sleep(500);
      if (failPostId === id) {
        throw new Error("Boom");
      }
      return { id, title: serverTitles.get(id) ?? `Post ${id}` };
    },
    throwOnError: true,
  });

function PostView(props: { id: () => number }) {
  const post = useQuery(() => postOptions(props.id()));

  return (
    <If when={post()} else={<Text>Loading post...</Text>}>
      {(data) => (
        <View>
          <Text>
            Post #{data().id}: {data().title}
          </Text>
          <If when={post.isFetching()}>
            <Text>Updating...</Text>
          </If>
        </View>
      )}
    </If>
  );
}

function UnreadBadge() {
  const unreadCount = useQuery(() => ({
    queryKey: ["unread-count"] as const,
    queryFn: async (): Promise<number> => {
      await sleep(500);
      return 0;
    },
  }));

  return (
    <If when={unreadCount.isSuccess()} else={<Text>Loading unread...</Text>}>
      <Text>Unread: {String(unreadCount())}</Text>
    </If>
  );
}

function PostList() {
  const posts = useQuery(() => ({
    queryKey: ["posts"] as const,
    queryFn: async (): Promise<PostSummary[]> => {
      await sleep(500);
      return [
        { id: 1, title: "Alpha" },
        { id: 2, title: "Beta" },
      ];
    },
  }));

  return (
    <If when={posts()} else={<Text>Loading list...</Text>}>
      {(items) => (
        <View>
          <Each of={items()}>
            {(item) => <Text>ListRow:{item().title}</Text>}
          </Each>
        </View>
      )}
    </If>
  );
}

function RenamePostButton(props: { id: () => number }) {
  const client = useQueryClient();
  const { mutate, isPending } = useMutation(() => ({
    mutationFn: async (title: string) => {
      await sleep(500);
      serverTitles.set(props.id(), title);
      return { id: props.id(), title };
    },
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ["post", props.id()] }),
  }));

  return (
    <Text onPress={() => mutate("Renamed from docs")}>
      {isPending() ? "Saving..." : "Rename post"}
    </Text>
  );
}

// --- Cookbook Recipes Showcase (Test 2) ---

function CookbookRecipes() {
  const cookbookClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: 10_000,
      },
      mutations: {
        retry: false,
      },
    },
  });

  return (
    <QueryClientProvider client={cookbookClient}>
      <CookbookContent />
    </QueryClientProvider>
  );
}

function CookbookContent() {
  const userId = signal("u1");
  const userFetches = signal(0);
  const abortedCount = signal(0);
  const projectsFetches = signal(0);
  const signedIn = signal(false);
  const optimisticServerTitle = signal("Initial Title");
  const shouldRejectNextMutation = signal(false);

  // Recipe 1 + Recipe 6 shared queryOptions
  const userOptions = (id: string) =>
    queryOptions({
      queryKey: ["cookbook-user", id] as const,
      queryFn: async ({ signal: abortSignal }): Promise<User> => {
        userFetches.update((n) => n + 1);
        abortSignal.addEventListener("abort", () => {
          abortedCount.update((n) => n + 1);
        });
        await sleep(300);
        return { id, name: "Ada", role: "Engineer" };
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
    const cached = (): User | undefined =>
      queryClient.getQueryData(userOptions(props.userId()).queryKey);

    return (
      <If when={user()} else={<Text>Loading profile...</Text>}>
        {(u) => (
          <View>
            <Text>
              Profile: {u().name} ({u().role})
            </Text>
            <Text>Cached id: {cached()?.id ?? "none"}</Text>
          </View>
        )}
      </If>
    );
  }

  // Recipe 2: keepPreviousData + AbortSignal
  function IssueBrowser() {
    const tab = signal<"open" | "closed">("open");
    const search = signal("");

    const issues = useQuery(() => ({
      queryKey: ["cookbook-issues", tab(), search()] as const,
      queryFn: async ({ signal: abortSignal }): Promise<Issue[]> => {
        const currentTab = tab();
        const currentSearch = search();
        let aborted = false;
        abortSignal.addEventListener("abort", () => {
          aborted = true;
          abortedCount.update((n) => n + 1);
        });
        await sleep(400);
        if (aborted || abortSignal.aborted) {
          throw new Error("Aborted");
        }
        const dataset: Issue[] = [
          { id: 1, title: "Fix race", state: "open" },
          { id: 2, title: "Race condition", state: "closed" },
          { id: 3, title: "Closed cleanup", state: "closed" },
        ];
        return dataset.filter(
          (item) =>
            item.state === currentTab &&
            (currentSearch === "" ||
              item.title.toLowerCase().includes(currentSearch.toLowerCase())),
        );
      },
      placeholderData: keepPreviousData,
    }));

    return (
      <View>
        <View>
          <Text onPress={() => tab.set("open")}>Tab Open</Text>
          <Text onPress={() => tab.set("closed")}>Tab Closed</Text>
          <Text onPress={() => search.set("race")}>Filter race</Text>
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
                  Issue:#{issue().id} [{issue().state}] {issue().title}
                </Text>
              )}
            </Each>
          )}
        </If>
      </View>
    );
  }

  // Recipe 3: Optimistic update + rollback
  const optimisticPostOptions = (id: number) =>
    queryOptions({
      queryKey: ["cookbook-optimistic-post", id] as const,
      queryFn: async (): Promise<Post> => {
        await sleep(300);
        return { id, title: optimisticServerTitle() };
      },
    });

  function OptimisticPostPanel() {
    const queryClient = useQueryClient();
    const post = useQuery(() => optimisticPostOptions(1));

    const { mutate, isPending } = useMutation(() => ({
      mutationKey: ["rename-post", 1] as const,
      mutationFn: async (title: string): Promise<Post> => {
        await sleep(400);
        if (shouldRejectNextMutation()) {
          throw new Error("Failed to rename post");
        }
        optimisticServerTitle.set(title);
        return { id: 1, title };
      },
      onMutate: async (title) => {
        const key = optimisticPostOptions(1).queryKey;
        await queryClient.cancelQueries({ queryKey: key });
        const previous = queryClient.getQueryData(key);
        if (previous) {
          queryClient.setQueryData(key, { ...previous, title });
        }
        return { key, previous };
      },
      onError: (_err, _title, context) => {
        if (context?.previous) {
          queryClient.setQueryData(context.key, context.previous);
        }
      },
      onSettled: (_data, _err, _vars, context) => {
        if (context) {
          return queryClient.invalidateQueries({ queryKey: context.key });
        }
      },
    }));

    return (
      <View>
        <If when={post()} else={<Text>Loading optimistic post...</Text>}>
          {(p) => (
            <Text>
              OptimisticPost:#{p().id} {p().title}
            </Text>
          )}
        </If>
        <Text
          onPress={() => {
            shouldRejectNextMutation.set(true);
            mutate("Failing Draft");
          }}
        >
          {isPending() ? "Optimistic saving..." : "Optimistic fail rename"}
        </Text>
        <Text
          onPress={() => {
            shouldRejectNextMutation.set(false);
            mutate("Confirmed Title");
          }}
        >
          Optimistic succeed rename
        </Text>
      </View>
    );
  }

  // Recipe 4: Dependent queries with skipToken
  function OrgProjects() {
    const session = useQuery(() => ({
      queryKey: ["cookbook-session", signedIn()] as const,
      queryFn: signedIn()
        ? async (): Promise<Session> => {
            await sleep(300);
            return { userId: "u1", orgId: "acme" };
          }
        : skipToken,
    }));

    const projects = useQuery(() => {
      const orgId = session()?.orgId;
      return {
        queryKey: ["cookbook-projects", orgId] as const,
        queryFn: orgId
          ? async (): Promise<Project[]> => {
              projectsFetches.update((n) => n + 1);
              await sleep(300);
              return [{ id: "p1", name: "Native Shell" }];
            }
          : skipToken,
      };
    });

    return (
      <View>
        <Text onPress={() => signedIn.set(true)}>Sign in</Text>
        <If when={session()} else={<Text>Signed out</Text>}>
          {(s) => <Text>Org: {s().orgId}</Text>}
        </If>
        <If when={projects()} else={<Text>Waiting for org projects...</Text>}>
          {(list) => (
            <Each of={list()} key={(p) => p.id}>
              {(project) => <Text>Project:{project().name}</Text>}
            </Each>
          )}
        </If>
      </View>
    );
  }

  // Recipe 5: Infinite feed with infiniteQueryOptions + useInfiniteQuery + <List>
  const feedOptions = infiniteQueryOptions({
    queryKey: ["cookbook-feed"] as const,
    initialPageParam: 0,
    queryFn: async ({ pageParam }): Promise<FeedPage> => {
      await sleep(300);
      if (pageParam === 0) {
        return {
          items: [
            { id: "f1", title: "Feed:Item 1" },
            { id: "f2", title: "Feed:Item 2" },
          ],
          nextCursor: 1,
        };
      }
      return {
        items: [{ id: "f3", title: "Feed:Item 3" }],
        nextCursor: null,
      };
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
            style={{ height: 120 }}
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

  // Recipe 6: useQueries combine + useIsFetching + useMutationState
  function DashboardHeader(props: { userId: () => string }) {
    const summary = useQueries(() => ({
      queries: [
        userOptions(props.userId()),
        {
          queryKey: ["cookbook-unread", props.userId()] as const,
          queryFn: async (): Promise<number> => {
            await sleep(300);
            return 0;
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
      filters: { mutationKey: ["rename-post", 1], status: "pending" },
      select: (mutation) => String(mutation.state.variables ?? ""),
    }));

    return (
      <View>
        <Text>FetchingCount:{fetchingCount()}</Text>
        <If when={fetchingCount() > 0}>
          <Text>Syncing ({fetchingCount()})...</Text>
        </If>
        <If when={pendingRenames().length > 0}>
          <Text>Saving: {pendingRenames().join(", ")}</Text>
        </If>
      </View>
    );
  }

  return (
    <View>
      <GlobalSyncBar />
      <HeaderAvatar userId={userId} />
      <ProfileCard userId={userId} />
      <DashboardHeader userId={userId} />
      <Text>userFetches:{userFetches()}</Text>
      <Text>abortedCount:{abortedCount()}</Text>
      <Text>projectsFetches:{projectsFetches()}</Text>
      <IssueBrowser />
      <OptimisticPostPanel />
      <OrgProjects />
      <ActivityFeed />
    </View>
  );
}

export default function DocsReadmeFixture() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: 10_000,
      },
      mutations: {
        retry: false,
      },
    },
  });
  const id = signal(1);
  const showCookbook = signal(false);

  return (
    <QueryClientProvider client={queryClient}>
      <If
        when={!showCookbook()}
        else={<CookbookRecipes />}
      >
        <View>
          <ErrorBoundary
            fallback={(err, reset) => (
              <Text
                onPress={() => {
                  failPostId = null;
                  reset();
                }}
              >
                Error: {err instanceof Error ? err.message : String(err)} (tap to retry)
              </Text>
            )}
          >
            <PostView id={id} />
          </ErrorBoundary>

          <UnreadBadge />
          <PostList />
          <RenamePostButton id={id} />

          <Text onPress={() => id.update((n) => n + 1)}>Next post</Text>
          <Text
            onPress={() => {
              failPostId = 99;
              id.set(99);
            }}
          >
            Trigger error
          </Text>
          <Text onPress={() => showCookbook.set(true)}>Open cookbook</Text>
        </View>
      </If>
    </QueryClientProvider>
  );
}

mount(DocsReadmeFixture);
