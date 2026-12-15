# Filtering the Keyboard Shortcuts reference

| Field | Value |
| --- | --- |
| Status | Implemented locally · Web and Jest verified |
| Author | Beam Studio product engineering |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and desktop |
| Owner area | Editor help |
| Related code | packages/core/src/web/app/components/dialogs/KeyboardShortcuts/index.tsx, shortcutList.ts, openState.ts |

## Summary and background

The reference in Help already suspends shortcuts and renders the current app's binding first. Its five sections require scanning several screens, especially when the key is known and the command name is unknown. Keep the same reference and narrow its rows in place.

## Goals and non-goals

Find a translated or English command name, or a full displayed key combination. Keep reading distinct from running a command. Do not record keystrokes, reassign keys, predict availability, alter menu labels, or duplicate the global command palette.

## Scenarios and acceptance criteria

1. Open Help → Keyboard Shortcuts. With an empty or whitespace-only query, the same groups and rows appear in their original order. Desktop-only tab actions stay hidden on the web. The header retains initial focus.
2. Type a substring such as “group” or its translation. Matching commands keep their section headings, key alternatives, and desktop/web difference labels. No other heading remains. A new query starts at the top.
3. On macOS type “⌘G”, “Command G”, or “Cmd+G”. Only Group matches. Adding Shift finds Ungroup even when modifier order differs. Control remains separate. On Windows or Linux use “Ctrl+G”. Both actions sharing Esc remain discoverable. Plus, minus and equals keys work as literal keys.
4. An unknown query displays an empty state. Clear returns to the complete list. Filtering announces the count to assistive technology. Typing a command never runs it. Escape still closes the reference. Reopening starts unfiltered.

## Must not change

- app/actions/beambox/menuActions.ts — KEYBOARD_SHORTCUTS opens or focuses a single reference.
- helpers/menubar/AbstractMenu.ts — native accelerators stay blocked while the reference is open. KeyboardShortcuts/openState.ts and useNewShortcutsScope keep their existing lifetime.
- app/lang/*.ts and interfaces/ILang.ts — consumers of keyboard_shortcuts keep all existing key names and strings. The added search and empty labels have no effect outside this dialog.
- shortcutList.ts and app/constants/menuItems.ts — accelerator definitions, aliases and platform order stay unchanged. The search reads the existing model.

## Design and data contracts

A single clearable text input above the scroll region filters visible entries. Match normalized names as substrings and keys as complete combinations, including the other application's binding when the row shows it. The query is component-local. It never touches the document, storage, IPC, or telemetry.

## Performance and rollout

Filter the existing small in-memory list per change. No new dependency or persistent index. Ship as a local UI change with its regression tests. Removing the control and predicate restores the original list.

## Open decisions and risks

1. Native key capture and deep links remain deferred. OS-reserved keys and commands with context-specific availability can be misleading. Preserve a read-only reference.

## Test plan

Jest covers criteria 1–4 against real menu bindings on both OS families. Cypress covers entering a name, clearing a query, reading two Esc bindings, and closing without a canvas edit. Native window focus requires desktop verification.
