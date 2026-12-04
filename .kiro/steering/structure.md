# Structure

- `src/desktop/`: desktop shell, icons, taskbar, Start menu, windows.
- `src/apps/<app>/`: one folder per app (explorer, paint, wordpad, cmd, clippy, and others).
- `src/vfs/`: virtual file system on IndexedDB.
- `src/store/`: Zustand stores.
- `src/ai/`, `src/actions/`: AI context, guardrails and the actions Clippy can run.
- `src/ui/`: shared Windows 98 UI components.
- `server/`: Express AI proxy. `shared/`: code used by both client and server.
- `e2e/`: Playwright tests. `scripts/`: repo checks (`check-docs`, `check-scope`).
- `FUNCTIONALITY.md` and `README.md` describe user-visible behavior. Update them when behavior changes.
