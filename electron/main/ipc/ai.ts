import { ipcMain, IpcMainInvokeEvent } from 'electron'
import Anthropic from '@anthropic-ai/sdk'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { simpleGit } from 'simple-git'
import { randomUUID } from 'node:crypto'
import type {
  ScanFinding,
  ScanScope,
  ScanSeverity,
  SaveApiKeyPayload,
  StartScanPayload
} from '../../../src/types/ipc'

// ESM-only package — must dynamic import
let _store: any = null
async function getStore() {
  if (!_store) {
    const { default: Store } = await import('electron-store')
    _store = new (Store as any)({ encryptionKey: 'git-safely-remover-v1' })
  }
  return _store
}

const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.ico', '.svg',
  '.pdf', '.zip', '.tar', '.gz', '.7z', '.rar',
  '.exe', '.dll', '.so', '.dylib', '.bin',
  '.mp3', '.mp4', '.wav', '.avi', '.mov',
  '.ttf', '.woff', '.woff2', '.eot',
  '.pyc', '.class', '.o', '.a',
  '.db', '.sqlite', '.sqlite3'
])

const MAX_FILE_BYTES = 100_000 // 100KB

function isBinary(filePath: string): boolean {
  return BINARY_EXTENSIONS.has(path.extname(filePath).toLowerCase())
}

function buildScanPrompt(filePath: string, content: string, commitHash?: string): string {
  return `You are a security auditor scanning source code and configuration files for accidentally committed sensitive information.

Analyze the following file content and identify any secrets, credentials, or sensitive data.

File: ${filePath}${commitHash ? `\nFrom git commit: ${commitHash}` : '\nFrom working tree'}

<file_content>
${content}
</file_content>

Return a JSON array of findings. If no sensitive information is found, return an empty array [].

Each finding must have this exact shape:
{
  "lineNumbers": [<1-indexed line numbers where the secret appears>],
  "secretType": "<one of: AWS Access Key, AWS Secret Key, GitHub Token, Google API Key, Private Key / Certificate, Database Password, Generic API Key, Bearer Token, Basic Auth Credentials, .env Secret, Slack Token, Stripe Key, Twilio Credential, SSH Private Key, OAuth Client Secret, Other Secret>",
  "severity": "<one of: critical, high, medium, low>",
  "snippet": "<a SHORT excerpt, maximum 80 characters, that identifies the location but does NOT reproduce the full secret — replace the actual secret value with [REDACTED]>"
}

Severity guide:
- critical: private keys, certificates, active cloud credentials
- high: API keys with broad write access (GitHub tokens, Stripe live keys)
- medium: API keys with limited scope, database URLs with passwords
- low: example/placeholder values that look like real secrets, internal URLs

IMPORTANT:
- Do NOT include false positives like example values ("your-api-key-here", "XXXXXXXX", "1234567890")
- Do NOT reproduce full secret values in the snippet
- Respond with ONLY the JSON array, no explanation, no markdown code fences`
}

function parseFindingsFromResponse(
  text: string,
  filePath: string,
  source: 'working-tree' | 'history',
  commitHash?: string
): ScanFinding[] {
  try {
    const raw = JSON.parse(text.trim())
    if (!Array.isArray(raw)) return []

    return raw
      .filter((r) => r && typeof r === 'object')
      .map((r) => ({
        id: randomUUID(),
        file: filePath,
        lineNumbers: Array.isArray(r.lineNumbers) ? r.lineNumbers : [],
        secretType: typeof r.secretType === 'string' ? r.secretType : 'Unknown',
        severity: (['critical', 'high', 'medium', 'low'].includes(r.severity)
          ? r.severity
          : 'medium') as ScanSeverity,
        snippet: typeof r.snippet === 'string' ? r.snippet : '',
        commitHash,
        source
      }))
  } catch {
    return []
  }
}

async function* collectWorkingTreeTargets(
  repoPath: string
): AsyncGenerator<{ path: string; content: string; source: 'working-tree' }> {
  // Use `git ls-files` to get only tracked files — automatically respects .gitignore
  const git = simpleGit(repoPath)
  let trackedOutput: string
  try {
    trackedOutput = await git.raw(['ls-files'])
  } catch {
    return
  }

  const files = trackedOutput
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !isBinary(l))

  for (const relPath of files) {
    try {
      const fullPath = path.join(repoPath, relPath)
      const stat = fs.statSync(fullPath)
      if (stat.size > MAX_FILE_BYTES) continue

      const content = fs.readFileSync(fullPath, 'utf-8')
      yield { path: relPath, content, source: 'working-tree' }
    } catch {
      // skip unreadable files
    }
  }
}

async function* collectHistoryTargets(
  repoPath: string
): AsyncGenerator<{ path: string; content: string; source: 'history'; commitHash: string }> {
  const git = simpleGit(repoPath)

  // Get all unique blob objects with their paths
  let objectList: string
  try {
    objectList = await git.raw(['rev-list', '--all', '--objects'])
  } catch {
    return
  }

  // Map of blobHash -> filePath (last occurrence wins)
  const blobMap = new Map<string, string>()
  for (const line of objectList.split('\n')) {
    const parts = line.trim().split(' ')
    if (parts.length >= 2) {
      const [hash, ...pathParts] = parts
      const filePath = pathParts.join(' ')
      if (filePath && !isBinary(filePath)) {
        blobMap.set(hash, filePath)
      }
    }
  }

  // Get all commits to map blobs to commits
  let commitList: string
  try {
    commitList = await git.raw(['rev-list', '--all'])
  } catch {
    return
  }

  const commitHashes = commitList.split('\n').filter(Boolean)

  // For each commit, get its tree objects and yield unique blobs
  const seenBlobs = new Set<string>()

  for (const commitHash of commitHashes.slice(0, 500)) {
    // limit to 500 commits to avoid runaway
    try {
      const treeObjects = await git.raw(['ls-tree', '-r', commitHash])

      for (const line of treeObjects.split('\n')) {
        // format: <mode> <type> <hash>\t<path>
        const match = line.match(/^\d+\s+blob\s+([a-f0-9]+)\s+(.+)$/)
        if (!match) continue

        const [, blobHash, filePath] = match
        if (seenBlobs.has(blobHash)) continue
        if (isBinary(filePath)) continue

        seenBlobs.add(blobHash)

        try {
          // Check blob size before fetching content
          const sizeOutput = await git.raw(['cat-file', '-s', blobHash])
          const size = parseInt(sizeOutput.trim(), 10)
          if (isNaN(size) || size > MAX_FILE_BYTES || size === 0) continue

          const content = await git.raw(['cat-file', 'blob', blobHash])
          yield { path: filePath, content, source: 'history', commitHash }
        } catch {
          // skip blobs that can't be read
        }
      }
    } catch {
      // skip commits that error
    }
  }
}

// Per-webContents stop flags (keyed by webContents ID)
const stopFlags = new Map<number, boolean>()

export function registerAiHandlers(): void {
  // ── Save API key ────────────────────────────────────────────────────────────
  ipcMain.handle('ai:save-api-key', async (_, payload: SaveApiKeyPayload) => {
    const store = await getStore()
    store.set('anthropicApiKey', payload.apiKey)
  })

  // ── Load API key ────────────────────────────────────────────────────────────
  ipcMain.handle('ai:load-api-key', async () => {
    const store = await getStore()
    return store.get('anthropicApiKey', null) as string | null
  })

  // ── Stop scan ───────────────────────────────────────────────────────────────
  ipcMain.handle('ai:stop-scan', (event: IpcMainInvokeEvent) => {
    stopFlags.set(event.sender.id, true)
  })

  // ── Start AI scan ───────────────────────────────────────────────────────────
  ipcMain.handle('ai:start-scan', async (event: IpcMainInvokeEvent, payload: StartScanPayload) => {
    const { repoPath, scope, model, alreadyScannedPaths = [] } = payload
    const senderId = event.sender.id

    // Clear any stale stop flag from a previous run
    stopFlags.delete(senderId)

    const store = await getStore()
    const apiKey = store.get('anthropicApiKey', null) as string | null

    if (!apiKey) {
      if (!event.sender.isDestroyed()) {
        event.sender.send('ai:scan-progress', {
          type: 'error',
          data: 'No API key configured. Please save your Anthropic API key first.'
        })
      }
      return
    }

    const anthropic = new Anthropic({ apiKey })
    const skippedSet = new Set(alreadyScannedPaths)

    function sendProgress(type: string, data: unknown) {
      if (!event.sender.isDestroyed()) {
        event.sender.send('ai:scan-progress', { type, data })
      }
    }

    try {
      // Collect all targets upfront so we can report total count
      const generators: AsyncGenerator<any>[] = []
      if (scope === 'working-tree' || scope === 'both') {
        generators.push(collectWorkingTreeTargets(repoPath))
      }
      if (scope === 'history' || scope === 'both') {
        generators.push(collectHistoryTargets(repoPath))
      }

      // Eagerly collect targets (needed for total count; generators are fast to enumerate)
      const targets: Array<{ path: string; content: string; source: 'working-tree' | 'history'; commitHash?: string }> = []
      for (const gen of generators) {
        for await (const t of gen) {
          // Skip already-scanned paths on resume
          const key = t.commitHash ? `${t.commitHash}:${t.path}` : t.path
          if (!skippedSet.has(key)) {
            targets.push(t)
          }
        }
      }

      // Emit total so the UI can show a progress bar
      sendProgress('total', targets.length)

      let fileCount = 0
      let totalInputTokens = 0
      let totalOutputTokens = 0

      for (const target of targets) {
        // Check stop flag between files
        if (stopFlags.get(senderId)) {
          stopFlags.delete(senderId)
          sendProgress('stopped', `Scan paused after ${fileCount} file${fileCount !== 1 ? 's' : ''}.`)
          return
        }

        fileCount++
        sendProgress('status', `Scanning ${fileCount}/${targets.length}: ${target.path}`)

        try {
          const prompt = buildScanPrompt(target.path, target.content, target.commitHash)

          const response = await anthropic.messages.create({
            model,
            max_tokens: 1024,
            messages: [{ role: 'user', content: prompt }]
          })

          // Accumulate token usage
          totalInputTokens += response.usage.input_tokens
          totalOutputTokens += response.usage.output_tokens

          // Emit findings
          const text = response.content[0]?.type === 'text' ? response.content[0].text : '[]'
          const findings = parseFindingsFromResponse(
            text,
            target.path,
            target.source,
            target.commitHash
          )
          for (const finding of findings) {
            sendProgress('finding', finding)
          }

          // Emit cumulative usage after every file
          sendProgress('usage', {
            inputTokens: totalInputTokens,
            outputTokens: totalOutputTokens
          })

          // Mark this file as scanned (for resume tracking in the renderer)
          const key = target.commitHash ? `${target.commitHash}:${target.path}` : target.path
          sendProgress('status', `__scanned__:${key}`)
        } catch (err) {
          console.error(`Error scanning ${target.path}:`, err)
        }
      }

      sendProgress('done', `Scan complete. Scanned ${fileCount} file${fileCount !== 1 ? 's' : ''}.`)
    } catch (err) {
      sendProgress('error', err instanceof Error ? err.message : String(err))
    }
  })
}
