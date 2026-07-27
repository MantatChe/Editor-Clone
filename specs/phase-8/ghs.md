# P8-S01 — General HTML Support (GHS)

**Status:** forward

**Architecture:** Ch. 7.2, Ch. 3.2 (Schema), Ch. 10 **R7**

## Behavior

Runtime-configurable allow/disallow rules preserve arbitrary HTML the editor does not natively understand by storing unrecognized outerHTML in model **`htmlContent`** (or equivalent ghost attribute pattern per Architecture Ch. 7.2).

## Schema additions

- Extend standard elements with optional **`htmlContent`** attribute for preserved snippets.
- Strict default deny; integrator opt-in for permissive modes.

## Allowlist policy

Configuration-driven triple: `{ elements, attributes, classes, styles }` with explicit deny wins.

## Round-trip contract

Unknown-but-allowed element:

```
setData(input) → getData() === input
```

for fixtures in `tests/fixtures/ghs/`. Known features (P1–P6) still round-trip through native converters, not ghost storage.

## P3 / P5 interactions

- GHS must not wrap native `list`/`table` model nodes; native converters take priority (consumable priority `highest`).
- Invalid trees rejected by schema check at runtime (Ch. 10 R7 mitigation).

## Out of scope

- Script execution or sandbox bypass.

## References (Class A only)

- Architecture Ch. 7.2, Ch. 10 R7
