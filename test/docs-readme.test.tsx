import { expect, open, test } from "nsh/test";

const fixture = "./fixtures/docs-readme.tsx";

test("README examples transition from skeleton to value, handle falsy 0, render lists, mutate, and recover in ErrorBoundary", async () => {
  const app = await open(fixture, {
    width: 900,
    height: 700,
    clock: { time: 1000 },
  });

  // 1. Observe initial skeletons strictly before advancing clock (500ms delay).
  const sawPostSkeleton = app.shows("text:Loading post...");
  const sawUnreadSkeleton = app.shows("text:Loading unread...");
  const sawListSkeleton = app.shows("text:Loading list...");
  expect(sawPostSkeleton).toBe(true);
  expect(sawUnreadSkeleton).toBe(true);
  expect(sawListSkeleton).toBe(true);
  expect(app.shows("text:Post #1: Hello nsh")).toBe(false);
  expect(app.shows("text:Unread: 0")).toBe(false);
  expect(app.shows("text:ListRow:Alpha")).toBe(false);

  // 2. Advance clock past fetch completion -> all examples paint resolved values cleanly.
  await app.wait(600);
  await app.waitFor("text:Post #1: Hello nsh");
  expect(app.shows("text:Loading post...")).toBe(false);

  await app.waitFor("text:Unread: 0");
  expect(app.shows("text:Loading unread...")).toBe(false);

  await app.waitFor("text:ListRow:Alpha");
  await app.waitFor("text:ListRow:Beta");
  expect(app.shows("text:Loading list...")).toBe(false);

  // 3. Reactive signal update (id.update) switches queryKey cleanly.
  await app.press("text:Next post");
  expect(app.shows("text:Loading post...")).toBe(true);
  await app.wait(600);
  await app.waitFor("text:Post #2: Reactive key");
  expect(app.shows("text:Loading post...")).toBe(false);

  // 4. Destructured useMutation awaits returned invalidateQueries() promise while refetch shows Updating...
  await app.press("text:Rename post");
  expect(app.shows("text:Saving...")).toBe(true);
  await app.wait(600);
  expect(app.shows("text:Updating...")).toBe(true);
  await app.wait(600);
  await app.waitFor("text:Post #2: Renamed from docs");
  await app.waitFor("text:Rename post");
  expect(app.shows("text:Updating...")).toBe(false);

  // 5. throwOnError triggers ErrorBoundary fallback, and tap-to-retry recovers cleanly.
  await app.press("text:Trigger error");
  expect(app.shows("text:Loading post...")).toBe(true);
  await app.wait(600);
  await app.waitFor("text:Error: Boom (tap to retry)");

  await app.press("text:Error: Boom (tap to retry)");
  expect(app.shows("text:Loading post...")).toBe(true);
  await app.wait(600);
  await app.waitFor("text:Post #99: Recovered");
});

test("README cookbook exercises queryOptions deduping, keepPreviousData + AbortSignal, optimistic rollback, skipToken, infinite List, and useQueries combine", async () => {
  const app = await open(fixture, {
    width: 1000,
    height: 1000,
    clock: { time: 1000 },
  });

  await app.press("text:Open cookbook");

  // Initial loading skeletons + useIsFetching indicator active before queries resolve.
  await app.waitFor("text:Avatar: ...");
  expect(app.texts().some((t) => t.startsWith("Syncing ("))).toBe(true);
  expect(app.shows("text:Loading profile...")).toBe(true);
  expect(app.shows("text:Loading dashboard...")).toBe(true);
  expect(app.shows("text:Loading issues...")).toBe(true);
  expect(app.shows("text:Loading optimistic post...")).toBe(true);
  expect(app.shows("text:Loading feed...")).toBe(true);
  expect(app.shows("text:Signed out")).toBe(true);
  expect(app.shows("text:Waiting for org projects...")).toBe(true);
  expect(app.shows("text:projectsFetches:0")).toBe(true);

  // Settle initial cookbook queries (300ms / 400ms delays).
  await app.wait(450);

  // Recipe 1 & 6: queryOptions deduplication (HeaderAvatar + ProfileCard + DashboardHeader = 1 fetch) + DataTag + useQueries combine
  await app.waitFor("text:Avatar: Ada");
  expect(app.shows("text:Profile: Ada (Engineer)")).toBe(true);
  expect(app.shows("text:Cached id: u1")).toBe(true);
  expect(app.shows("text:Dashboard: Ada (0 unread)")).toBe(true);
  expect(app.shows("text:userFetches:1")).toBe(true);

  // Recipe 5 (auto-triggered onLoadMore on short <List>): page 0 visible, page 1 fetch is in flight -> settle it
  expect(app.shows("text:Feed:Item 1")).toBe(true);
  expect(app.shows("text:Feed:Item 2")).toBe(true);
  expect(app.shows("text:Loading more...")).toBe(true);
  await app.wait(350);
  await app.waitFor("text:Feed:Item 3");
  await app.waitFor("text:End of feed");
  expect(app.shows("text:FetchingCount:0")).toBe(true);
  expect(app.texts().some((t) => t.startsWith("Syncing ("))).toBe(false);

  // Recipe 2: keepPreviousData keeps previous rows while switching tabs, and aborts superseded AbortSignal
  await app.waitFor("text:Issue:#1 [open] Fix race");
  await app.press("text:Tab Closed");
  expect(app.shows("text:Issue:#1 [open] Fix race")).toBe(true);
  expect(app.shows("text:Refreshing results...")).toBe(true);
  expect(app.shows("text:Loading issues...")).toBe(false);

  // Interrupt in-flight "closed" fetch with search filter -> triggers AbortSignal on superseded request
  await app.wait(100);
  await app.press("text:Filter race");
  expect(app.shows("text:abortedCount:1")).toBe(true);
  expect(app.shows("text:Refreshing results...")).toBe(true);

  await app.wait(450);
  await app.waitFor("text:Issue:#2 [closed] Race condition");
  expect(app.shows("text:Refreshing results...")).toBe(false);

  // Recipe 3: Optimistic update applies immediately, exposes pending variables in useMutationState, and rolls back on error
  await app.waitFor("text:OptimisticPost:#1 Initial Title");
  await app.press("text:Optimistic fail rename");
  expect(app.shows("text:OptimisticPost:#1 Failing Draft")).toBe(true);
  expect(app.shows("text:Optimistic saving...")).toBe(true);
  expect(app.shows("text:Saving: Failing Draft")).toBe(true);

  await app.wait(450);
  // Error rolled back + onSettled invalidation settled back to Initial Title
  await app.wait(350);
  await app.waitFor("text:OptimisticPost:#1 Initial Title");
  expect(app.shows("text:Optimistic fail rename")).toBe(true);
  expect(app.shows("text:Saving: Failing Draft")).toBe(false);

  // Successful optimistic rename persists
  await app.press("text:Optimistic succeed rename");
  expect(app.shows("text:OptimisticPost:#1 Confirmed Title")).toBe(true);
  await app.wait(800);
  await app.waitFor("text:OptimisticPost:#1 Confirmed Title");

  // Recipe 4: Dependent queries with skipToken stay idle until session resolves orgId
  expect(app.shows("text:projectsFetches:0")).toBe(true);
  await app.press("text:Sign in");
  await app.wait(350);
  await app.waitFor("text:Org: acme");
  await app.wait(350);
  await app.waitFor("text:Project:Native Shell");
  expect(app.shows("text:projectsFetches:1")).toBe(true);
});
