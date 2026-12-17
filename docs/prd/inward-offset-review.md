# Inward offset results

| Field | Value |
| --- | --- |
| Status | Implementation and regression checks, simon-third-batch |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Web and desktop editor |
| Owner area | Offset and preview |
| Related code | `packages/core/src/web/helpers/clipper/offset/{index,performOffsetAndUnionOperations}.ts` and `packages/core/src/web/app/components/dialogs/OffsetModal.tsx` |

## Summary and background

A small object can disappear from the offset result while another one succeeds. The output is a compound path. Its element count cannot answer which inputs contributed.

## Goals and scenarios

Keep Object → Offset, distances, corners, session defaults and valid single-click creation. Explain missing inward results where the operator adjusts the distance. Do not change offsets, select a subset, or add geometry to the design to explain the warning.

## Acceptance and test plan

1. Select a 28 × 15 mm plate and a 2 × 2 mm tag. Inward 1.5 mm gives one missing source out of two. Identify the tag by index and available name or ID. Explicitly creating the remaining result adds only the valid path with one undo step.
2. At 0.5 mm the warning clears. At 1 mm the smaller rectangle has no inner area. If neither has any inner area, keep the dialog open and allow adjustment.
3. With preview off, first Create on a partial result reveals the warning without committing. A second explicit click accepts it. Changing an input invalidates that approval. Cancel during computation leaves the original artwork.
4. Outward, including inputs merging into a single outline, keeps its normal flow. A source splitting into two inward paths still counts once.

## Design, data and compatibility

Use per-input contributions inside the existing Clipper pass. The counting unit is an element after the existing validation and group expansion. One compound input is counted once. Per-hole diagnosis and zoom are deferred. Hold the result only for the active settings. No project or protocol changes.

| Shared file | Callers and invariant |
| --- | --- |
| `performOffsetAndUnionOperations.ts` | `offset/index.ts` keeps the same offsets, error handling, termination and outward unions. |
| `offset/index.ts` | OffsetModal can reject a stale or unapproved result before insertion. Callers without the callback keep existing semantics. |
| `OffsetModal.tsx` | Edit menu and right panel use the same modal and original selection. The shared preview hook remains compatible with ArrayModal. |
| `app/lang/*.ts` and `interfaces/ILang.ts` | Existing tool panel callers retain all labels. |

## Rollout, risk and open decisions

Keep the announcement local to this panel. Verify individual contributions and review states in Jest and check the two-rectangle fixture on localhost. A warning must never claim that a missing inner path was cut or changed physically.

1. Whether to add canvas navigation for missing members depends on checking group transforms, selection and camera state separately.

## Recalculation with preview off

`validateAndPrepareOffsetData.ts` keeps the original sources alongside prepared geometry. A generated image, text or instance path can have a new ID on every computation. Use the original label, source indices and counts when checking a retry. `inwardSources.spec.ts` exercises an image with two successive temporary IDs.
