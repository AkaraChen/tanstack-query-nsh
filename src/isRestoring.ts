import { context } from "nsh";
import type { Accessor } from "nsh";

const IsRestoringContext = context<Accessor<boolean>>(() => false);

/** Reads whether a persisted cache restoration is currently in progress. */
export const useIsRestoring = (): Accessor<boolean> => IsRestoringContext();

/** Marks whether a persisted `QueryClient` restore is in progress for descendant queries. */
export const IsRestoringProvider = IsRestoringContext.Provider;
