# PRD: Beamy native chat (replace the Dify iframe)

| | |
|---|---|
| **Status** | Implemented on branch `simon-beamy-chat`, 2026-12-11 — awaiting product-owner review. Beam Studio now talks to one unified Dify app (§7.6). Checked end to end against Dify Cloud in the web preview (desktop drawer, Welcome tab, phone sheet; zh-TW and de); Dify-side repairs, model benchmark and the graded answer-quality evaluation (relevance filter, gpt-6-luna, published 2026-12-11) in §13 |
| **Author** | Claude (Opus 5.5) for Simon Ko |
| **Created** | 2026-12-11 |
| **Target product** | Beam Studio desktop (Electron) and web, including mobile web |
| **Owner area** | Help / Beamy AI assistant |
| **Related code** | UI: `packages/core/src/web/app/components/Chat/` (`index.tsx`, `MobileBeamy.tsx`, `components/`); Dify client and stream parser: `Chat/api/`; session store: `Chat/useBeamyStore.ts`; app code and machine map: `Chat/bots.ts`; Markdown: `Chat/utils/markdown.tsx`; placements: `components/beambox/SvgEditor/SvgEditor.tsx` (drawer), `pages/Welcome.tsx` (Beamy tab); Electron: `apps/app/src/node/tabManager.ts`; i18n: `beamy` namespace in `packages/core/src/web/app/lang/*.ts`, `interfaces/ILang.ts` |
| **External repos** | None. Dify Cloud (`cloud.dify.ai`, web apps on `udify.app`, Dify 1.20.0 on 2026-12-11) is configured by FLUX outside this repo. Unified app: "Beamy (Unified)" (app id `7332dbc8-f196-4e02-9e4f-c740bcf214ea`, share code `XDkfJnr3zAfHJFAq`) |

---

## 1. Summary

Beamy, the AI assistant, is embedded today as a Dify-hosted web app in an `<iframe>` (`https://udify.app/chatbot/<code>`). The frame brings its own blue title bar, its own type and spacing, and its own UI language (English, from the bot's `default_language`), so in a Chinese or German Beam Studio the chat is the one English, differently styled island in the app.

This change drops the iframe. Beam Studio talks to the same Dify apps over HTTP and renders the conversation itself, in the app's look (bright, light, `$primary-blue` accents, antd controls) and fully localized: the chrome, the greeting, starter questions, errors and accessibility labels come from the 23 language files, and Enter respects IME composition so CJK input does not send half a word.

## 2. Background & current state

- `Chat/index.tsx` (before this change) maps the work area to one of nine Dify app codes and renders `<iframe src="https://udify.app/chatbot/<code>">`. It shows a model row (`beamy.help_for_model` / `beamy.general_help`), connecting / slow / offline overlays, and a disclaimer row. The frame is 60 px taller than its viewport to clip Dify's "Powered by" footer.
- `apps/app/src/node/tabManager.ts` strips the `Content-Security-Policy` response header of every `https://udify.app/*` request so the frame can load in Electron.
- The bots (checked 2026-12-11 through `GET /api/site` and `/api/parameters`) are all `advanced-chat` (chatflow) apps with no input variables, no file upload, no speech features. Six have "suggested questions after answer" on, five have citations (`retriever_resource`) on. Three have an English opening statement, the rest none. `default_language` is `en-US` for all.
- The Dify web-app API used by the iframe itself is reachable cross-origin: `GET https://udify.app/api/passport` with `X-App-Code: <code>` returns a passport token; later calls send `X-App-Code` and `X-App-Passport`. CORS reflects any origin, including `null` (Electron's `file://` renderer), and allows those headers.

## 3. Goals & non-goals

**Goals**

1. No iframe: the conversation is rendered by Beam Studio with the app's styles.
2. Every visible string is localized in all 23 languages; the bot is addressed in the user's language from the first message.
3. Feature parity with what users had in the frame: streaming answers, a remembered conversation, a new-chat action, stop generating, follow-up suggestions, like/dislike feedback, copy answer.
4. Failures read as product messages ("Beamy can't answer right now"), never as raw provider errors.
5. No new secret in the shipped bundle.

**Non-goals**

- Changing the Dify apps, their prompts or models.
- A FLUX-hosted proxy for the Dify Service API (see decision 1).
- Conversation list / history browser; renaming or pinning conversations.
- Showing citations (decision 4), file or image upload, voice.
- Dark appearance: the chat follows today's light surfaces, like the rest of the app (`design-tokens-and-dark-mode.md` has migrated no surface yet).

## 4. Scenarios

1. **Ask from the editor.** A user opens Ask Beamy from the left toolbar, types a question in their own language, and reads the answer as it streams in, next to the canvas.
2. **Start from a suggestion.** A new user does not know what to ask, picks one of three localized starter questions.
3. **Follow up.** After an answer, the user picks one of the follow-up questions the bot proposes.
4. **Stop a long answer.** The user stops generation mid-answer and asks something else.
5. **Come back later.** The user closes the drawer or restarts the app; the last conversation with that machine family's bot is still there.
6. **Start over.** The user starts a new chat.
7. **Rate an answer.** The user marks an answer helpful or not helpful, or copies it.
8. **Things go wrong.** Offline, Dify unreachable, or the bot's workflow fails.
9. **Phone.** The same chat in the full-screen mobile sheet (`MobileBeamy`).
10. **Welcome page.** The same chat in the Welcome page's Beamy tab, centred on wide screens.

## 5. Acceptance criteria

Entry points: the editor's left toolbar "Ask Beamy (AI assistant)" button or Help ▸ Ask Beamy (opens the right drawer); the Welcome page's "Ask Beamy" tab; on a phone-width web page, the same toolbar button (full-screen sheet).

| # | Operate | Observable result | Edge cases |
|---|---|---|---|
| 1 | Open Ask Beamy with Beam Studio in 繁體中文, no conversation yet | Model row ("適用機型：beamo II" or "FLUX 產品通用說明"), a greeting from Beamy, three starter questions, the composer with a localized placeholder, the disclaimer. No iframe in the DOM, no English text | Every language: no key falls back to English except product names |
| 2 | Type a question, press Enter | Question appears as the user's bubble on the right; a "thinking" indicator in Beamy's bubble until the first token, then text streams in; Markdown (lists, bold, code, links, tables) renders; links open in the system browser | Shift+Enter inserts a newline. Enter while an IME is composing (Zhuyin, Pinyin, Kana) only commits the composition. Empty / whitespace input cannot be sent |
| 3 | Click a starter question | It is sent exactly as shown | Starters disappear once the conversation has a message |
| 4 | After an answer, for a bot with follow-ups on | Up to three follow-up questions appear under the last answer; clicking one sends it | Bots with the feature off show none; a failed fetch shows none and logs to console |
| 5 | While an answer streams, click the stop button (send turns into stop) | Streaming ends at once, the partial answer stays with a "Stopped" note, the composer is usable | Stop before the first token: the turn shows "Stopped" with no text |
| 6 | Close the drawer, reopen; or reload the app | The same messages are shown (last 20 turns fetched from Dify), and a new question continues the same conversation | Conversation deleted or token rejected (401/404): starts fresh silently. Network errors, 429 and 5xx keep the link. Show Retry in place of the greeting and allow New chat even while restoring. Switching machine family switches to that bot's own conversation |
| 7 | Click New chat in the model row | Messages clear, greeting and starters return, next question starts a new Dify conversation | Disabled while nothing to clear; while streaming it stops the answer first |
| 8 | Click 👍 / 👎 under an answer; click again to undo | Button shows the pressed state (`aria-pressed`), feedback is sent to Dify | Rating fails: state reverts. Copy shows "Copied" briefly |
| 9 | Go offline (DevTools offline / airplane mode) | Offline notice in the status row. Disable send, starters, follow-ups and retry. Reconnect restores pending history before enabling send | Going offline mid-stream ends the turn with the network error |
| 10 | Dify unreachable / 5xx / bot workflow fails / empty answer | Beamy's bubble shows "Beamy can't answer right now. Please try again later." (or the network text) with Retry and Visit Help Center | Retry re-sends the same question in the same conversation. Raw provider error only in the console |
| 11 | Phone width (≤ 600 px) | Same chat full-screen; touch targets ≥ 40 px on touch screens (`pointer: coarse`) | The on-screen keyboard is not checked by the preview |
| 12 | Welcome page Beamy tab on a wide window | Conversation column is centred and capped at a readable width | — |
| 13 | Screen reader | The message log is a `role="log"` region with a localized label; each turn names its speaker; streaming completion is announced once, not per token; all icon buttons have localized labels | — |

## 6. Must not change

| Shared file / function | Caller — expected behaviour |
|---|---|
| `components/Chat/index.tsx` default export `Chat` (memoized, no props) | `SvgEditor.tsx` (desktop drawer `ToolBarDrawer mode="ai-chat"`) — renders inside the resizable right drawer, fills its height; `pages/Welcome.tsx` (Beamy tab, kept mounted after first open via `hasOpenedBeamy`) — fills the tab and keeps the conversation while hidden; `Chat/MobileBeamy.tsx` — fills the full-screen sheet body |
| `components/Chat/MobileBeamy.tsx` | `SvgEditor.tsx` on phones — full-screen bottom drawer, close button focused on open, closing sets drawer mode `none` |
| `beamy.ask`, `beamy.ask_assistant`, `beamy.general_help`, `beamy.help_for_model`, `beamy.disclaimer`, `beamy.offline`, `beamy.connecting` | Toolbar button, Help menu (`useMenuData.ts`), Welcome tab, `MobileBeamy` title — same text. `beamy.frame_title` is removed (only the iframe used it) |
| `apps/app/src/node/tabManager.ts` (`createTab`) | Every desktop tab — only the `udify.app` CSP-stripping hook goes; window-open handling, background colour, `initStore`, `loadURL` unchanged |
| `lang/*.ts`, `interfaces/ILang.ts` | Every consumer of other namespaces — only `beamy` keys change |

## 7. Design

### 7.1 Transport

`Chat/api/difyClient.ts` wraps the Dify **web-app** API on `https://udify.app/api` — the same endpoints, codes and identity model the iframe used, so the security posture is unchanged (the codes were already public in the bundle; no API secret ships):

| Call | Endpoint |
|---|---|
| Passport (anonymous end user) | `GET /passport` with `X-App-Code` |
| Bot parameters | `GET /parameters` |
| Send (SSE) | `POST /chat-messages` `{ inputs: {}, query, conversation_id, response_mode: 'streaming' }` |
| Stop | `POST /chat-messages/{task_id}/stop` |
| History | `GET /messages?conversation_id=…&limit=20` |
| Follow-ups | `GET /messages/{id}/suggested-questions` |
| Feedback | `POST /messages/{id}/feedbacks` `{ rating: 'like' \| 'dislike' \| null }` |

All calls send `X-App-Code` and `X-App-Passport`. A 401 drops the stored passport, fetches a new one and retries once.

The stream is parsed by `Chat/api/parseSse.ts` (fetch + `ReadableStream`, no `EventSource`, which cannot POST). Handled events: `message` / `agent_message` (append `answer`), `message_replace` (replace), `message_end` (finish), `error` (fail), `workflow_finished` with `status: 'failed'` (fail — observed 2026-12-11: a failed chatflow sends no `error` event), `ping` and workflow/node events (ignored). A stream that ends with no answer and no error is a failure too.

### 7.2 State

`Chat/useBeamyStore.ts` (Zustand, colocated) holds one session per machine family: messages, conversation id, pending task, follow-ups, load state. A session survives the drawer closing and the Welcome tab hiding. `localStorage['beamy-chat']` keeps `{ passport, conversations: { [machine]: conversationId } }` so a reload restores the conversation (decision 3). The work area picks the machine (`Chat/bots.ts`); each machine keeps its own conversation because Dify fixes a conversation's inputs at its first message.

### 7.3 UI

- **Model row** (kept): scope label left, New chat icon button right.
- **Log**: user turns right-aligned in a pale blue bubble (`rgba($primary-blue, 0.1)`); Beamy turns left with the Beamy face in a soft blue gradient disc, text on white, no heavy bubble. Under a finished answer: copy, helpful, not helpful (small grey icon buttons). Thinking: three softly pulsing dots.
- **Empty state**: larger Beamy disc, localized greeting, three localized starter chips (light border, pale blue hover wash).
- **Composer**: rounded field with a light edge, auto-growing `TextArea` (1–6 rows), a round primary send button that becomes stop while streaming.
- **Disclaimer row** (kept) under the composer.
- Markdown is rendered by `Chat/utils/markdown.tsx` to React elements (no HTML injection): headings, paragraphs, emphasis, inline and fenced code, ordered/unordered/nested lists, blockquotes, tables, rules, links (http/https and mailto only, opened with `browser.open`), images inline when served over https (otherwise their alt text).

### 7.4 Localization

- New `beamy` keys in all 23 languages: greeting, starter questions, placeholder, send/stop, new chat, copy/copied, helpful/not helpful, thinking, stopped, the two error texts, log label, speaker names, follow-up label.
- The bot's own English opening statement is not shown; the localized greeting replaces it. Starter questions are in the UI language, so the bot answers in that language from the first turn.
- Enter is ignored while `isComposing` (or `keyCode 229`) so IME input is never sent mid-composition.

### 7.5 Electron

The `onHeadersReceived` hook for `https://udify.app/*` in `tabManager.ts` is removed: no frame loads from `udify.app` any more, and fetch responses are not subject to CSP.

### 7.6 Unified Dify app (2026-12-11)

Beam Studio no longer picks one of nine per-machine Dify apps. It talks to **Beamy (Unified)** and sends two inputs with every conversation: `machine` (from the work area: `beamo`, `Beambox`, `Beambox II`, `HEXA`, `HEXA RF`, `Promark`, `Ador`, `beamo II`, or `General`) and `language` (the active UI language, e.g. `zh-tw`). The chatflow:

1. **Context Classifier** (gpt-6-luna, reasoning none, structured output) rephrases the question and names the language the user wrote in (`language` field); with no product named it defaults to the `machine` input instead of a hard-coded beamo II.
2. **HTTP Request → OpenAI Decisions** (`POST /v1/decisions`, `gpt-6-luna`, one `choice` question over the nine targets). It decides from the user's own words (`original`), falling back to `machine`, then `General`. The OpenAI key is the app's secret environment variable `OPENAI_API_KEY`. On any HTTP failure the node outputs a default empty body.
3. **IF/ELSE** on the response text (`"choice":"<target>"`, closing quote included so `beamo` ≠ `beamo II`, `HEXA` ≠ `HEXA RF`) → one knowledge-retrieval node per target: each machine's knowledge base plus Beam Studio; General = Beam Studio only. When Decisions answers General (or fails) but a machine is selected, eight more cases route on the `machine` input, so General is reached only when nothing is selected. Every retrieval queries the rephrased question, top 10, score ≥ 0.1, weighted hybrid search.
4. **Relevance filter** — *Build relevance request* (Code) → *Relevance filter* (HTTP, OpenAI Decisions, one `predicate` question per retrieved passage, title + first 1200 characters) → *Keep relevant passages* (Code). Passages with probability ≥ 0.3 are kept (at most six), grouped per article in document order, each article headed by its title and its `source_url` from document metadata. If the filter call fails, the top five passages by score are used. The three nodes add about 0.4 s and $0.0003 per question.
5. **Forming Response** (gpt-6-luna, reasoning low) answers directly from the kept passages, with no coded-analysis step: the customer's machine and language are stated in the prompt; error messages start with the action the message asks for; procedures are given as complete ordered checklists; links are cited only from the context's `source_url` lines; the support sentence is translated into the reply language. **Answer** streams it token by token.

The answer prompt no longer carries a hard-coded article list. The one it inherited from the beamo II app listed beamo II articles for every machine, under a link template (`/hc/en-us/<id>`, without `/articles/`) that opens the Help Center's "page doesn't exist".

The old nine apps are untouched apart from the rerank repair in §13 and keep serving released Beam Studio versions.

## 8. Data contracts

Stored (`localStorage['beamy-chat']`):

```ts
interface StoredState { conversations?: Record<string /* machine */, string /* conversation id */>; passport?: string }
```

Sent with each question (`POST /chat-messages`): `inputs: { machine: string; language: string }`.

Message model (store):

```ts
interface BeamyMessage {
  answer: string;
  error?: 'network' | 'unavailable';
  feedback?: 'dislike' | 'like' | null;
  id: string;              // Dify message id once known, else a local id
  query: string;
  status: 'done' | 'error' | 'pending' | 'stopped' | 'streaming';
}
```

## 9. Rollout

One PR from `simon-beamy-chat`: PRD, client and parser with specs, store with specs, UI with specs, 23 language files, the Electron hook removal.

## 10. Open decisions

1. ~~Transport~~ — **Decided 2026-12-11**: Dify web-app API with the public app codes. The Service API (`api.dify.ai/v1`) needs a secret app key that would ship in the bundle and let anyone spend FLUX's quota; a FLUX proxy holding the key is the right long-term home if the web-app API changes. The client is isolated in one file so the switch is local.
2. ~~Markdown library~~ — **Decided 2026-12-11**: a small in-house renderer to React elements instead of adding `react-markdown` + `remark-gfm` (new dependencies and lockfile churn for both apps). Revisit if answers need footnotes, math or syntax highlighting.
3. Conversation memory — keep only the last conversation per bot (current), or add a history list? Pending product input.
4. Citations — five bots can return `retriever_resources`; the metadata is not shown, because document names have no link to open. The beamo II chatflow already appends a Markdown "Source(s)" list with Help Center links to its answers, which renders as links. Pending: whether every bot should do the same.
5. ~~Bot-side language~~ — **Decided 2026-12-11**: the unified app takes a `language` input; the reply follows the question's language and falls back to the UI language.
6. English hand-off reply — the chatflows end in a "Code → Answer" step that sometimes replaces the answer with a fixed English text ("To get this sorted out, our expert team will need to take a closer look. Could you please email them directly at support@flux3dp.com?…"). On 2026-12-11 the Beambox bot gave it for "雷射要怎麼對焦？" in 3 of 5 runs and a full Chinese answer otherwise. Localizing it (or letting the LLM write it) is a Dify change. **Done 2026-12-11 in the unified app**: the escalation is written in the reply's language, and the extracting Code node (which also cut the first 15 characters when the model omitted `<final_response>`) is gone. The old apps still have it.

7. ~~One app or nine~~ — **Decided 2026-12-11**: one unified app; machine knowledge is chosen per question (Decisions API), with the work area as the default.
8. ~~Models~~ — **Decided 2026-12-11**, revised the same day from the graded evaluation in §13: Context Classifier, routing and relevance filter all `gpt-6-luna` (classifier reasoning none), answer `gpt-6-luna` reasoning low. It graded as well as or better than gpt-5.4-mini at a tenth of the cost and about 0.5 s faster. Earlier benchmark: Claude Haiku 4.5 and Gemini 3.5 Flash answered no faster and cited less; gpt-5.4-nano broke the classifier's JSON; gpt-4.1-nano is retired at OpenAI.
9. ~~Rerank~~ — **Decided 2026-12-11**: the SiliconFlow rerank (key returns 401) is replaced by the Decisions relevance filter (§7.6 step 4), which drops unrelated passages such as connection errors returned for "won't cut through". Knowledge bases stay on weighted hybrid search.
10. Released Beam Studio versions still use the per-machine apps. The beamo II and HEXA RF apps keep the broken `/hc/en-us/<id>` link template; fixing it (adding `/articles/`) was offered on 2026-12-11 and not chosen. Pending.

## 11. Risks & follow-ups

- The web-app API is Dify's own front-end API, not a published contract; a Dify upgrade could change it (the passport header already moved from `Authorization` to `X-App-Passport` in 1.x). The client logs the failing endpoint and the UI degrades to the error state with a Help Center link.
- Passport tokens have no expiry claim today; a 401 triggers one refresh.
- Production outage 2026-12-11: all nine bots failed with OpenAI `insufficient_quota` (real users since at least 12/04); FLUX added credits the same day.
- The OpenAI key lives in the unified app's secret variable and in the TEST copies made for the evaluation; rotate it there if it changes, and delete the copies when they are no longer needed.
- Time to first text is about 5.5–6 s: classifier and routing ~1.2 s, retrieval ~1.3 s, filter ~0.4 s, answer ~2.5 s, plus Dify's scheduling between nodes. Showing progress from the stream's node events ("Searching the beamo II guides…") would make the wait feel shorter.
- Knowledge-base content limits answer quality more than the pipeline now (grades for "helpful" stay around 3/5): the seven older knowledge bases split articles into small chunks (often under 1,000 characters), so a long procedure such as "Material cannot be cut through" arrives in fragments; the Help Center has articles no knowledge base holds (#934, #927 outside beamo II); 13 V3 articles are empty (7 need a Help Center sign-in); feature wording differs from questions (Beam Studio's trace lives in "2-3 Image Object", which "bitmap to vector" does not retrieve). Follow-up: re-chunk the older knowledge bases with larger chunks and sync them with the Help Center.

## 12. Test plan

| Criterion | Test |
|---|---|
| 1, 3, 7, 13 | `Chat/index.spec.tsx` — greeting, starters, model row, new chat, a11y labels; Jest with mocked store/client |
| 2, 5, 10 | `Chat/api/parseSse.spec.ts`, `Chat/useBeamyStore.spec.ts` — chunked SSE, replace, end, error event, failed workflow, empty stream, abort/stop, 401 retry |
| 2 (IME) | `Chat/components/Composer.spec.tsx` — Enter, Shift+Enter, Enter while composing |
| 2 (Markdown) | `Chat/utils/markdown.spec.tsx` — each block/inline form, unsafe link schemes dropped |
| 4, 6, 8 | `Chat/useBeamyStore.spec.ts` — follow-ups, history restore, transient failures and 401/404 fallback, feedback revert |
| 9, 11, 12 | Manual in the web preview (phone and wide Welcome layouts), offline via DevTools |
| End to end | Manual against Dify once the bots answer again (see §13) |

## 13. Verification log

- 2026-12-11, Dify repairs (whole workspace):
  - All nine knowledge bases (752 documents) had every document disabled and their vector collections gone ("Collection not found"); app retrievals had stopped on 2026-08-25/27, so Beamy had been answering without its documents. All documents were re-enabled and re-indexed (Team plan, within quota).
  - Restoring the indexes exposed a broken SiliconFlow rerank key (401): seven knowledge bases used it inside hybrid search (silently returning nothing) and four retrieval nodes in the beamo II, HEXA RF and HEXA apps used it (failing the whole run). Knowledge bases switched to weighted score; the four nodes' rerank turned off and those three apps republished (their drafts matched the published versions apart from this).
  - Four retrieval nodes in the old flows searched with the classifier's whole raw output instead of the rephrased question; fixed in the unified app only.
- 2026-12-11, unified app, 12 questions (all nine targets; zh-TW, en, ja; machine named vs. selected), two runs of the final configuration: routing 24/24, escalations 1/24, answers citing Help Center sources 16/24, no reasoning leaked into the reply, median time to first text 6.9–8.1 s, intent + routing 0.9–1.1 s. Before the knowledge bases were repaired the same set gave 8/12 escalations.
- Answer-model benchmark (same 12 questions): gpt-5.4-mini medium — first text 6.55 s, 10 cited, 0 escalations; gpt-5.4-mini low — 6.18 s, 7 cited; Claude Haiku 4.5 — 6.03 s, 5 cited, 4 escalations; Gemini 3.5 Flash — 7.63 s with one 224 s outlier, 5 cited, 2 escalations (and it bills Dify's limited platform credits).
- 2026-12-11, OpenAI model plugin 0.4.2 → 1.2.1 (adds the gpt-6 family; 1.x calls the Responses API). Right after the update Beamy (Promark) failed: its gpt-4o-mini nodes still sent `presence_penalty`/`frequency_penalty`/`top_p`, which 1.x rejects. Those parameters were removed from Promark, Ador Develop and Knowledge Helper and the apps republished; teammates' unpublished drafts were put back unchanged. Every other bot answered before and after.
- 2026-12-11, quality evaluation: 20 questions — the standard "切不斷怎麼辦" and "beamo II 列印效果不佳" in zh-TW/en/ja/de, plus Beam Studio machine error messages pasted verbatim from the language files (#900, #902, #910, #913, #919, #920, #927, #929, #931, #934 in en, zh-TW, ja, de, fr, es) across all nine targets. Answers graded blind by a separate model on helpfulness, language, machine fit, escalation and citations.
  - Broken links: the answer prompt of the unified, beamo II and HEXA RF apps carries a hard-coded article list (in the unified app, beamo II's list for every machine) whose link template `support.flux3dp.com/hc/en-us/<id>` lacks `/articles/` and opens the Help Center's "page doesn't exist". 8–10 of 20 answers carried such a link.
  - Knowledge gaps: only the first chunk (V3 knowledge bases) or a separate front-matter chunk (older ones) held an article's link, so most retrieved passages had none. 13 V3 articles are empty ("null"): 7 need a Help Center sign-in, 6 are public (two LightBurn guides, four short HEXA RF add-on pages). #934 exists on the Help Center but in no knowledge base; #927 is only in beamo II's.
  - Knowledge-base fix applied: a `source_url` metadata field on all 752 documents, which retrieval returns with every passage.
  - Variants, each on all 20 questions (first text = median time to the first streamed text; cited = answers with a valid article link; overall = blind grade out of 10, two grading rounds where run twice):

    | Variant | First text | Cited | Broken links | Overall | Cost / answer |
    |---|---|---|---|---|---|
    | Production before (gpt-5.4-mini medium, hard-coded list) | 8.6 s | 10 | 10 | 5.15 / 5.00 | $0.0087 |
    | + relevance filter, top 10 | 7.0 s | 11 | 8 | — | — |
    | + selected-machine routing, list removed | 7.0 s | 8 | 0 | — | — |
    | + `source_url` per passage (F3, gpt-5.4-mini) | 6.5 s | 17 | 0 | 5.85 / 5.80 | $0.0060 |
    | F3 with gpt-6-luna medium | 6.8 s | 13 | 0 | 5.65 | $0.0020 |
    | F3 with gpt-6-luna low, luna classifier (F5) | 5.8 s | 14 | 0 | 6.55 / 5.55 | $0.0005 |
    | F5 + rewritten answer prompt (F6) | 5.4 s | 17 | 0 | 6.00 / 5.30 | — |
    | F6 + filter cutoff 0.3, no "the guide lacks" remarks (F7) | 6.1 s | 18 | 0 | 5.80 (beat F6 in 11 of 20 pairs, lost 2) | — |
    | F7 + language from the classifier (F9, **published**) | 5.3–6.0 s | 18–19 | 0 | — | < $0.001 |

  - Language: F7/F8 answered 1 of 20 English error messages in Chinese (following the articles' language); F9 names the user's language in the classifier and gave 0 wrong-language replies in 60 runs (en, zh-TW, ja, de, fr, es).
  - Production "Beamy (Unified)" was replaced by F9 on 2026-12-11 with the product owner's approval, after checking its draft matched the published version; the same 20 questions then gave routing 20/20, first text 6.0 s, 19 cited, 0 broken links, 0 wrong-language replies.

- 2026-12-11: all nine app codes answer `/passport`, `/site`, `/parameters`, `/messages`, `/conversations`, stop and feedback from a cross-origin page (`Origin: http://127.0.0.1:8080` and `Origin: null`, as Electron's `file://` sends).
- 2026-12-11, morning: every `/chat-messages` run of all nine bots failed in the "Knowledge Router" node with OpenAI 429 `insufficient_quota` (a production outage of the iframe too). FLUX added credits; later runs succeeded.
- 2026-12-11, web preview: a real beamo II answer streamed into the Welcome tab and the editor drawer, rendered as Markdown with its Source(s) link; after a reload the conversation was restored from `/messages` in the phone sheet. Markdown edge cases (tables, nested lists, code), follow-ups, the failure state with Retry, and Stop were exercised with a mocked stream. Answers arrive as one `message` event from these chatflows today, so "streaming" shows the thinking dots, then the whole answer.
- Touch targets measured at 40 × 40 px under `pointer: coarse` (copy, rating, send/stop, new chat).
- Jest: 7 Chat suites (48 tests) plus SvgEditor, Welcome, menu, i18n and lang suites (254 tests in all) and `apps/app` tabManager (37) pass. Type check: no errors in the changed files (1118 elsewhere, unchanged from the branch base).
