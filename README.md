# opencode-go-pace

[![CI](https://github.com/liamtoaldo/opencode-go-pace/actions/workflows/ci.yml/badge.svg)](https://github.com/liamtoaldo/opencode-go-pace/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/opencode-go-pace?color=6bd586)](https://www.npmjs.com/package/opencode-go-pace)
[![license](https://img.shields.io/github/license/liamtoaldo/opencode-go-pace)](LICENSE)

**A minimal OpenCode Go statusline for the OpenCode TUI and Desktop — with pace arrows.**

<p align="center">
  <img src="https://raw.githubusercontent.com/liamtoaldo/opencode-go-pace/main/docs/social-preview.png" alt="opencode-go-pace: OpenCode Go statusline for TUI and Desktop" width="820">
</p>

It shows the three OpenCode Go allowance windows — 5-hour rolling, weekly and monthly — at a glance, and compares
real usage with the time already elapsed in each window.

```text
5h:4%↓40%  7d:5%↓53%  30d:6%↓33%
```

- **TUI** — responsive prompt & home footer; drops `30d`, then `7d`, when the terminal is too narrow.
- **Desktop** — compact bottom statusline using the desktop server's synced usage limits.
- **`/go`** in the TUI — every window with used %, pace and reset time. Use OpenCode's built-in `/usage` on Desktop.

## Pace arrows

| Arrow | Meaning | Tone |
| --- | --- | --- |
| `↑` | Above pace | Red |
| `↓` | Below pace | Green |
| `→` | On pace | Green |

The number after the arrow is the percentage of the window's time that has elapsed (the expected usage). Usage under
the safe threshold is green, at the threshold yellow, and 20 points above it red (or when the window is rate-limited).

## Preview

<p align="center">
  <img src="https://raw.githubusercontent.com/liamtoaldo/opencode-go-pace/main/docs/tui.png" alt="TUI statusline: 5h:4%↓40% 7d:5%↓53% 30d:6%↓33%" width="406">
</p>

<p align="center"><sub>TUI prompt footer (responsive; hides 30d when space is tight)</sub></p>

<p align="center">
  <img src="https://raw.githubusercontent.com/liamtoaldo/opencode-go-pace/main/docs/desktop.png" alt="Desktop statusline: OpenCode Go 5h:4%↓40% 7d:5%↓53% 30d:6%↓33%" width="556">
</p>

<p align="center"><sub>OpenCode Desktop bottom strip</sub></p>

## Install

### npm (recommended)

```sh
opencode plugin add opencode-go-pace
```

Restart OpenCode (and OpenCode Desktop if you use it). This adds the plugin to your global OpenCode configuration; both
the TUI part and the Desktop GUI part are part of the same package.

### From source

```sh
git clone https://github.com/liamtoaldo/opencode-go-pace.git ~/Progetti/opencode-go-pace
opencode plugin add ~/Progetti/opencode-go-pace
```

If you prefer editing configs by hand, add the directory to `~/.config/opencode/opencode.json(c)` (used by Desktop and
by the OpenCode server for the TUI), and optionally to `~/.config/opencode/cli.json` if your TUI connects to a remote
server:

```jsonc
{
  "plugins": [
    "/home/you/Progetti/opencode-go-pace"
  ]
}
```

No build step is needed for installation: `dist/gui-experimental.cjs` is committed and `src/tui.tsx` is loaded directly.

## Compatibility

| Target | Supported |
| --- | --- |
| OpenCode TUI 2.x (tested on 2.6.7) | Yes |
| OpenCode Desktop 2.5.x | Yes — uses the `./gui-experimental` CommonJS GUI API |
| OpenCode Desktop 2.6+ | Not yet — Desktop 2.6 moved to the newer `plugin.toml` GUI API |
| OpenCode Go subscription | Required; the statusline hides itself when no Go allowance is available |

## Usage

- **TUI:** the statusline appears automatically once usage is loaded.
  - `/go` opens a dialog listing every window's used %, pace and reset time.
  - The home footer has more room and uses the same responsive logic.
- **Desktop:** the statusline appears at the bottom-right of the window when the active workspace has an OpenCode Go
  allowance. Hover it for the pace legend; use OpenCode's built-in `/usage` for the full breakdown.

## How it works

### TUI data source

The TUI calls `https://opencode.ai/inference/go/v1/usage` with the OpenCode Go API key. The key is looked up in this
order:

1. `OPENCODE_GO_API_KEY` (or `OPENCODE_API_KEY`) environment variable
2. `~/.local/share/opencode/auth.json` (`opencode-go`, then `opencode`)
3. OpenCode's credential store in `~/.local/share/opencode/opencode.db`:
   - prefers the dedicated `opencode-go` integration over `opencode`
   - uses only API-key credentials — OAuth-only logins are skipped
   - ignores inactive and malformed rows

The only network request is the Go usage request to `opencode.ai`; nothing else is sent anywhere.

### Desktop data source

The Desktop GUI plugin reads the desktop server's already-synced usage limits from `server.data.location.usage`. No
API key handling or extra network request happens in Desktop code.

The client's default location starts with an empty directory; the plugin resolves it via `location.syncInfo()` before
syncing usage so the key it reads back matches the server's response. This was the fix for the cold-start statusline
bug.

### Shared logic

`src/core.js` contains the pure logic shared by both frontends: window definitions, response normalisation (ISO
strings from the TUI endpoint and millisecond timestamps from Desktop), elapsed-time pace calculations, colour tones,
width measurement and credential selection. Unit tests cover all of it in `tests/`.

## Development

```sh
npm install
npm run build   # rebuild dist/gui-experimental.cjs from src/gui.js
npm test        # run the unit and bundle tests (node --test)
npm run check   # build + tests
```

`dist/gui-experimental.cjs` is generated and committed; rebuild it whenever `src/gui.js` or `src/core.js` changes. CI
checks that tests pass and that the committed bundle matches the source.

### Project layout

```text
.
├── src/
│   ├── core.js                 shared usage/pace/credential logic
│   ├── tui.tsx                 TUI plugin: statusline + /go command
│   └── gui.js                  Desktop GUI plugin source
├── dist/
│   └── gui-experimental.cjs    built Desktop bundle (committed)
├── tests/
│   ├── core.test.js
│   └── gui-bundle.test.js
├── scripts/
│   └── build-gui.mjs           esbuild bundle step
├── docs/                       README / social preview images
├── .github/workflows/ci.yml
├── package.json
├── CHANGELOG.md
├── LICENSE
└── README.md
```

## Troubleshooting

- **Nothing shows on Desktop:** make sure the plugin is in `~/.config/opencode/opencode.json(c)` (not only
  `cli.json`), and that the workspace has an OpenCode Go allowance (`/usage` in Desktop should show it).
- **Nothing (or only `5h`) shows in the TUI:** only `5h` is expected on narrow terminals when not all windows fit; widen
  the terminal to show `7d` / `30d`. If no data appears at all, check that OpenCode Go is connected and that the Go
  credential is an API key.
- **Desktop 2.6+:** the legacy CommonJS GUI bundle is ignored by newer Desktop releases; porting the small `src/gui.js`
  to the `plugin.toml` GUI API is a future task.
- **After updating a checkout/npm package:** restart OpenCode Desktop if the Desktop bundle changed.

The TUI data endpoint and Desktop internals are undocumented OpenCode surfaces and may change in future OpenCode
releases; the tests and shared core are intended to make such changes quick to fix.

## License

[MIT](LICENSE)

If this helps you keep an eye on your OpenCode Go allowance, a ⭐ on GitHub helps others find it.
