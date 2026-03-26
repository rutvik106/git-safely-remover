import { ipcMain, dialog } from 'electron'
import { simpleGit } from 'simple-git'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as readline from 'node:readline'
import { Readable } from 'node:stream'
import { removePathsFromHistory } from '../utils/filterRepo'
import type {
  RepoInfo,
  HistoryFile,
  CommitRef,
  RemoveResult,
  VerifyResult,
  ConnectRepoPayload,
  ListHistoryFilesPayload,
  RemoveFromHistoryPayload,
  VerifyRemovalPayload
} from '../../../src/types/ipc'

export function registerGitHandlers(): void {
  // ── Open folder picker ──────────────────────────────────────────────────────
  ipcMain.handle('git:open-folder-picker', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory'],
      title: 'Select Git Repository'
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })

  // ── Connect to repo ─────────────────────────────────────────────────────────
  ipcMain.handle('git:connect-repo', async (_, payload: ConnectRepoPayload) => {
    const { repoPath } = payload
    const git = simpleGit(repoPath)

    const isRepo = await git.checkIsRepo()
    if (!isRepo) {
      throw new Error('The selected directory is not a git repository.')
    }

    const [branchResult, logResult] = await Promise.all([git.branch(), git.log(['--oneline'])])

    let remoteUrl: string | null = null
    try {
      remoteUrl = (await git.remote(['get-url', 'origin'])) as string
      remoteUrl = remoteUrl?.trim() || null
    } catch {
      // no remote configured — that's fine
    }

    const repoInfo: RepoInfo = {
      name: path.basename(repoPath),
      currentBranch: branchResult.current || 'HEAD',
      remoteUrl,
      totalCommits: logResult.total,
      repoPath
    }

    return repoInfo
  })

  // ── List all files ever in git history ──────────────────────────────────────
  ipcMain.handle('git:list-history-files', async (_, payload: ListHistoryFilesPayload) => {
    const { repoPath } = payload
    const git = simpleGit(repoPath)

    // Get every file path ever touched across all branches
    const rawOutput = await git.raw([
      'log',
      '--all',
      '--name-only',
      '--format=',
      '--diff-filter=ACMRD'
    ])

    // Parse output as stream to handle large repos
    const uniquePaths = new Set<string>()
    const rl = readline.createInterface({
      input: Readable.from(rawOutput),
      crlfDelay: Infinity
    })

    for await (const line of rl) {
      const trimmed = line.trim()
      if (trimmed && !trimmed.startsWith('commit ')) {
        uniquePaths.add(trimmed)
      }
    }

    // For each unique path, get commit history
    const results: HistoryFile[] = []

    for (const filePath of uniquePaths) {
      try {
        const logOutput = await git.raw([
          'log',
          '--all',
          '--follow',
          '--format=%H|||%ai|||%s',
          '--',
          filePath
        ])

        const commits: CommitRef[] = logOutput
          .split('\n')
          .filter(Boolean)
          .map((line) => {
            const [hash, date, ...messageParts] = line.split('|||')
            return {
              hash: hash?.trim() || '',
              date: date?.trim() || '',
              message: messageParts.join('|||').trim()
            }
          })
          .filter((c) => c.hash)

        if (commits.length === 0) continue

        const isPresent = fs.existsSync(path.join(repoPath, filePath))

        results.push({ path: filePath, isPresent, commits })
      } catch {
        // skip files that error (e.g., paths with unusual characters)
      }
    }

    // Sort: present files first, then by path
    results.sort((a, b) => {
      if (a.isPresent !== b.isPresent) return a.isPresent ? -1 : 1
      return a.path.localeCompare(b.path)
    })

    return results
  })

  // ── Remove files from history ───────────────────────────────────────────────
  ipcMain.handle('git:remove-from-history', async (_, payload: RemoveFromHistoryPayload) => {
    const { repoPath, filePaths } = payload
    const git = simpleGit(repoPath)

    // Pre-flight: no uncommitted changes
    const status = await git.status()
    if (status.files.length > 0) {
      const result: RemoveResult = {
        backupBranchName: '',
        filesRemoved: 0,
        commitsRewritten: 0,
        gitignoreUpdated: false,
        success: false,
        error:
          'Repository has uncommitted changes. Please commit or stash them before rewriting history.'
      }
      return result
    }

    // Pre-flight: not mid-merge or mid-rebase
    const gitDir = path.join(repoPath, '.git')
    if (
      fs.existsSync(path.join(gitDir, 'MERGE_HEAD')) ||
      fs.existsSync(path.join(gitDir, 'rebase-merge')) ||
      fs.existsSync(path.join(gitDir, 'rebase-apply'))
    ) {
      const result: RemoveResult = {
        backupBranchName: '',
        filesRemoved: 0,
        commitsRewritten: 0,
        gitignoreUpdated: false,
        success: false,
        error: 'Repository is in the middle of a merge or rebase. Please complete or abort it first.'
      }
      return result
    }

    // Create backup branch
    const backupBranchName = `backup-before-cleanup-${Date.now()}`
    await git.branch([backupBranchName])

    try {
      // Count commits before rewrite for reporting
      const logBefore = await git.log(['--all', '--oneline'])
      const commitsBefore = logBefore.total

      // Save contents of files that currently exist on disk — filter-repo will
      // remove them from the working tree, but the user wants to keep them locally
      const savedFiles = new Map<string, Buffer>()
      for (const filePath of filePaths) {
        const fullPath = path.join(repoPath, filePath)
        if (fs.existsSync(fullPath)) {
          savedFiles.set(fullPath, fs.readFileSync(fullPath))
        }
      }

      // Run git-filter-repo
      await removePathsFromHistory(repoPath, filePaths)

      // Restore files to disk (they should no longer be tracked by git)
      for (const [fullPath, contents] of savedFiles) {
        fs.mkdirSync(path.dirname(fullPath), { recursive: true })
        fs.writeFileSync(fullPath, contents)
      }

      // Count commits after
      const logAfter = await git.log(['--all', '--oneline'])
      const commitsAfter = logAfter.total

      // Update .gitignore
      let gitignoreUpdated = false
      try {
        const gitignorePath = path.join(repoPath, '.gitignore')
        const existing = fs.existsSync(gitignorePath) ? fs.readFileSync(gitignorePath, 'utf-8') : ''
        const existingLines = new Set(existing.split('\n').map((l) => l.trim()))

        const toAdd = filePaths.filter((p) => !existingLines.has(p))
        if (toAdd.length > 0) {
          const newContent =
            existing.trimEnd() +
            '\n\n# Added by git-safely-remover\n' +
            toAdd.join('\n') +
            '\n'
          fs.writeFileSync(gitignorePath, newContent, 'utf-8')
          gitignoreUpdated = true
        }
      } catch {
        // gitignore update is best-effort
      }

      const result: RemoveResult = {
        backupBranchName,
        filesRemoved: filePaths.length,
        commitsRewritten: commitsBefore - commitsAfter,
        gitignoreUpdated,
        success: true
      }
      return result
    } catch (err) {
      const result: RemoveResult = {
        backupBranchName,
        filesRemoved: 0,
        commitsRewritten: 0,
        gitignoreUpdated: false,
        success: false,
        error: err instanceof Error ? err.message : String(err)
      }
      return result
    }
  })

  // ── Verify removal ──────────────────────────────────────────────────────────
  ipcMain.handle('git:verify-removal', async (_, payload: VerifyRemovalPayload) => {
    const { repoPath, filePaths } = payload
    const git = simpleGit(repoPath)

    const stillFoundIn: string[] = []

    for (const filePath of filePaths) {
      try {
        const output = await git.raw(['log', '--all', '--oneline', '--', filePath])
        if (output.trim()) {
          // Still appears in history — extract commit hashes
          const hashes = output
            .trim()
            .split('\n')
            .map((line) => line.split(' ')[0])
          stillFoundIn.push(...hashes)
        }
      } catch {
        // skip
      }
    }

    const result: VerifyResult = {
      allClear: stillFoundIn.length === 0,
      stillFoundIn: [...new Set(stillFoundIn)]
    }

    return result
  })
}
