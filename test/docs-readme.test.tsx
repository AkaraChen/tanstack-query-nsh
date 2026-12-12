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
