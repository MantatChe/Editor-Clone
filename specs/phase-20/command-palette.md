<!-- SPDX-License-Identifier: MIT -->

# Phase 20 / Slice 04 — Command Palette

## Scope

P20-S04 adds a searchable command palette that opens from the editable and executes existing editor commands or plugin-contributed actions.

- Package: `@editor-clone/command-palette`.
- Default ClassicEditor integration: enabled after contextual/block/floating toolbar features.
- The package does not duplicate command logic. Built-in entries resolve to existing command names and optional command arguments; host/plugin entries provide explicit callbacks.

## Behavior

- `Ctrl+K` opens the palette. The existing keystroke handler maps this to `Cmd+K` on macOS.
- The dialog contains a search input and keyboard-navigable result list.
- Typing filters by label, action id, group, and keywords with deterministic scoring.
- Arrow Up/Down cycles the active result; Enter executes it; Escape closes and restores editable focus.
- Disabled commands remain visible but are not executable.
- The palette stays closed during IME composition.
- Built-in command-backed actions include inline formatting, block conversions, table insertion/local table actions, history, and select-all navigation.
- Plugin and host applications can contribute actions through `CommandPaletteRegistry.add()` or `config.commandPalette.actions`.
- Feature flags can hide action families without unregistering the commands.

## Configuration

`commandPalette` may be `false` or an object:

```ts
{
  enabled?: boolean;
  container?: HTMLElement | null;
  maxResults?: number;
  featureFlags?: Record<string, boolean>;
  actions?: readonly CommandPaletteActionDefinition[];
}
```

An action definition may specify a `commandName` plus `commandArgs`, or an explicit `execute(editor)` callback. Actions can also declare `keywords`, `group`, `priority`, `feature`, and `isEnabled(editor)`.

## Accessibility and keyboard

- The host has `role="dialog"`, `aria-modal="true"`, and the accessible label `Command palette`.
- The search field is a combobox linked to a listbox of options.
- The active result is mirrored via `aria-activedescendant` and `data-editor-clone-command-palette-active` for deterministic testing.
- Mouse interaction prevents stealing the editable selection before command execution.
- Escape and successful execution return focus to the editable unless composition is active.

## Acceptance coverage

- Unit coverage validates config parsing, search scoring, built-in command filtering, feature flags, disabled command state, plugin/config contribution hooks, Ctrl+K opening, Arrow/Enter execution, command arguments, Escape focus return, and composition suppression.
- Browser coverage validates ClassicEditor integration for opening, searching/executing a formatting command, converting a block, and command-palette composition suppression.
- Clean-room note: no the reference editor vendor source, docs, or generated bundle was inspected for this slice.
