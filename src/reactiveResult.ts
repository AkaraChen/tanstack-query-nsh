import { batch, signal, untracked } from "nsh";
import type { Signal } from "nsh";

export interface ReactiveResultController<TSource extends object, TResult> {
  result: TResult;
  update(next: TSource): void;
  bindTracker(trackProp?: (prop: string) => void): void;
}

/**
 * Builds a callable `Accessor` function (`result()`) with bound own methods for every
 * enumerable property on `sample`, sharing the same function identity for `result.data`.
 */
export function createCallableFacade<TSource extends object, TResult>(
  sample: TSource,
  getSource: () => TSource,
  readField: (prop: string) => unknown,
): TResult {
  const callable = (() => readField("data")) as unknown as Record<
    string,
    unknown
  >;

  for (const key of Object.keys(sample)) {
    const initialValue = Reflect.get(sample, key);
    if (typeof initialValue === "function") {
      callable[key] = (...args: unknown[]) => {
        const liveMethod = Reflect.get(getSource(), key) as (
          ...methodArgs: unknown[]
        ) => unknown;
        return liveMethod(...args);
      };
    } else if (key === "data") {
      callable.data = callable;
    } else {
      callable[key] = () => readField(key);
    }
  }

  return callable as unknown as TResult;
}

/**
 * Wraps a live observer snapshot in a callable `Accessor` (`result()`) with bound lazy
 * per-property `Accessor` methods (`result.data()`, `result.isPending()`, ...).
 * Each property allocates at most one `nsh` signal on its first invocation.
 */
export function createReactiveResult<
  TSource extends object,
  TResult extends (() => unknown) = (() => unknown) & Record<string, unknown>,
>(
  getSource: () => TSource,
  onPropTrack?: (prop: string) => void,
): ReactiveResultController<TSource, TResult> {
  const fields = new Map<string, Signal<unknown>>();
  let track = onPropTrack;
  let lastNotified = untracked(getSource);

  const readField = (prop: string): unknown => {
    let field = fields.get(prop);
    if (!field) {
      track?.(prop);
      field = signal<unknown>(Reflect.get(getSource(), prop));
      fields.set(prop, field);
    }
    return field();
  };

  const result = createCallableFacade<TSource, TResult>(
    lastNotified,
    getSource,
    readField,
  );

  return {
    result,
    update(next: TSource) {
      if (Object.is(lastNotified, next)) return;
      lastNotified = next;
      if (fields.size === 0) return;
      batch(() => {
        for (const [prop, field] of fields) {
          const nextValue = Reflect.get(next, prop);
          if (!Object.is(untracked(field), nextValue)) {
            field.set(nextValue);
          }
        }
      });
    },
    bindTracker(trackProp?: (prop: string) => void) {
      track = trackProp;
      if (trackProp) {
        for (const prop of fields.keys()) {
          trackProp(prop);
        }
      }
    },
  };
}
