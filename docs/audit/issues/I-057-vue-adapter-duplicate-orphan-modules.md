<!-- SPDX-License-Identifier: MIT -->

# I-057 · `@editor-clone/vue`: duplicate `HeadlessEditorEditable` and orphan context/composable modules

|               |                                                                |
| ------------- | -------------------------------------------------------------- |
| Severity      | 🟧 medium (public API works; internal drift + missing exports) |
| Status        | open                                                           |
| Discovered by | `docs/audit/per-package/a11y-and-adapters.md`                  |
| Affects       | `@editor-clone/vue`                                               |
| Linked spec   | _none yet_                                                     |

## Observation

`packages/vue/src/index.ts` exports everything from **`vueadapter.ts` only**. The package also contains three parallel modules that are **not exported** and largely duplicate exported logic:

| File                        | LOC (approx) | Exported? | Overlap                                                                |
| --------------------------- | ------------ | --------- | ---------------------------------------------------------------------- |
| `vueadapter.ts`             | ~340         | ✅        | `HeadlessEditorEditable`, composables inline                           |
| `headlesseditoreditable.ts` | ~165         | ❌        | Richer editable: slots, `expose`, cancel race, `provideHeadlessEditor` |
| `composables.ts`            | ~140         | ❌        | Context-aware hooks mirroring React `hooks.ts`                         |
| `context.ts`                | ~50          | ❌        | `HeadlessEditorProvider`, injection key                                |

React's public API **does** export the split (`headlesseditoreditable.tsx`, `hooks.ts`, `context.tsx`). Vue integrators cannot use `HeadlessEditorProvider` or context-driven composables without deep imports.

The exported `HeadlessEditorEditable` from `vueadapter.ts` is a simpler `defineComponent` without default slots for sibling UI — the orphan `headlesseditoreditable.ts` is strictly more capable but unreachable.

## Why it matters

- **Maintenance hazard:** bug fixes must be applied in two places or silently diverge.
- **Framework parity gap:** React documents context + hooks; Vue ships equivalent code dead on disk.
- **Bundle confusion:** API report lists one `HeadlessEditorEditable`; contributors may edit the wrong file.

## Audit-side suggestions

1. Pick one editable implementation; delete or re-export the other.
2. Export `HeadlessEditorProvider`, `useHeadlessEditorInstance`, and context-aware composables from `index.ts` to match React.
3. Add a test importing only from package root that mounts provider + composables (mirrors `react-adapter.test.tsx` pattern).

## Out of scope

- Controlled-component `value` prop (separate adapter enhancement).
- SSR support.

## Promotion path

Consolidation PR in `@editor-clone/vue` — low risk if tests cover both paths before deletion.
