# PRD: Remote web font catalog — add web fonts without an app release

| | |
|---|---|
| **Status** | Implemented — flux-id #701 (backend) and beam-studio #1073 (client), both merged 2026-12-01; all decisions settled 2026-11-30. Tested on staging 2026-12-01: S1–S7 on web, convert to path on desktop (fontkit). Pending: production deploy of #701, first production publish. Bundled fonts imported into the production catalog 2026-12-02 (§14: flux-id #703, beam-studio #1078; 186 files, 128 families, verified field by field); M4, removing the bundled list, open |
| **Author** | Product, with Claude Code |
| **Created** | 2026-11-30 |
| **Translation** | [remote-web-font-catalog.zh-tw.md](remote-web-font-catalog.zh-tw.md) — English is canonical |
| **Companion PRD** | [backend.md](backend.md) — flux-id models, admin validation and preview generation, endpoint |
| **Target product** | Beam Studio web and desktop (both list and use the web fonts) |
| **Owner area** | Fonts, flux-id `beam_studio` app |
| **Related code** | `packages/core/src/web/helpers/fonts/webFonts.ts`, `fontPreviewSrc.ts`, `fontNameMap.ts`, `fontHelper.ts`, `fontInitialization.ts`, `googleFontService.ts`, `monotypeFonts.ts`; `app/actions/beambox/font-funcs.util.ts` (`loadWebFont`); `app/stores/googleFontStore/utils/detection.ts`; `app/svgedit/operations/import/importBvg.ts`; `app/actions/beambox/beambox-init.ts` |
| **External repos** | `../flux-id`: `fluxid/apps/beam_studio/` (`models/monotype.py`, `views/monotype.py`, `admin.py`, `storage.py`) |

---

## 1. Summary

Adding a web font today is a code change plus manual S3 work: upload the files to `beam-studio-web/fonts/`, hand-make a path-only preview SVG, upload it to `font-preview/`, then edit three TypeScript files and ship an app release. The November 2026 batch (22 files, 14 families, commit 714b5682b) took exactly that path — including handing an AWS access key to the person doing the upload.

This PRD adds a **remote catalog** the app fetches at startup, caches locally and merges on top of the bundled list: the fonts in `webFonts.ts` stay where they are, and catalog fonts are **additional** (§11 decision 4). A new font then reaches users as soon as it is published, with no release. The catalog is served by a **flux-id endpoint with a Django admin page**, mirroring the Monotype font list flux-id already serves; §7 keeps the comparison with a JSON manifest on S3 that led to that choice.

## 2. Background & current state

### 2.1 Where the list lives

- `webFonts.ts` — a static `WebFont[]` (`family`, `fileName`, `postscriptName`, `style`, `weight`, `italic`, `supportLangs`, optional `fontkitError`). At module load it builds `allFontNames` (`webFonts.ts:1605`) and injects `@font-face` rules for the families in `font-history` (`applyByFontNames`, `webFonts.ts:1661`).
- `fontPreviewSrc.ts` — `family → preview SVG URL` on `beam-studio-web/font-preview/`. Read through `fontHelper.getWebFontPreviewUrl` (`fontHelper.ts:345`).
- `fontNameMap.ts` — `family → display name` (e.g. `'Pop Gothic CJK TC': '大波浪圓體'`). Read only by `fontHelper.ts:12`.

### 2.2 Where the bucket URL is hard-coded

All three build `https://beam-studio-web.s3.ap-northeast-1.amazonaws.com/fonts/${fileName}`:

| Site | Purpose |
|---|---|
| `webFonts.ts:1625` (`applyStyle`) | `@font-face` for on-canvas rendering |
| `fontHelper.ts:252` (`getWebFontAndUpload`) | Web: download the file and push it to the machine's `fontDirectory` (`/usr/share/fonts/truetype/beam-studio/`) before text-to-path; the machine then resolves the font by **family name**. Only used by the machine converter: fontkit is the default text-to-path converter on web and desktop (`font-convert` `'2.0'`, `beambox-preference.ts:44`, `font-funcs.ts:842`); the machine converter only runs with the older `'1.0'` setting or as the fallback when fontkit fails |
| `font-funcs.util.ts:102` (`loadWebFont`) | Desktop and web: fetch the file for fontkit (glyph checks, and text-to-path — the default converter on both). Honours `font.url` when set (`font-funcs.util.ts:95`) |

### 2.3 Who reads the list synchronously

The list is consumed at import time or in sync code, before any network request could finish:

- `fontHelper.ts:34–35` — `getFonts()` at module load builds `visibleFonts` / `allFonts` (the font menu and `postscriptName` lookups).
- `fontInitialization.ts:28` — `initializeAllFonts`, called from `beambox-init.ts:58` at startup.
- `detection.ts:51` — `isWebFont(family)` → `isLocalOrWebFont`, which decides whether a family is a Google font. Its callers are the dangerous ones:
  - `googleFontService.ts:37` `cleanGoogleFontsFromHistory` — when **offline**, rewrites `font-history` to keep only families `isLocalOrWebFont` recognises. An unrecognised remote font is **permanently dropped from history**.
  - `googleFontService.ts:88` `applyGoogleFontFallbacks` — when **offline**, on file open (`importBvg.ts:327` → `loadContextGoogleFonts`), **rewrites `font-family` and the postscript attributes** of every text whose family it does not recognise. An unrecognised remote font in a user's file is silently replaced.
  - `googleFontStore/index.ts:139` — online, unrecognised families are requested from Google Fonts (a wasted request, no data loss).

### 2.4 Precedent: Monotype is already a remote list

- Client: `monotypeFonts.getAvailableFonts` (`monotypeFonts.ts:81`) fetches `api/beam-studio/monotype/fonts?lang=` from flux-id; `fontHelper.getMonotypeFonts` (`fontHelper.ts:40`) merges the result into `allFonts` / `visibleFonts` / `previewSourceMap` and emits `GET_MONOTYPE_FONTS` so the menu refreshes (renamed `FONT_LIST_CHANGED` by #1073: both listeners already treated it as "the font list changed").
- flux-id: `beam_studio/models/monotype.py` `Font` (`font_id` unique, `family`, `italic`, `style`, `weight`, `fileName`, `postscript_name` unique, `preview_img` uploaded through `BeamStudioWebStorage` to `beam-studio-web/font-preview/monotype/`, `supported_lang` M2M `Locale`, `enabled`), `FontAdmin` (`admin.py:94`), `FontList` view (`views/monotype.py:24`). Files themselves are proxied from Monotype's API behind a FLUX+ check (`DownloadFont`), so the model is Monotype-specific.
- flux-id already writes to the same bucket: `BeamStudioWebStorage` (`storage.py`, `default_acl = 'public-read'`), and its test settings point to `beam-studio-web-test` (`settings.py:402`).

### 2.5 What adding the November batch actually took

1. Upload 22 files with an AWS key (key shared in chat, then deactivated).
2. Generate 14 path-only previews with fontTools (an `<img>` SVG cannot load an external font, and embedding the font would cost megabytes).
3. Verify every `family` / `postscriptName` against the font's name table (ID16 or ID1, ID6) — saved files, the font menu and the machine converter (`'1.0'`) find fonts by family, so a typo breaks them. One font (`ProperScript`) had a corrupt Windows name record.
4. Parse every file with fontkit to decide `fontkitError`.
5. Edit `webFonts.ts`, `fontPreviewSrc.ts`, `fontNameMap.ts`; ship a release.

Steps 2–4 are where the mistakes hide; step 5 is where the delay is.

## 3. Goals & non-goals

**Goals**

1. A new web font reaches users of a supporting app version without a release.
2. The person adding a font does not need AWS credentials.
3. The checks in §2.5 steps 2–4 run automatically, before the font is visible to anyone.
4. A file that uses a catalog font never loses that font because the catalog was not loaded yet (§2.3).
5. Offline behaviour for bundled fonts is unchanged.

**Non-goals**

- Monotype, Google Fonts and bundled-in-app fonts (`bundledFonts.ts`) — untouched.
- Subsetting or woff2 conversion (the machine and fontkit both need the full file; see §2.2).
- User-uploaded fonts.
- Moving the existing `webFonts.ts` fonts into the catalog: they stay bundled as the offline baseline (§11 decision 4).

## 4. Scenarios

- **S1 Publish.** Someone adds a font family (files, display name, languages).
- **S2 Online user.** A user on a supporting version opens the app and the new font is in the menu with its preview.
- **S3 Cached offline.** The same user later starts offline; the font is still listed and usable if its file was cached by the browser (fontkit and `@font-face` fetch it from S3; only the `'1.0'` machine converter can reuse a file already pushed to the machine).
- **S4 File first.** A user who has never seen the catalog opens a `.beam` that uses a catalog font (online, then offline).
- **S5 Text-to-path.** Convert text in a catalog font: web and desktop (fontkit by default; the machine with `'1.0'`).
- **S6 Retire.** A catalog font is hidden later while saved files still use it.
- **S7 Old app.** A version without this feature keeps working with its bundled list.

## 5. Acceptance criteria

| # | How to operate | Done when | Edge cases |
|---|---|---|---|
| S1 | flux-id admin → Web fonts → Add, upload the file, fill display name and languages | Entry appears in the catalog response; preview SVG reachable; validation report shows family / postscript / weight read from the file | Family that does not match the file's name table → rejected with the names found. File fontkit cannot parse → entry gets `fontkitError: true`. Duplicate `postscriptName` within the catalog → rejected. Same `postscriptName` as a bundled font → accepted; the client applies only its presentation fields (§8.2) |
| S2 | Fresh profile, online, language zh-tw; open the font menu | New family listed with its preview within one startup; no reload | Catalog request fails → menu shows bundled fonts only, no error dialog; console warning |
| S3 | After S2, quit, go offline, start | Family still listed (from cache) | Corrupt cache → ignored, bundled list used |
| S4 | Fresh profile; open a file using a catalog font. (a) online (b) offline | (a) Text renders in the font once the catalog arrives; `font-family` attribute unchanged. (b) `font-family` attribute **unchanged** and the family is **not** removed from `font-history` | Catalog slower than the wait in §8.3 → text renders in fallback until it arrives, attributes still unchanged |
| S5 | Select text in a catalog font → Convert to path, web with a machine and desktop | Path matches the font's glyphs | `fontKitError` font on desktop → hidden from the menu, as today (`webFonts.ts:1656`) |
| S6 | Mark the family hidden; reopen an old file using it | Not in the menu; old file still renders and converts | — |
| S7 | Run the previous release against the published catalog | No change at all | — |

## 6. Must not change

Shared files the design touches and what their callers must keep seeing:

- `helpers/fonts/webFonts.ts` (`allFontNames`, `applyStyle`, `getAvailableFonts`)
  - `fontHelper.getFonts` — bundled web fonts still listed, filtered by `supportLangs` and `fontkitError` as today.
  - `fontInitialization.initializeAllFonts` — startup font set still includes every bundled web font.
  - `detection.isWebFont` — every bundled family still returns `true`.
  - module-load `applyByFontNames` — history families still get `@font-face` before first paint.
- `helpers/fonts/fontHelper.ts` (`getFonts`, `getWebFontPreviewUrl`, `getWebFontAndUpload`, `getMonotypeFonts`)
  - Font menu — bundled previews and display names unchanged.
  - `font-funcs.ts:510` web text-to-path — same S3 path, same `fontDirectory`.
  - Monotype merge (`fontHelper.ts:40–60`) — still adds Monotype fonts on top; a catalog refresh must not drop them.
- `app/actions/beambox/font-funcs.util.ts` `loadWebFont` — Monotype and `font.url` branches unchanged; bundled fonts still load from the S3 path.
- `helpers/fonts/googleFontService.ts` `cleanGoogleFontsFromHistory`, `applyGoogleFontFallbacks` — real Google fonts behave exactly as today offline.
- `app/svgedit/operations/import/importBvg.ts` and `loadAllInitialGoogleFonts` → `loadContextGoogleFonts` — file open timing unchanged for files without catalog fonts. It is now `async`; both callers already ignored its result, and with a catalog cached it never awaits, so it still finishes synchronously.
- `TextOptions/index.tsx` (font menu) and `app/actions/beambox/font-funcs.ts` (families cache) — reload on the renamed `FONT_LIST_CHANGED` exactly as they did on `GET_MONOTYPE_FONTS`; Monotype loading still triggers it.
- `app/actions/beambox/beambox-init.ts` — calls `refreshWebFontCatalog()` before `initializeAllFonts`; startup never waits for it.
- `interfaces/IStorage.d.ts`, `app/constants/storageConstants.ts` — one new key, `web-font-catalog`; no existing key changes.
- `fontNameMap.ts`, `fontPreviewSrc.ts` — existing keys keep their values.
- flux-id: `Font`, `FontList`, `FontAdmin` — Monotype list response unchanged.

## 7. Option comparison: S3 manifest vs flux-id endpoint

The client design in §8 is identical for both; only the catalog URL and the publishing path differ.

**Option A — S3 manifest.** `beam-studio-web/fonts/catalog.json`, written by a publish script (in this repo, e.g. `tools/publish-web-fonts/`) that takes a folder + CSV like `WebFont上傳表.csv`, validates each file, generates previews, uploads files + previews + the merged manifest.

**Option B — flux-id endpoint.** A `WebFont` model and admin page in `fluxid/apps/beam_studio/` (shape copied from the Monotype `Font`), file uploaded through `BeamStudioWebStorage` to `fonts/`, validation and preview generation on save, served from `GET api/beam-studio/web-fonts`.

| | A: S3 manifest | B: flux-id endpoint |
|---|---|---|
| Who can add a font | Anyone holding AWS write keys for the bucket (or a CI job holding them) | Anyone with flux-id admin staff access; no AWS keys leave the server |
| Checks before going live | In the publish script — only if the publisher runs the script and not a hand edit | On admin save, cannot be skipped; Python has fontTools for name/weight checks and preview generation |
| `fontkitError` detection | Script runs fontkit (Node) directly — exact | fontTools is a proxy only; fontkit needs a Node step or a manual checkbox (§11 decision 5) |
| Edit / hide / rollback | Edit JSON and re-upload; history only if bucket versioning is on | Admin form, `enabled` toggle; Django admin log records who changed what |
| Staging | Separate manifest key or bucket by hand | flux-id test env already uses `beam-studio-web-test` (`settings.py:402`) |
| Availability | S3 direct; no server in the path | Depends on flux-id uptime; mitigated by the client cache + bundled list (§8) — same as Monotype today |
| Latency / caching | `Cache-Control` on the object; stale up to max-age | Django cache under a versioned key, moved on commit (backend.md §5) — changes visible on the next request |
| Backend work | None | Model + migration, admin, serializer, view, validation/preview on save, tests (~1 PR in flux-id) |
| Tooling work | Publish script (validation + preview + upload) | Same validation/preview code, but server-side |
| Consistency | New pattern | Matches the Monotype list (`monotypeFonts.ts:81`), same client code shape |
| Language filter | Client-side (as `webFonts.getAvailableFonts` does today) | Same; endpoint returns all languages so one cache serves every UI language |

**Decided: B (flux-id), 2026-11-30.** The cost we actually paid in November was credentials and manual checks, not hosting. B removes both by construction: no keys outside the server, and validation that cannot be skipped. Its one structural downside — a server in the path — is the same one Monotype already accepts, and the client cache plus the bundled list cover outages. The rest of this PRD assumes B; the client contract would let a later move to S3 change only the catalog URL.

## 8. Design (client)

### 8.1 Catalog module

New `helpers/fonts/webFontCatalog.ts`:

- `getCached(): CatalogEntry[]` — synchronous read of the last good response from storage (key `web-font-catalog`, `{ fetchedAt, fonts }`). Invalid JSON → `[]`.
- `refresh(): Promise<boolean>` — fetch, validate shape, store, merge, notify. Never throws.
- `ready: Promise<void>` — resolves after the first `refresh()` settles (success or failure) **and** its result has reached the listeners, so waiting on it means the lists are rebuilt.
- `onCatalogUpdate(listener)` — called synchronously with each fetched catalog, before `ready` settles; `fontHelper` registers its merge here. (Implementation finding: resolving `ready` in `refresh()` alone let waiters wake before `fontHelper` had merged.)
- `hasCache()` — a valid catalog was ever stored, an empty one included; drives the §8.3 guards.
- `waitForReady(ms)` — `ready` or a timeout, whichever first.

### 8.2 Merge

`webFonts.ts` gains a `mergeCatalog(entries)` that adds catalog entries to its `fonts` array and to `allFontNames`. Rules:

- Key is `postscriptName`, and each key yields **one** entry, never two (the style dropdown lists every `findFonts` match for a family, `fontHelper.ts:170`, so a duplicate key would show as two identical styles; the family menu itself is already de-duplicated by the `Map` in `font-funcs.ts:121–131`).
- When a catalog key is also bundled, the catalog may override only **presentation** fields — `displayName`, `previewUrl`, `supportLangs`, `hidden`. **Identity** fields — `family`, `fileName`, `style`, `weight`, `italic` — must equal the bundled entry; otherwise the catalog entry is dropped with a console warning and the bundled one is kept. Identity is what saved files, the font menu and the `'1.0'` machine converter resolve by, so a catalog mistake can never change how an existing file renders or converts. This is also what lets the existing fonts move into flux-id later without duplicates (§11 decision 4).
- Fonts installed on the user's OS (desktop) keep winning over both, as today: `findFont` / `findFonts` return `localFontHelper` results first (`fontHelper.ts:75–83, 170–175`).
- `hidden: true` entries are added to `allFontNames` (so detection and old files still work, S6) but filtered out of `getAvailableFonts`.
- Preview URLs and display names from the catalog are merged into the maps `fontHelper` reads (`previewSourceMap`, the `fontNameMap` lookup), the same way Monotype previews are merged at `fontHelper.ts:57`.

Startup order in `webFonts.ts` / `fontHelper.ts`: `mergeCatalog(getCached())` runs **before** `allFontNames` is first read and before `getFonts()` builds `allFonts`, so every sync consumer in §2.3 sees the last-known catalog. After `refresh()`, `fontHelper` rebuilds `visibleFonts` / `allFonts` (keeping Monotype entries) and emits `FONT_LIST_CHANGED`, the event the menu already listens for (formerly `GET_MONOTYPE_FONTS`).

### 8.3 Protecting files (S4)

- `loadContextGoogleFonts` (file open) awaits `webFontCatalog.ready` with a short timeout before classifying families (§11 decision 3 for the length). Online first launch: catalog arrives, classification is correct.
- `applyGoogleFontFallbacks` and `cleanGoogleFontsFromHistory` only act on families that are **known Google fonts** or the catalog has positively ruled out — never on an unknown family while `ready` has not settled. Offline with no cache, an unknown family is left as is (renders in the browser fallback), instead of being rewritten. This narrows today's offline behaviour for genuinely unknown fonts; the trade-off is listed in §12.

### 8.4 File URLs

Each catalog entry carries the file's full `url` (§9), because staging flux-id uploads to `beam-studio-web-test` (backend.md §3) while all three sites in §2.2 hard-code the production bucket. `loadWebFont` already prefers `font.url` (`font-funcs.util.ts:95`); `applyStyle` (`webFonts.ts:1625`) and `getWebFontAndUpload` (`fontHelper.ts:252`) change to `font.url ?? <current S3 URL>`. Bundled entries have no `url`, so their behaviour is unchanged. `fileName` stays the name the file is pushed under on the machine (`fontDirectory`).

## 9. Data contract

```jsonc
// GET {FLUXID_HOST}/api/beam-studio/web-fonts   (no auth)
{
  "version": 1,
  "fonts": [
    {
      "family": "Pop Gothic CJK TC",         // must equal the file's name ID16 (or ID1 when no ID16)
      "postscriptName": "PopGothicCjkTc-Bold", // name ID6; unique across bundled + catalog
      "fileName": "PopGothicCjkTc-Bold.ttf",   // object key under fonts/; also the file name on the machine
      "url": "https://s3.ap-northeast-1.amazonaws.com/beam-studio-web/fonts/PopGothicCjkTc-Bold.ttf", // §8.4; path-style, as flux-id returns it
      "style": "Bold",
      "weight": 700,
      "italic": false,
      "supportLangs": ["zh-tw"],             // omitted = all languages
      "displayName": "大波浪圓體",             // per family; first entry wins
      "previewUrl": "https://beam-studio-web.s3.ap-northeast-1.amazonaws.com/font-preview/Pop Gothic CJK TC.svg",
      "fontkitError": false,
      "collectionIdx": 1,                    // optional (flux-id #705): face inside a .ttc
      "hidden": false
    }
  ]
}
```

Unknown `version` → ignore the response, keep the cache. Unknown fields → ignored. Size: ~300 bytes per entry, so a few hundred fonts stay well under 100 KB.

## 10. Rollout (PR plan)

1. **flux-id:** `WebFont` model + migration, admin with validation and preview generation on save, `web-fonts` view with cache invalidation, tests. Details in the companion `backend.md`.
2. **beam-studio (#1073):** catalog module, merge, startup order, §8.3 guards, specs. An empty or missing catalog (endpoint not deployed yet, or 404) is a no-op, so this can merge in either order with PR 1.
3. **First publish:** one family through the admin on staging (`beam-studio-web-test`), then production.

## 11. Open decisions

1. ~~**S3 manifest or flux-id endpoint.**~~ **flux-id** (2026-11-30). See §7.
2. ~~**New `WebFont` model or a `source` field on the Monotype `Font`.**~~ **New models, confirmed 2026-11-30** (backend.md B-decision 1). Reasoning: `Font.font_id` is required/unique and `DownloadFont` assumes Monotype; mixing them risks the FLUX+ gate and the Monotype list. Proposal in [backend.md](backend.md) §2: new `WebFontFamily` + `WebFontFile` models, reusing `Locale`.
3. ~~**Wait on file open.**~~ **Confirmed 2026-11-30: 3 s, only when the cache is empty.** With a cache, `isWebFont` already knows the catalog families (§8.2), so file open does not wait at all.
4. ~~**Existing fonts: bundled baseline, catalog fonts additional.**~~ **Confirmed 2026-11-30.** The fonts already in `webFonts.ts` stay bundled and are never removed; the catalog only adds fonts, and new fonts go only to the catalog once this ships. Why: the bundled list is what offline first launch and old files rely on (§2.3), and the identity rule in §8.2 means a catalog mistake cannot break a shipped font. **Later migration stays open without duplicates** (§14): an existing font can be added to flux-id under its bundled `postscriptName`; the client collapses the two into one entry, and from then on its display name, preview, languages and visibility are managed in the admin without a release. Its identity fields stay pinned to the bundled copy, which keeps serving offline first launch. Removing bundled entries would be a separate decision, only once every supported version reads the catalog.
5. ~~**`fontkitError`.**~~ **Automatic, confirmed 2026-11-30** ([backend.md](backend.md) §4.4, B-decision 3): flux-id flags CID-keyed CFF files, the cause found in the bundled Glow Sans fonts; checkbox as override; no Node.
6. ~~**Refresh cadence.**~~ **Confirmed 2026-11-30: once per startup.** A language switch needs no refetch: the endpoint returns every language and the client filters (§7, backend.md §5).

## 12. Risks & follow-ups

- **A bad entry is live for everyone immediately.** Mitigation: validation on publish, staging first, `hidden` as the kill switch (S6).
- **Family must match what the machine resolves (`'1.0'` converter only).** With the older `'1.0'` setting, or when fontkit fails, web text-to-path sends the family to the machine, which finds the pushed file by name; validation compares against the file's name table, but fonts with conflicting name records (e.g. `ProperScript`) still need a hardware check.
- **§8.3 narrows offline fallback.** An unknown non-Google family in an offline-opened file is no longer rewritten. That leaves it rendering in the browser fallback instead of a chosen Google fallback font — acceptable since the attribute is preserved and the font resolves once online.
- **Cache poisoning / stale cache.** Only shape-validated responses are stored; a bad response never replaces a good cache.
- **Follow-up:** the three hard-coded bucket URLs (§2.2) could become one constant; not required by this design.
- **Follow-up (pre-existing, found while testing):** `webFonts.applyStyle` skips a family once one face is added (`appliedFontFamilies` is keyed by family), so only the first weight of a multi-weight family gets `@font-face` and the canvas synthesizes the others. Affects bundled and catalog families alike; key it on family + weight + italic.
- **Follow-up (pre-existing):** some older flux-id uploads in `beam-studio-web` (e.g. `font-preview/monotype/Adorn-Banners.png`) are stored with a server-side encryption that fails even a credentialed `HeadObject`, so they cannot be downloaded. Current flux-id uploads are `AES256` and public (probe 2026-12-01).
- **Offline files:** fonts and previews live only in the browser HTTP cache (S3 sends no `Cache-Control`; the web service worker precaches build assets only). On staging the font kept rendering offline while its preview broke, as bundled previews do. A Workbox runtime-caching rule for `beam-studio-web*` would make offline behaviour predictable for all web fonts — a separate change.
- ~~**Follow-up (pre-existing, found while planning §14):** `webFonts.ts` gave `Carlito-Regular` the family `carlito` while its file and the other three Carlito styles say `Carlito`, so the menu listed two Carlito families.~~ **Fixed 2026-12-02** (`Carlito`, §14 M1). Known issue: texts saved as `carlito` are no longer recognized as a web font by the exact-name detection (`detection.ts` `isWebFont`) — online Beam Studio may also request it from Google Fonts, offline with a catalog cached the fallback may switch those texts to another font — and a default font saved as `carlito` shows no styles in Settings. Picking Carlito again fixes both; no alias was kept, by choice.
- ~~**Follow-up (pre-existing, found while planning §14):** 20 bundled entries share 10 `.ttc` collection files, but only the two GenSenRounded Regular entries set `collectionIdx`.~~ **Fixed in the bundled list 2026-12-02 (#1078).** Every collection holds the TW face at index 0 and the JP face at 1 (read from all ten files); the JP face covers ~24.5k codepoints, all also in TW, which has 6.6–8.3k more, and ~145 kanji map to Japanese-specific glyphs (真 清 税 説 …). The two indexes that were set were swapped, and the rest defaulted to 0, so fontkit (text-to-path on web and desktop — the default converter — and the unsupported-character check) read the TW face for every JP family and the JP face for GenSenRounded TW Regular — wrong glyph forms, and thousands of characters misjudged as supported or not. All 20 now set TW = 0, JP = 1, pinned by a test. Not reachable from here: the browser's `@font-face` cannot select a face in a `.ttc`, so on-canvas rendering of JP families still shows face 0 — since this fix the canvas and the converted path visibly differ for them (真 with a 匕 top on canvas, 十 in the path; checked 2026-12-02). The planned fix is data-only, with M4: upload each JP face as its own single-face file and point the catalog rows at it (`fileName` is an identity field, so only once the bundled entries are gone); the `'1.0'` machine converter picks the face by family name and was already right. The catalog has a `collectionIdx` field since flux-id #705, filled for these 20 entries by its migration; the client still takes the bundled value (the bundled entry wins the merge, §8.2) and does not read the catalog's yet — the remaining M4 step.
- **Staging:** flux-id's test deploy redeploys id-test on every PR event (Dependabot included), so check which branch is deployed before testing; `beam-studio-web-test` got the production CORS rule on 2026-12-01.

## 13. Test plan

| Covers | Test |
|---|---|
| §8.1 | Spec: `getCached` with valid / corrupt / missing storage; `refresh` stores only valid shapes; `ready` resolves on failure |
| §8.2 | Spec: same key bundled + catalog → one entry, catalog presentation fields applied, identity mismatch → catalog entry dropped; `findFonts` returns one match per style; `hidden` in `allFontNames` but not in `getAvailableFonts`; Monotype fonts survive a catalog refresh in `fontHelper` |
| S2, S3 | Manual web + desktop: fresh profile online → font listed; restart offline → still listed |
| S4 | Spec: `applyGoogleFontFallbacks` / `cleanGoogleFontsFromHistory` leave unknown families alone while `ready` is pending. Manual: open a file with a catalog font on a fresh profile, online and offline; check `font-family` and `font-history` |
| S5 | Manual: convert to path with a web machine (fbm2) and on desktop |
| S6 | Manual: hide a family, reopen an old file |
| S7 | Manual: previous release against the published catalog |
| S1 | flux-id admin tests for the rejection cases; uploading the November files on staging reproduces the 14 previews and the name report |

## 14. Migrating the bundled fonts (follow-up, started 2026-12-01)

**Goal.** Give every bundled web font a catalog entry, so its display name, preview, languages and visibility can be changed in the admin without a release — with **no visible change on the day of the import**. The bundled list stays as it is: it is still the offline baseline and what older versions use (§11 decision 4).

**Current state** (`main` at b491254ab, checked 2026-12-01): 186 files in 129 families in `webFonts.ts`; all 186 font files and all 113 previews exist in `beam-studio-web` (anonymous `HEAD`); 81 families have a display name in `fontNameMap.ts`, the other 48 show their family; 6 files are `fontkitError` (Glow Sans); no two files share family + weight + italic; no two PostScript names collide. `beam-studio-web-test` holds none of these files.

**Why not the admin.** The admin derives identity from the font file (backend.md §4.2), which is right for new fonts and wrong here: saved files and the client's identity rule (§8.2) use the bundled strings, and some are not names the file declares (`allura`, `carlito`, `passengers script`). The admin would reject them, and for 32 families it would generate a new preview over today's hand-made one (their preview key is not `<family>.svg`, e.g. `allura` → `Allura.svg`).

**Import rules** — copy, never re-derive:

| Field | Source |
|---|---|
| `family`, `postscript_name`, `style`, `weight`, `italic` | `webFonts.ts`, verbatim |
| `font_file` | existing key `fonts/<fileName>`; nothing is uploaded |
| `fontkit_error` | `webFonts.ts` |
| `supported_lang` | `supportLangs` from `webFonts.ts` (all 186 have one); missing `Locale` rows are created. flux-id stores languages **per family** while `webFonts.ts` sets them per file, so the import takes the family's first file: files of one family must agree. One family did not — `irohamaru` Regular had `zh-tw`, its Bold `zh-tw, ja` — which left Bold out of the Japanese menu after the import; fixed 2026-12-02 by giving the family `ja, zh-tw` in the admin and adding `ja` to Regular in `webFonts.ts` (#1078). Check with a per-family comparison of every field that becomes per-family. |
| `display_name` | `fontNameMap.ts`, else the family (what `getFontName` shows today) |
| `preview_img` | the existing key from `fontPreviewSrc.ts`, with `preview_is_manual = true` so flux-id never regenerates it; families without a preview get none, also `preview_is_manual = true`, so they keep showing as text |
| `enabled` | `true` |

With these, the client merge (§8.2) finds equal identity and equal presentation for every entry, so the menu does not change. Only the preview URL's form changes (path-style, backend.md §5) — same object.

**Tools.**
1. A one-off export, kept outside the repo: it cuts the `bundledFonts` array out of `webFonts.ts` and evaluates it with `ts-node` together with `fontNameMap.ts` and `fontPreviewSrc.ts`, so the JSON reads exactly what the app reads (an earlier regex count missed 8 previews whose URL sits on the next line). The JSON is committed next to the flux-id command, which runs it on the server; a later flux-id PR deletes both after the production run.
2. flux-id: `manage.py import_bundled_web_fonts <json> [--dry-run] [--only <family,…>]`. `--only` limits the run to the listed families (staging, where only a sample is in the bucket; or one family at a time). One transaction (one catalog version change), skips PostScript names it already imported (safe to re-run), checks every key with `HeadObject`, and prints a report: rows to create, keys missing, families skipped, and — for information only — files whose own name table does not declare the bundled family.
3. Verification: compare the catalog response with the exported JSON, field by field, for every imported PostScript name. Equal fields mean the merge is a no-op by construction.

**Open decisions (M).**
1. ~~**`carlito` / `Carlito`.**~~ **Settled 2026-12-02, revised the same day: fix the typo and import `Carlito-Regular` as `Carlito`.** The files settle what it is: all four Carlito files declare `Carlito` (Mac and Windows records), so `carlito` was a typo in `webFonts.ts`, not a second family (Regular's own PostScript name is `Carlito`, while the bundled entry keeps `Carlito-Regular`). First proposed: skip it, since the client ignores a catalog entry whose family differs from the bundled one; with the typo fixed in the same release, the entry matches. The command still merges families that differ only by case under the spelling with the most files, and reports each moved file. Known issue for texts saved as `carlito`: §12.
2. ~~**Staging.**~~ **Settled 2026-12-02.** id-test's bucket has none of the files: copy a sample (a multi-weight family, one with a mismatched preview key, one without a preview, a Glow Sans file, `Carlito`) into `beam-studio-web-test` and import with `--only` (the sampled families) there; production gets a `--dry-run` first, then the full run.
3. ~~**Running it in production.**~~ **Settled 2026-12-02, done the same day:** `manage.py` on the production server after flux-id's deploy (`docker compose exec -T web uv run manage.py import_bundled_web_fonts …`). Dry run: 128 families, 186 files, nothing missing, skipped or renamed, 20 `.ttc` entries reported; the real run matched it. The live catalog was then compared with the export field by field: 185 of 186 equal, the remaining one is the `irohamaru` language difference above, fixed in the admin. Staging (id-test) was rehearsed first with a 7-family sample (`--only`).
4. **Removing the bundled list (planned later; not in #1078, decided 2026-12-02).** Offline, the bundled list provides names, not usable fonts: the files were never bundled, and canvas rendering, previews and text-to-path (fontkit) all fetch them from S3, so offline only browser-cached fonts work, with or without the list (only the `'1.0'` machine converter can reuse a file already on the machine). Its remaining value is listing fonts and recognizing saved files on a first launch with no cached catalog — and the latter is covered by the §8.3 guard. The new risk removal adds is that a first launch then depends on flux-id answering once, even when S3 works. A local test against the production catalog with the list emptied (2026-12-02) showed the menu, rendering and conversion working from the catalog alone. Caching font files for offline use (Workbox, §12) is the real offline improvement, with or without the list. Once the catalog holds every bundled font, `webFonts.ts` could drop its list so fonts are managed only in flux-id. This reverses §11 decision 4, so it needs, before it ships: the client reading the catalog's `collectionIdx` for catalog-only fonts (the field itself exists since flux-id #705, §12); accepting that a first launch with no cached catalog — offline, or flux-id down — has no web fonts at all (saved files keep their attributes, §8.3, but render in a fallback). Older app versions keep their own bundled list and are unaffected.
