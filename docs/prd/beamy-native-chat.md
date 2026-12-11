# PRD: Beamy native chat (replace the Dify iframe)

| | |
|---|---|
| **Status** | Implemented on branch `simon-beamy-chat`, 2026-12-11 — awaiting product-owner review. Checked end to end against Dify Cloud in the web preview (desktop drawer, Welcome tab, phone sheet; zh-TW and de) after OpenAI credits were restored; see §13 |
| **Author** | Claude (Opus 5.5) for Simon Ko |
| **Created** | 2026-12-11 |
| **Target product** | Beam Studio desktop (Electron) and web, including mobile web |
| **Owner area** | Help / Beamy AI assistant |
| **Related code** | UI: `packages/core/src/web/app/components/Chat/` (`index.tsx`, `MobileBeamy.tsx`, `components/`); Dify client and stream parser: `Chat/api/`; session store: `Chat/useBeamyStore.ts`; bot map: `Chat/bots.ts`; Markdown: `Chat/utils/markdown.tsx`; placements: `components/beambox/SvgEditor/SvgEditor.tsx` (drawer), `pages/Welcome.tsx` (Beamy tab); Electron: `apps/app/src/node/tabManager.ts`; i18n: `beamy` namespace in `packages/core/src/web/app/lang/*.ts`, `interfaces/ILang.ts` |
| **External repos** | None. Dify Cloud (`cloud.dify.ai`, web apps on `udify.app`, Dify 1.20.0 on 2026-12-11) is configured by FLUX outside this repo |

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
| 6 | Close the drawer, reopen; or reload the app | The same messages are shown (last 20 turns fetched from Dify), and a new question continues the same conversation | Conversation deleted or token rejected (401/404): starts fresh silently. Switching machine family switches to that bot's own conversation |
| 7 | Click New chat in the model row | Messages clear, greeting and starters return, next question starts a new Dify conversation | Disabled while nothing to clear; while streaming it stops the answer first |
| 8 | Click 👍 / 👎 under an answer; click again to undo | Button shows the pressed state (`aria-pressed`), feedback is sent to Dify | Rating fails: state reverts. Copy shows "Copied" briefly |
| 9 | Go offline (DevTools offline / airplane mode) | Offline notice in the status row, send disabled; back online re-enables it | Going offline mid-stream ends the turn with the network error |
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

`Chat/useBeamyStore.ts` (Zustand, colocated) holds one session per app code: messages, conversation id, pending task, follow-ups, load state. A session survives the drawer closing and the Welcome tab hiding. `localStorage['beamy-sessions']` keeps `{ [code]: { passport, conversationId } }` so a reload restores the conversation (decision 3). The work area picks the code (`Chat/bots.ts`, same mapping as before).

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

## 8. Data contracts

Stored (`localStorage['beamy-sessions']`):

```ts
type StoredSessions = Record<string /* app code */, { conversationId?: string; passport?: string }>;
```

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
5. Bot-side language — the bots have no input variable for the UI language; they answer in the language of the question. A `language` input on the chatflows would make answers follow the UI language even for mixed-language questions. Needs a Dify change. Pending.
6. English hand-off reply — the chatflows end in a "Code → Answer" step that sometimes replaces the answer with a fixed English text ("To get this sorted out, our expert team will need to take a closer look. Could you please email them directly at support@flux3dp.com?…"). On 2026-12-11 the Beambox bot gave it for "雷射要怎麼對焦？" in 3 of 5 runs and a full Chinese answer otherwise. Localizing it (or letting the LLM write it) is a Dify change. Pending.

## 11. Risks & follow-ups

- The web-app API is Dify's own front-end API, not a published contract; a Dify upgrade could change it (the passport header already moved from `Authorization` to `X-App-Passport` in 1.x). The client logs the failing endpoint and the UI degrades to the error state with a Help Center link.
- Passport tokens have no expiry claim today; a 401 triggers one refresh.
- Production outage 2026-12-11: all nine bots fail with OpenAI `insufficient_quota`. Not a code issue, but the new error state is what users will see until it is fixed.

## 12. Test plan

| Criterion | Test |
|---|---|
| 1, 3, 7, 13 | `Chat/index.spec.tsx` — greeting, starters, model row, new chat, a11y labels; Jest with mocked store/client |
| 2, 5, 10 | `Chat/api/parseSse.spec.ts`, `Chat/useBeamyStore.spec.ts` — chunked SSE, replace, end, error event, failed workflow, empty stream, abort/stop, 401 retry |
| 2 (IME) | `Chat/components/Composer.spec.tsx` — Enter, Shift+Enter, Enter while composing |
| 2 (Markdown) | `Chat/utils/markdown.spec.tsx` — each block/inline form, unsafe link schemes dropped |
| 4, 6, 8 | `Chat/useBeamyStore.spec.ts` — follow-ups, history restore and 404 fallback, feedback revert |
| 9, 11, 12 | Manual in the web preview (phone and wide Welcome layouts), offline via DevTools |
| End to end | Manual against Dify once the bots answer again (see §13) |

## 13. Verification log

- 2026-12-11: all nine app codes answer `/passport`, `/site`, `/parameters`, `/messages`, `/conversations`, stop and feedback from a cross-origin page (`Origin: http://127.0.0.1:8080` and `Origin: null`, as Electron's `file://` sends).
- 2026-12-11, morning: every `/chat-messages` run of all nine bots failed in the "Knowledge Router" node with OpenAI 429 `insufficient_quota` (a production outage of the iframe too). FLUX added credits; later runs succeeded.
- 2026-12-11, web preview: a real beamo II answer streamed into the Welcome tab and the editor drawer, rendered as Markdown with its Source(s) link; after a reload the conversation was restored from `/messages` in the phone sheet. Markdown edge cases (tables, nested lists, code), follow-ups, the failure state with Retry, and Stop were exercised with a mocked stream. Answers arrive as one `message` event from these chatflows today, so "streaming" shows the thinking dots, then the whole answer.
- Touch targets measured at 40 × 40 px under `pointer: coarse` (copy, rating, send/stop, new chat).
- Jest: 7 Chat suites (48 tests) plus SvgEditor, Welcome, menu, i18n and lang suites (254 tests in all) and `apps/app` tabManager (37) pass. Type check: no errors in the changed files (1118 elsewhere, unchanged from the branch base).
