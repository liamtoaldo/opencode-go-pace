// Shared, dependency-free logic for the OpenCode Go statuslines.
//
// Both the TUI plugin (src/tui.tsx) and the Desktop GUI plugin (src/gui.js)
// import this module so window definitions, thresholds, pace arrows, response
// normalisation and credential selection can never drift apart.

export const WINDOWS = Object.freeze([
  Object.freeze({ key: "rolling", label: "5h", title: "5-hour", hours: 5, safe: 60 }),
  Object.freeze({ key: "weekly", label: "7d", title: "Weekly", hours: 168, safe: 50 }),
  Object.freeze({ key: "monthly", label: "30d", title: "Monthly", hours: 720, safe: 50 }),
])

/** Percentage points away from the elapsed-time pace that count as off pace. */
export const PACE_TOLERANCE = 5

/** How often the TUI polls the Go usage endpoint. */
export const REFRESH_MS = 60_000

function toMillis(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Date.parse(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return undefined
}

/** Normalise one usage window from either API shape (ISO resets from TUI, ms from Desktop). */
export function normalizeMeter(raw) {
  if (!raw || typeof raw !== "object") return undefined
  const percent = typeof raw.percent === "number" ? raw.percent : Number(raw.percent)
  if (!Number.isFinite(percent)) return undefined
  return {
    percent: Math.max(0, Math.min(100, Math.round(percent))),
    limited: raw.limited === true || raw.status === "limited",
    resetsAt: toMillis(raw.resetsAt ?? raw.resetAt ?? raw.resets_at),
  }
}

/** Normalise an object containing rolling/weekly/monthly meters. */
export function normalizeUsage(source) {
  const out = {}
  if (!source || typeof source !== "object") return out
  for (const window of WINDOWS) {
    const meter = normalizeMeter(source[window.key])
    if (meter) out[window.key] = meter
  }
  return out
}

/** Parse the TUI endpoint response (`{ usage: { rolling, weekly, monthly } }`). */
export function parseUsageResponse(body) {
  if (!body || typeof body !== "object") return {}
  const source = body.usage && typeof body.usage === "object" ? body.usage : body
  return normalizeUsage(source)
}

/** Extract the Go allowance from Desktop's synced `UsageLimits.Info`. */
export function usageFromLimits(info) {
  if (!info || typeof info !== "object" || !info.go) return undefined
  return normalizeUsage(info.go)
}

/** Percentage of a window's elapsed time, 0..100. */
export function expectedPercent(meter, hours, now = Date.now()) {
  const reset = meter && meter.resetsAt
  if (typeof reset !== "number" || !Number.isFinite(reset)) return undefined
  const total = hours * 3600 * 1000
  if (!(total > 0)) return undefined
  const remaining = Math.max(0, reset - now)
  const elapsed = Math.min(total, Math.max(0, total - remaining))
  return Math.round((elapsed / total) * 100)
}

/** Semantic colour tone for the used percentage. */
export function toneFor(meter, value, safe) {
  if (meter && meter.limited) return "danger"
  if (value >= safe + 20) return "danger"
  if (value >= safe) return "warning"
  return "success"
}

/** Pace arrow + expected percentage for a window. */
export function paceFor(meter, value, hours, now = Date.now()) {
  const expected = expectedPercent(meter, hours, now)
  if (expected === undefined) {
    return { glyph: "", tone: "muted", expected: "", expectedPercent: undefined, diff: undefined }
  }
  const diff = value - expected
  const expectedText = `${expected}%`
  if (diff > PACE_TOLERANCE) return { glyph: "↑", tone: "danger", expected: expectedText, expectedPercent: expected, diff }
  if (diff < -PACE_TOLERANCE) return { glyph: "↓", tone: "success", expected: expectedText, expectedPercent: expected, diff }
  return { glyph: "→", tone: "success", expected: expectedText, expectedPercent: expected, diff }
}

/** Render model for one window: used %, tone, pace arrow and expected %. */
export function readWindow(window, meter, now = Date.now()) {
  const normalized = normalizeMeter(meter)
  if (!normalized) return undefined
  const value = normalized.percent
  const pace = paceFor(normalized, value, window.hours, now)
  return {
    key: window.key,
    label: window.label,
    title: window.title,
    hours: window.hours,
    safe: window.safe,
    value,
    percent: `${value}%`,
    tone: toneFor(normalized, value, window.safe),
    limited: normalized.limited,
    resetsAt: normalized.resetsAt,
    glyph: pace.glyph,
    paceTone: pace.tone,
    expected: pace.expected,
    expectedPercent: pace.expectedPercent,
    diff: pace.diff,
    text: `${window.label}:${value}%${pace.glyph}${pace.expected}`,
  }
}

/** Render models for every available window, in display order. */
export function readAll(meters, now = Date.now()) {
  return WINDOWS.flatMap((window) => {
    const reading = readWindow(window, meters?.[window.key], now)
    return reading ? [reading] : []
  })
}

/** Terminal-cell width of a line of readings joined by single spaces. */
export function lineWidth(readings) {
  if (!Array.isArray(readings) || readings.length === 0) return 0
  return readings.map((reading) => reading.text).join(" ").length
}

/** Localised reset time, or "" when the timestamp is missing/invalid. */
export function formatReset(ms, locale) {
  if (typeof ms !== "number" || !Number.isFinite(ms)) return ""
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleString(locale, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
}

/** Find an API-key credential in a parsed auth.json object. */
export function keyFromAuth(auth) {
  if (!auth || typeof auth !== "object") return undefined
  for (const id of ["opencode-go", "opencode"]) {
    const entry = auth[id]
    if (!entry) continue
    if (typeof entry === "string" && entry !== "") return entry
    if (typeof entry !== "object") continue
    const type = entry.type
    if (type !== undefined && type !== "api" && type !== "key") continue
    if (typeof entry.key === "string" && entry.key !== "") return entry.key
  }
  return undefined
}

/** Pick the best API key from credential rows, regardless of row order. */
export function pickCredentialKey(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return undefined
  const rank = { "opencode-go": 0, opencode: 1 }
  const sorted = [...rows].sort((a, b) => {
    const ra = rank[a?.integration_id] ?? 99
    const rb = rank[b?.integration_id] ?? 99
    if (ra !== rb) return ra - rb
    return (Number(b?.time_updated) || 0) - (Number(a?.time_updated) || 0)
  })
  for (const row of sorted) {
    if (row?.active === 0 || row?.active === false) continue
    let value = row?.value
    if (typeof value === "string") {
      try {
        value = JSON.parse(value)
      } catch {
        continue
      }
    }
    if (!value || typeof value !== "object") continue
    if (value.type !== undefined && value.type !== "key") continue
    if (typeof value.key === "string" && value.key !== "") return value.key
  }
  return undefined
}
