# Font Manager

| Field | Value |
| --- | --- |
| Status | Implemented and verified on Web, 2026-12-14 |
| Author | Astra / Codex |
| Created | 2026-12-14 |
| Target product | Beam Studio Web and Electron |
| Owner area | Editor · Text options |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/OptionsBlocks/TextOptions/`, `packages/core/src/web/helpers/fonts/`, `packages/core/src/web/app/stores/googleFontStore/` |
| External repos | `../flux-go` (410f228, read-only metadata source) |

## Summary

Make Chinese typefaces easy to find, compare with the current text, and apply without changing how a document records its fonts. Replace the Google-specific label at the bottom of the font menu with **更多字型** / **More fonts** and open **字型管理器** / **Font Manager**.

## Background and current state

- `helpers/fonts/googleFontsApiCache.ts` retrieves the FLUX ID Google Fonts feed. On 2026-12-14 the feed contained 1,970 families. `TextOptions/components/GoogleFontsPanel.tsx` checked only `subsets.includes(selectedLanguage)`. Just 16 carried the traditional Chinese download subset. All 68 members of flux-go's Hant list were present.
- `../flux-go/src/google-hant-families.json` records Google's script results on 2026-09-22. These include Japanese and Hong Kong downloads with varying character coverage. `font-catalog.ts` combines that catalog with Beam faces, reviewed Chinese names, Japanese names and style rules. `font-categories.ts` applies a mood threshold of 50, merges two pairs of moods in Chinese and hides regional variants in Chinese. That leaves 51 Google families in its usual Chinese view.
- `helpers/fonts/webFonts.ts` already supplies Beam web faces and filters hidden and incompatible entries. `TextOptions/index.tsx` resolves a local or Beam family before Google, registers fonts, updates history and creates undoable changes. `TextOptions/utils/getGoogleFontsPreviewText.ts` prepares up to 30 graphemes for one selected text.
- `TextOptions/components/FontPreview.tsx` previously used English samples for all non-code fonts. The panel prefetched 40 families at a time and offered only the five Google classifications. Search opened a second list duplicating the main results.

## Goals and non-goals

1. Start from the same reviewed labels, categories and Chinese coverage as flux-go, while keeping all previously searchable families.
2. Keep the design focused on finding and applying a typeface. Make outcomes, primary action, count, selected state, connection state and clearing filters explicit.
3. Preserve the current preview, editing, font delivery and export paths. Installing OS fonts, managing licenses, favorites, shipping font binaries, and changes to FLUX ID or flux-go are outside this release.

## Scenarios and acceptance criteria

| ID | Steps | Expected outcome and edges |
| --- | --- | --- |
| A | Select a text object on the canvas, open its family dropdown and choose More fonts by mouse or keyboard. Repeat in Traditional Chinese. | The bottom action reads 更多字型 in zh-TW and opens 字型管理器. English shows Font Manager. Cancel, Escape and the close control leave text unchanged. Desktop focus returns to the family control. |
| B | In zh-TW choose 繁體中文. Search for 粉圓, Huninn, 霞鶩文楷, 禪圓黑體 and Zen Maru Gothic separately. Compare a regional edition such as Noto Sans HK. | Both scripts find the same family. Show a reviewed primary name and the original family for disambiguation. Include the 68 Hant families present in the feed plus explicit TC subsets and eligible Beam faces. TC editions lead, regional editions remain discoverable. A partial character set is never a promise of complete coverage. |
| C | Choose 黑體, 圓體, 明體/宋體 and 書法 in turn. Check Huninn and Iansui. Try 可愛 and 商務, then Latin, Serif and a search with no match. | Style and mood groupings match flux-go. Huninn is rounded and Iansui is calligraphic. Filters combine with search and language. A repeated category click clears that category. Counts reflect displayed families. Reset restores all results without clearing preview text. Exclude color fonts and icon families. |
| D | Open with one text, multiple texts, or text on a path. Edit the sample with an IME, type a space, then clear it. Scroll and narrow the window. | Preview starts with the selection or a language-appropriate sample. Editing never invokes canvas actions, changes filters or applies a font. Show the fallback warning for custom previews and Chinese coverage. Only visible rows and a small overscan request previews. Controls stay reachable at laptop and narrow widths. |
| E | Pick a row with mouse, Space or Enter. Press Select. Undo and reopen. Repeat with a Beam web face, an expired feed, and offline. | Selection is visible and confirmed explicitly. The original family reaches the existing editor, history and undo. Beam-only choices skip Google requests. Empty results, unavailable service and offline state are distinct. A failed request cannot cause an automatic retry loop. |
| F | Scroll through several previews on a slow connection. Edit the sample while a font is loading and scroll away and back. | Each pending sample has a quiet loading cue. The name, selection state and row height stay stable. The cue clears only for the current face and sample. Cached fonts do not flash a spinner. Failed loads end in a message. Reduced motion keeps a static cue. |
| G | Compare the filters in Traditional Chinese and English, then switch to another locale. Repeat at phone width. | Use the matching FLUX Go letterforms for the style and mood labels. Keep localized text for screen readers and when artwork is unavailable. Only Chinese interfaces offer the four Chinese styles. All locales can still find Chinese fonts by language or name. |

## Must not change

Paths below are relative to `packages/core/src/web/` unless noted. The manager's own panel, previews, data hook, styles, metadata and specs are feature-owned.

- `app/components/beambox/RightPanel/OptionsBlocks/TextOptions/index.tsx` and `index.module.scss`
  - `app/components/beambox/RightPanel/OptionsPanel.tsx` desktop object options — keep single/multiple selection, style and weight selection, recent fonts, missing-glyph warnings, text paths, undo and existing editor callbacks intact.
  - `app/components/beambox/RightPanel/OptionsPanel.tsx` mobile object options — keep existing family choices and recent fonts usable and retain selection on dismissal.
- `app/actions/dialog-caller.tsx` (only `showGoogleFontsPanel`)
  - TextOptions — open only one instance, deliver the canonical family once, pop once and restore focus once after closing.
- `app/lang/*.ts` and `interfaces/ILang.ts` (only `google_font_panel`)
  - TextOptions — preserve the dropdown's activation behavior and localized label.
  - GoogleFontsPanel and FontPreview — preserve translated style-count placeholders, custom preview and offline/error copy.
  - useGoogleFontData — keep the five existing category keys available.
- `apps/web/cypress/e2e/right-panel/google-fonts-panel.spec.ts`, `google-fonts-live.spec.ts` and `search-font.spec.ts` (repo root) — preserve coverage of opening, searching, previewing and applying with fixture and live data, including the existing family dropdown search.
- `apps/web/cypress/fixtures/google-fonts.json` (repo root)
  - google-fonts-panel.spec.ts — keep existing synthetic families and all their metadata and add Klee One as a Japanese-subset case.

## Design

Use a draggable dialog with a typographic title and native close action. On desktop use a narrow scrolling filter column and wider comparison area. Group language, Chinese type styles, moods and the five technical categories with compact wrapping buttons. Avoid hiding language access behind a second dialog. At 680 px and below replace the buttons with a grouped selector beside the language selector. Keep the current selection and actions in view. A mouse or trackpad user starts with focus in search. Changing filters clears the selection to prevent confirming a hidden family.

Use one live search field and a separate preview field. The result list itself provides search feedback. Align samples, family names, style counts and selected checks consistently. Distinguish focus from selection with a visible outline. Keep the result count and reset reachable when the list is empty. Traditional Chinese users see Traditional Chinese families first without needing to remove a filter before searching across languages. Use 語言之美 as the shared Traditional Chinese sample. Keep neutral UI text independent of the sample face.

Track the mounted preview's stylesheet and then its actual sample through the browser font loading API. A slow font must never block neighbouring rows. Reuse the in-flight stylesheet on remount or when text changes. Ignore stale results from superseded samples. Loading cues, custom type on category buttons and inactive/selected colours must also work without motion.

Use FLUX Go's pre-rendered English and Traditional Chinese headings. Load only the relevant local artwork when the manager opens. Never fetch a complete font just to draw a category. Keep native translations for other languages or differing Simplified Chinese characters. A label's typography never becomes a filter key.

## Data contracts

- Generate a compact snapshot from flux-go's reviewed catalog. Store names and membership only. Use canonical family keys for the API, font CSS, store, history and SVG. Aliases are lookup/display strings.
- Include a family only when the live Google feed or Beam's currently available catalog can serve it. Merge equivalent menu entries, retaining the canonical selection target. Include future Google subset matches. Never infer TC coverage from every Japanese font. Honor Beam's audited coverage exclusions.
- Keep Google sans-serif, serif, handwriting, display and monospace. Import flux-go's four Chinese styles, explicit heading tags, cute rule and 18 feelings at score ≥50. In Chinese merge playful into cute and excited into happy. Keep regional families searchable even when flux-go de-emphasizes them.

- The heading assets come from `flux-go/assets/font-{feeling,zh}-headings.json`. Refresh the two local files with the catalog sync script. Limit use to the filter controls. The source currently omits three contours across Innovative and Sophisticated. The manual sync downloads their two original Google typefaces to regenerate those labels until the source is fixed. The bundled labels require no font download.

## Performance and packaging

The generated snapshot `packages/core/src/web/helpers/fonts/fontCatalog.generated.json` measures 104,452 bytes (about 22 KiB gzipped). To refresh it manually in a checkout alongside flux-go with its dependencies installed, run `node --import ../flux-go/node_modules/tsx/dist/loader.mjs tools/sync-font-catalog.mjs` from the Beam Studio root and review the generated diff.

Keep the snapshot local to Beam Studio. No build or runtime access to flux-go, copied font files, new endpoint or dependency. Use a virtual list to mount previews and the existing Google font store to upgrade a chosen face. Filter cached data without refetching it.

## Rollout

1. Record the source comparison and acceptance contract. Generate and test the metadata and alias lookup.
2. Update the dropdown, manager, translations and preview behavior together on Web and Electron.
3. Run focused tests, inspect the live feed and verify interaction on a running development build before release.

## Open decisions

1. ~~Hide the same regional editions as flux-go?~~ 2026-12-14 — retain them after the primary choices to preserve existing Beam searches.

## Risks and follow-ups

A script match can lack individual glyphs. Keep the preview fallback hint and existing editor missing-glyph indicator. Refresh the snapshot when flux-go changes names or classifications. Newly published fonts remain available via API metadata between refreshes. Recheck long translations at small widths.

## Test plan

Measured on 2026-12-14 with the current feed. The existing color/icon exclusions leave 1,944 Google families. The zh-TW web build returned 133 Traditional Chinese choices, including all 68 Google matches. The remaining 65 were available Beam web families. Totals may differ with catalog revisions, locale and Electron font compatibility. All 97 reviewed Chinese family labels matched the reference. The Traditional Chinese filter returned 42 Hei, 14 rounded, 30 Ming / Song and 14 calligraphic families. Categories can overlap and some families have no style tag.

All 265 tests in 25 targeted Jest suites passed, as did 14 Chrome Cypress tests across the fixture, live service and dropdown search suites. Manual checks covered applying Klee One and GenSenRounded TW, toolbar undo, keyboard focus, Escape and cancellation. At a 393 px viewport, the mobile menu opened the manager and returned to the editor with Huninn selected. Both development bundles compiled. Native Electron interaction and physical touch input remain unverified.

- A, E — dropdown and panel Jest interactions plus Web Cypress fixture and live paths. Confirm dismissal and canonical selection.
- B, C — compare membership with the source catalog, check title/alias lookup, missing families, audited exclusions, regional ordering, merged moods, and icon filtering.
- D — preview and selected-text Jest tests, keyboard and IME isolation, manual scrolling and viewport checks.
- E — simulate loading, empty, retry, offline and selection failures. Verify the editor still owns font registration and history.
- F, G — exercise delayed and rejected requests, changes to the preview sample, localized labels and compact filters. Verify real font requests with a delayed response in Chrome.
