# Editable lettering in generated designs

| Status | Owner | Updated | Scope | Related code |
| --- | --- | --- | --- | --- |
| Implemented | Editor | 2026-12-14 | Core, Web and Electron | `RecipeGenerator`, `Generators/Projects`, `KeyChainGenerator`, `StampGenerator`, `helpers/generator` |

## Goal and limits

Keep an independent inscription editable after inserting a design. Preview and size validation can still use font outlines. Do not change the topology of welded signs, emboss unions, stamp knockouts or inverted stamp faces. Their letters form material boundaries. Keep 3D extrusion sources, cut paths, generated artwork with no source text, and downstream job conversion unchanged.

## Acceptance and design

1. Generate a nameplate or a coaster with a nonempty inscription. Pick the inscription and edit the characters using the normal text editor. The original face, scale and baseline match the fitted preview. Blank inscriptions create no text. Missing glyphs still prevent import.
2. Generate multiple labels including repeated names and serial numbers. Each line or number is independently editable in its own location and only once. Sheet visibility, motif geometry, holes, cut order and kit registration survive insertion.
3. Insert an engraved keychain or positive stamp with straight or curved text. Preserve spacing, the template guide, size and mirroring. Insert it twice and edit one copy. No guide may reference the other copy or be cut separately.
4. Enable Text on a static barcode. The bars remain geometry and its caption is independently editable. Changing this caption does not regenerate the bars. Keep variable barcodes together so data replacement updates the entire code. Inverted barcodes retain the negative space.
5. Undo the whole insert and redo it. Verify text, layers and guides return together. A failed recipe insertion still rolls back. Existing projects open without migration.

Keep preview paths for existing geometry callers. Carry source text and fitting information alongside the build, scoped to that build. Materialize editable text only on insertion using native text and curve conventions. Give paths and text the same placement offset and history batch. Reuse existing SVG attributes. No server change or rollout flag.

## Regression checks

| Change | Callers and invariant |
| --- | --- |
| Recipe build and geometry | Projects, coaster and nameplate dialogs keep preview, fit checks and cut paths. Model slicer and layered cutting still accept path-only plans. |
| Generator export | Keep path-only callers, current-layer color, history, selection and relative placement. Keep stamp and keychain preview state reusable. |
| Code Generator | Keep QR behavior, physical dimensions, variable replacement with hidden imports and inverted silhouettes. |

Run focused in-band tests for geometry, insertion and history, then inspect the development bundles. Browser font metrics may vary by installed face. Recheck editable text after a font substitution.

## Verification

On 2026-12-14 local Chrome inserted native text for a nameplate, a mirrored stamp, a multiline keychain, static barcode captions and ten labels across three polygon box sheets. The nameplate appeared centered and the inspector used its caption as its default name. Unit tests cover repeated tickets, rotated ruler text, label placement, independent hidden curve guides, stroke-only cuts, rollback and barcode XML escaping. Long positive stamp inscriptions shrink uniformly to fit their guide in both the preview and the inserted text. Inverted faces keep their original vertical compensation. No physical cutting was performed.
