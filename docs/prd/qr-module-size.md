# QR module size in the code generator

| Field | Value |
| --- | --- |
| Status | Implemented and covered by automated tests |
| Author | Beam Studio product engineering |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and desktop |
| Owner area | Generators |
| Related code | packages/core/src/web/app/components/dialogs/CodeGenerator/{index.tsx, QRCodeGenerator.tsx, QRCodePreview.tsx, qrMatrixSize.ts, svgOperation.ts, sizeUtils.ts} |

## Summary and background

Changing error tolerance can change the number of modules along each edge. The preview in QRCodePreview.tsx fits the available screen space at any side length. The import in index.tsx scales both dimensions to the chosen side length. Show the physical estimate under Error Tolerance so a designer can adjust the size before importing.

## Goals and non-goals

Show one estimate for the current static QR code. Remind the designer to test scan at the final size. Leave encoding, comparison tools, material recommendations and scan verification outside this change.

## Scenarios and acceptance criteria

1. Open Generators → QR & Barcode Generator. Enter https://flux3dp.com at 30 mm. Selecting 7% shows 25 × 25 and approximately 1.20 mm per module. Selecting 30% shows 29 × 29 and approximately 1.03 mm. Invert and preview zoom leave each measurement unchanged.
2. Change the side at 7% to 60 mm to see 2.40 mm. In an inch document a 1 inch code with 25 modules along one side shows 0.0400 in. Round only the displayed result.
3. Clear the text or side length, enter an invalid side, select Barcode, or enable Variable Text on a supported machine. The previous estimate disappears. A valid static QR restores the estimate. Unknown, transformed or padded geometry never displays a measurement.
4. Use Import to Canvas or Cancel as before. Import scales the code with one undo entry. Cancel leaves the document unchanged.

## Must not change

- CodeGenerator/index.tsx — app/actions/dialog-caller.tsx and app/components/Generators/generators.config.tsx keep the same entry, controls, defaults, remembered settings, import, cancellation and undo behavior.
- CodeGenerator/QRCodePreview.tsx and svgOperation.ts — the generator and helpers/variableText.tsx keep the same SVG, stored props and normal or inverted import behavior.
- packages/core/src/web/app/lang/*.ts and interfaces/ILang.ts — the QR generator uses the additional labels. BarcodeGenerator.tsx retains the existing inversion label and all other callers keep their current strings.

## Design and data contracts

Use the existing validated side in millimeters. Read the foreground runs from the rendered QR SVG, checking the square module grid against the corner markers, background and viewBox. The normal foreground and the inverted background both cover the full square. Divide the side by the module count, convert to document units and display read-only text. Store no derived data on canvas elements or in settings.

## Performance and rollout

Read the local path when the encoded content, error tolerance, inversion or eligibility changes. Use the last verified count for edits between valid side lengths. Avoid a second encoding, screen measurements, network calls or new dependencies. Deliver the hint and regression tests together.

## Open decisions and risks

1. No open decisions. A future SVG renderer may produce a different path syntax. Omit the estimate in that case and review the new format before restoring it.

## Test plan

A local cross-check matched the encoded grid for 120 inputs × 4 levels × 2 color modes, including a completely light row in the code for “1”. Jest checks the real rendered matrix, unit conversion, invalid states and unsupported geometry for scenarios 1–3. Cypress exercises the existing controls and output. Existing code generator import, history, cancellation and SVG tests cover scenario 4.
