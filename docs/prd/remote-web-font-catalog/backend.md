# PRD (backend): Remote web font catalog — flux-id

| | |
|---|---|
| **Status** | Implemented in flux-id #701 (`feat/web-font-catalog`, 2026-11-30); CI passed; staging check (§8 step 2) passed 2026-12-01 with beam-studio #1073. Pending: review, production deploy |
| **Created** | 2026-11-30 |
| **Owner** | flux-id repo (`../flux-id`, Django 4.2 / DRF / django-storages S3), app `fluxid/apps/beam_studio/` |
| **Companion of** | [Remote web font catalog](remote-web-font-catalog.md) (Beam Studio client; owns the merge, cache, file-protection rules and the response contract in its §9) |
| **Related code (flux-id)** | `beam_studio/models/monotype.py` (`Font`, `Locale`, `preview_img_upload_path`, post_delete cleanup), `beam_studio/admin.py:94` (`FontAdmin`), `beam_studio/views/monotype.py:24` (`FontList`), `beam_studio/storage.py` (`BeamStudioWebStorage`), `fluxid/common/storage.py` (`FluxidS3Storage`, `get_valid_filename`), `api/views/google_font.py` (cache pattern), `fluxid/settings.py:400–410, 438–465, 496` (buckets, DRF, caches, `AWS_QUERYSTRING_AUTH`), `nginx/site.conf.template:23` (`client_max_body_size 32M`), `nginx/gunicorn.conf.py:21` (`timeout = 300`) |

---

## 1. Summary

flux-id gets two models, an admin page and one anonymous endpoint:

- **`WebFontFamily`** — what a user sees: display name, preview, languages, enabled.
- **`WebFontFile`** — one uploaded font file per style, inline under its family.

Staff add a family in Django admin and upload its files one by one. On save, flux-id reads every file with **fontTools**, fills the identity fields from the file itself (so they cannot be mistyped), rejects anything that would break Beam Studio (§4.2), generates the path-only preview from the display name (§4.3), and stores files and preview in the `beam-studio-web` bucket under the same `fonts/` and `font-preview/` prefixes the bundled fonts use. `GET /api/beam-studio/web-fonts` serves the catalog in the client PRD's §9 shape from a Django cache that every save invalidates.

Nothing in the Monotype models, views or admin changes.

## 2. Why separate models (client PRD §11 decision 2)

The Monotype `Font` is the obvious thing to extend, but it does not fit:

- `font_id` is required and unique (`models/monotype.py:25`) and means a Monotype API id; free fonts have none.
- `DownloadFont` (`views/monotype.py:45`) proxies the file from Monotype behind a FLUX+ check; catalog files are public objects on S3.
- `FontList` returns every enabled `Font` to FLUX+ subscribers; a `source` filter would have to be added to that query and to every future one, and a missing filter would leak free fonts into the Monotype list or the reverse.
- Display name, preview and languages belong to a **family**, while the Monotype `Font` stores `preview_img` per style row.

The new models reuse `Locale` (`models/monotype.py:9`), whose `name` values are already Beam Studio language codes (the Monotype list filters with `supported_lang__name=lang`, `views/monotype.py:40`).

## 3. Models and storage

New file `beam_studio/models/web_font.py`, exported from `models/__init__.py`.

```python
class WebFontFamily(models.Model):
    family = models.CharField(max_length=100, unique=True)   # filled from the files (§4.2), not typed
    display_name = models.CharField(max_length=100)          # e.g. 大波浪圓體; drawn into the preview
    supported_lang = models.ManyToManyField(Locale, blank=True)  # empty = all languages
    preview_img = models.FileField(upload_to=..., storage=BeamStudioWebStorage, blank=True)  # font-preview/<family>.svg
    preview_is_manual = models.BooleanField(default=False)   # staff uploaded their own; never regenerate
    enabled = models.BooleanField(default=True)              # false → catalog entries get "hidden": true
    created_at / updated_at

class WebFontFile(models.Model):
    family = models.ForeignKey(WebFontFamily, on_delete=models.PROTECT, related_name='files')
    font_file = models.FileField(upload_to=..., storage=BeamStudioWebStorage)  # fonts/<original file name>
    postscript_name = models.CharField(max_length=100, unique=True)  # filled from the file
    style = models.CharField(max_length=50)                  # filled from the file; staff may relabel
    weight = models.IntegerField()                           # filled from the file (OS/2 usWeightClass)
    italic = models.BooleanField()                           # filled from the file
    fontkit_error = models.BooleanField(default=False)       # set from the file (§4.4); staff may override
    collection_index = models.PositiveSmallIntegerField(null=True, blank=True)  # face in a .ttc; added in #705
    created_at / updated_at
```

**Keys.** `upload_to` returns `fonts/<name>` and `font-preview/<family>.svg` with the uploaded name kept as is, because `fileName` is also the file's name on the machine (client PRD §8.4). `FluxidS3Storage.get_valid_name` keeps `\w`, `-`, `(`, `)`, `.` and space, so CJK names survive; anything it would strip is rejected in validation instead of renamed silently.

**No overwrite.** `AWS_S3_FILE_OVERWRITE` is not set, so django-storages overwrites existing keys. The bundled fonts' files and previews live under the same prefixes, so §4.2 rejects any key that already exists in the bucket and does not belong to the row being edited. The check uses `storage.exists()` directly — `FluxidS3Storage.exists` returns `True` on S3 errors, which is the safe direction here.

**Content type and access.** Python 3.12's `mimetypes` maps `.ttf` → `font/ttf`, `.otf` → `font/otf`, `.svg` → `image/svg+xml`; django-storages sets `ContentType` from that, and `image/svg+xml` is what makes the preview render in an `<img>`. `BeamStudioWebStorage` uploads with `public-read`, and the bucket's existing CORS rules already serve the bundled fonts to `fetch(..., { mode: 'cors' })`.

**Staging.** `AWS_STORAGE_BUCKET_NAME['beam-studio-web']` is `beam-studio-web-test` outside production (`settings.py:402`), so staging uploads never touch production objects. The response's `url` (§5) points at whichever bucket the file is in, which is why the client PRD adds `url` to the contract.

**No delete.** Both admins return `False` from `has_delete_permission`, and nothing deletes S3 objects. Saved `.beam` files keep referring to a font forever; the way to retire one is `enabled = False` (client PRD S6). A `PROTECT` foreign key makes the rule hold for scripted deletes too.

## 4. Admin

### 4.1 Layout

`WebFontFamilyAdmin` with `WebFontFileInline` (`TabularInline`, `extra = 1`):

- Family form: `display_name`, `supported_lang` (filter_horizontal), `enabled`, `preview_img` (optional manual upload, sets `preview_is_manual`), read-only `family`, read-only preview thumbnail (`format_html('<img src=… height=32>')`, the same read-only-display pattern as the announcement `preview` field at `admin.py:33–36`).
- Inline: `font_file` or `existing_key`, `postscript_name` (blank = the file's only name), `style` (editable label), `fontkit_error`; read-only `weight`, `italic`, file link.
- **Saved rows are frozen.** Once a row is saved, its `font_file`, `existing_key` and `postscript_name` are disabled, and `family` becomes read-only as soon as the family has a file. These are the identity fields saved `.beam` files depend on, so they are checked once, when the file is added, and never again; a mistake is retired with `enabled` and re-added, not edited. (Implemented in `beam_studio/web_font_admin.py`, registered from one line at the end of `admin.py`.)
- List: `display_name`, `family`, style count, languages, `enabled`, `updated_at`; search on `family`, `display_name`, `files__postscript_name`.

**One file per save.** nginx caps a request at 32 MB (`nginx/site.conf.template:23`). The November batch had files up to 30.1 MB, and one family (大波浪圓體) totals ~50 MB across five styles, so the inline shows one empty row and the help text says to save after each file.

**Upload or existing key.** Each inline row takes exactly one of:

- `font_file` — a normal upload (≤ ~31 MB through nginx), or
- `existing_key` — a form-only field (not a model field) holding an S3 key such as `fonts/SomeHugeFont.ttf`, for a file someone with bucket access uploaded by hand. On save the form sets `font_file.name = existing_key` without uploading anything; `FileField` only stores the key string, so the model and the response (§5) are the same either way.

The key path is for files over the nginx limit (§10 B-decision 2) and for moving existing bundled fonts into the catalog (client §11 decision 4): their files are already in the bucket, so they need no re-upload. It takes a **key**, not a URL, so a row can only ever point inside the configured bucket's `fonts/` prefix — never at an arbitrary host that every Beam Studio client and machine would then download from.

### 4.2 Validation (form `clean`, before anything is written to S3)

For each new or replaced file, open it with `fontTools.ttLib.TTFont` (lazy; an upload is read from its temp file, an `existing_key` is downloaded from the bucket to a temp file first — same region, a few seconds for 50 MB) and read:

| Field | Source | Notes |
|---|---|---|
| `family` | name ID16, else ID1 | Set on the first file of a family. If the file declares exactly one name, it is used; if it declares several (localized names, or a broken record like `ProperScript-Regular.ttf`'s Windows `3;1;en;Proper`), staff **must** enter one of them — no silent default, because the family is frozen once saved. Later files must declare the same name |
| `postscript_name` | name ID6 | Same rule: blank uses the only name; several names → staff must enter one of the file's own. Needed in practice: `ProperScript-Regular.ttf`'s Windows ID6 reads `3;1;en;Proper-Regular`, its other record `ProperScript-Regular` (the name bundled in Beam Studio — picking the other would break the migration path, client §8.2) |
| `style` | name ID17, else ID2 | Prefilled; staff may relabel (display only — the November `細體` label became `Regular` to match weight 400) |
| `weight` | `OS/2.usWeightClass` | Not editable |
| `italic` | `OS/2.fsSelection` bit 0 or `head.macStyle` bit 1 | Not editable |

Rejected, with a message listing what the file actually contains:

1. fontTools cannot parse the file, or the extension is not `.ttf` / `.otf`.
2. The file's family differs from the family already set on this `WebFontFamily` (all styles of a family must agree — saved files, the font menu and the `'1.0'` machine converter resolve by family).
3. `postscript_name` already used by another `WebFontFile` (DB unique; caught in `clean` for a readable error).
4. Upload: the S3 key `fonts/<name>` or `font-preview/<family>.svg` already exists and is not this row's own file (§3).
5. The file name changes under `get_valid_filename`.
6. Two rows in the same family with the same `(weight, italic)`.
7. Both or neither of `font_file` / `existing_key` given.
8. `existing_key`: not directly under `fonts/` (no subfolders), not `.ttf` / `.otf`, contains `..` or a leading `/`, does not exist in the bucket (checked with a `HeadObject`, not `FluxidS3Storage.exists`, which reports `True` on errors), or is already used by another `WebFontFile`.
9. The file declares several family names (first file of a family) or several PostScript names, and staff left the field blank — the error lists the file's own names to choose from.

Rule 4 does not apply to `existing_key` — the key is expected to exist. Pointing at a bundled font's file is allowed (that is the migration path); the client's identity rule (client §8.2) still pins family / style / weight to the bundled copy.

Same `postscript_name` as a **bundled** Beam Studio font is allowed: that is the migration path the client PRD §11 decision 4 keeps open, and the client applies only presentation fields in that case (client §8.2). flux-id does not know the bundled list, so it cannot check identity fields against it; the client does.

### 4.3 Preview generation (`beam_studio/utils/font_preview.py`)

Port of the script used for the November batch:

- Pick the family's file with weight closest to 400, non-italic.
- Shape `display_name` with the cmap (no kerning or GSUB — adequate for CJK names and short Latin names), draw each glyph through `SVGPathPen` with a y-flip, compute the bounds with `BoundsPen`, and emit one `<path fill="#161615">` in an SVG with `height="16"` and a tight `viewBox`. No `<text>` and no font reference: an SVG in `<img>` cannot load external fonts.
- If any character of `display_name` has no glyph, fall back to drawing `family`; if that also fails, save without a preview and show a warning (without a preview the menu shows the display name as text in the font itself, `renderTextOptions.tsx:28`).
- Upload to `font-preview/<family>.svg`.

Runs after the files are saved, when `preview_is_manual` is false and the display name or the chosen file changed. On the November batch the previews were 1.9–47.6 KB.

### 4.4 `fontkit_error`

Beam Studio desktop hides every font flagged `fontkitError` (`webFonts.ts:1656`); web still lists it, because when fontkit cannot draw a font (the default converter on both, `font-funcs.ts:842`), web text-to-path falls back to the machine converter, which desktop cannot use for web fonts (`convertTextToPathByGhost` needs an installed font's `path` there).

**What actually fails.** The six bundled fonts flagged today are all Glow Sans (`GlowSans{TC,SC,J}-Normal-{Regular,Bold}.otf`). Checked 2026-11-30 against the fontkit version in `apps/app`: `create()`, `hasGlyphForCodePoint` and `layout()` succeed, but `glyph.path` throws `Cannot destructure property 'stream' of 'cff' as it is undefined` — fontkit cannot read the outlines, which is exactly what fontkit text-to-path and glyph rendering need. Glow Sans is a **CID-keyed** CFF font (top dict has `ROS` and an `FDArray`); 一粟 (`.otf`, name-keyed CFF) and every November `.ttf` draw outlines fine.

**Rule.** On save, set `fontkit_error = True` when the file has a `CFF ` table whose top dict is CID-keyed (`hasattr(top, 'ROS')` in fontTools). `CFF2` (variable CFF) is treated the same way until tested. The checkbox stays editable as an override, with help text naming the rule. This is an inference from one font family: §9 adds a test that keeps the rule honest, and a staging upload of a CID-keyed font should be checked on desktop once (B-decision 3).

## 5. Endpoint

`GET /api/beam-studio/web-fonts` — `beam_studio/views/web_font.py`, route in `beam_studio/urls.py` next to `monotype/fonts`.

- Anonymous: DRF has no default permission class (`settings.py:438`), so `AllowAny`, like `FontList`.
- No pagination (`pagination_class = None`; the project default paginates at 12).
- No language filter: every language is returned and the client filters, so one cached response serves every UI language (client §7 table).
- Response — the client PRD §9 shape, one entry per `WebFontFile`:

```jsonc
{
  "version": 1,
  "fonts": [
    {
      "family": "Pop Gothic CJK TC",
      "postscriptName": "PopGothicCjkTc-Bold",
      "fileName": "PopGothicCjkTc-Bold.ttf",       // basename of font_file.name
      "url": "https://s3.ap-northeast-1.amazonaws.com/beam-studio-web/fonts/PopGothicCjkTc-Bold.ttf", // font_file.url
      "style": "Bold",
      "weight": 700,
      "italic": false,
      "supportLangs": ["zh-tw"],                    // omitted when supported_lang is empty
      "displayName": "大波浪圓體",
      "previewUrl": "https://…/font-preview/Pop Gothic CJK TC.svg", // omitted when no preview
      "fontkitError": false,
      "collectionIdx": 1,                           // only when set: the face inside a .ttc (#705)
      "hidden": false                               // = not family.enabled
    }
  ]
}
```

`font_file.url` is unsigned because `AWS_QUERYSTRING_AUTH = False` (`settings.py:496`), and **path-style** because `AWS_S3_ENDPOINT_URL` is the regional endpoint: `https://s3.ap-northeast-1.amazonaws.com/<bucket>/fonts/…`, percent-encoded. Beam Studio's hard-coded URLs use the virtual-hosted form (`<bucket>.s3.ap-northeast-1.amazonaws.com`); both reach the same object and CORS is per bucket, so the client uses `url` as given. Disabled families are **included** with `hidden: true` so old files keep resolving (client §8.2).

**Caching.** The serialized body (the whole catalog, every language, hidden families included) is stored under a **versioned** key, `beam-studio-web-font-catalog:<version>`, for one hour. `post_save` / `post_delete` / `m2m_changed` receivers on both models change the version to a fresh random value in `transaction.on_commit`, and the view reads the version before it reads the rows. A request that read rows before a change committed can therefore only cache them under the old version, which nobody reads any more; the hour only cleans up old versions. (Review of #701, 2026-12-01: the first design deleted one unversioned, non-expiring key in `post_save`, before the commit, so a request reading in that gap cached the old rows again for good. A mutex was considered and dropped: to be correct, readers would have to hold it across read and write, writers would wait inside their transaction, and a rolled-back save would leave it held until it expired.) Response header `Cache-Control: public, max-age=300` so Cloudflare or the browser may hold it for five minutes; the client fetches once per startup anyway.

## 6. Must not change

- `beam_studio/models/monotype.py` (`Font`, `Locale`, `MonotypeDownload`) — no field, default or signal changes; `Locale` only gains a reverse relation.
  - `FontList` (`views/monotype.py:24`) — same Monotype response for every `lang`.
  - `DownloadFont` — unchanged FLUX+ gate and Monotype proxy.
  - `FontAdmin`, `LocaleAdmin` — unchanged forms; existing `Locale` rows unchanged.
- `beam_studio/storage.py` `BeamStudioWebStorage` — reused as is, not subclassed with different ACL or overwrite settings (Monotype previews and other uploads depend on it).
- `beam-studio-web` bucket — no existing object under `fonts/` or `font-preview/` is overwritten or deleted (§3, §4.2 rule 4).
- `nginx/site.conf.template` — the 32 MB limit stays unless B-decision 2 changes it explicitly.
- `pyproject.toml` / `requirements.txt` — only `fonttools` is added; it is not in `uv.lock` today, not even transitively. Checked 2026-11-30: 4.69.1, `requires-python >=3.11`, no runtime dependencies; `uv pip compile --python-version 3.12` resolves it for both `x86_64-` and `aarch64-unknown-linux-gnu`, with cp312 manylinux wheels (optional compiled speedups) and a `py3-none-any` pure-Python fallback. No system packages (no FreeType), no Node, no change to the `python:3.12` Docker image. Everything §4 uses (`ttLib`, `pens.svgPathPen`, `pens.boundsPen`, `pens.transformPen`, the CFF top dict) is pure Python.

## 7. Performance and limits

- fontTools opens a file lazily and only the name / OS/2 / head tables plus a handful of glyphs are read; the whole 14-family November batch (22 files, up to 30.1 MB) was checked and rendered locally in one run of a few seconds, far inside gunicorn's 300 s timeout. To be re-measured on the server in staging.
- The upload itself is the slow part: a 30 MB file through Cloudflare → nginx → gunicorn → S3 in the same region. One file per save keeps each request under the nginx cap.
- Catalog body: ~300 bytes per style; served from cache.

## 8. Rollout

1. **flux-id PR (#701):** `fonttools` dependency, models + migration, admin with validation and preview generation, view + route + cache invalidation, tests. `AGENTS.md` `beam_studio` bullet gains one line pointing at this spec.
2. **Staging:** deploy; upload one November family (e.g. 貓啃什錦黑) to `beam-studio-web-test`; check the endpoint, the preview in a browser, and a staging Beam Studio build reading it.
3. **Production:** deploy; publish the first new family; the bundled November fonts stay bundled (client §11 decision 4).

The client PR can land before or after: an empty catalog or a 404 is a no-op on the client (client §10).

## 9. Test plan (`beam_studio/tests/web_font.py`)

Fonts are built in `setUpTestData` with `fontTools.fontBuilder.FontBuilder` (a few glyphs, chosen names and weights), so no binary fixture is committed. S3 is the storage's `unittest` location (`FluxidS3Storage.location`) or a `mock.patch` of `storage.exists` / `save`, matching the existing beam_studio tests.

| Covers | Test |
|---|---|
| §4.2 fill | Upload a built font → `family`, `postscript_name`, `weight`, `italic`, `style` match the name table |
| §4.2 rules 1–8 | One test per rejection, asserting the error names the values found in the file |
| §4.1 existing key | Key under `fonts/` that exists → row saved with `font_file.name == key`, nothing uploaded, fields filled from the downloaded file; `../x.ttf`, `font-preview/x.svg`, a missing key, a key used by another row → rejected |
| §4.2 ProperScript case | Font with two ID1 records → default is the Windows English one; choosing the other is accepted; choosing an unrelated string is rejected |
| §4.4 | A name-keyed CFF and a TrueType font built with `FontBuilder` → `fontkit_error` false; a CID-keyed CFF (`FontBuilder.setupCFF` with `ROS`) → true; an explicit override survives re-save |
| §4.3 | Preview is valid SVG with `<path>` and no `<text>`; missing glyph → falls back to `family`; manual preview not regenerated |
| §3 no delete | `has_delete_permission` is false for both admins; `PROTECT` blocks deleting a family with files |
| §5 shape | Response matches the client §9 shape; disabled family → `hidden: true`; empty `supported_lang` → no `supportLangs` key; no pagination with 13+ files |
| §5 cache | Second request served from cache; each committed change (family, file, languages) is visible on the next request; a body cached between `save()` and commit is never served after the commit (fails if the version moves inside the transaction); bodies expire after an hour |
| §6 | Existing `MonotypeTestCase` passes unchanged; `FontList` response unchanged with web fonts present |

## 10. Open decisions

1. ~~**Two models vs one.**~~ **Confirmed 2026-11-30: two models.** Proposal was: `WebFontFamily` + `WebFontFile` (§3). A single model with family fields repeated per style is simpler to build but lets styles of one family disagree on display name, languages and preview.
2. ~~**Files over 32 MB.**~~ **Confirmed 2026-11-30: the `existing_key` field (§4.1).** Proposal was: the `existing_key` field (§4.1) — someone with bucket access uploads the file to `fonts/` by hand, staff enters the key, flux-id validates it exactly like an upload. No infra change, and the same field covers migrating bundled fonts. Cost: that one upload still needs AWS credentials, so keep it to the rare oversize file. Alternatives: an nginx `location` for the admin URL with a larger `client_max_body_size`; or browser-direct upload with the already-installed `django-s3direct` to a pending prefix, validated and copied on save — no credentials, more moving parts.
3. ~~**`fontkit_error`.**~~ **Confirmed 2026-11-30: automatic, no Node.** Proposal (updated 2026-11-30 after testing Glow Sans) was: set it automatically for CID-keyed CFF files, checkbox as override (§4.4). Alternatives: manual checkbox only; or a real fontkit check — needs Node in the `python:3.12` image or a separate job.
4. ~~**Who may publish.**~~ **Confirmed 2026-11-30.** Staff with the `beam_studio.add_webfontfamily` / `change_webfontfamily` permissions, granted per person in Django admin; no new group.
5. ~~**Slack notice on publish.**~~ **Dropped 2026-11-30: no Slack notice.** The Django admin log already records who added or changed a family.
