import { app } from 'electron'
import { spawn, spawnSync } from 'node:child_process'
import path from 'node:path'

// Detect the correct python binary at startup
const PYTHON_CANDIDATES = [
  '/opt/homebrew/bin/python3',
  '/usr/local/bin/python3',
  '/usr/bin/python3',
  'python3',
  'python'
]

let _pythonBin: string | null = null

export function detectPython(): string {
  if (_pythonBin) return _pythonBin

  for (const candidate of PYTHON_CANDIDATES) {
    try {
      const result = spawnSync(candidate, ['--version'], { timeout: 3000 })
      if (result.status === 0) {
        _pythonBin = candidate
        return candidate
      }
    } catch {
      // try next
    }
  }

  throw new Error(
    'Python 3 not found. Please install Python 3 (brew install python3) and try again.'
  )
}

export function getFilterRepoScriptPath(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'git-filter-repo')
  }
  // In dev mode, script is in the resources/ directory at project root
  return path.join(__dirname, '../../resources/git-filter-repo')
}

function spawnAsync(cmd: string, args: string[], cwd: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(cmd, args, {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe']
    })

    let stderr = ''
    proc.stderr?.on('data', (d: Buffer) => {
      stderr += d.toString()
    })

    proc.on('close', (code) => {
      if (code === 0) {
        resolve()
      } else {
        reject(new Error(`git-filter-repo exited with code ${code}:\n${stderr}`))
      }
    })

    proc.on('error', reject)
  })
}

/**
 * Remove the given file paths from ALL of git history using git-filter-repo.
 * This rewrites commits — caller is responsible for creating a backup branch first.
 */
export async function removePathsFromHistory(repoPath: string, filePaths: string[]): Promise<void> {
  if (filePaths.length === 0) {
    throw new Error('No file paths provided for removal.')
  }

  const python = detectPython()
  const script = getFilterRepoScriptPath()

  // Build args: each path gets its own --path flag
  // Using spawn() array form to avoid any shell interpretation of paths with spaces
  const pathArgs = filePaths.flatMap((p) => ['--path', p])

  await spawnAsync(python, [script, '--force', '--invert-paths', ...pathArgs], repoPath)
}
