<!-- SPDX-License-Identifier: MIT -->

# I-014 · `ClassicEditor` provides no plugin opt-out API

|               |                                           |
| ------------- | ----------------------------------------- |
| Severity      | 🟧 medium (configurability + brittleness) |
| Status        | open                                      |
| Discovered by | `docs/audit/per-package/editor-types.md`  |
| Affects       | `@editor-clone/classic-editor`               |
| Linked spec   | _none yet_                                |

## Observation

`packages/classic-editor/src/plugins.ts` defines `CLASSIC_EDITOR_PLUGINS` as a hardcoded list of 55 plugin constructors covering nearly every feature in the repo. `ClassicEditor.create()` falls back to this list when the caller doesn't pass `config.plugins`.

The opt-out story for a single plugin is **redeclare the whole list, minus the unwanted entry**:

```ts
import { CLASSIC_EDITOR_PLUGINS } from '@editor-clone/classic-editor';
import { Math } from '@editor-clone/math';

await ClassicEditor.create(el, {
  plugins: CLASSIC_EDITOR_PLUGINS.filter(p => p !== Math),
});
```

This works, but:

- **Plugin identity must be imported** to filter it — defeating the purpose if the user just wants to say "no math, please".
- **`PluginCollection` resolves plugin dependencies via DAG** (see `core.PluginCollection`). Filtering `Math` may break if another plugin (e.g. `CodeBlock`) declares Math as a dependency — failures appear at bootstrap time, not at config time.
- **A new plugin added to `CLASSIC_EDITOR_PLUGINS` is automatically opted in**. Users who carefully curated their list have it silently grow on next upgrade.

The companion question — "give me only this list of plugins, ignore the default" — works fine via `config.plugins: [...]`. So the gap is specifically the _subtractive_ path.

Additional gripes from the same audit:

- **`spellcheck="false"` is hardcoded on the editable**. Many production hosts want spellcheck on. No `editor.config.set('editable.spellcheck', true)` path exists; the only escape is to monkey-patch the DOM attribute after `create()` returns.
- **The 55-plugin coupling means a broken feature package = `ClassicEditor` won't bootstrap**. There's no try/catch per plugin, no soft-fail mode.

## Why it matters

- **Configurability**: rich-text editors live in heterogeneous contexts. "Strip out comments + revision history" is a common request from legal / SOC2-compliant deployments. The current API forces a config-by-redeclaration pattern that's brittle to upstream changes.
- **Upgrade safety**: a customer who pinned to a curated 30-plugin list will discover their list is broken when a new dependency (added to `CLASSIC_EDITOR_PLUGINS`) shows up.
- **Schema-impact analysis**: when a plugin is removed, the schema may still have its element types registered (if another plugin depends on it). Without an opt-out API that performs the dependency check at config-validation time, users get bootstrap failures instead of a clear "you can't drop X because Y depends on it".

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Add `config.removePlugins: PluginConstructor[]`** option to `ClassicEditorConfig`. Implementation: filter `effectivePlugins = pluginsList.filter(p => !removeList.includes(p))`, then run dependency check before bootstrap.
2. **Validate dependencies at config-time**: `PluginCollection` already has a DAG resolver. Expose a `PluginCollection.precheck(plugins)` static helper that throws a clear `"plugin 'Math' is required by 'CodeBlock'"` error before any plugin's `init()` runs.
3. **Add `editable` config object** for the small handful of editable-element attributes that should be configurable: `spellcheck`, `autocorrect`, `autocapitalize`, `autocomplete`, `lang`, `dir`. Defaults stay as-is (off for deterministic typing) but can be overridden per editor instance.
4. **Soft-fail mode** for plugin init: `config.continueOnPluginInitError: true` would catch a plugin's `init()` exception, log a warning, and continue. Mostly useful in development.
5. **Test**: explicit `create()` with `removePlugins: [Math]` succeeds and produces an editor without math support.

## Out of scope

- Replacing the array-of-constructors API with a builder pattern. Not enough leverage.
- Letting features declare optional dependencies that gracefully degrade. That's a feature-package-side concern.
- Solving the broader "plugin list is too big, defaults should be smaller" debate. The opt-out API works regardless of the default size.

## Promotion path

DX improvement, low risk. Most natural home: `specs/phase-<N>/classic-editor-plugin-opt-out.md`. Could land any time; no user-visible UI change.
