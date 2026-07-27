# Adversarial Reviewer Reports

This directory holds the committed output of every §4B Adversarial Reviewer Pass (see `PROMPT-MANUAL.md` §4B).

## File naming

```
P{phase}-S{slice}-r{round}.md
```

Examples:

- `P0-S01-r1.md` — first reviewer round for slice P0-S01
- `P0-S04b-r2.md` — second reviewer round for the OT minimum-viable slice (the first round was BLOCKED and required rework)

## Self-review (`-self.md`) vs adversarial (`-rN.md`)

- **`-rN.md`** (required for merge): §4B adversarial reviewer output. Primary audit artifact.
- **`-self.md`** (required by default): §4A writer self-review. May be waived under `PROMPT-MANUAL.md` §4A.4 fast-slice rules — see `PROCESS-DEBT-P1-P3.md` for historical waivers.

## Why these reports are committed to git

1. **Audit**: the quarterly compliance reviewer (per `LICENSE-POLICY.md` §9.1) reads samples to detect rubber-stamping patterns.
2. **Learning corpus**: across many slices, reviewer findings reveal recurring writer mistakes — these inform updates to the architecture book and the slice template.
3. **Provenance**: confirms that §4B was actually run and not skipped.

## Required file structure

Every report follows the exact template in `PROMPT-MANUAL.md` §4B.4, starting with the heading line `# Adversarial Reviewer Report for P{phase}-S{slice}`.
