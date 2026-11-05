// Vite cannot resolve modules when the project path contains "#". This checkout can
// live in such a folder, so run the tests from a temporary mirror in that case.
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = process.cwd()
let cwd = root

if (root.includes('#')) {
  cwd = join(tmpdir(), 'opspilot-vitest-mirror')
  rmSync(join(cwd, 'src'), { recursive: true, force: true })
  mkdirSync(cwd, { recursive: true })
  cpSync(join(root, 'src'), join(cwd, 'src'), { recursive: true })
  for (const file of ['package.json', 'package-lock.json', 'vite.config.ts', 'tsconfig.json', 'tsconfig.app.json', 'tsconfig.node.json']) cpSync(join(root, file), join(cwd, file))
  if (!existsSync(join(cwd, 'node_modules', 'vitest'))) {
    const install = spawnSync('npm', ['ci', '--no-audit', '--no-fund', '--silent'], { cwd, stdio: 'inherit', shell: true })
    if (install.status !== 0) process.exit(install.status ?? 1)
  }
}

const result = spawnSync('npx', ['vitest', 'run', ...process.argv.slice(2)], { cwd, stdio: 'inherit', shell: true })
process.exit(result.status ?? 1)
