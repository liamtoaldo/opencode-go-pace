# Changelog

All notable changes to this project are recorded here.

## 2026-12-24

### Added
- Desktop statusline in the window bottom strip, reading the desktop server's synced Go usage limits.
- Shared `src/core.js` module for window definitions, response normalisation, pace arrows, colour tones and
  credential selection.
- Unit tests (`node --test`), Desktop bundle compatibility test, esbuild build script and GitHub Actions CI.
- `docs/` preview images, `CHANGELOG.md`, expanded README and CI-ready repository layout.
- npm packaging as `opencode-go-pace`.

### Changed
- Renamed the project from `opencode-go-usage` to `opencode-go-pace` for the GitHub repository and npm package.
- TUI statusline is responsive: measures its available width and drops `30d`, then `7d`, when space is tight.
- TUI refreshes after a completed session turn and backs off retries on Desktop sync failures.
- Desktop usage sync resolves the default location before syncing, fixing the cold-start empty statusline.
- TUI hides silently when no Go usage is available instead of showing a permanent placeholder.
- Desktop statusline is statusline-only; detailed usage stays in OpenCode's built-in `/usage` dialog.

### Fixed
- Desktop statusline failing on first launch because the client's default location started with an empty directory.
- TUI prompt-footer overflow on OpenCode 2.6.7.

## 2026-12-22

### Fixed
- Credential lookup now prefers the active `opencode-go` API-key credential and ignores newer OAuth-only `opencode`
  rows, restoring the TUI statusline after OpenCode added OAuth credentials.

## 2026-11-14

### Added
- Initial OpenCode Go usage TUI plugin: 5h / 7d / 30d allowance in the prompt and home footers, pace arrows,
  green/yellow/red thresholds and a `/go` detail dialog.
