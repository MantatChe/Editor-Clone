# Phase 0 — `@editor-clone/utils` specification

**Version**: 1.0.0  
**Slice**: P0-S02

## Public API surface

### `priorities`

```ts
export const priorities: {
  readonly highest: 'highest';
  readonly high: 'high';
  readonly normal: 'normal';
  readonly low: 'low';
  readonly lowest: 'lowest';
};
export type PriorityString = (typeof priorities)[keyof typeof priorities];
```

Numeric ordering (higher runs first): `highest` > `high` > `normal` > `low` > `lowest`.

### `Emitter`

```ts
export interface EmitterEventInfo {
  readonly name: string;
  readonly source: Emitter;
  readonly path: Emitter[];
  stop(): void;
  off(): void;
}

export type EmitterCallback = (info: EmitterEventInfo, ...args: unknown[]) => void;

export interface ListenerOptions {
  priority?: PriorityString;
}

export class Emitter {
  on(event: string, callback: EmitterCallback, options?: ListenerOptions): void;
  once(event: string, callback: EmitterCallback, options?: ListenerOptions): void;
  off(event: string, callback: EmitterCallback): void;
  listenTo(emitter: Emitter, event: string, callback: EmitterCallback, options?: ListenerOptions): void;
  stopListening(emitter?: Emitter, event?: string, callback?: EmitterCallback): void;
  // NOTE: The `EmitterEventInfo` overload present in the original spec was removed
  // during §4A self-review (B2). Passing a pre-built EventInfo to re-fire events is
  // unsafe in a delegation system — it clobbers the parent fire's active-callback
  // state, breaking `info.off()`. Delegations always construct their own EventInfo
  // internally. If a downstream consumer genuinely needs this, it must be designed
  // with a separate API (not overloading `fire`).
  fire(event: string, ...args: unknown[]): EmitterEventInfo;
  delegate(events: string | string[], to: Emitter): void;
  stopDelegating(events?: string | string[], to?: Emitter): void;
}
```

**Behavior**

- `fire` invokes listeners highest-priority first; `info.stop()` skips remaining listeners in the current fire.
- `info.off()` removes the current callback from future fires of this event on this emitter.
- Removing a listener during `fire` must not throw; that listener is skipped for the current fire only.
- `listenTo` registers on `emitter`; `stopListening` without args removes all external listeners owned by this emitter.
- `delegate` forwards named events (supports `:` namespaces) to `to.fire`.
- Event `path` is `[source, ...delegators]`.

### `Observable`

```ts
export interface ObservableSetOptions {
  silent?: boolean;
}

export class Observable extends Emitter {
  set(name: string, value: unknown, options?: ObservableSetOptions): void;
  set(properties: Record<string, unknown>, options?: ObservableSetOptions): void;
  bind(name: string): ObservableBindingChain;
  unbind(...names: string[]): void;
  decorate(methodName: string): void;
  get(name: string): unknown;
}

export interface ObservableBindingChain {
  to(target: Observable, name: string, transform?: (value: unknown) => unknown): void;
}
```

**Behavior**

- `set` fires `change:<name>` and `_isChange:<name>` unless `silent`.
- `bind(a).to(b, 'b', t?)` copies `b.b` → `a.a` immediately and on every `change:b`.
- Binding cycles deduplicate via propagation tokens; no infinite loops.
- `decorate('m')` wraps `m` so `fire('m')` runs before the original body; listeners may call `info.stop()` to cancel the method.

### `mix`

```ts
export function mix<T extends abstract new (...args: never[]) => object>(Base: T, mixin: object): T;
```

Copies enumerable prototype properties from `mixin` onto `Base.prototype` without overwriting existing keys.

### `Locale`

```ts
export type LanguageDirection = 'ltr' | 'rtl';
export type TranslationsMap = Record<string, string>;

export class Locale {
  readonly uiLanguage: string;
  readonly contentLanguage: string;
  readonly uiLanguageDirection: LanguageDirection;
  constructor(options: {
    uiLanguage: string;
    contentLanguage: string;
    uiLanguageDirection?: LanguageDirection;
    translations?: TranslationsMap;
  });
  t(message: string, values?: unknown[]): string;
}
```

`%0`, `%1`, … placeholders replaced by `values` indices.

### `KeystrokeHandler`

```ts
export interface KeystrokeHandlerOptions {
  priority?: PriorityString;
}

export class KeystrokeHandler {
  set(
    keystroke: string,
    callback: (event: KeyboardEvent, cancel: () => void) => void,
    options?: KeystrokeHandlerOptions,
  ): void;
  press(event: KeyboardEvent): boolean;
  destroy(): void;
}
```

- macOS: `Ctrl` in bindings maps to `Cmd` unless keystroke uses `Ctrl!`.
- `press` returns `true` when a binding matched (and called `preventDefault` when callback invoked `cancel`).

### `FocusTracker`

```ts
export class FocusTracker extends Observable {
  readonly isFocused: boolean;
  readonly focusedElement: HTMLElement | null;
  add(element: HTMLElement): void;
  remove(element: HTMLElement): void;
  destroy(): void;
}
```

Capture-phase `focusin` / `focusout` on `document` (or `defaultView`).

### `FocusCycler`

```ts
export interface FocusableView {
  readonly element: HTMLElement;
  focus(): void;
}

export interface FocusableViewsCollection {
  readonly length: number;
  get(index: number): FocusableView | undefined;
}

export class FocusCycler {
  constructor(options: { focusables: FocusableViewsCollection; focusTracker: FocusTracker });
  focusFirst(): void;
  focusLast(): void;
  focusNext(): void;
  focusPrevious(): void;
}
```

Tab order cycles modulo collection length among views whose `element` is connected.

### `EditorCloneError`

```ts
export class EditorCloneError extends Error {
  readonly id: string;
  readonly context: object | undefined;
  constructor(id: string, context?: object);
}
```

Lookup table in `errormap.ts`; unknown ids use `id` as message.

### Helpers

```ts
export function uid(): string;
export function toMap<K, V>(input: Map<K, V> | Record<string, V> | Iterable<[K, V]>): Map<K, V>;
export function toArray<T>(input: T | Iterable<T>): T[];
export function delay(ms: number): Promise<void>;
export function parseKeystroke(keystroke: string): number[];
export function getEnvKeystroke(keystroke: string): string;
```

`uid`: 11-character base-36 string.  
`parseKeystroke`: returns sorted key codes for modifiers + key.  
`getEnvKeystroke`: display string with `Ctrl` → `Cmd` on macOS (respecting `Ctrl!`).
