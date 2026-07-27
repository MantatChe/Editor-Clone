# Troubleshooting

## macOS Sequoia: `ERR_PNPM_EPERM` on `.claude/settings.local.json`

### Symptom

`pnpm install` fails with:

```
ERR_PNPM_EPERM  EPERM: operation not permitted, copyfile
'.../store/v10/files/<hash>'
-> '.../node_modules/.pnpm/<pkg>_tmp_<pid>/.claude/settings.local.json'
```

Recurs across multiple npm packages (observed in `nanoid@3.3.12`, `resolve@1.22.12`, likely more).

### Root cause (not a project bug)

macOS Sequoia (14+) "App Management" sandboxes file writes to a set of OS-protected paths, including `.claude/settings.local.json` (Claude Code's local config). Several npm package maintainers accidentally published their own `.claude/settings.local.json` along with their packages (they ran Claude Code in their dev repo and forgot to add it to `.npmignore`). When `pnpm install` tries to extract such a package, macOS App Management refuses to write any file at a path matching `.../.claude/settings.local.json`, regardless of the source — even though the package owner is the same user running `pnpm`.

Switching pnpm's `package-import-method` (copy / hardlink / clone) does not bypass — App Management is enforced at the path-write level, not the link-method level.

### Fixes, in order of preference

#### A. Grant your terminal "App Management" + "Full Disk Access" (one-time, recommended)

1. Open **System Settings → Privacy & Security**.
2. **App Management**: click the `+` button, add your terminal application (Terminal.app, iTerm2, Warp, Ghostty, Wezterm) AND the integrated terminal app of your IDE (Cursor, VS Code, etc.).
3. **Full Disk Access**: do the same for each of those apps.
4. Quit and relaunch your terminal / IDE.
5. Re-run `pnpm install` from a fresh shell.

This is the official Apple-blessed workaround. It is a one-time setting — you do not need to re-do it per project.

#### B. Use Docker / Devcontainer (fully bypasses macOS)

Run the entire dev environment in a Linux container. macOS App Management does not apply.

```bash
docker run -it --rm \
  -v "$PWD":/workspace \
  -w /workspace \
  node:22-alpine sh -c "corepack enable && pnpm install && pnpm test"
```

For long-term work, set up a `.devcontainer/devcontainer.json` (Cursor / VS Code Dev Containers) so every command runs inside Linux.

#### C. (Last resort) Pin individual offending packages via `pnpm.overrides`

Whack-a-mole strategy. As each offender surfaces in install logs, add an override to root `package.json`:

```json
"pnpm": {
  "overrides": {
    "nanoid@3.3.12": "3.3.11"
  }
}
```

Then re-run install. Expect to add 3-10 entries before the install fully succeeds (since multiple unrelated packages have the same issue).

This works but is fragile: any new transitive version with the same accidentally-shipped file will reintroduce the problem.

### Verification

After applying the fix:

```bash
rm -rf node_modules .pnpm-store
pnpm install
pnpm typecheck
pnpm test
```

All four should succeed. If `pnpm install` still fails on a `.claude/` path, the fix above has not taken effect — verify terminal app is in both Privacy panes AND fully relaunched.

### Permanent project-side mitigation (P0-S02 ownership)

Slice **P0-S02** will add `tools/scripts/preinstall-strip-claude.mjs` — a Node hook that runs before `pnpm install` and proactively patches the local pnpm store to remove any `.claude/` directories from package tarballs. This eliminates fix C's whack-a-mole problem.

(Why P0-S02 and not P0-S01: this script needs `yaml` and a few helpers that land in `@editor-clone/utils`. P0-S01 is intentionally minimal.)
