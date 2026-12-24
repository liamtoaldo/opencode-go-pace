import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")

test("package exports resolve to existing entry files", () => {
  const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"))
  assert.equal(pkg.exports["./tui"], "./src/tui.tsx")
  assert.equal(pkg.exports["./gui-experimental"], "./dist/gui-experimental.cjs")
  for (const target of Object.values(pkg.exports)) {
    assert.ok(existsSync(resolve(root, target)), `${target} should exist`)
  }
})

test("Desktop GUI bundle is self-contained CommonJS using only shared modules", () => {
  const code = readFileSync(resolve(root, "dist/gui-experimental.cjs"), "utf8")
  const requested = []
  const Style = Symbol("Style")
  const Slot = Symbol("Slot")

  const fakeRequire = (name) => {
    requested.push(name)
    if (name === "@opencode/plugin/gui") {
      return {
        Plugin: { define: (value) => value },
        Slot,
        Style,
      }
    }
    if (name === "solid-js") {
      return {
        createEffect: (fn) => {
          fn()
        },
        createSignal: (value) => [() => value, () => {}],
        onCleanup: () => {},
      }
    }
    throw new Error(`Unexpected require: ${name}`)
  }

  const module = { exports: {} }
  new Function("require", "module", "exports", code)(fakeRequire, module, module.exports)

  const plugin = Object.hasOwn(module.exports, "default") ? module.exports.default : module.exports
  assert.equal(typeof plugin.setup, "function")
  assert.deepEqual([...new Set(requested)].sort(), ["@opencode/plugin/gui", "solid-js"])

  const added = []
  plugin.setup({
    add(token, value) {
      added.push([token, value])
    },
  })
  assert.equal(added.length, 2)
  assert.equal(added[0][0], Style)
  assert.match(added[0][1], /\[data-gou="strip"\]/)
  assert.equal(added[1][0], Slot)
  assert.equal(added[1][1].at, "window.bottom")
  assert.equal(typeof added[1][1].render, "function")
})
