// ── Repo Connect ─────────────────────────────────────────────────────────────
export interface RepoInfo {
  name: string
  currentBranch: string
  remoteUrl: string | null
  totalCommits: number
  repoPath: string
}

// ── Manual Removal ────────────────────────────────────────────────────────────
export interface CommitRef {
  hash: string
  date: string
  message: string
}

export interface HistoryFile {
  path: string
  isPresent: boolean // exists in working tree right now
  commits: CommitRef[]
}

export interface RemoveResult {
  backupBranchName: string
  filesRemoved: number
  commitsRewritten: number
  gitignoreUpdated: boolean
  success: boolean
  error?: string
}

export interface VerifyResult {
  allClear: boolean
  stillFoundIn: string[] // commit hashes if still found
}

// ── AI Scan ───────────────────────────────────────────────────────────────────
export type ScanScope = 'working-tree' | 'history' | 'both'
export type ScanSeverity = 'critical' | 'high' | 'medium' | 'low'

export interface ScanFinding {
  id: string
  file: string
  lineNumbers: number[]
  secretType: string
  severity: ScanSeverity
  snippet: string
  commitHash?: string
  source: 'working-tree' | 'history'
}

export interface ScanUsage {
  inputTokens: number
  outputTokens: number
}

export type ScanProgressEvent =
  | { type: 'finding'; data: ScanFinding }
  | { type: 'status'; data: string }
  | { type: 'total'; data: number }         // total files to scan
  | { type: 'usage'; data: ScanUsage }      // cumulative token counts after each file
  | { type: 'done'; data: string }
  | { type: 'stopped'; data: string }       // user stopped the scan
  | { type: 'error'; data: string }

// ── IPC Channel Payloads ──────────────────────────────────────────────────────
export interface ConnectRepoPayload {
  repoPath: string
}

export interface ListHistoryFilesPayload {
  repoPath: string
}

export interface RemoveFromHistoryPayload {
  repoPath: string
  filePaths: string[]
}

export interface VerifyRemovalPayload {
  repoPath: string
  filePaths: string[]
}

export interface SaveApiKeyPayload {
  apiKey: string
}

export interface StartScanPayload {
  repoPath: string
  scope: ScanScope
  model: string
  alreadyScannedPaths?: string[]  // for resume: skip these
}

// ── Electron API Bridge (window.api) ──────────────────────────────────────────
export interface ElectronAPI {
  // Repo connect
  openFolderPicker: () => Promise<string | null>
  connectRepo: (payload: ConnectRepoPayload) => Promise<RepoInfo>

  // Manual removal
  listHistoryFiles: (payload: ListHistoryFilesPayload) => Promise<HistoryFile[]>
  removeFromHistory: (payload: RemoveFromHistoryPayload) => Promise<RemoveResult>
  verifyRemoval: (payload: VerifyRemovalPayload) => Promise<VerifyResult>

  // AI scan
  saveApiKey: (payload: SaveApiKeyPayload) => Promise<void>
  loadApiKey: () => Promise<string | null>
  startScan: (payload: StartScanPayload) => Promise<void>
  stopScan: () => Promise<void>
  onScanProgress: (callback: (event: ScanProgressEvent) => void) => void
  offScanProgress: () => void
}

declare global {
  interface Window {
    api: ElectronAPI
  }
}
