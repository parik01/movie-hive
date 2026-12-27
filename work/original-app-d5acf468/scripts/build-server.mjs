import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const app = fileURLToPath(new URL('../', import.meta.url))
await build({
  absWorkingDir: app, entryPoints: ['server/main.ts'], outfile: 'dist-server/server.mjs',
  bundle: true, platform: 'node', format: 'esm', target: 'node22', logLevel: 'info',
  define: { 'import.meta.env': '{}' },
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
})
