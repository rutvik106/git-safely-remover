import { create } from 'zustand'
import type { RepoInfo, HistoryFile, ScanFinding } from '../types/ipc'

type ActiveTab = 'connect' | 'manual' | 'ai'

interface AppState {
  // Repo
  repoPath: string | null
  repoInfo: RepoInfo | null

  // Manual removal
  historyFiles: HistoryFile[]
  selectedFilePaths: Set<string>
  isLoadingFiles: boolean

  // AI scan
  findings: ScanFinding[]
  selectedFindingIds: Set<string>
  isScanning: boolean
  scanStopped: boolean
  scanStatus: string
  scanTotal: number        // total files to scan in this run
  scanProgress: number     // files scanned so far
  scanInputTokens: number
  scanOutputTokens: number
  scannedPaths: string[]   // paths already scanned (for resume)

  // UI
  activeTab: ActiveTab
  isLoading: boolean
  error: string | null

  // Actions
  setRepo: (path: string, info: RepoInfo) => void
  clearRepo: () => void
  setHistoryFiles: (files: HistoryFile[]) => void
  setLoadingFiles: (v: boolean) => void
  toggleFileSelection: (filePath: string) => void
  selectAllFiles: (filePaths: string[]) => void
  clearFileSelection: () => void
  addFinding: (finding: ScanFinding) => void
  clearFindings: () => void
  toggleFindingSelection: (id: string) => void
  selectAllFindings: () => void
  clearFindingSelection: () => void
  setIsScanning: (v: boolean) => void
  setScanStopped: (v: boolean) => void
  setScanStatus: (s: string) => void
  setScanTotal: (n: number) => void
  incrementScanProgress: () => void
  setScanUsage: (input: number, output: number) => void
  addScannedPath: (key: string) => void
  resetScanProgress: () => void
  setActiveTab: (tab: ActiveTab) => void
  setLoading: (v: boolean) => void
  setError: (e: string | null) => void
}

export const useAppStore = create<AppState>((set, get) => ({
  repoPath: null,
  repoInfo: null,
  historyFiles: [],
  selectedFilePaths: new Set(),
  isLoadingFiles: false,
  findings: [],
  selectedFindingIds: new Set(),
  isScanning: false,
  scanStopped: false,
  scanStatus: '',
  scanTotal: 0,
  scanProgress: 0,
  scanInputTokens: 0,
  scanOutputTokens: 0,
  scannedPaths: [],
  activeTab: 'connect',
  isLoading: false,
  error: null,

  setRepo: (repoPath, repoInfo) => set({ repoPath, repoInfo, error: null }),
  clearRepo: () =>
    set({
      repoPath: null,
      repoInfo: null,
      historyFiles: [],
      selectedFilePaths: new Set(),
      findings: [],
      selectedFindingIds: new Set()
    }),

  setHistoryFiles: (files) => set({ historyFiles: files }),
  setLoadingFiles: (v) => set({ isLoadingFiles: v }),

  toggleFileSelection: (filePath) => {
    const next = new Set(get().selectedFilePaths)
    if (next.has(filePath)) next.delete(filePath)
    else next.add(filePath)
    set({ selectedFilePaths: next })
  },
  selectAllFiles: (filePaths) => set({ selectedFilePaths: new Set(filePaths) }),
  clearFileSelection: () => set({ selectedFilePaths: new Set() }),

  addFinding: (finding) => set((s) => ({ findings: [...s.findings, finding] })),
  clearFindings: () => set({ findings: [], selectedFindingIds: new Set() }),

  toggleFindingSelection: (id) => {
    const next = new Set(get().selectedFindingIds)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    set({ selectedFindingIds: next })
  },
  selectAllFindings: () =>
    set((s) => ({ selectedFindingIds: new Set(s.findings.map((f) => f.id)) })),
  clearFindingSelection: () => set({ selectedFindingIds: new Set() }),

  setIsScanning: (v) => set({ isScanning: v }),
  setScanStopped: (v) => set({ scanStopped: v }),
  setScanStatus: (s) => set({ scanStatus: s }),
  setScanTotal: (n) => set({ scanTotal: n }),
  incrementScanProgress: () => set((s) => ({ scanProgress: s.scanProgress + 1 })),
  setScanUsage: (input, output) => set({ scanInputTokens: input, scanOutputTokens: output }),
  addScannedPath: (key) => set((s) => ({ scannedPaths: [...s.scannedPaths, key] })),
  resetScanProgress: () => set({ scanTotal: 0, scanProgress: 0, scanInputTokens: 0, scanOutputTokens: 0 }),

  setActiveTab: (tab) => set({ activeTab: tab }),
  setLoading: (v) => set({ isLoading: v }),
  setError: (e) => set({ error: e })
}))
