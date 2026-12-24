// opencode-go-usage — TUI plugin
//
// Shows the OpenCode Go allowance in the TUI footer, in the same spirit as the
// Claude Code status line: one percentage per window, coloured green/yellow/red,
// with an arrow that compares real usage against the time elapsed in the window
// (↑ above pace, ↓ below pace, → on pace) followed by the expected percentage.
//
// Usage comes from https://opencode.ai/inference/go/v1/usage, authenticated with
// the OpenCode Go API key already stored by OpenCode (`opencode-go` credential).

import { Plugin } from "@opencode/plugin/tui"
import { Show, createEffect, createSignal, onCleanup } from "solid-js"
import { existsSync, readFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import {
  REFRESH_MS,
  WINDOWS,
  formatReset,
  keyFromAuth,
  lineWidth,
  parseUsageResponse,
  pickCredentialKey,
  readAll,
} from "./core.js"

type Usage = ReturnType<typeof parseUsageResponse>

const ENDPOINT = "https://opencode.ai/inference/go/v1/usage"

function dataDir() {
  const base = process.env.XDG_DATA_HOME || join(homedir(), ".local", "share")
  return join(base, "opencode")
}

function keyFromAuthFile(): string | undefined {
  try {
    return keyFromAuth(JSON.parse(readFileSync(join(dataDir(), "auth.json"), "utf8")))
  } catch {
    return undefined
  }
}

async function keyFromDatabase(): Promise<string | undefined> {
  const file = join(dataDir(), "opencode.db")
  if (!existsSync(file)) return undefined
  try {
    const { Database } = await import("bun:sqlite")
    const db = new Database(file, { readonly: true })
    try {
      const rows = db
        .query(
          "select integration_id, value, active, time_updated from credential where integration_id in ('opencode-go','opencode')",
        )
        .all() as { integration_id?: string; value?: string; active?: number; time_updated?: number }[]
      return pickCredentialKey(rows)
    } finally {
      db.close()
    }
  } catch {
    return undefined
  }
}

async function resolveKey(): Promise<string | undefined> {
  const env = process.env.OPENCODE_GO_API_KEY || process.env.OPENCODE_API_KEY
  if (env) return env
  return keyFromAuthFile() ?? (await keyFromDatabase())
}

async function requestUsage(key: string): Promise<Usage> {
  const response = await fetch(ENDPOINT, {
    headers: {
      authorization: `Bearer ${key}`,
      "user-agent": "opencode-go-usage/1.1",
    },
  })
  if (!response.ok) throw new Error(`usage request failed: HTTP ${response.status}`)
  const usage = parseUsageResponse(await response.json())
  if (Object.keys(usage).length === 0) throw new Error("usage response contains no windows")
  return usage
}

export default Plugin.define({
  id: "go-usage",
  setup(context) {
    const [usage, setUsage] = createSignal<Usage>()

    let key: string | undefined
    let loading = false

    async function refresh(forceKey = false) {
      if (loading) return
      loading = true
      try {
        if (forceKey) key = undefined
        key ??= await resolveKey()
        if (!key) return
        setUsage(await requestUsage(key))
      } catch (error) {
        // A stale key is the common failure: drop it so the next tick re-reads it.
        if (String(error).includes("401")) key = undefined
      } finally {
        loading = false
      }
    }

    void refresh()
    const timer = setInterval(() => void refresh(), REFRESH_MS)
    let stopEvents: (() => void) | undefined
    try {
      stopEvents = context.data.on("session.execution.succeeded", () => void refresh())
    } catch {}

    const theme = context.theme
    const success = theme.text.feedback.success.base
    const warning = theme.text.feedback.warning.base
    const danger = theme.text.feedback.error.base
    const muted = theme.text.muted
    const faint = theme.text.faint ?? theme.text.muted

    function toneColor(tone: string) {
      if (tone === "danger") return danger
      if (tone === "warning") return warning
      if (tone === "success") return success
      return muted
    }

    function UsageBar(props: { sessionID?: string; mode?: string; showDetails?: boolean }) {
      const renderer = context.renderer
      const [limit, setLimit] = createSignal(WINDOWS.length)
      const [have, setHave] = createSignal(0)
      let box: { width?: number } | undefined
      let retry: ReturnType<typeof setTimeout> | undefined
      let disposed = false

      const readings = () => readAll(usage())
      const visible = () => readings().slice(0, limit())
      const needed = () => lineWidth(visible())

      const measure = (width: number | undefined) => {
        if (typeof width === "number" && Number.isFinite(width) && width > 0) setHave(width)
      }

      // Try the fullest set again, then shrink it to whatever the footer gives us.
      const reset = () => {
        setLimit(WINDOWS.length)
        setHave(0)
        if (retry) clearTimeout(retry)
        retry = setTimeout(() => {
          retry = undefined
          if (!disposed) measure(box?.width)
        }, 80)
      }

      const onResize = () => reset()
      renderer.on("resize", onResize)
      onCleanup(() => {
        disposed = true
        if (retry) clearTimeout(retry)
        if (typeof renderer.off === "function") renderer.off("resize", onResize)
        else renderer.removeListener?.("resize", onResize)
      })

      // The prompt footer's other items change with the route, session and
      // whether usage details are shown; retry the full set when they do.
      let last = ""
      createEffect(() => {
        const key = `${props.sessionID ?? ""}|${props.mode ?? ""}|${props.showDetails ?? ""}`
        if (last === key) return
        const first = last === ""
        last = key
        if (!first) reset()
      })

      createEffect(() => {
        const need = needed()
        const width = have()
        if (need > 0 && width > 0 && width + 0.01 < need && limit() > 1) {
          setLimit((value) => Math.max(1, value - 1))
        }
      })

      return (
        <Show when={visible().length > 0}>
          <box
            flexShrink={1}
            minWidth={0}
            ref={(el: any) => {
              box = el
              setTimeout(() => {
                if (!disposed && box === el) measure(el.width)
              }, 80)
            }}
            onSizeChange={function (this: { width: number }) {
              measure(this.width)
            }}
          >
            <text wrapMode="none">
              {visible().map((reading, index) => (
                <>
                  {index > 0 ? <span style={{ fg: muted }}>{" "}</span> : null}
                  <span style={{ fg: toneColor(reading.tone) }}>{`${reading.label}:${reading.percent}`}</span>
                  <span style={{ fg: toneColor(reading.paceTone) }}>{reading.glyph}</span>
                  <span style={{ fg: faint }}>{reading.expected}</span>
                </>
              ))}
            </text>
          </box>
        </Show>
      )
    }

    // Both footers show as many windows as fit: the 5h, 7d and 30d allowance
    // on wide layouts, dropping 30d (then 7d) when the footer gets tighter.
    // /go always lists every window with reset times.
    const footer = context.ui.slot({
      append: "prompt.footer.status",
      render: (input) => (
        <UsageBar sessionID={input.sessionID} mode={input.mode} showDetails={input.showDetails} />
      ),
    })
    const home = context.ui.slot({ append: "home.footer.status", render: () => <UsageBar /> })

    context.keymap.layer(() => ({
      mode: "global",
      priority: 10,
      commands: [
        {
          id: "go-usage.show",
          title: "OpenCode Go usage",
          group: "System",
          palette: true,
          slash: { name: "go" },
          run: async () => {
            await refresh()
            const current = usage()
            const readings = current ? readAll(current) : []
            if (readings.length === 0) {
              await context.ui.dialog.alert({
                title: "OpenCode Go usage",
                message: "No usage data. Check that the opencode-go credential is connected.",
              })
              return
            }
            const lines = readings.map((reading) => {
              const pace =
                reading.expectedPercent === undefined ? "" : ` (pace ${reading.expectedPercent}%)`
              const reset = reading.resetsAt === undefined ? "" : ` — resets ${formatReset(reading.resetsAt)}`
              return `${reading.label}: ${reading.value}% used${pace}${reset}`
            })
            await context.ui.dialog.alert({
              title: "OpenCode Go usage",
              message: lines.join("\n"),
            })
          },
        },
      ],
    }))

    return () => {
      clearInterval(timer)
      stopEvents?.()
      footer()
      home()
    }
  },
})
