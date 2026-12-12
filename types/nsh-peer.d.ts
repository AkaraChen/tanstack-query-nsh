// Minimal compile-time peer declaration for building `dist/` without `.nsh/types`.
// Excluded from `dist/` and npm package files; consumers resolve `"nsh"` from `.nsh/types`.

export interface Accessor<T> {
  (): T;
}

export interface Signal<T> extends Accessor<T> {
  set(value: T): void;
  update(fn: (value: T) => T): void;
}

export interface SignalOptions<T> {
  equals?: false | ((previous: T, next: T) => boolean);
}

export interface Context<T> extends Accessor<T> {
  Provider: (props: { value: T; children?: JSX.Element }) => JSX.Element;
}

export type Component<P = {}> = (props: P) => JSX.Element;

export declare namespace JSX {
  type Element = object | ArrayElement | (() => Element) | string | number | boolean | null | undefined;
  interface ArrayElement extends Array<Element> {}
  interface ElementChildrenAttribute {
    children: {};
  }
  interface IntrinsicElements {}
}

export type NetworkKind = "unknown" | "none" | "wifi" | "cellular" | "wired" | "other";
export type CellularDataState = "unknown" | "restricted" | "notRestricted";

export interface NetworkState {
  readonly online: boolean;
  readonly kind: NetworkKind;
  readonly expensive: boolean;
  readonly constrained: boolean;
  readonly cellularData: CellularDataState;
}

export declare const lifecycle: Accessor<"active" | "inactive" | "background">;
export declare const network: Accessor<NetworkState>;

export declare function signal<T>(value: T, options?: SignalOptions<T>): Signal<T>;
export declare function signal<T = undefined>(): Signal<T | undefined>;
export declare function computed<T>(fn: (previous: T | undefined) => T, options?: SignalOptions<T>): Accessor<T>;
export declare function effect(fn: () => void | (() => void)): void;
export declare function batch<T>(fn: () => T): T;
export declare function untracked<T>(fn: () => T): T;
export declare function cleanup(fn: () => void): void;
export declare function context<T>(defaultValue: T): Context<T>;
export declare function ErrorBoundary(props: {
  fallback: JSX.Element | ((error: unknown, reset: () => void) => JSX.Element);
  children?: JSX.Element;
}): JSX.Element;
