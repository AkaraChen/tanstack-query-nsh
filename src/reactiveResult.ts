import { batch, signal, untracked } from "nsh";
import type { Signal } from "nsh";

export interface ReactiveResultController<T extends object> {
  proxy: T;
  update(next: T): void;
  bindTracker(trackProp?: (prop: PropertyKey) => void): void;
}

/**
 * Wraps a live result snapshot in a stable `Proxy` whose properties allocate lazy `nsh`
 * signals on first read, keeping unrelated property updates isolated.
 */
export function createReactiveResult<T extends object>(
  getSource: () => T,
  onPropTrack?: (prop: PropertyKey) => void,
): ReactiveResultController<T> {
  const fields = new Map<PropertyKey, Signal<unknown>>();
  let track = onPropTrack;
  let lastNotified = untracked(getSource);

  const getFieldSignal = (prop: PropertyKey): Signal<unknown> => {
    let field = fields.get(prop);
    if (!field) {
      track?.(prop);
      field = signal<unknown>(Reflect.get(getSource(), prop));
      fields.set(prop, field);
    }
    return field;
  };

  const proxy = new Proxy(lastNotified, {
    get(_target, prop) {
      const live = getSource();
      if (typeof prop === "symbol" || !(prop in live)) {
        return Reflect.get(live, prop);
      }
      return getFieldSignal(prop)();
    },
    has(_target, prop) {
      return prop in getSource();
    },
    ownKeys() {
      return Reflect.ownKeys(getSource());
    },
    getOwnPropertyDescriptor(_target, prop) {
      const desc = Object.getOwnPropertyDescriptor(getSource(), prop);
      return desc ? { ...desc, configurable: true } : undefined;
    },
  });

  return {
    proxy,
    update(next: T) {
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
    bindTracker(trackProp?: (prop: PropertyKey) => void) {
      track = trackProp;
      if (trackProp) {
        for (const prop of fields.keys()) {
          trackProp(prop);
        }
      }
    },
  };
}
