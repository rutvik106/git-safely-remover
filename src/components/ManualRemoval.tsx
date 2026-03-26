import { useState, useEffect, useRef, useCallback } from 'react'
import {
  Search,
  ChevronDown,
  ChevronRight,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Check,
  RefreshCw,
  ShieldCheck,
  FileX,
  File,
  Folder,
  FolderOpen,
  FolderX
} from 'lucide-react'
import { useAppStore } from '../store'
import { clsx } from 'clsx'
import type { HistoryFile, RemoveResult, VerifyResult } from '../types/ipc'

// ── Tree data structure ───────────────────────────────────────────────────────

interface TreeNode {
  name: string
  fullPath: string
  isDir: boolean
  children: Map<string, TreeNode>
  historyFile?: HistoryFile
}

function buildTree(files: HistoryFile[]): TreeNode {
  const root: TreeNode = { name: '', fullPath: '', isDir: true, children: new Map() }

  for (const file of files) {
    const parts = file.path.split('/')
    let node = root

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]
      const isLast = i === parts.length - 1
      const fullPath = parts.slice(0, i + 1).join('/')

      if (!node.children.has(part)) {
        node.children.set(part, {
          name: part,
          fullPath,
          isDir: !isLast,
          children: new Map(),
          historyFile: isLast ? file : undefined
        })
      } else if (isLast) {
        // update existing node with file data
        const existing = node.children.get(part)!
        existing.historyFile = file
        existing.isDir = false
      }
      node = node.children.get(part)!
    }
  }

  return root
}

/** Collect all descendant file paths from a node */
function getAllDescendantPaths(node: TreeNode): string[] {
  if (!node.isDir) return node.historyFile ? [node.fullPath] : []
  const paths: string[] = []
  for (const child of node.children.values()) {
    paths.push(...getAllDescendantPaths(child))
  }
  return paths
}

/** Returns 'all' | 'some' | 'none' for a folder checkbox state */
function getFolderSelectionState(
  node: TreeNode,
  selected: Set<string>
): 'all' | 'some' | 'none' {
  const all = getAllDescendantPaths(node)
  if (all.length === 0) return 'none'
  const selectedCount = all.filter((p) => selected.has(p)).length
  if (selectedCount === 0) return 'none'
  if (selectedCount === all.length) return 'all'
  return 'some'
}

// ── Indeterminate Checkbox ────────────────────────────────────────────────────

function IndeterminateCheckbox({
  checked,
  indeterminate,
  onChange,
  className
}: {
  checked: boolean
  indeterminate: boolean
  onChange: () => void
  className?: string
}) {
  const ref = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = indeterminate
    }
  }, [indeterminate])

  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      onChange={onChange}
      className={clsx('w-4 h-4 rounded accent-blue-500 flex-shrink-0 cursor-pointer', className)}
    />
  )
}

// ── Commit History Panel ──────────────────────────────────────────────────────

function CommitHistory({ file }: { file: HistoryFile }) {
  return (
    <div className="border-t border-slate-700/50 bg-slate-950 divide-y divide-slate-800/60">
      {file.commits.slice(0, 20).map((commit) => (
        <div key={commit.hash} className="flex items-center gap-3 px-3 py-1.5">
          <code className="text-xs font-mono text-blue-400 flex-shrink-0 w-16">
            {commit.hash.slice(0, 8)}
          </code>
          <span className="text-xs text-slate-500 flex-shrink-0 w-20">
            {new Date(commit.date).toLocaleDateString()}
          </span>
          <span className="text-xs text-slate-400 truncate">{commit.message}</span>
        </div>
      ))}
      {file.commits.length > 20 && (
        <p className="text-xs text-slate-500 px-3 py-1.5">
          + {file.commits.length - 20} more commits
        </p>
      )}
    </div>
  )
}

// ── Tree Node Component ───────────────────────────────────────────────────────

function TreeNodeRow({
  node,
  depth,
  selected,
  onToggleFile,
  onToggleFolder,
  defaultExpanded
}: {
  node: TreeNode
  depth: number
  selected: Set<string>
  onToggleFile: (path: string) => void
  onToggleFolder: (paths: string[]) => void
  defaultExpanded: boolean
}) {
  const [expanded, setExpanded] = useState(defaultExpanded)
  const [commitsExpanded, setCommitsExpanded] = useState(false)

  const indent = depth * 16 // px per depth level

  if (node.isDir) {
    const selState = getFolderSelectionState(node, selected)
    const childNodes = [...node.children.values()].sort((a, b) => {
      // folders first, then files
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1
      return a.name.localeCompare(b.name)
    })

    // Check if any descendant has a deleted file
    const hasDeleted = getAllDescendantPaths(node).some((p) => {
      const file = findFileByPath(node, p)
      return file && !file.isPresent
    })

    return (
      <div>
        <div
          className={clsx(
            'flex items-center gap-2 py-1 px-2 rounded hover:bg-slate-800/60 transition-colors group',
            selState !== 'none' && 'bg-blue-900/10'
          )}
          style={{ paddingLeft: `${indent + 8}px` }}
        >
          <IndeterminateCheckbox
            checked={selState === 'all'}
            indeterminate={selState === 'some'}
            onChange={() => {
              const paths = getAllDescendantPaths(node)
              onToggleFolder(paths)
            }}
          />
          <button
            onClick={() => setExpanded((v) => !v)}
            className="flex items-center gap-1.5 flex-1 min-w-0 text-left"
          >
            {expanded ? (
              <>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
                <FolderOpen className={clsx('w-4 h-4 flex-shrink-0', hasDeleted ? 'text-amber-400' : 'text-blue-400')} />
              </>
            ) : (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
                <Folder className={clsx('w-4 h-4 flex-shrink-0', hasDeleted ? 'text-amber-400' : 'text-blue-400')} />
              </>
            )}
            <span className="text-sm text-slate-200 truncate font-medium">{node.name}/</span>
            <span className="ml-2 text-xs text-slate-500 flex-shrink-0">
              {getAllDescendantPaths(node).length}
            </span>
          </button>
        </div>

        {expanded && (
          <div>
            {childNodes.map((child) => (
              <TreeNodeRow
                key={child.name}
                node={child}
                depth={depth + 1}
                selected={selected}
                onToggleFile={onToggleFile}
                onToggleFolder={onToggleFolder}
                defaultExpanded={false}
              />
            ))}
          </div>
        )}
      </div>
    )
  }

  // File node
  const file = node.historyFile!
  const isSelected = selected.has(node.fullPath)

  return (
    <div
      className={clsx(
        'rounded transition-colors',
        isSelected ? 'bg-blue-900/15' : ''
      )}
    >
      <div
        className={clsx(
          'flex items-center gap-2 py-1 px-2 rounded hover:bg-slate-800/50 transition-colors'
        )}
        style={{ paddingLeft: `${indent + 8}px` }}
      >
        <input
          type="checkbox"
          checked={isSelected}
          onChange={() => onToggleFile(node.fullPath)}
          className="w-4 h-4 rounded accent-blue-500 flex-shrink-0 cursor-pointer"
        />
        <button
          onClick={() => setCommitsExpanded((v) => !v)}
          className="flex items-center gap-1.5 flex-1 min-w-0 text-left"
        >
          {commitsExpanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
          )}
          {file.isPresent ? (
            <File className="w-4 h-4 text-slate-400 flex-shrink-0" />
          ) : (
            <FileX className="w-4 h-4 text-red-400 flex-shrink-0" />
          )}
          <span className="text-sm text-slate-200 truncate">{node.name}</span>
          {!file.isPresent && (
            <span className="ml-1.5 text-xs text-red-400/70 flex-shrink-0">deleted</span>
          )}
          <span className="ml-auto flex-shrink-0 text-xs text-slate-500 bg-slate-700/60 px-1.5 py-0.5 rounded">
            {file.commits.length} commit{file.commits.length !== 1 ? 's' : ''}
          </span>
        </button>
      </div>

      {commitsExpanded && <CommitHistory file={file} />}
    </div>
  )
}

/** Find a HistoryFile node by its full path within a subtree */
function findFileByPath(node: TreeNode, path: string): HistoryFile | undefined {
  if (!node.isDir && node.fullPath === path) return node.historyFile
  for (const child of node.children.values()) {
    const found = findFileByPath(child, path)
    if (found) return found
  }
  return undefined
}

// ── Tree View ─────────────────────────────────────────────────────────────────

function TreeView({
  files,
  selected,
  onToggleFile,
  onToggleFolder
}: {
  files: HistoryFile[]
  selected: Set<string>
  onToggleFile: (path: string) => void
  onToggleFolder: (paths: string[]) => void
}) {
  const tree = buildTree(files)
  const topLevelNodes = [...tree.children.values()].sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1
    return a.name.localeCompare(b.name)
  })

  return (
    <div className="font-mono text-sm">
      {topLevelNodes.map((node) => (
        <TreeNodeRow
          key={node.name}
          node={node}
          depth={0}
          selected={selected}
          onToggleFile={onToggleFile}
          onToggleFolder={onToggleFolder}
          defaultExpanded={true}
        />
      ))}
    </div>
  )
}

// ── Flat Search Results (used when search is active) ──────────────────────────

function FlatFileRow({
  file,
  selected,
  onToggle
}: {
  file: HistoryFile
  selected: boolean
  onToggle: () => void
}) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className={clsx('rounded transition-colors', selected && 'bg-blue-900/15')}>
      <div className="flex items-center gap-2 py-1.5 px-2 rounded hover:bg-slate-800/50 transition-colors">
        <input
          type="checkbox"
          checked={selected}
          onChange={onToggle}
          className="w-4 h-4 rounded accent-blue-500 flex-shrink-0 cursor-pointer"
        />
        <button
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-1.5 flex-1 min-w-0 text-left"
        >
          {expanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
          )}
          {file.isPresent ? (
            <File className="w-4 h-4 text-slate-400 flex-shrink-0" />
          ) : (
            <FileX className="w-4 h-4 text-red-400 flex-shrink-0" />
          )}
          <span className="font-mono text-xs text-slate-200 truncate">{file.path}</span>
          {!file.isPresent && (
            <span className="text-xs text-red-400/70 flex-shrink-0 ml-1">deleted</span>
          )}
          <span className="ml-auto flex-shrink-0 text-xs text-slate-500 bg-slate-700/60 px-1.5 py-0.5 rounded">
            {file.commits.length} commit{file.commits.length !== 1 ? 's' : ''}
          </span>
        </button>
      </div>
      {expanded && <CommitHistory file={file} />}
    </div>
  )
}

// ── Confirmation Modal ────────────────────────────────────────────────────────
function ConfirmModal({
  files,
  onConfirm,
  onCancel,
  isRemoving
}: {
  files: string[]
  onConfirm: () => void
  onCancel: () => void
  isRemoving: boolean
}) {
  const [canConfirm, setCanConfirm] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setCanConfirm(true), 2000)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg shadow-2xl">
        <div className="flex items-start gap-4 p-6 border-b border-slate-700">
          <div className="p-2 bg-red-900/40 rounded-lg flex-shrink-0">
            <AlertTriangle className="w-6 h-6 text-red-400" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-100">Rewrite Git History</h2>
            <p className="text-sm text-slate-400 mt-1">
              This will permanently remove these files from all commits across the entire git
              history.
            </p>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <p className="text-xs text-slate-400 font-medium uppercase tracking-wider mb-2">
              Files to remove ({files.length})
            </p>
            <div className="bg-slate-950 rounded-lg p-3 max-h-32 overflow-y-auto space-y-1">
              {files.map((f) => (
                <p key={f} className="text-xs font-mono text-slate-300 truncate">
                  {f}
                </p>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-start gap-2.5 p-3 bg-blue-900/20 border border-blue-800/50 rounded-lg">
              <ShieldCheck className="w-4 h-4 text-blue-400 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-blue-300">
                A backup branch will be created automatically before any changes are made. You can
                always restore from it.
              </p>
            </div>
            <div className="flex items-start gap-2.5 p-3 bg-amber-900/20 border border-amber-800/50 rounded-lg">
              <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-amber-300">
                After rewriting, you must force-push to update the remote. All collaborators will
                need to re-clone or reset their local copies.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-700">
          <button
            onClick={onCancel}
            disabled={isRemoving}
            className="px-4 py-2 text-sm text-slate-300 hover:text-white transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={!canConfirm || isRemoving}
            className={clsx(
              'px-4 py-2 text-sm font-medium rounded-lg transition-all',
              canConfirm && !isRemoving
                ? 'bg-red-600 hover:bg-red-500 text-white'
                : 'bg-slate-700 text-slate-500 cursor-not-allowed'
            )}
          >
            {isRemoving
              ? 'Rewriting History...'
              : !canConfirm
                ? 'Please wait...'
                : 'I Understand — Rewrite History'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Copy Button ───────────────────────────────────────────────────────────────
function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      onClick={() => {
        navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      }}
      className="flex items-center gap-1.5 px-2 py-1 text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-700 rounded transition-colors"
    >
      {copied ? <Check className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3" />}
      {copied ? 'Copied!' : 'Copy'}
    </button>
  )
}

function CodeLine({ code }: { code: string }) {
  return (
    <div className="flex items-center justify-between bg-slate-950 rounded-lg px-3 py-2 gap-3">
      <code className="text-xs font-mono text-slate-300 break-all">{code}</code>
      <CopyButton text={code} />
    </div>
  )
}

function Stat({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className={clsx('text-sm text-slate-200 mt-0.5 break-all', mono && 'font-mono text-xs')}>
        {value}
      </p>
    </div>
  )
}

// ── Success Screen ────────────────────────────────────────────────────────────
function SuccessScreen({
  result,
  removedPaths,
  onVerify,
  verifyResult,
  isVerifying
}: {
  result: RemoveResult
  removedPaths: string[]
  onVerify: () => void
  verifyResult: VerifyResult | null
  isVerifying: boolean
}) {
  return (
    <div className="max-w-2xl space-y-5">
      <div className="flex items-center gap-4 p-5 bg-green-900/20 border border-green-800/50 rounded-xl">
        <CheckCircle2 className="w-8 h-8 text-green-400 flex-shrink-0" />
        <div>
          <h2 className="text-lg font-semibold text-slate-100">History Rewritten Successfully</h2>
          <p className="text-sm text-slate-400 mt-0.5">
            {result.filesRemoved} file{result.filesRemoved !== 1 ? 's' : ''} removed from all
            commits.
          </p>
        </div>
      </div>

      <div className="p-5 bg-slate-800/50 border border-slate-700 rounded-xl space-y-3">
        <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">Summary</p>
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Backup branch" value={result.backupBranchName} mono />
          <Stat label="Files removed" value={String(result.filesRemoved)} />
          <Stat label=".gitignore updated" value={result.gitignoreUpdated ? 'Yes' : 'Skipped'} />
        </div>
      </div>

      <div className="p-5 bg-slate-800/50 border border-slate-700 rounded-xl space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
            Verify Removal
          </p>
          <button
            onClick={onVerify}
            disabled={isVerifying}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-lg transition-colors disabled:opacity-50"
          >
            <RefreshCw className={clsx('w-3 h-3', isVerifying && 'animate-spin')} />
            {isVerifying ? 'Checking...' : 'Run Check'}
          </button>
        </div>

        {verifyResult ? (
          verifyResult.allClear ? (
            <div className="flex items-center gap-2 text-green-400 text-sm">
              <CheckCircle2 className="w-4 h-4" />
              All clear — files not found in any commit.
            </div>
          ) : (
            <p className="text-sm text-amber-300">
              Still found in {verifyResult.stillFoundIn.length} commit(s). This may be due to
              packed refs or remotes.
            </p>
          )
        ) : (
          <div className="space-y-2">
            {removedPaths.map((p) => (
              <div
                key={p}
                className="flex items-center justify-between bg-slate-950 rounded-lg px-3 py-2"
              >
                <code className="text-xs font-mono text-slate-300">
                  git log --all --oneline -- {p}
                </code>
                <CopyButton text={`git log --all --oneline -- ${p}`} />
              </div>
            ))}
            <p className="text-xs text-slate-500">
              Expected output: (nothing — empty means it's gone from all history)
            </p>
          </div>
        )}
      </div>

      <div className="p-5 bg-slate-800/50 border border-slate-700 rounded-xl space-y-3">
        <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
          Push to Remote
        </p>
        <CodeLine code="git push origin --force --all" />
        <CodeLine code="git push origin --force --tags" />
      </div>

      <div className="p-5 bg-slate-800/50 border border-slate-700 rounded-xl space-y-3">
        <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
          Tell Your Team
        </p>
        <p className="text-xs text-slate-400">
          Ask all collaborators to run this after you've force-pushed:
        </p>
        <CodeLine code="git fetch origin && git reset --hard origin/main" />
      </div>

      <div className="p-5 bg-slate-800/50 border border-slate-700 rounded-xl space-y-3">
        <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
          If Something Went Wrong
        </p>
        <p className="text-xs text-slate-400">
          Your original history is fully intact on the backup branch:
        </p>
        <CodeLine code={`git checkout ${result.backupBranchName}`} />
      </div>
    </div>
  )
}

// ── Main Component ────────────────────────────────────────────────────────────
export function ManualRemoval() {
  const {
    repoPath,
    historyFiles,
    selectedFilePaths,
    isLoadingFiles,
    setHistoryFiles,
    setLoadingFiles,
    toggleFileSelection,
    selectAllFiles,
    clearFileSelection
  } = useAppStore()

  const [search, setSearch] = useState('')
  const [showConfirm, setShowConfirm] = useState(false)
  const [isRemoving, setIsRemoving] = useState(false)
  const [removeResult, setRemoveResult] = useState<RemoveResult | null>(null)
  const [verifyResult, setVerifyResult] = useState<VerifyResult | null>(null)
  const [isVerifying, setIsVerifying] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const loadedForRepo = useRef<string | null>(null)

  useEffect(() => {
    if (!repoPath || loadedForRepo.current === repoPath) return
    loadedForRepo.current = repoPath
    setLoadError(null)
    setLoadingFiles(true)
    window.api
      .listHistoryFiles({ repoPath })
      .then((files) => setHistoryFiles(files))
      .catch((err) => setLoadError(err instanceof Error ? err.message : String(err)))
      .finally(() => setLoadingFiles(false))
  }, [repoPath])

  // Toggle all descendants of a folder
  const handleToggleFolder = useCallback(
    (paths: string[]) => {
      const allSelected = paths.every((p) => selectedFilePaths.has(p))
      if (allSelected) {
        // deselect all
        const next = new Set(selectedFilePaths)
        paths.forEach((p) => next.delete(p))
        selectAllFiles([...next])
      } else {
        // select all
        const next = new Set(selectedFilePaths)
        paths.forEach((p) => next.add(p))
        selectAllFiles([...next])
      }
    },
    [selectedFilePaths, selectAllFiles]
  )

  const selectedCount = selectedFilePaths.size

  const filteredFiles = search
    ? historyFiles.filter((f) => f.path.toLowerCase().includes(search.toLowerCase()))
    : historyFiles

  // Split into present / deleted for the two-section layout
  const presentFiles = filteredFiles.filter((f) => f.isPresent)
  const deletedFiles = filteredFiles.filter((f) => !f.isPresent)

  async function handleRemove() {
    if (!repoPath || selectedCount === 0) return
    setIsRemoving(true)
    try {
      const result = await window.api.removeFromHistory({
        repoPath,
        filePaths: Array.from(selectedFilePaths)
      })
      setRemoveResult(result)
      setShowConfirm(false)
    } finally {
      setIsRemoving(false)
    }
  }

  async function handleVerify() {
    if (!repoPath || !removeResult) return
    setIsVerifying(true)
    try {
      const result = await window.api.verifyRemoval({
        repoPath,
        filePaths: Array.from(selectedFilePaths)
      })
      setVerifyResult(result)
    } finally {
      setIsVerifying(false)
    }
  }

  function handleStartOver() {
    setRemoveResult(null)
    setVerifyResult(null)
    clearFileSelection()
    loadedForRepo.current = null
    setLoadingFiles(true)
    window.api
      .listHistoryFiles({ repoPath: repoPath! })
      .then((files) => setHistoryFiles(files))
      .catch((err) => setLoadError(err instanceof Error ? err.message : String(err)))
      .finally(() => setLoadingFiles(false))
  }

  // ── Success view ─────────────────────────────────────────────────────────
  if (removeResult?.success) {
    return (
      <div className="flex-1 p-8 overflow-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-slate-100">Removal Complete</h1>
          <button
            onClick={handleStartOver}
            className="text-sm text-slate-400 hover:text-slate-200 transition-colors"
          >
            ← Start over
          </button>
        </div>
        <SuccessScreen
          result={removeResult}
          removedPaths={Array.from(selectedFilePaths)}
          onVerify={handleVerify}
          verifyResult={verifyResult}
          isVerifying={isVerifying}
        />
      </div>
    )
  }

  // ── Error state ───────────────────────────────────────────────────────────
  if (removeResult && !removeResult.success) {
    return (
      <div className="flex-1 p-8 overflow-auto">
        <h1 className="text-2xl font-bold text-slate-100 mb-6">Manual Removal</h1>
        <div className="max-w-xl p-5 bg-red-900/20 border border-red-800/50 rounded-xl space-y-3">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-red-400" />
            <h2 className="font-semibold text-red-300">Removal Failed</h2>
          </div>
          <p className="text-sm text-red-300">{removeResult.error}</p>
          {removeResult.backupBranchName && (
            <p className="text-xs text-slate-400">
              Backup branch was created:{' '}
              <code className="font-mono">{removeResult.backupBranchName}</code>
            </p>
          )}
          <button
            onClick={() => setRemoveResult(null)}
            className="text-sm text-slate-400 hover:text-slate-200"
          >
            ← Go back
          </button>
        </div>
      </div>
    )
  }

  // ── Main view ─────────────────────────────────────────────────────────────
  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {showConfirm && (
        <ConfirmModal
          files={Array.from(selectedFilePaths)}
          onConfirm={handleRemove}
          onCancel={() => setShowConfirm(false)}
          isRemoving={isRemoving}
        />
      )}

      {/* Header */}
      <div className="px-8 py-5 border-b border-slate-800 flex items-center gap-4">
        <div className="flex-1">
          <h1 className="text-xl font-bold text-slate-100">Manual Removal</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Select files to permanently remove from git history
          </p>
        </div>
        {selectedCount > 0 && (
          <button
            onClick={() => setShowConfirm(true)}
            className="flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg text-sm font-medium transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            Remove {selectedCount} file{selectedCount !== 1 ? 's' : ''} from History
          </button>
        )}
      </div>

      {/* Toolbar */}
      <div className="px-8 py-3 border-b border-slate-800 flex items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            type="text"
            placeholder="Search files..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>
        <button
          onClick={() =>
            selectedCount > 0
              ? clearFileSelection()
              : selectAllFiles(filteredFiles.map((f) => f.path))
          }
          className="text-xs text-slate-400 hover:text-slate-200 transition-colors"
        >
          {selectedCount > 0 ? `Deselect all (${selectedCount})` : 'Select all'}
        </button>
        <span className="text-xs text-slate-500">
          {historyFiles.length} file{historyFiles.length !== 1 ? 's' : ''} in history
        </span>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        {isLoadingFiles ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <RefreshCw className="w-6 h-6 text-slate-500 animate-spin" />
            <p className="text-sm text-slate-400">Loading file history...</p>
            <p className="text-xs text-slate-500">This may take a moment for large repos</p>
          </div>
        ) : loadError ? (
          <div className="flex items-start gap-3 p-4 m-4 bg-red-900/20 border border-red-800/50 rounded-lg">
            <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0" />
            <p className="text-sm text-red-300">{loadError}</p>
          </div>
        ) : historyFiles.length === 0 ? (
          <div className="text-center py-16">
            <p className="text-slate-400">No files found in history.</p>
          </div>
        ) : search ? (
          // Search mode: flat list
          <div className="space-y-1 px-2">
            {filteredFiles.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-8">No files match "{search}"</p>
            ) : (
              filteredFiles.map((f) => (
                <FlatFileRow
                  key={f.path}
                  file={f}
                  selected={selectedFilePaths.has(f.path)}
                  onToggle={() => toggleFileSelection(f.path)}
                />
              ))
            )}
          </div>
        ) : (
          // Normal mode: tree view with two sections
          <div className="space-y-6 px-2">
            {presentFiles.length > 0 && (
              <section>
                <div className="flex items-center gap-2 mb-2 px-2">
                  <Folder className="w-3.5 h-3.5 text-slate-400" />
                  <h3 className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                    Currently in repo
                  </h3>
                  <span className="text-xs text-slate-600">({presentFiles.length})</span>
                </div>
                <TreeView
                  files={presentFiles}
                  selected={selectedFilePaths}
                  onToggleFile={toggleFileSelection}
                  onToggleFolder={handleToggleFolder}
                />
              </section>
            )}

            {deletedFiles.length > 0 && (
              <section>
                <div className="flex items-center gap-2 mb-1 px-2">
                  <FolderX className="w-3.5 h-3.5 text-red-400" />
                  <h3 className="text-xs font-medium text-red-400 uppercase tracking-wider">
                    Deleted from repo — still in history
                  </h3>
                  <span className="text-xs text-red-800">({deletedFiles.length})</span>
                </div>
                <p className="text-xs text-slate-500 mb-2 px-2">
                  Gone from disk but still embedded in git commits.
                </p>
                <TreeView
                  files={deletedFiles}
                  selected={selectedFilePaths}
                  onToggleFile={toggleFileSelection}
                  onToggleFolder={handleToggleFolder}
                />
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
