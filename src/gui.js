// OpenCode Desktop GUI part for the OpenCode Go usage plugin (Desktop 2.5.x GUI API).
//
// Adds a compact statusline strip to the window bottom showing OpenCode Go's
// 5-hour, weekly and monthly allowance, coloured by usage threshold with
// Claude-Code-style pace arrows against the time elapsed in each window.
//
// Data comes from the desktop server's own synced usage limits
// (`server.data.location.usage`), so no API key or network request is needed
// here. This file is bundled to dist/gui-experimental.cjs by `npm run build`.

import { Plugin, Slot, Style } from "@opencode/plugin/gui"
import { createEffect, createSignal, onCleanup } from "solid-js"
import { REFRESH_MS, WINDOWS, readAll, usageFromLimits } from "./core.js"

const TONE_COLOR = {
  success: "var(--v2-state-fg-success)",
  warning: "var(--v2-state-fg-warning)",
  danger: "var(--v2-state-fg-danger)",
  muted: "var(--v2-text-text-muted)",
}

const CSS = `
[data-gou="strip"] {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  box-sizing: border-box;
  height: 24px;
  padding: 0 10px;
  background: var(--v2-background-bg-base, transparent);
  border-top: 1px solid var(--v2-border-border-muted, rgba(127, 127, 127, 0.16));
  color: var(--v2-text-text-faint, #888);
  font-size: 11px;
  line-height: 16px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  user-select: none;
}
[data-gou="bar"] {
  display: inline-flex;
  align-items: center;
  height: 20px;
  max-width: 100%;
  padding: 0 8px;
  color: var(--v2-text-text-muted, #999);
}
[data-gou="brand"] {
  margin-right: 8px;
  color: var(--v2-text-text-faint, #888);
  font-weight: 500;
}
[data-gou="win"] { display: inline-flex; align-items: baseline; gap: 2px; }
[data-gou="win"] + [data-gou="win"] { margin-left: 10px; }
[data-gou="label"] { color: var(--v2-text-text-muted, #999); }
[data-gou="expected"] { color: var(--v2-text-text-faint, #888); }
`

function node(tag, attrs, ...children) {
  const el = document.createElement(tag)
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (key === "style") el.style.cssText = value
      else if (key === "text") el.textContent = value
      else if (key === "class") el.className = value
      else el.setAttribute(key, value)
    }
  }
  for (const child of children) {
    if (child !== undefined && child !== null && child !== "") el.append(child)
  }
  return el
}

function defaultServer(ctx) {
  let ids = []
  try {
    ids = ctx.servers.list()
  } catch {
    return undefined
  }
  let fallback
  for (const id of ids) {
    let server
    try {
      server = ctx.servers.get(id)
    } catch {
      continue
    }
    if (!server) continue
    if (server.builtin) return server
    fallback ??= server
  }
  return fallback
}

function usageLimits(ctx) {
  const server = defaultServer(ctx)
  if (!server) return undefined
  try {
    return server.data.location.usage.limits()
  } catch {
    return undefined
  }
}

function mountStrip(ctx) {
  const root = node("div", { "data-gou": "strip", style: "display: none" })
  const bar = node("div", {
    "data-gou": "bar",
    title: "OpenCode Go allowance: used % vs. pace (↑ above pace, ↓ below, → on pace) — run /usage for details",
  })
  bar.append(node("span", { "data-gou": "brand", text: "OpenCode Go" }))

  const cells = WINDOWS.map((window) => {
    const label = node("span", { "data-gou": "label", text: `${window.label}:` })
    const used = node("span", { "data-gou": "used" })
    const arrow = node("span", { "data-gou": "arrow" })
    const expected = node("span", { "data-gou": "expected" })
    const wrap = node("span", { "data-gou": "win", "data-window": window.key }, label, used, arrow, expected)
    bar.append(wrap)
    return { window, wrap, used, arrow, expected }
  })
  root.append(bar)

  const [tick, setTick] = createSignal(0)

  // Load the Go allowance on mount and refresh it once a minute. The app
  // interface attaches after plugins load, so retry every second for a short
  // while before settling on the minute interval; failed syncs back off.
  createEffect(() => {
    let stopped = false
    let timer
    let fast = 0
    let failures = 0
    let synced = false

    const schedule = (delay) => {
      if (stopped) return
      timer = setTimeout(step, delay)
    }

    const step = () => {
      if (stopped) return
      let server
      try {
        server = defaultServer(ctx)
      } catch {}
      if (!server) {
        if (fast < 20) {
          fast++
          schedule(1000)
        } else schedule(REFRESH_MS)
        return
      }

      let data
      let usage
      try {
        data = server.data
        usage = data.location.usage
      } catch {}
      if (!data || !usage || typeof usage.sync !== "function") {
        schedule(REFRESH_MS)
        return
      }

      let resolved
      try {
        const initial = typeof data.location.default === "function" ? data.location.default() : undefined
        resolved =
          initial && initial.directory
            ? Promise.resolve()
            : Promise.resolve(typeof data.location.syncInfo === "function" ? data.location.syncInfo() : undefined).catch(
                () => {},
              )
      } catch {
        resolved = Promise.resolve()
      }

      Promise.resolve(resolved)
        .then(() => {
          const location = (typeof data.location.default === "function" && data.location.default()) || undefined
          if (synced && typeof usage.invalidate === "function") usage.invalidate(location)
          synced = true
          return usage.sync(location)
        })
        .then(
          () => {
            failures = 0
            if (stopped) return
            setTick((n) => n + 1)
            schedule(REFRESH_MS)
          },
          () => {
            failures++
            if (stopped) return
            setTick((n) => n + 1)
            schedule(Math.min(REFRESH_MS, 2000 * 2 ** Math.min(failures, 5)))
          },
        )
    }

    step()
    onCleanup(() => {
      stopped = true
      clearTimeout(timer)
    })
  })

  // Limits are reactive in the server's data store; update the strip whenever
  // they change (initial sync, manual /usage refresh, the 60 s poll).
  createEffect(() => {
    tick()
    const readings = readAll(usageFromLimits(usageLimits(ctx)))
    root.style.display = readings.length > 0 ? "flex" : "none"
    if (readings.length === 0) return
    for (const cell of cells) {
      const reading = readings.find((item) => item.key === cell.window.key)
      if (!reading) {
        cell.wrap.style.display = "none"
        continue
      }
      cell.wrap.style.display = ""
      cell.used.textContent = reading.percent
      cell.used.style.color = TONE_COLOR[reading.tone] ?? TONE_COLOR.muted
      cell.arrow.textContent = reading.glyph
      cell.arrow.style.color = TONE_COLOR[reading.paceTone] ?? TONE_COLOR.muted
      cell.expected.textContent = reading.expected
    }
  })

  return root
}

export default Plugin.define({
  setup(ctx) {
    ctx.add(Style, CSS)
    ctx.add(Slot, {
      at: "window.bottom",
      order: 100,
      render: () => mountStrip(ctx),
    })
  },
})
