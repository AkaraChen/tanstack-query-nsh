import { ErrorBoundary, mount, signal, Text, View } from "nsh";
import {
  QueryClient,
  QueryClientProvider,
  queryOptions,
  useMutation,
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
      await new Promise((resolve) => setTimeout(resolve, 500));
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
      await new Promise((resolve) => setTimeout(resolve, 500));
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
      await new Promise((resolve) => setTimeout(resolve, 500));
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
      await new Promise((resolve) => setTimeout(resolve, 500));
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

  return (
    <QueryClientProvider client={queryClient}>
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
      </View>
    </QueryClientProvider>
  );
}

mount(DocsReadmeFixture);
