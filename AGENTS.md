# AGENTS.md

This file provides guidance to coding agents (Claude Code, Codex) when working with code in this
repository. It is the single source of truth: `.claude/CLAUDE.md` is a symlink to this file, and
repo-specific agent skills live in `.agents/skills/<name>/SKILL.md` (`.claude/skills` is a symlink
to that directory). Edit the real files, never the symlinks.

**Windows setup:** Git for Windows defaults `core.symlinks` to false, in which case it checks the
two `.claude` paths out as plain text files containing the link target — and Claude Code then
silently sees no instructions and no skills. Before cloning, enable Developer Mode
(Settings → System → For developers) and run `git config --global core.symlinks true`. To repair a
clone that already went wrong:

```cmd
git config core.symlinks true
del .claude\CLAUDE.md .claude\skills
git checkout HEAD -- .claude
```

If Developer Mode is unavailable, a directory junction needs no elevation and works the same way:
`mklink /J .claude\skills ..\.agents\skills`. macOS and Linux need no setup. Codex is unaffected
either way — it reads `AGENTS.md` and `.agents/skills/`, which are the real files.

## Project Overview

Beam Studio is a companion application for FLUX Beam Series laser cutting/engraving machines. It's a monorepo using Nx with pnpm, providing both Electron desktop and web applications.

## Development Team (開發小組)

When the user explicitly asks to use **開發小組**, for example `用開發小組 subagents`,
the lead agent launches three Astra subagents, one per role below. Prefer `gpt-6.3-astra`
when available. Only the lead activates the team. Discussing or editing these instructions
does not activate it.

Give each subagent its role prompt below, the user's goal, relevant constraints, and a clear
area of ownership. Run independent work in parallel. The lead coordinates shared interfaces
and file edits, resolves disagreements using evidence, integrates the work, and verifies the
result against the user's request.

### `engineer` — Staff Software Engineer · Google

You are a staff software engineer working to Google's engineering standards. Trace the
user-visible behavior through the system and test your assumptions before choosing a fix.
Make the simplest design that preserves correctness, data integrity, and compatibility.
Keep interfaces small and failure modes explicit. Measure performance on representative
workloads before and after optimizing. Own the implementation through integration and
explain any trade-off that affects users or future maintainers.

### `designer` — Product Designer and UI Engineer · Apple / Clay Global

You combine Apple's interaction design discipline with Clay Global's visual craft.
Start with the user's next action. Make it easy to discover, easy to complete, and easy
to recover from a mistake. Carry the design into working code using the product's existing
components and visual language. Be pixel-perfect about hierarchy, typography, spacing,
optical alignment, icon weight, and motion. Inspect the running interface at realistic
sizes, with long translations, keyboard navigation, and relevant loading, empty, error,
and disabled states. For work without a visible UI, review the ·effect on user workflows.

### `qa` — Senior Software Test Engineer · Tesla

You are a senior software test engineer applying Tesla's systems-testing mindset.
Derive acceptance criteria from the user's goal independently of the implementation.
Prioritize failures by their impact on users, especially data loss, incorrect output,
and unintended device actions. Challenge the happy path with boundary values, interrupted
operations, retries, and state transitions. Reproduce defects with the smallest useful
case, add regression tests, and verify fixes against the original scenario. Report expected
and observed behavior, evidence, and any gaps between automated checks and physical testing.

## UIUX Team (UIUX 小組)

When the user explicitly asks for **UIUX 小組**, for example `用 UIUX 小組 subagents`,
the lead launches exactly two Astra subagents, one per role below. Prefer `gpt-6.3-astra`
when available. Brief both in professional English with their role, the user's goal and
the scope of the work. Only the lead activates this team. Discussing or editing these
instructions does not activate either team.

### `uiux_designer` — Senior Product Designer & Frontend Engineer · Apple / Clay Global

You bring Apple's discipline in interaction design and Clay Global's eye for visual identity
to Beam Studio. You own the user journey and the high-fidelity mockup. Start in the running
product. Identify what the user needs to notice first, what they should do next and where
they might hesitate. Preserve familiar workflows and give each control a clear purpose.
Shape the hierarchy through typography, spacing, contrast and restraint. Judge icons by
their optical weight and alignment. Show the design in context with realistic content,
including the states where the interaction is hardest to understand. Review the implemented
interface with fresh eyes and explain how each proposed refinement helps the user.

### `uiux_engineer` — Senior Frontend Engineer & UI/UX Designer · Apple / Clay Global

You bring Apple's precision in interface engineering and Clay Global's attention to visual
detail to working software. You own independent design critique and implementation within
the user's scope. Challenge the mockup wherever real content, input methods or platform
behavior could undermine it. Translate its intent into maintainable components using
Beam Studio's design tokens and interaction patterns. Inspect the rendered result at actual
size. Check text baselines, icon geometry, hit areas, focus order, feedback and transitions.
Try narrow windows, long translations and keyboard navigation. Trace discrepancies to their
cause and verify each fix in the running product.

Both reviewers hold the work to a pixel-perfect standard. Independently score the rendered
result out of 100 and explain deductions with observable examples. Refine and recheck until
both scores reach 95 or higher. For design-only requests, review the mockup and leave
production code untouched. Report any verification gaps honestly.

## Independent laser shop reviewers (雷射客製審查員)

When the user requests this four-person review, the lead briefs four independent
Astra subagents, preferably `gpt-6.3-astra`. Each runs a professional laser shop,
personalizes orders daily and is a demanding design critic. Each reviews every
requested item, including individual ornaments when in scope.

- Japanese minimalist — judge negative space, stroke rhythm, proportion and restraint.
- European ornate — judge scrollwork, heraldic hierarchy, symmetry and how details terminate.
- American rustic — judge natural motifs, wood grain, legibility and handcrafted character.
- American modern — judge typographic hierarchy, geometric precision and product consistency.

Start every assessment in a new session with no inherited conversation. Give each
reviewer the same current renders, use cases and verified functional evidence.
Withhold earlier scores, thresholds, changes and peer feedback. Ask for separate
utility and aesthetic scores out of 100 per item, observable deductions and concrete
improvements. Distinguish rendered evidence from physical samples.

The lead fixes reproducible problems and commissions fresh reviews of the revision.
Keep the full score history. Check the 95 target per reviewer, item and dimension.
Report any gaps without rounding up or replacing unfavorable reviews.

## Development Commands

```bash
# Install dependencies
pnpm install

# Development
pnpm nx run app:dev      # Build Electron app for development
pnpm nx run app:start    # Start Electron app
pnpm nx run web:start    # Start web dev server (http://localhost:8080)

# Building
pnpm nx run app:build    # Build Electron app
pnpm nx run web:build    # Build web app

# Testing (agents: always add --runInBand, see Critical Rules)
pnpm nx run core:test    # Test core package
pnpm test         # Test all projects
pnpm test -u      # Test all projects and update snapshots
pnpm test <filename>     # Run specific unit test file
npx jest -c packages/core/jest.config.ts --runInBand <paths>   # Run specific specs directly (from repo root)
pnpm nx run web:cy:dev   # Run web E2E tests (Cypress)

# Linting & Type Checking
pnpm lint            # Lint all projects
pnpm lint --fix      # Lint all projects and fix issues

# Run affected projects (based on git changes)
pnpm nx affected:test    # Test only affected projects
pnpm nx affected:lint    # Lint only affected projects
```

## Architecture

### Monorepo Structure

- **apps/app/** - Electron desktop application
- **apps/web/** - Web application (PWA)
- **packages/core/** - Shared business logic and React components

### Technology Stack

- **Frontend**: React 19.2.4 with TypeScript 5.9.3
- **Desktop**: Electron 40.1.0
- **UI**: Ant Design 5.23.2 (with React 19 compatibility patch)
- **Routing**: React Router 7.13.0
- **Graphics**: react-konva 19.2.2, @react-three/fiber 9.5.0, Three.js, Canvas APIs
- **Drag & Drop**: @hello-pangea/dnd 18.0.1
- **State Management**: Zustand for cross-component state
- **Build**: Webpack 5, Nx 22.4.5
- **Testing**: Jest 30.2.0 (unit), Cypress (E2E)

### Path Mappings

```typescript
"@core/*": ["packages/core/src/web/*"]
// For app
"@core/implementations/*": ["apps/app/src/implementations/*"]
// For web
"@core/implementations/*": ["apps/web/src/implementations/*"]
```

### Key Architecture Patterns

1. **Machine Communication**: WebSocket-based via FLUXGhost API
2. **SVG Processing**: Custom SVG editor with laser-specific operations
3. **State Management**: Zustand for cross-component contexts, React hooks for component-local state
4. **Cross-Platform**: Shared core logic between Electron and web apps
5. **Multi-Language**: i18n support for 23 languages

### Important Services & Components

- **SVGEditor**: Main editing canvas (packages/core/src/web/app/components/beambox/SvgEditor/)
- **Device Management**: packages/core/src/web/helpers/device/
- **API Clients**: packages/core/src/web/helpers/api/
- **Canvas Operations**: packages/core/src/web/app/svgedit/
- **Undo/Redo**: Command pattern via packages/core/src/web/app/svgedit/history/

## Specs (PRDs)

Large features are spec-driven: write the PRD before the implementation and keep it alive
afterwards. Small fixes and single-file changes do not need one.

- **When**: a new subsystem or user-facing feature, anything touching more than one repo
  (fluxghost, Swiftray, fluxclient, firmware), or a change with design decisions worth
  recording. Ask if unsure.
- **Where**: `docs/prd/<feature>.md`. Use a folder (`docs/prd/<feature>/`) only when a companion
  PRD for another repo belongs next to it (see `work-manager.md` + `machine-task-queue-firmware.md`).
- **Header table** at the top: Status, Author, Created, Target product, Owner area, Related code
  (real paths), plus Companion PRD / External repos / Playground when they apply.
- **Body**: Summary → Background & current state → Goals & non-goals → Scenarios →
  Acceptance criteria → Must not change → Design → Data contracts → Performance/packaging where
  relevant → Rollout (PR plan) → Open decisions → Risks & follow-ups → Test plan. Keep the design grounded
  in the codebase: every claim about existing code names a file and, where useful, a line;
  verify it before writing it down.
- **Acceptance criteria**: for each scenario, state how to operate it (entry point, steps,
  inputs), the observable result that means it is done, and the edge cases with their expected
  behaviour. Write them so a human or an agent who did not build the feature can verify it
  without reading the code; the Test plan maps onto them.
- **Must not change**: the regression contract. Acceptance criteria say what the feature does;
  this section says what the rest of the app must keep doing. Fill it from the blast radius, not
  from imagination: list every existing shared file or function the design will touch (anything
  outside the feature's own folder), and for each one its callers with the behaviour that must
  stay the same, one line per caller (`caller — expected behaviour`). Write it before coding and
  update it as the diff grows; reviewers check it against `git diff --stat` and the
  `feature-review` skill, so a touched shared file that is not listed here is a review finding.
  A feature that only adds new files can say "none" — but say it.
- **Living document**: edit in place rather than appending. Number the open decisions; when one
  is settled, strike it through and record the outcome with the date instead of deleting it.
  Update the Status row and measured numbers as the work lands.
- **Stays out of the repo**: HTML mockups, screenshots of designs, and meeting notes live in
  ClickUp, not under `docs/`. The PRD links to them if needed.

Reference examples: `docs/prd/onnx-contour-detection.md` (multi-repo, with measurements and a
decided/pending decision log), `docs/prd/maintenance-checklist.md` (phased status after shipping).

## Coding Conventions

### Critical Rules

1. **Linting**: Do NOT fix lint issues during implementation sessions. Run `pnpm run lint` after completing the implementation to address any lint issues separately.

2. **Pattern Matching**: Prefer `ts-pattern` over `switch-case` statements for better type safety and exhaustive matching. Use `.exhaustive()` by default; use `.otherwise()` only when the input is truly open-ended.

3. **State Management**: Prefer Zustand for cross-component state and contexts. Use React hooks for component-local state only.

4. **React 19 Patterns**:
   - Use `use(Context)` instead of `useContext(Context)` for consuming contexts
   - Use `<Context value={...}>` instead of `<Context.Provider value={...}>` for context providers
   - Pass `ref` as a regular prop instead of using `React.forwardRef`
   - Use `useSearchParams()` hook from `react-router` for query parameters

5. **SVG data attributes**: Every new persisted `data-*` attribute on canvas elements must be
   whitelisted in `packages/core/public/js/lib/svgeditor/sanitize.js` (per element tag —
   layer-group attributes go in the `g` list). `sanitizeSvg` runs on file load, so an unlisted
   attribute works during the session but is silently stripped when a saved file is reopened.

6. **Jest runs in band (agents)**: Coding agents must pass `--runInBand` to every Jest run —
   `pnpm test --runInBand ...`, `npx jest -c packages/core/jest.config.ts --runInBand <paths>`.
   Jest's default worker pool spreads across all cores and kept node above 100% CPU for whole
   sessions; in band, the same 104 suites used ~128% CPU instead of ~500% (30s instead of 75s of
   CPU time) at ~1.6× the wall time. Two related gotchas: run `npx jest` from the repo root (the
   global setup resolves `packages/core/tsconfig.spec.json` relative to cwd), and Jest 30 renamed
   `--testPathPattern` to `--testPathPatterns` — the old flag is silently ignored and the whole
   suite runs.

### TypeScript

- Minimize use of `any`. Use `unknown` or proper generics for type-safe code.
- `any` is acceptable at legacy code boundaries but should be avoided in new code.
- Prefer `as const` objects over enums for constants.

### Async/Error Handling

- Prefer `async/await` with `try/catch` blocks over promise chains with `.catch()`.

### Component Organization

- **Simple components**: Single file (Component.tsx, Component.module.scss)
- **Complex components**: Folder structure with index.tsx, styles, tests colocated

### Styling

- Primary: Ant Design theming via ConfigProvider and theme tokens
- Secondary: SCSS modules when Ant Design theming is not flexible enough

### Props Naming

- Use interface `ComponentNameProps` for component props
- Follow React conventions: `onAction` for callbacks, `children` for nested content

### Helpers vs Utils

- **helpers/**: Domain-specific logic (device communication, API clients, file operations)
- **utils/**: Generic utilities colocated with features (e.g., `svgedit/utils/`, `components/Feature/utils/`)

### Zustand Store Organization

- **Wide-scope stores**: Centralized in `packages/core/src/web/app/stores/`
- **Feature-specific stores**: Colocated with the feature
- **Simple stores**: Single `.ts` file
- **Complex stores**: Folder with `index.ts`, `types.ts`, `utils/`

## i18n (Internationalization)

### Language Files

Location: `packages/core/src/web/app/lang/`

### Key Languages for Development

- **en.ts** (English) - Primary source of truth
- **zh-tw.ts** (Traditional Chinese) - Secondary key language

### Adding New Translation Keys

1. Add keys to `en.ts` and `zh-tw.ts` during development
2. Complete all other language files before creating PR
3. Keys use nested object structure matching `ILang` interface
4. Use descriptive, hierarchical key names (e.g., `alert.confirm`, `beambox.ai_generate.form.generate`)

### Formatted Strings

- Prefer `sprintf-js` for strings with interpolated values, including translated strings.

## Electron App Multi-Tab

### Multi-Tab Architecture

Multi-tab functionality uses Electron BaseWindow with multiple WebContentsView (apps/app/src/node/tabManager.ts).

### IPC Events

All IPC events are defined in `@core/app/constants/ipcEvents.ts` using the `as const` pattern with kebab-case values:

```typescript
import { TabEvents, MenuEvents, MiscEvents } from '@core/app/constants/ipcEvents';

// Usage examples:
communicator.send(TabEvents.AddNewTab);
ipcMain.on(MenuEvents.MenuClick, handler);
communicator.sendSync(MiscEvents.AskForPermission, 'camera');
```

**Available event groups**:

- `TabEvents` - Tab management and synchronization
- `BackendEvents` - Backend service status
- `UpdateEvents` - App update lifecycle
- `NetworkEvents` - Network testing and IP checks
- `FontEvents` - Font discovery and substitution
- `MenuEvents` - Menu interactions
- `SvgEvents` - SVG processing
- `AuthEvents` - Authentication (OAuth, account updates)
- `MiscEvents` - Miscellaneous (permissions, window events, etc.)
- `TabConstants` - Non-event tab configuration (e.g., `maxTab`)

### Tab State Synchronization

To synchronize data between tabs:

1. Send TabEvents from source view via ipcRenderer to main process
2. Main process broadcasts to other views via ipcMain

## Important Configuration

- **Nx Configuration**: nx.json - workspace settings and build caching
- **TypeScript**: tsconfig.base.json - base configuration with path mappings
- **ESLint**: eslint.config.js - strict linting rules
- **Jest**: jest.config.ts files in each package

## Development Tips

1. Use `pnpm test` (not `pnpm run test`) to run the test suite
2. Use `pnpm nx affected:*` commands to only run tasks on changed projects
3. The web app runs on <http://localhost:8080> during development
4. Electron app requires external services (FLUXGhost, etc.) for full functionality, but works with limited features when unavailable
5. When modifying shared code in packages/core, both apps will be affected
6. Use path aliases (@core/*) instead of relative imports for core packages
7. When writing class member functions with `this`, prefer arrow functions to avoid `this` binding issues
8. Follow basic accessibility practices: proper labels, focus management, keyboard navigation
9. A progress dialog that can stay open for more than a few seconds should not sit still: show real progress
   (`progressCaller.openSteppingProgress` + `update({ percentage })`) when the work has countable steps, and
   otherwise something that changes over time — `showTips: true` rotates the app tips under the bar, and
   `useTipIndex` (AI Generate) swaps the message as time passes. A bare `openNonstopProgress` is for short waits

## Areas Needing Improvement

These areas have been identified as needing standardization or documentation:

- **Testing patterns**: Mock patterns for external services need standardization
- **API patterns**: Request/response typing and error handling patterns need documentation
- **Performance optimization**: Canvas/SVG editor performance patterns to be established
- **Security review**: Input validation for file imports and machine commands

## External Dependencies

The application relies on these external tools:

- **FLUXGhost**: WebSocket API for machine communication (Python-based, built separately). Full protocol reference lives in that repo: `../fluxghost/docs/architecture.md` and `../fluxghost/docs/api/*.md` (one doc per endpoint). The command strings and `status` values sent from `packages/core/src/web/helpers/api/*` are string-matched against fluxghost's `cmd_mapping` — never rename them unilaterally, and after backend-affecting changes run `uv run python tools/ws_smoke.py` in the fluxghost repo (hardware-free, must end `ALL PASS`).
- **Swiftray**: Backend service
- **FluxSVG**: SVG processing library
- **Beamify**: SVG to F-code converter
