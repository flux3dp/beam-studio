# SVG preprocessing comparison

## Install the verified CI build

The [Swiftray workflow](https://github.com/flux3dp/swiftray/actions/runs/49013754656) builds source changes and uploads the matched loader, binary, version, commit ID and checksums for 30 days. Use an authenticated GitHub CLI with access to the repository. Verify the expected commit before loading the module. For a newer build, change the run ID, artifact name and commit together.

```sh
out=$(mktemp -d)
gh run download 49013754656 -R flux3dp/swiftray -n swiftray-wasm-2.3.0-f867a526ab57 -D "$out"
(cd "$out" && shasum -a 256 -c SHA256SUMS && test "$(cat COMMIT)" = f867a526ab57d60f780d63e07c35c63f53eb505c) &&
  node tools/svg-preprocessing/sync.mjs "$out" &&
  node tools/svg-preprocessing/sync.mjs --check
```

## Check the bundled projects offline

Use Node 24, the installed pnpm dependencies and Chrome. Launch from the Beam Studio root. Use `CHROME_PATH` to select an installed browser. These commands do not require Ghost, a running editor or a machine. Each produces a JSONL run header followed by one result per file.

```sh
out=$(mktemp -d)
node tools/svg-preprocessing/verify-templates.mjs --output "$out/projects.jsonl"
node tools/svg-preprocessing/verify-templates.mjs --greedy --output "$out/greedy.jsonl"
node tools/svg-preprocessing/verify-templates.mjs --examples --output "$out/examples.jsonl"
node tools/svg-preprocessing/verify-templates.mjs --stamps --output "$out/stamps.jsonl"
```

The default checks the entire FLUX Picks catalog against disk, validates the decompressed files, exercises both SVG division modes and replays each original canvas independently. Use `--only 'acrylic-monstera-plant/'` for a focused rerun. Use `--catalog /other/beam-studio` to point at another checkout's assets and manifest while keeping the current engine. The 26 flat examples use the stored project layers directly, including print charts, material tests and focus probes. The eight Promark examples require the native galvo path. The stamp run also checks the runtime borders of intentionally empty SVG frames. See the [2.3.0 verification report](../../docs/analysis/wasm-template-verification.md).

## Refresh the local engine

Build the standalone target using `src/svg_preprocessor/README.md` in the Swiftray checkout. From the Beam Studio root, copy the matching loader and binary, regenerate the cache key, then check the actual packaged files. Repeat the sync after editing the worker as the key covers all three assets.

```sh
node tools/svg-preprocessing/sync.mjs ../swiftray/build/svg
node ../swiftray/src/svg_preprocessor/test.mjs packages/core/src/web/assets/assets/svg-preprocessing
node tools/svg-preprocessing/sync.mjs --check
```

The Swiftray source version lives in `src/svg_preprocessor/VERSION`. The sync tool loads the compiled module in Node, verifies its exports, reads its semantic version and generates `helpers/svg-preprocessing/revision.ts`. About uses these constants without booting a worker. CI and release workflows use `--check` to reject a stale version or a mismatched loader, binary or worker. Keep LF endings on the two modules.

### Verify the emitted runtime

After the corresponding builds, check both the source revision and the copied files. This catches any later bundling step that rewrites the loader or worker. Run each command from the repository root.

```sh
node tools/svg-preprocessing/sync.mjs --check apps/web/dist/assets/svg-preprocessing
node tools/svg-preprocessing/sync.mjs --check apps/app/public/assets/svg-preprocessing
```

## Check the shared path planner

Since 2.2.0, the worker accepts flat layers containing a mixture of unfilled paths, filled outlines and embedded PNGs. The 2.3.0 revision also handles JPEGs and flat print layers for Ador and beamo II. Preserve the native order of cuts, fills, then bitmap placements within each pass. The desktop and browser share Swiftray `path-utils.cpp` and `raster-utils.cpp`. The [engraving comparison](../../docs/analysis/wasm-path-parity.md) documents the mixed test, its native reference and scanline conventions. No private sample file is required for the regression tests. Run the PathPreview Jest tests in band and the Swiftray ABI suite above for synthetic coverage.

Use [the path parity report](../../docs/analysis/wasm-path-parity.md) for the reference setup and capture instructions. Given an existing group of captured desktop outputs, use a new empty output directory for a hardware-free replay. The check compares motion type, sequence, endpoints and speed in native job records with browser preview records. It does not compare job bytes or firmware timing.

```sh
node tools/svg-preprocessing/compare-paths.mjs --check --replay /path/to/reference --output "$(mktemp -d)/replay"
```

## Compare with the installed divider

Run from the Beam Studio root with the repository's dependencies installed, Node 24, Chrome, and the installed application's FLUXGhost service running. The tool resolves Playwright and esbuild from the local pnpm store. Set `CHROME_PATH` to use a specific executable. The default binary on macOS is Google Chrome. The test server listens on the loopback interface and serves only the test bundle, SVG and glyph tracing workers, engine and two bundled fonts.

Start the page in one terminal.

```sh
node tools/svg-preprocessing/serve.mjs
```

Run the measurements in a second terminal. Set `--port` to the installed Ghost port. The example uses 56530. The runner uses only the parser WebSocket and never sends a machine task.

```sh
out=$(mktemp -d)
node tools/svg-preprocessing/run.mjs --port 56530 --cold 5 --repeats 9 --output "$out"
node tools/svg-preprocessing/summarize.mjs "$out"
node tools/svg-preprocessing/reference.mjs "$out"
node tools/svg-preprocessing/verify-worker.mjs
```

- `--baseline` skips WASM and builds the editor preflight alone. It needs no test page.
- `--page http://127.0.0.1:8797/svg-preprocess-test.html` selects the comparison page. The server rebuilds the bundle on navigation. Keep the checkout and assets fixed throughout a run.
- Omit `--input` for the 114 local cases. Add `--input <directory>` to include the eight offline exports described below.
- `--only line,inkscape-css,bitmap-offset,gradient` runs selected IDs from `corpus.mjs`. The runner still measures the line first on fresh pages unless `--cold 0` is set.
- `--cold 0 --repeats 0` runs a single correctness pass. Positive repeats apply to the selected benchmark IDs in `run.mjs`. The initial call for each case is excluded from warm samples.
- For more stable timing, use `--cold 30 --repeats 30`. Each cold run creates a new browser context, loads the engine again and opens a new connection to the running Ghost service. The WASM is served without compression or caching. The OS file cache and browser process stay warm.
- Choose a fresh output directory each time. The result includes `environment.json`, `results.jsonl`, original SVGs, prepared inputs, named part metadata and SVG or PNG files. The second command generates `summary.md`. Keep external artwork and measurement output outside the repository.

## Archived exports

For the larger run, place six SVGs in the input directory. Use `Affinity.svg`, `CorelDRAW.svg`, `CorelDRAW2.svg`, `Illustrator.svg`, `Illustrator-Inkscape.svg` and `svg-net.svg`. Include `PDF.pdf.svg` and `ai.ai.svg`, the first-page output of the audit's pdf2svg 0.2.4 conversion of `apps/web/cypress/fixtures/PDF.pdf` and `apps/web/cypress/fixtures/ai.ai`. Different versions or builds can change the bytes. The runner checks all eight SHA-256 hashes before upload and does not download artwork.

## What the report measures

Both paths receive the same UTF-8 SVG from the shared preflight for the requested mode. The runner accounts for every Ghost upload. A fallback is timed from the initial WASM routing attempt to the actual result from a second Ghost request. It is grouped separately from local results. The summary distinguishes local artwork, its traced-text subset and confirmed blank sources. A blank result means no artwork was inserted.

The inspection runs after timing. It decodes SVG and PNG parts with Chrome, compares same-named parts at a shared scale and reports viewport, drawable count, pixel, bitmap-offset and selected stroke differences. Each image is fitted to a 640-pixel longest side with the same scale for a pair. A missing nonempty part scores 100% even when its geometry moved to a different part. The [comparison report](../../docs/analysis/svg-preprocessing-comparison.md) describes the limitations.

The separate `reference.mjs` command compares the existing artifacts to Chrome's rendering of the original SVG for the clip, mask, pattern, local text and two Montserrat cases. It embeds the bundled Medium face into the two references and writes `reference.json`. It skips cases without a native result.

The runner exits unsuccessfully on an import error, malformed result, unexpected legacy upload or changing route during repetitions. The summary flags a missing or mixed engine revision and incomplete measurements. Differences in artwork are reported for inspection and need separate assessment in the editor.

The worker check uses the standalone test page, accepts a loopback URL as its first argument and does not need FLUXGhost. It verifies travel and cutting records through 12,288 subpaths, rejection of 12,289 subpaths and recovery after a failed download.
