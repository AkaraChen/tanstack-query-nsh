import { mount, signal, Text, View } from "nsh";
import {
  QueryClient,
  QueryClientProvider,
  queryOptions,
  useQuery,
  useQueryClient,
  useQueryClientAccessor,
} from "../../dist/index.js";

interface DistItem {
  id: number;
  label: string;
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      staleTime: 10_000,
    },
  },
});

const distPostOptions = (id: number) =>
  queryOptions({
    queryKey: ["dist-smoke", id] as const,
    queryFn: async (): Promise<DistItem> => {
      await new Promise((resolve) => setTimeout(resolve, 50));
      return { id, label: `from-dist-${id}` };
    },
  });

function DistConsumer(props: { id: () => number }) {
  const resolvedClient = useQueryClient();
  const clientAccessor = useQueryClientAccessor();
  const item = useQuery(() => distPostOptions(props.id()));

  return (
    <If when={item()} else={<Text>dist:loading</Text>}>
      {(data) => (
        <View>
          <Text>dist:{data().label}</Text>
          <Text>
            distClientOk:
            {String(
              resolvedClient === queryClient &&
                clientAccessor() === queryClient,
            )}
          </Text>
        </View>
      )}
    </If>
  );
}

export default function DistSmokeApp() {
  const id = signal(1);
  const clientSignal = signal(queryClient);

  return (
    <QueryClientProvider client={clientSignal}>
      <View>
        <DistConsumer id={id} />
        <Text onPress={() => id.update((n) => n + 1)}>Next dist item</Text>
      </View>
    </QueryClientProvider>
  );
}

mount(DistSmokeApp);
