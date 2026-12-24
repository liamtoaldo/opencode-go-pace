import { mkdir } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { build } from "esbuild"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
await mkdir(resolve(root, "dist"), { recursive: true })
await build({
  entryPoints: [resolve(root, "src/gui.js")],
  outfile: resolve(root, "dist/gui-experimental.cjs"),
  bundle: true,
  format: "cjs",
  platform: "neutral",
  target: "es2021",
  external: ["@opencode/plugin/gui", "solid-js"],
  legalComments: "none",
  banner: { js: "// Generated from src/gui.js by `npm run build` — do not edit by hand." },
})
console.log("built dist/gui-experimental.cjs")
