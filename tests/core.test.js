import assert from "node:assert/strict"
import { test } from "node:test"
import {
  PACE_TOLERANCE,
  WINDOWS,
  expectedPercent,
  formatReset,
  keyFromAuth,
  lineWidth,
  normalizeMeter,
  normalizeUsage,
  paceFor,
  parseUsageResponse,
  pickCredentialKey,
  readAll,
  readWindow,
  toneFor,
  usageFromLimits,
} from "../src/core.js"

const HOUR = 3600 * 1000

test("window definitions cover 5h, 7d and 30d in order", () => {
  assert.deepEqual(
    WINDOWS.map((window) => [window.key, window.label, window.hours, window.safe]),
    [
      ["rolling", "5h", 5, 60],
      ["weekly", "7d", 168, 50],
      ["monthly", "30d", 720, 50],
    ],
  )
  assert.equal(PACE_TOLERANCE, 5)
})

test("normalizeMeter accepts both TUI ISO and Desktop millisecond reset times", () => {
  const iso = "2026-12-24T12:00:00.000Z"
  assert.deepEqual(normalizeMeter({ percent: 42.6, resetsAt: iso, status: "ok" }), {
    percent: 43,
    limited: false,
    resetsAt: Date.parse(iso),
  })
  assert.deepEqual(normalizeMeter({ percent: "3", resetsAt: 123456, limited: true }), {
    percent: 3,
    limited: true,
    resetsAt: 123456,
  })
  assert.deepEqual(normalizeMeter({ percent: 5, resetsAt: 1, status: "limited" }), {
    percent: 5,
    limited: true,
    resetsAt: 1,
  })
  assert.equal(normalizeMeter({ percent: 150, resetsAt: 1 }).percent, 100)
  assert.equal(normalizeMeter({ percent: -5, resetsAt: 1 }).percent, 0)
  assert.equal(normalizeMeter({ percent: 5 }).resetsAt, undefined)
  assert.equal(normalizeMeter({ percent: "not-a-number" }), undefined)
  assert.equal(normalizeMeter(null), undefined)
})

test("normalizeUsage and parseUsageResponse keep only valid windows", () => {
  const meters = normalizeUsage({
    rolling: { percent: 3, resetsAt: 10 },
    weekly: { percent: 4, resetsAt: 20 },
    monthly: { percent: "bad", resetsAt: 30 },
    extra: { percent: 50, resetsAt: 40 },
  })
  assert.deepEqual(Object.keys(meters), ["rolling", "weekly"])
  assert.deepEqual(parseUsageResponse({ usage: { monthly: { percent: 6, resetsAt: 30 } } }), {
    monthly: { percent: 6, limited: false, resetsAt: 30 },
  })
  assert.deepEqual(parseUsageResponse({ rolling: { percent: 1, resetsAt: 2 } }), {
    rolling: { percent: 1, limited: false, resetsAt: 2 },
  })
  assert.deepEqual(parseUsageResponse(null), {})
  assert.deepEqual(parseUsageResponse("nope"), {})
})

test("usageFromLimits extracts the Desktop Go allowance", () => {
  const info = {
    workspace: { id: "org", name: "Me", usageURL: "https://example.test" },
    go: {
      rolling: { percent: 3, limited: false, resetsAt: 100 },
      weekly: { percent: 4, limited: false, resetsAt: 200 },
      monthly: { percent: 6, limited: false, resetsAt: 300 },
    },
    budgets: [],
  }
  assert.deepEqual(Object.keys(usageFromLimits(info)), ["rolling", "weekly", "monthly"])
  assert.equal(usageFromLimits({ budgets: [] }), undefined)
  assert.equal(usageFromLimits(null), undefined)
  assert.equal(usageFromLimits(undefined), undefined)
})

test("expectedPercent measures elapsed window time", () => {
  const now = 10_000
  assert.equal(expectedPercent({ resetsAt: now + 5 * HOUR }, 5, now), 0)
  assert.equal(expectedPercent({ resetsAt: now + 2.5 * HOUR }, 5, now), 50)
  assert.equal(expectedPercent({ resetsAt: now - 1 }, 5, now), 100)
  // Reset further out than the window still counts as 0% elapsed.
  assert.equal(expectedPercent({ resetsAt: now + 10 * HOUR }, 5, now), 0)
  assert.equal(expectedPercent({ resetsAt: "2026-12-24T12:00:00Z" }, 5, now), undefined)
  assert.equal(expectedPercent({}, 5, now), undefined)
})

test("toneFor uses safe thresholds and respects limited", () => {
  assert.equal(toneFor({ limited: false }, 59, 60), "success")
  assert.equal(toneFor({ limited: false }, 60, 60), "warning")
  assert.equal(toneFor({ limited: false }, 79, 60), "warning")
  assert.equal(toneFor({ limited: false }, 80, 60), "danger")
  assert.equal(toneFor({ limited: true }, 1, 60), "danger")
})

test("paceFor arrows track the elapsed-time pace window", () => {
  const now = 1000
  const meter = (expected) => ({ resetsAt: now + (5 - (expected / 100) * 5) * HOUR })
  assert.deepEqual(paceFor(meter(50), 56, 5, now), {
    glyph: "↑",
    tone: "danger",
    expected: "50%",
    expectedPercent: 50,
    diff: 6,
  })
  assert.deepEqual(paceFor(meter(50), 44, 5, now), {
    glyph: "↓",
    tone: "success",
    expected: "50%",
    expectedPercent: 50,
    diff: -6,
  })
  assert.equal(paceFor(meter(50), 55, 5, now).glyph, "→")
  assert.equal(paceFor(meter(50), 45, 5, now).glyph, "→")
  assert.deepEqual(paceFor({}, 10, 5, now), {
    glyph: "",
    tone: "muted",
    expected: "",
    expectedPercent: undefined,
    diff: undefined,
  })
})

test("readWindow formats a window and readAll preserves display order", () => {
  const now = 10_000
  const window = WINDOWS[0]
  const meter = { percent: 10, resetsAt: now + 5 * HOUR, limited: false }
  const reading = readWindow(window, meter, now)
  assert.equal(reading.label, "5h")
  assert.equal(reading.percent, "10%")
  assert.equal(reading.tone, "success")
  assert.equal(reading.glyph, "↑")
  assert.equal(reading.paceTone, "danger")
  assert.equal(reading.expected, "0%")
  assert.equal(reading.text, "5h:10%↑0%")
  assert.equal(readWindow(window, { percent: 10, resetsAt: now + 5 * HOUR, limited: true }, now).tone, "danger")
  assert.equal(readWindow(window, null, now), undefined)

  const readings = readAll(
    {
      monthly: { percent: 6, resetsAt: now + 720 * HOUR, limited: false },
      rolling: { percent: 3, resetsAt: now + 5 * HOUR, limited: false },
    },
    now,
  )
  assert.deepEqual(
    readings.map((item) => item.key),
    ["rolling", "monthly"],
  )
  assert.equal(lineWidth(readings), readings.map((item) => item.text).join(" ").length)
  assert.equal(lineWidth([]), 0)
})

test("responsive width values shrink when the last window is hidden", () => {
  const now = 0
  const meters = {
    rolling: { percent: 3, resetsAt: 0.7 * 5 * HOUR, limited: false },
    weekly: { percent: 4, resetsAt: 0.47 * 168 * HOUR, limited: false },
    monthly: { percent: 6, resetsAt: 0.67 * 720 * HOUR, limited: false },
  }
  const full = readAll(meters, now)
  assert.equal(full.length, 3)
  const two = full.slice(0, 2)
  const one = full.slice(0, 1)
  assert.equal(lineWidth(full), 30)
  assert.equal(lineWidth(two), 19)
  assert.equal(lineWidth(one), 9)
  assert.ok(lineWidth(full) > lineWidth(two))
  assert.ok(lineWidth(two) > lineWidth(one))
})

test("formatReset handles valid and missing timestamps", () => {
  assert.equal(formatReset(undefined), "")
  assert.equal(formatReset(NaN), "")
  assert.equal(formatReset(Number.NaN), "")
  assert.match(formatReset(Date.UTC(2026, 11, 24, 12, 0), "en-US"), /Dec/)
})

test("keyFromAuth prefers opencode-go API keys and skips OAuth entries", () => {
  assert.equal(keyFromAuth({ "opencode-go": { type: "api", key: "test-go-key" }, opencode: { type: "api", key: "test-other-key" } }), "test-go-key")
  assert.equal(keyFromAuth({ "opencode-go": { type: "oauth", refresh: "rt" }, opencode: { type: "api", key: "test-other-key" } }), "test-other-key")
  assert.equal(keyFromAuth({ "opencode-go": "test-string-key" }), "test-string-key")
  assert.equal(keyFromAuth({ "opencode-go": { type: "oauth" }, opencode: { type: "oauth" } }), undefined)
  assert.equal(keyFromAuth({}), undefined)
  assert.equal(keyFromAuth(null), undefined)
})

test("pickCredentialKey prefers opencode-go regardless of row order", () => {
  const rows = [
    { integration_id: "opencode", active: 1, time_updated: 200, value: JSON.stringify({ type: "key", key: "test-other-key" }) },
    { integration_id: "opencode-go", active: 1, time_updated: 100, value: JSON.stringify({ type: "key", key: "test-go-key" }) },
  ]
  assert.equal(pickCredentialKey(rows), "test-go-key")
  assert.equal(pickCredentialKey([...rows].reverse()), "test-go-key")

  // A newer OAuth row without a key does not shadow the API key.
  assert.equal(
    pickCredentialKey([
      { integration_id: "opencode", active: 1, time_updated: 500, value: JSON.stringify({ type: "oauth", refresh: "rt" }) },
      { integration_id: "opencode-go", active: 1, time_updated: 100, value: JSON.stringify({ type: "key", key: "test-go-key" }) },
      { integration_id: "opencode", active: 0, time_updated: 900, value: JSON.stringify({ type: "key", key: "disabled" }) },
    ]),
    "test-go-key",
  )
  assert.equal(pickCredentialKey([{ integration_id: "opencode-go", active: 1, value: "not json" }]), undefined)
  assert.equal(pickCredentialKey([]), undefined)
  assert.equal(pickCredentialKey(null), undefined)
})
