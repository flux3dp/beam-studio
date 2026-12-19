# PDF and Illustrator import reliability

| Field | Value |
| --- | --- |
| Status | Implemented locally. [macOS and web verification](../analysis/import-compatibility-results.md) complete for the listed cases. Native release packaging pending. |
| Author | Codex |
| Created | 2026-12-12 |
| Target product | Beam Studio desktop and web |
| Owner area | Editor file import and desktop conversion |
| Related code | `apps/app/src/implementations/pdfHelper.ts`, `apps/web/src/implementations/pdfHelper.ts`, `packages/core/src/web/helpers/api/pdfToSvg.ts`, `packages/core/src/web/helpers/api/utils-ws.ts`, `packages/core/src/web/app/svgedit/operations/import/handleImportFile.ts` |
| Companion PRD | [Vector import compatibility](vector-import-compatibility.md) |
| External repos | [pdf2svg](https://github.com/dawbarton/pdf2svg), [Poppler](https://poppler.freedesktop.org/). No protocol or backend changes. |

## Summary

Give each desktop conversion an isolated lifetime. Keep valid SVG results from converters that log warnings. Recover from the Intel-only converter on Apple Silicon when a native local tool is available.

## Background and current state

- `handleImportFile.ts` routes PDF and PDF-compatible AI through `pdfHelper.pdfToSvgBlob` and then through SVG import with source-layer grouping disabled. The previous desktop implementation used shared filenames in the OS temp directory and fetched the SVG via a URL. Tabs in `apps/app/src/node/tabManager.ts` run in separate web contents and can overlap those writes.
- `.github/workflows/app.cd.mac.yml` copies the same `apps/app/util/mac` into both app builds. The repository's executable and the installed app's executable are x86_64. Both fail to start on the arm64 test Mac with Darwin errno -86. The Windows directories contain libpoppler-49.dll. Library ABI numbers do not identify an exact upstream release.
- `apps/web/src/implementations/pdfHelper.ts` previously delegated conversion to `packages/core/src/web/helpers/api/utils-ws.ts`. It now calls `convertPdfToSvg` in `packages/core/src/web/helpers/api/pdfToSvg.ts`. Both clients pass the converted SVG to [the shared import pipeline](svg-preprocessing-v2.md). `importSvg/utils/uploadAndDivideSvg.ts` supports local preprocessing and FLUXGhost fallback. Single-layer import uses the same strokes and fills as color mode in `importSvg/utils/processOutputData.ts` but keeps them on one vector layer. Bitmap extraction is separate.
- `packages/core/package.json` and `pnpm-lock.yaml` resolve jsPDF 4.2.1. It produces Print and Cut PDFs in `packages/core/src/web/app/components/dialogs/PrintAndCut/{utils/exportPdf,calibration/exportCalibrationPdf}.ts`. The [jsPDF releases](https://github.com/parallax/jsPDF/releases) and registry were checked independently of input conversion.

## Goals and non-goals

Support simultaneous imports, pathless file objects, names containing spaces or non-ASCII characters and nonfatal converter diagnostics. Preserve vectors, first-page selection and physical dimensions. No raster fallback, generic PostScript AI reader, automatic software installation, new service, PDF export changes or release pipeline changes.

## Scenarios

1. Two document tabs import different artwork at the same time.
2. A converted file produces diagnostics, fails or is unreadable.
3. An Apple Silicon machine cannot execute the packaged converter.
4. A Linux machine lacks pdf2svg or receives a file with punctuation in its name.
5. On web, FLUXGhost reports a missing converter or the connection closes while another utility is active.

## Acceptance criteria

1. Use File → Import on `apps/web/cypress/fixtures/PDF.pdf` and `ai.ai` in separate tabs. The first retains its white-filled path and the second its dark-filled path before editor color mapping. Their viewports are 841.89 × 595.276 pt. A byte-backed File without an OS path must also work. Neither tab can reuse the other output. No conversion directory survives success or handled failure.
2. A successful converter reporting a warning may proceed only with valid SVG. Empty output, malformed output, a nonzero exit or timeout must stop before artwork insertion. Re-import a good file immediately afterwards.
3. On a Mac rejecting Intel binaries, use an already installed native converter when available. An ordinary document failure must never trigger a second conversion. With no compatible executable report a conversion error and leave the canvas alone.
4. On Linux, a missing converter yields the localized #825. Pass all file paths as process arguments, with no shell interpretation.
5. On web, return a readable FLUXGhost reason for conversion failures. Never display the word `undefined`. Close the conversion socket and finish a pending import on disconnect or timeout. A second operation must not steal the first operation’s response.

## Must not change

- `apps/app/src/implementations/pdfHelper.ts` — `handleImportFileUnlocked` in `packages/core/src/web/app/svgedit/operations/import/handleImportFile.ts` receives exactly one SVG Blob or an error string. Preserve its selection of layer options, unsaved-state updates, cancellation and progress handling. This is the only production caller.
- `apps/web/src/implementations/pdfHelper.ts` — `handleImportFileUnlocked` keeps the same result contract and layer options.
- `packages/core/src/web/helpers/api/utils-ws.ts` — `apps/web/src/implementations/pdfHelper.ts` is the sole PDF caller. Move it off the shared command listener. The following users continue to use the existing singleton unchanged.
  - `helpers/fonts/fontHelper.ts` — font selection and existence checks.
  - `helpers/device/framing.ts` — convex hull calculation.
  - `app/svgedit/operations/autoFit/findSimilarContours.ts` — contour grouping and matching.
  - `helpers/layer/layerToImage.ts` — layer image preparation.
  - `helpers/layer/full-color/splitColor.ts` — color separation.
  - `helpers/contour/detectContours.ts` — contour detection.
- The public helper interface, packaging workflows, Print and Cut, FLUXGhost commands and machine communication receive no PDF-specific edits.

## Design

Create one private OS temporary directory per conversion and copy the input asynchronously or write file bytes. Use fixed leaf names inside the directory and execute the packaged binary directly. Keep its library working directory. On Linux use the existing PATH command. Only when macOS rejects the CPU type, try the conventional Apple Silicon Homebrew pdf2svg and then pdftocairo if the former is absent. The latter explicitly selects page one and SVG output. Avoid a shell, runtime downloads and network fallbacks. Read results directly, bound process runtime, and remove the private directory in a finally block.

Web FLUXGhost 2.5.8 returns an error array when pdf2svg is absent. The shared handler only reads `info` and emits undefined. Use an isolated short-lived `/ws/utils` connection with the unchanged `pdf2svg <size>` handshake. Handle array and string error reasons, missing replies and connection loss. Release the socket and timer after every attempt.

## Data contracts

`PdfHelper.pdfToSvgBlob(File)` resolves to `{ blob }` with MIME type `image/svg+xml` or `{ errorMessage }`. No change to SVG units, document schema or file formats. Regular output uses the existing XML validation in SVG preflight. Validate warning-bearing output before accepting it.

## Performance and packaging

Use asynchronous file operations. Avoid reading the source into JavaScript when a native path is available. A temporary build of [pdf2svg 0.2.4](https://formulae.brew.sh/formula/pdf2svg), verified against the formula SHA-256, linked to local Poppler 26.06.0 and converted both fixtures on arm64. It is not a redistributable bundle. Release builds need relocatable, signed libraries, matching architectures and a cross-platform corpus run. No unsigned binary is added here.

## Rollout

Land the adapter with its tests. Rebuild and sign native converters in a separate packaging change, retaining the original binaries for rollback until physical dimensions and rendering pass on macOS and Windows.

## Open decisions

1. ~~Upgrade jsPDF for import compatibility?~~ Closed 2026-12-12. Export only, already at registry latest 4.2.1.
2. Select a pinned cross-platform Poppler baseline and signing process for the next desktop release.

## Risks and follow-ups

Stock arm64 Macs without Intel translation or an installed native converter still need an arm64 bundle. Different Poppler and Cairo versions can vary in glyph outlines, masks and gradients. Check fonts, clipping, embedded images and multiple pages before replacing packages. Web conversion requires the server-side utility.

## Test plan

1. Exercise overlapping inputs with independent outputs and cleanup. Compare the two real fixtures with the arm64 build and native fallback.
2. Cover stderr with good and bad output, missing output, nonzero exits and timeouts. Assert cleanup.
3. Simulate the Darwin launch error, unavailable fallback and ordinary failures separately. Exercise the real fallback where available.
4. Verify packaged paths on Windows and missing-command handling on Linux. Check unchanged SVG division in the editor.
5. Compare the same local FLUXGhost executable with and without pdf2svg on its PATH. Cover simultaneous requests, error variants, disconnect and timeout with a socket double.
