// Generated from src/gui.js by `npm run build` — do not edit by hand.
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/gui.js
var gui_exports = {};
__export(gui_exports, {
  default: () => gui_default
});
module.exports = __toCommonJS(gui_exports);
var import_gui = require("@opencode/plugin/gui");
var import_solid_js = require("solid-js");

// src/core.js
var WINDOWS = Object.freeze([
  Object.freeze({ key: "rolling", label: "5h", title: "5-hour", hours: 5, safe: 60 }),
  Object.freeze({ key: "weekly", label: "7d", title: "Weekly", hours: 168, safe: 50 }),
  Object.freeze({ key: "monthly", label: "30d", title: "Monthly", hours: 720, safe: 50 })
]);
var PACE_TOLERANCE = 5;
var REFRESH_MS = 6e4;
function toMillis(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return void 0;
}
function normalizeMeter(raw) {
  if (!raw || typeof raw !== "object") return void 0;
  const percent = typeof raw.percent === "number" ? raw.percent : Number(raw.percent);
  if (!Number.isFinite(percent)) return void 0;
  return {
    percent: Math.max(0, Math.min(100, Math.round(percent))),
    limited: raw.limited === true || raw.status === "limited",
    resetsAt: toMillis(raw.resetsAt ?? raw.resetAt ?? raw.resets_at)
  };
}
function normalizeUsage(source) {
  const out = {};
  if (!source || typeof source !== "object") return out;
  for (const window of WINDOWS) {
    const meter = normalizeMeter(source[window.key]);
    if (meter) out[window.key] = meter;
  }
  return out;
}
function usageFromLimits(info) {
  if (!info || typeof info !== "object" || !info.go) return void 0;
  return normalizeUsage(info.go);
}
function expectedPercent(meter, hours, now = Date.now()) {
  const reset = meter && meter.resetsAt;
  if (typeof reset !== "number" || !Number.isFinite(reset)) return void 0;
  const total = hours * 3600 * 1e3;
  if (!(total > 0)) return void 0;
  const remaining = Math.max(0, reset - now);
  const elapsed = Math.min(total, Math.max(0, total - remaining));
  return Math.round(elapsed / total * 100);
}
function toneFor(meter, value, safe) {
  if (meter && meter.limited) return "danger";
  if (value >= safe + 20) return "danger";
  if (value >= safe) return "warning";
  return "success";
}
function paceFor(meter, value, hours, now = Date.now()) {
  const expected = expectedPercent(meter, hours, now);
  if (expected === void 0) {
    return { glyph: "", tone: "muted", expected: "", expectedPercent: void 0, diff: void 0 };
  }
  const diff = value - expected;
  const expectedText = `${expected}%`;
  if (diff > PACE_TOLERANCE) return { glyph: "\u2191", tone: "danger", expected: expectedText, expectedPercent: expected, diff };
  if (diff < -PACE_TOLERANCE) return { glyph: "\u2193", tone: "success", expected: expectedText, expectedPercent: expected, diff };
  return { glyph: "\u2192", tone: "success", expected: expectedText, expectedPercent: expected, diff };
}
function readWindow(window, meter, now = Date.now()) {
  const normalized = normalizeMeter(meter);
  if (!normalized) return void 0;
  const value = normalized.percent;
  const pace = paceFor(normalized, value, window.hours, now);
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
    text: `${window.label}:${value}%${pace.glyph}${pace.expected}`
  };
}
function readAll(meters, now = Date.now()) {
  return WINDOWS.flatMap((window) => {
    const reading = readWindow(window, meters?.[window.key], now);
    return reading ? [reading] : [];
  });
}

// src/gui.js
var TONE_COLOR = {
  success: "var(--v2-state-fg-success)",
  warning: "var(--v2-state-fg-warning)",
  danger: "var(--v2-state-fg-danger)",
  muted: "var(--v2-text-text-muted)"
};
var CSS = `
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
`;
function node(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (key === "style") el.style.cssText = value;
      else if (key === "text") el.textContent = value;
      else if (key === "class") el.className = value;
      else el.setAttribute(key, value);
    }
  }
  for (const child of children) {
    if (child !== void 0 && child !== null && child !== "") el.append(child);
  }
  return el;
}
function defaultServer(ctx) {
  let ids = [];
  try {
    ids = ctx.servers.list();
  } catch {
    return void 0;
  }
  let fallback;
  for (const id of ids) {
    let server;
    try {
      server = ctx.servers.get(id);
    } catch {
      continue;
    }
    if (!server) continue;
    if (server.builtin) return server;
    fallback ??= server;
  }
  return fallback;
}
function usageLimits(ctx) {
  const server = defaultServer(ctx);
  if (!server) return void 0;
  try {
    return server.data.location.usage.limits();
  } catch {
    return void 0;
  }
}
function mountStrip(ctx) {
  const root = node("div", { "data-gou": "strip", style: "display: none" });
  const bar = node("div", {
    "data-gou": "bar",
    title: "OpenCode Go allowance: used % vs. pace (\u2191 above pace, \u2193 below, \u2192 on pace) \u2014 run /usage for details"
  });
  bar.append(node("span", { "data-gou": "brand", text: "OpenCode Go" }));
  const cells = WINDOWS.map((window) => {
    const label = node("span", { "data-gou": "label", text: `${window.label}:` });
    const used = node("span", { "data-gou": "used" });
    const arrow = node("span", { "data-gou": "arrow" });
    const expected = node("span", { "data-gou": "expected" });
    const wrap = node("span", { "data-gou": "win", "data-window": window.key }, label, used, arrow, expected);
    bar.append(wrap);
    return { window, wrap, used, arrow, expected };
  });
  root.append(bar);
  const [tick, setTick] = (0, import_solid_js.createSignal)(0);
  (0, import_solid_js.createEffect)(() => {
    let stopped = false;
    let timer;
    let fast = 0;
    let failures = 0;
    let synced = false;
    const schedule = (delay) => {
      if (stopped) return;
      timer = setTimeout(step, delay);
    };
    const step = () => {
      if (stopped) return;
      let server;
      try {
        server = defaultServer(ctx);
      } catch {
      }
      if (!server) {
        if (fast < 20) {
          fast++;
          schedule(1e3);
        } else schedule(REFRESH_MS);
        return;
      }
      let data;
      let usage;
      try {
        data = server.data;
        usage = data.location.usage;
      } catch {
      }
      if (!data || !usage || typeof usage.sync !== "function") {
        schedule(REFRESH_MS);
        return;
      }
      let resolved;
      try {
        const initial = typeof data.location.default === "function" ? data.location.default() : void 0;
        resolved = initial && initial.directory ? Promise.resolve() : Promise.resolve(typeof data.location.syncInfo === "function" ? data.location.syncInfo() : void 0).catch(
          () => {
          }
        );
      } catch {
        resolved = Promise.resolve();
      }
      Promise.resolve(resolved).then(() => {
        const location = typeof data.location.default === "function" && data.location.default() || void 0;
        if (synced && typeof usage.invalidate === "function") usage.invalidate(location);
        synced = true;
        return usage.sync(location);
      }).then(
        () => {
          failures = 0;
          if (stopped) return;
          setTick((n) => n + 1);
          schedule(REFRESH_MS);
        },
        () => {
          failures++;
          if (stopped) return;
          setTick((n) => n + 1);
          schedule(Math.min(REFRESH_MS, 2e3 * 2 ** Math.min(failures, 5)));
        }
      );
    };
    step();
    (0, import_solid_js.onCleanup)(() => {
      stopped = true;
      clearTimeout(timer);
    });
  });
  (0, import_solid_js.createEffect)(() => {
    tick();
    const readings = readAll(usageFromLimits(usageLimits(ctx)));
    root.style.display = readings.length > 0 ? "flex" : "none";
    if (readings.length === 0) return;
    for (const cell of cells) {
      const reading = readings.find((item) => item.key === cell.window.key);
      if (!reading) {
        cell.wrap.style.display = "none";
        continue;
      }
      cell.wrap.style.display = "";
      cell.used.textContent = reading.percent;
      cell.used.style.color = TONE_COLOR[reading.tone] ?? TONE_COLOR.muted;
      cell.arrow.textContent = reading.glyph;
      cell.arrow.style.color = TONE_COLOR[reading.paceTone] ?? TONE_COLOR.muted;
      cell.expected.textContent = reading.expected;
    }
  });
  return root;
}
var gui_default = import_gui.Plugin.define({
  setup(ctx) {
    ctx.add(import_gui.Style, CSS);
    ctx.add(import_gui.Slot, {
      at: "window.bottom",
      order: 100,
      render: () => mountStrip(ctx)
    });
  }
});
