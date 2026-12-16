# Sheet fit and angular readout

Status · implemented for review. Author · Codex, 2026-12-16. Target · desktop and web ArrayModal.

A maker has one part and a sheet offcut. They should be able to enter width, height, uniform margin and clear gap, see the whole quantity including the source, and return to the existing rectangular spacing editor. The original is the first item, at the upper left of the usable area. No movement, sheet detection, nesting, rotation, automatic creation or remembered sheet dimensions.

- In `packages/core/src/web/app/components/dialogs/ArrayModal.tsx` expose an opt-in calculator for a single measurable flat vector. While calculating, suspend preview, offer Back and Apply. Back discards draft values from the array. Apply populates the ordinary fields and resumes existing preview. Only Create writes history. Display-unit pitch rounds up to field precision so clearance never shrinks. Let users see unused horizontal and vertical space or a negative shortfall. Block empty, singleton and over-limit results. Preserve existing canvas boundary warning, copy limits and confirmation.
- `arraySheetFit.ts` is pure. Cover exact fits (28 × 15 on 100 × 60, margin 5, gap 3 yields 3 × 2), a 0.01 reduction, nonfinite inputs and display rounding. The helper never mutates shared clipboard operations. Circular readout references the same offsets as creation.
- Verify in ArrayModal.spec.tsx including back, apply, partial, reverse and full turns. Future multi-object and rotary support need separate usability evidence.

## Shared rectangular array case

When a 20 mm source is replaced by a 30 mm source and pitch remains 22 mm, the existing total size summary also reports 8 mm of X bounding box overlap. Only axes with multiple items are checked. Never infer intersection of interlocking artwork, block a deliberate overlap, or reset a remembered interval. No extra mode or restore control. Covered in ArrayModal.spec.tsx.
