# Local services for Electron development

| Field | Value |
| --- | --- |
| Status | Implemented and verified on macOS arm64, 2026-12-19 |
| Author | Codex |
| Created | 2026-12-19 |
| Target product | Beam Studio Electron development |
| Owner area | Desktop startup |
| Related code | `apps/app/src/node/electron-main.ts`, `apps/app/src/node/backend-manager.ts`, `apps/app/src/node/helpers/devBackendPaths.ts`, `apps/app/src/node/helpers/swiftrayProcess.ts` |
| External repos | FLUXGhost and Swiftray, using their existing launch interfaces |

## Summary

Let developers run a local FLUXGhost checkout and a local Swiftray build from the usual Electron start command. Select either service independently in the repository root `.env`.

## Background and current state

`apps/app/src/node/bootstrap.ts` derives the development backend directory from the working directory. `apps/app/src/node/electron-main.ts` passes `BACKEND` to both BackendManager and the optional monitor. `apps/app/src/node/helpers/swiftrayProcess.ts` derives the daemon from `BACKEND_ROOT`. The Python entry point in `../fluxghost/ghost.py` accepts the same port and parent PID arguments as the packaged executable.

## Goals and non-goals

Launch the Python source with its own virtual environment and launch the built daemon with its native libraries. Keep the existing process lifecycle. Building Swiftray, installing dependencies at app startup and configuring the web server are out of scope.

## Scenarios and acceptance criteria

1. With the sibling repositories ready, put `fluxghost_launch_path=../fluxghost/ghost.py` and `swiftray_launch_path=../swiftray/build/Swiftray.app` in the root `.env`. Run `pnpm --dir apps/app run build-node`, then `pnpm --dir apps/app start` with the renderer already built. The main process starts the checkout's Python with the script, a dynamic port and its own PID. The local daemon receives `--daemon`. Verify local client connections to both ports and quit the app. Both children disappear.
2. Omit or blank either key and restart. That service retains its previous default. An explicit missing executable must take the existing startup failure path. A path containing spaces remains one path.
3. Start with `BEAM_STUDIO_EXTERNAL_SWIFTRAY=1`. The app leaves the external daemon alone. Packaged Electron ignores both new settings, including inherited values.

## Must not change

- `apps/app/src/node/electron-main.ts` — the optional MonitorManager still uses the original backend location. Tab startup, backend status IPC and shutdown order stay unchanged.
- `apps/app/src/node/bootstrap.ts` — Electron startup still populates `BACKEND` and `BACKEND_ROOT` for all platforms. BackendManager logs the selected path after applying local overrides.
- `apps/app/src/node/backend-manager.ts` — Electron startup retains debug, server and trace arguments, readiness handling, service retries and cleanup.
- `apps/app/src/node/helpers/swiftrayProcess.ts` — BackendManager's presence check and daemon spawn must agree on the executable. External mode retains precedence.
- `apps/app/src/node/backend-manager.spec.ts` — the app Jest suite retains its existing failure and recovery assertions.
- `.gitignore` — Git ignores the local root settings while existing ignore rules stay intact.

## Design

Read only the two named keys in the unpackaged main process, anchored to Electron's app path. Pass resolved paths to BackendManager. Use direct child processes without a shell. For Python on macOS, supply the Homebrew Cairo directory to the child when its fallback library path is unset, following `../fluxghost/tools/ws_smoke.py`. Keep the renderer and monitor independent of these settings.

## Data contracts

Each value is one absolute, home-relative or repository-relative path. An inherited key takes precedence over its file value. FLUXGhost accepts a Python entry point next to `.venv` or a native executable. Swiftray accepts an executable or the macOS `Swiftray.app` bundle. The WebSocket protocol is unchanged.

## Performance and packaging

One optional file read at development startup. No file watcher, packaged configuration or additional runtime dependency.

## Rollout

Ship the main-process changes and tests together. Removing a key and restarting restores that service's default.

## Open decisions

1. ~~Use a shell command or a path?~~ Resolved 2026-12-19. Use a path so Electron owns the actual child and supplies the arguments.

## Risks and follow-ups

A virtual environment missing native dependencies can exit before reporting readiness. Verify the FLUXGhost smoke suite after changing that environment. Rebuild Swiftray after native source changes.

## Test plan

- Scenario 1 — run the FLUXGhost WebSocket smoke suite, build the Electron main process, check process arguments and connections on macOS, then verify shutdown.
- Scenarios 2 and 3 — exercise environment parsing, fallback, failure, retries and external ownership with the app Jest configuration.

On 2026-12-19 the Electron build passed, all 191 app tests passed, and all 19 FLUXGhost checks passed with the simulated device. The macOS run showed Electron connected to the checkout's Python server on a dynamically assigned port and the local daemon on port 6611. Both child processes exited on normal quit. No physical machine was involved.
