# opencode-go-usage

**An OpenCode Go statusline for the OpenCode TUI and Desktop.**

It shows the three OpenCode Go allowance windows — 5-hour rolling, weekly and monthly — at a glance, with
Claude-Code-style pace arrows that tell you whether you are ahead of or behind the allowance's time curve.

```text
OpenCode Go   5h:3% ↓30%   7d:4% ↓53%   30d:6% ↓33%
```

## Features

- **TUI statusline** in the session prompt footer and the home footer.
- **Responsive layout** — the TUI measures the space it actually gets and shows as many windows as fit:
  - wide layout: `5h`, `7d`, `30d`
  - tighter layout: `5h`, `7d`
  - very narrow layout: `5h`
  - It retries the full set after terminal resizes and footer state changes.
- **Desktop statusline** in the bottom strip of the OpenCode Desktop window (Desktop 2.5.x).
- **Pace arrows** against elapsed window time:
  - `↑` above pace (red), followed by the expected percentage
  - `↓` below pace (green)
  - `→` on pace (green)
- **Colour thresholds** — green below the safe threshold, yellow at it, red 20 points above it (or when the window
  is rate-limited).
- **`/go` command** (and the **OpenCode Go usage** command-palette entry) in the TUI: lists every window with used
  percentage, pace and reset time. Use OpenCode's built-in `/usage` on Desktop.
- Refreshes once a minute, also refreshes after a completed OpenCode TUI session turn, and backs off on failed
  Desktop syncs.
- No runtime dependencies.

## Compatibility

| Target | Supported |
| --- | --- |
| OpenCode TUI (2.x, tested on 2.6.7) | Yes |
| OpenCode Desktop 2.5.x | Yes — uses the `./gui-experimental` CommonJS GUI API |
| OpenCode Desktop 2.6+ | Not yet — Desktop 2.6 moved to the newer `plugin.toml` GUI API |
| OpenCode Go subscription | Required for data to appear; the plugin hides itself when no Go allowance is found |

## Installation

Clone or copy this repository somewhere permanent, for example:

```sh
git clone <your-repo-url> ~/Progetti/opencode-go-usage
```

Use the actual absolute path to that checkout in the configuration below.

### TUI

Add the plugin directory to `~/.config/opencode/cli.json`:

```jsonc
{
  "plugins": [
    "/home/you/Progetti/opencode-go-usage"
  ]
}
```

### Desktop

OpenCode Desktop loads GUI plugins from the plugins listed in `~/.config/opencode/opencode.json(c)`. Add the same
directory there:

```jsonc
{
  "plugins": [
    "/home/you/Progetti/opencode-go-usage"
  ]
}
```

Restart OpenCode / OpenCode Desktop after changing the config. If the plugin is listed in `opencode.json(c)`, the CLI
TUI also loads it from the server; listing it in `cli.json` additionally keeps it active when the TUI connects to a
remote server.

> No build step is required for installation: the built Desktop bundle is committed at
> `dist/gui-experimental.cjs`, and OpenCode loads `src/tui.tsx` directly.

## Usage

- **TUI:** the statusline appears automatically once the Go allowance is fetched.
  - `/go` opens a dialog with every window's used %, pace and reset time.
  - The home footer has more room and uses the same responsive logic.
- **Desktop:** the statusline appears in the bottom-right of the window whenever the active workspace has an OpenCode
  Go allowance. Hover it for the pace legend; use OpenCode's built-in `/usage` dialog for the full breakdown.

## How it works

### TUI data source

The TUI calls `https://opencode.ai/inference/go/v1/usage` with the OpenCode Go API key. The key is looked up in this
order:

1. `OPENCODE_GO_API_KEY` (or `OPENCODE_API_KEY`) environment variable
2. `~/.local/share/opencode/auth.json` (`opencode-go`, then `opencode`)
3. OpenCode's credential store in `~/.local/share/opencode/opencode.db`:
   - prefers the dedicated `opencode-go` integration over `opencode`
   - only uses API-key credentials — OAuth-only logins are skipped
   - ignores inactive and malformed rows

The only network request is the Go usage request to `opencode.ai`; nothing else is sent anywhere.

### Desktop data source

The Desktop GUI plugin reads the desktop server's already-synced usage limits from
`server.data.location.usage`. No API key handling or extra network request happens in Desktop code.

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

`dist/gui-experimental.cjs` is generated and committed; rebuild it whenever `src/gui.js` or `src/core.js` changes.
CI checks that tests pass and that the committed bundle matches the source.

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
├── .github/workflows/ci.yml
├── package.json
├── CHANGELOG.md
├── LICENSE
└── README.md
```

## Troubleshooting

- **Nothing shows on Desktop:** make sure the checkout path is listed in `~/.config/opencode/opencode.json(c)` (not
  only `cli.json`), and that the workspace has an OpenCode Go allowance (`/usage` in Desktop should show it).
- **Nothing (or only `5h`) shows in the TUI:** that is expected on narrow terminals when not all windows fit; widen
  the terminal to show `7d` / `30d`. If no data appears at all, check that OpenCode Go is connected and that the Go
  credential is an API key.
- **Desktop 2.6+:** the legacy CommonJS GUI bundle is ignored by newer Desktop releases; porting the small `src/gui.js`
  to the `plugin.toml` GUI API is a future task.
- **After updating a checkout:** run `npm test` and restart OpenCode Desktop if the bundle changed.

The TUI data endpoint and Desktop internals are undocumented OpenCode surfaces and may change in future OpenCode
releases; the tests and shared core are intended to make such changes quick to fix.

## License

[MIT](LICENSE)
