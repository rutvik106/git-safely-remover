import { useState, useEffect } from 'react'
import {
  Key,
  Eye,
  EyeOff,
  Save,
  ScanSearch,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Trash2,
  ChevronDown,
  RefreshCw,
  Square,
  Play,
  Coins
} from 'lucide-react'
import { useAppStore } from '../store'
import { clsx } from 'clsx'
import type { ScanFinding, ScanSeverity } from '../types/ipc'

// ── Pricing table (USD per 1M tokens) ────────────────────────────────────────
const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  'claude-haiku-4-5-20251001': { input: 0.8, output: 4.0 },
  'claude-sonnet-4-6':         { input: 3.0, output: 15.0 },
  'claude-opus-4-6':           { input: 15.0, output: 75.0 }
}

function calcCost(model: string, inputTokens: number, outputTokens: number): number {
  const pricing = MODEL_PRICING[model] ?? { input: 3.0, output: 15.0 }
  return (inputTokens * pricing.input + outputTokens * pricing.output) / 1_000_000
}

function formatCost(usd: number): string {
  if (usd < 0.001) return '<$0.001'
  if (usd < 0.01) return `$${usd.toFixed(4)}`
  return `$${usd.toFixed(3)}`
}

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`
  return String(n)
}

// ── Models ────────────────────────────────────────────────────────────────────
const MODELS = [
  { id: 'claude-haiku-4-5-20251001', label: 'Claude Haiku', desc: 'Fast & economical' },
  { id: 'claude-sonnet-4-6',         label: 'Claude Sonnet', desc: 'Balanced — recommended' },
  { id: 'claude-opus-4-6',           label: 'Claude Opus',   desc: 'Most thorough' }
]

// ── Severity config ───────────────────────────────────────────────────────────
const SEVERITY_CONFIG: Record<
  ScanSeverity,
  { label: string; color: string; bg: string; border: string; dot: string }
> = {
  critical: { label: 'Critical', color: 'text-red-400',    bg: 'bg-red-900/20',    border: 'border-red-800/50',    dot: 'bg-red-400'    },
  high:     { label: 'High',     color: 'text-orange-400', bg: 'bg-orange-900/20', border: 'border-orange-800/50', dot: 'bg-orange-400' },
  medium:   { label: 'Medium',   color: 'text-yellow-400', bg: 'bg-yellow-900/20', border: 'border-yellow-800/50', dot: 'bg-yellow-400' },
  low:      { label: 'Low',      color: 'text-slate-400',  bg: 'bg-slate-800/50',  border: 'border-slate-700',     dot: 'bg-slate-400'  }
}

function SeverityBadge({ severity }: { severity: ScanSeverity }) {
  const c = SEVERITY_CONFIG[severity]
  return (
    <span className={clsx('inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border', c.color, c.bg, c.border)}>
      <span className={clsx('w-1.5 h-1.5 rounded-full', c.dot)} />
      {c.label}
    </span>
  )
}

// ── Usage bar ─────────────────────────────────────────────────────────────────
function UsageBar({ model, inputTokens, outputTokens }: { model: string; inputTokens: number; outputTokens: number }) {
  if (inputTokens === 0 && outputTokens === 0) return null
  const cost = calcCost(model, inputTokens, outputTokens)
  return (
    <div className="flex items-center gap-3 px-4 py-2.5 bg-slate-800/60 border border-slate-700 rounded-xl text-xs">
      <Coins className="w-4 h-4 text-amber-400 flex-shrink-0" />
      <div className="flex items-center gap-4 flex-wrap">
        <span className="font-semibold text-amber-300">{formatCost(cost)}</span>
        <span className="text-slate-400">
          <span className="text-slate-300">{formatTokens(inputTokens)}</span> in
        </span>
        <span className="text-slate-400">
          <span className="text-slate-300">{formatTokens(outputTokens)}</span> out
        </span>
        <span className="text-slate-500">≈ est. cost</span>
      </div>
    </div>
  )
}

// ── Progress bar ──────────────────────────────────────────────────────────────
function ProgressBar({ current, total }: { current: number; total: number }) {
  if (total === 0) return null
  const pct = Math.min(100, Math.round((current / total) * 100))
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-400">{current} / {total} files</span>
        <span className="text-slate-500">{pct}%</span>
      </div>
      <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
        <div
          className="h-full bg-blue-500 rounded-full transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

// ── Finding row ───────────────────────────────────────────────────────────────
function FindingRow({ finding, selected, onToggle }: { finding: ScanFinding; selected: boolean; onToggle: () => void }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <div className={clsx('border rounded-lg overflow-hidden transition-colors', selected ? 'border-blue-600/50' : 'border-slate-700')}>
      <div className={clsx('flex items-center gap-3 px-3 py-2.5', selected ? 'bg-blue-900/15' : 'bg-slate-800/30')}>
        <input type="checkbox" checked={selected} onChange={onToggle}
          className="w-4 h-4 rounded accent-blue-500 flex-shrink-0 cursor-pointer" />
        <button onClick={() => setExpanded(v => !v)} className="flex items-center gap-3 flex-1 min-w-0 text-left">
          <SeverityBadge severity={finding.severity} />
          <span className="text-xs font-mono text-slate-300 truncate">{finding.file}</span>
          {finding.lineNumbers.length > 0 && (
            <span className="text-xs text-slate-500 flex-shrink-0">line {finding.lineNumbers.join(', ')}</span>
          )}
          <span className="ml-auto flex-shrink-0 text-xs text-slate-400 bg-slate-700 px-2 py-0.5 rounded">
            {finding.secretType}
          </span>
          <ChevronDown className={clsx('w-3.5 h-3.5 text-slate-500 flex-shrink-0 transition-transform', expanded && 'rotate-180')} />
        </button>
      </div>
      {expanded && (
        <div className="border-t border-slate-700 bg-slate-950 px-4 py-3 space-y-2">
          <div className="text-xs text-slate-400">
            <span className="font-medium text-slate-300">Type: </span>{finding.secretType}
          </div>
          {finding.snippet && (
            <div className="text-xs text-slate-400">
              <span className="font-medium text-slate-300">Context: </span>
              <code className="font-mono text-slate-300 bg-slate-900 px-1.5 py-0.5 rounded">{finding.snippet}</code>
            </div>
          )}
          {finding.source === 'history' && finding.commitHash && (
            <div className="text-xs text-slate-400">
              <span className="font-medium text-slate-300">Found in commit: </span>
              <code className="font-mono text-blue-400">{finding.commitHash.slice(0, 12)}</code>
              <span className="text-slate-500 ml-1">(not in working tree)</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── Main Component ────────────────────────────────────────────────────────────
export function AiScan() {
  const {
    repoPath,
    findings,
    selectedFindingIds,
    isScanning,
    scanStopped,
    scanStatus,
    scanTotal,
    scanProgress,
    scanInputTokens,
    scanOutputTokens,
    scannedPaths,
    addFinding,
    clearFindings,
    toggleFindingSelection,
    selectAllFindings,
    clearFindingSelection,
    setIsScanning,
    setScanStopped,
    setScanStatus,
    setScanTotal,
    incrementScanProgress,
    setScanUsage,
    addScannedPath,
    resetScanProgress
  } = useAppStore()

  const [apiKey, setApiKey]       = useState('')
  const [showKey, setShowKey]     = useState(false)
  const [keySaved, setKeySaved]   = useState(false)
  const [model, setModel]         = useState(MODELS[0].id)
  const [scope, setScope]         = useState<'working-tree' | 'history' | 'both'>('both')
  const [scanError, setScanError] = useState<string | null>(null)
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(false)
  const [isRemoving, setIsRemoving] = useState(false)

  // Load saved API key on mount
  useEffect(() => {
    window.api.loadApiKey().then(key => {
      if (key) { setApiKey(key); setKeySaved(true) }
    })
  }, [])

  async function handleSaveKey() {
    if (!apiKey.trim()) return
    await window.api.saveApiKey({ apiKey: apiKey.trim() })
    setKeySaved(true)
  }

  function setupProgressListener() {
    window.api.onScanProgress((event) => {
      if (event.type === 'finding') {
        addFinding(event.data as ScanFinding)
      } else if (event.type === 'total') {
        setScanTotal(event.data as number)
      } else if (event.type === 'usage') {
        const u = event.data as { inputTokens: number; outputTokens: number }
        setScanUsage(u.inputTokens, u.outputTokens)
        incrementScanProgress()
      } else if (event.type === 'status') {
        const msg = event.data as string
        // Internal marker for resume tracking
        if (msg.startsWith('__scanned__:')) {
          addScannedPath(msg.replace('__scanned__:', ''))
        } else {
          setScanStatus(msg)
        }
      } else if (event.type === 'done') {
        setIsScanning(false)
        setScanStopped(false)
        setScanStatus(event.data as string)
        window.api.offScanProgress()
      } else if (event.type === 'stopped') {
        setIsScanning(false)
        setScanStopped(true)
        setScanStatus(event.data as string)
        window.api.offScanProgress()
      } else if (event.type === 'error') {
        setScanError(event.data as string)
        setIsScanning(false)
        setScanStopped(false)
        setScanStatus('')
        window.api.offScanProgress()
      }
    })
  }

  async function handleStartScan() {
    if (!repoPath || !apiKey.trim() || isScanning) return
    setScanError(null)
    clearFindings()
    resetScanProgress()
    setScanStopped(false)
    setIsScanning(true)
    setScanStatus('Collecting files...')

    setupProgressListener()

    try {
      await window.api.startScan({ repoPath, scope, model })
    } catch (err) {
      setScanError(err instanceof Error ? err.message : String(err))
      setIsScanning(false)
      setScanStatus('')
      window.api.offScanProgress()
    }
  }

  async function handleResumeScan() {
    if (!repoPath || !apiKey.trim() || isScanning) return
    setScanError(null)
    setScanStopped(false)
    setIsScanning(true)
    setScanStatus('Resuming scan...')

    setupProgressListener()

    try {
      await window.api.startScan({ repoPath, scope, model, alreadyScannedPaths: scannedPaths })
    } catch (err) {
      setScanError(err instanceof Error ? err.message : String(err))
      setIsScanning(false)
      setScanStatus('')
      window.api.offScanProgress()
    }
  }

  async function handleStopScan() {
    await window.api.stopScan()
    // The scan loop will pick this up and emit 'stopped' — UI updates via progress listener
  }

  async function handleRemoveFindings() {
    if (!repoPath || selectedFindingIds.size === 0) return
    const uniqueFiles = [...new Set(findings.filter(f => selectedFindingIds.has(f.id)).map(f => f.file))]
    setIsRemoving(true)
    try {
      const result = await window.api.removeFromHistory({ repoPath, filePaths: uniqueFiles })
      if (result.success) {
        clearFindingSelection()
        clearFindings()
        setScanStatus(`Removed ${uniqueFiles.length} file(s) from history.`)
      } else {
        setScanError(result.error || 'Removal failed.')
      }
    } finally {
      setIsRemoving(false)
      setShowRemoveConfirm(false)
    }
  }

  // Group findings by severity
  const severityOrder: ScanSeverity[] = ['critical', 'high', 'medium', 'low']
  const grouped = severityOrder
    .map(sev => ({ sev, items: findings.filter(f => f.severity === sev) }))
    .filter(g => g.items.length > 0)

  const uniqueSelectedFiles = new Set(
    findings.filter(f => selectedFindingIds.has(f.id)).map(f => f.file)
  )

  const canResume = scanStopped && scannedPaths.length > 0
  const remainingCount = scanTotal > 0 ? scanTotal - scanProgress : null

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-8 py-5 border-b border-slate-800">
        <h1 className="text-xl font-bold text-slate-100">AI Scan</h1>
        <p className="text-sm text-slate-400 mt-0.5">Let Claude scan your repository for sensitive data</p>
      </div>

      <div className="flex-1 overflow-y-auto px-8 py-6 space-y-5">

        {/* API Key */}
        <div className="p-5 bg-slate-800/50 border border-slate-700 rounded-xl space-y-4">
          <div className="flex items-center gap-2">
            <Key className="w-4 h-4 text-slate-400" />
            <h2 className="text-sm font-semibold text-slate-200">Anthropic API Key</h2>
            {keySaved && <CheckCircle2 className="w-4 h-4 text-green-400 ml-auto" />}
          </div>
          <p className="text-xs text-slate-400">
            Stored encrypted on this machine. Only used to call the Anthropic API.
          </p>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={e => { setApiKey(e.target.value); setKeySaved(false) }}
                placeholder="sk-ant-..."
                className="w-full px-3 py-2 pr-10 bg-slate-900 border border-slate-600 rounded-lg text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500 font-mono"
              />
              <button onClick={() => setShowKey(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300">
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <button onClick={handleSaveKey} disabled={!apiKey.trim() || keySaved}
              className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 disabled:cursor-not-allowed text-slate-200 rounded-lg text-sm transition-colors">
              <Save className="w-4 h-4" />
              {keySaved ? 'Saved' : 'Save'}
            </button>
          </div>
        </div>

        {/* Scan Options */}
        <div className="p-5 bg-slate-800/50 border border-slate-700 rounded-xl space-y-4">
          <h2 className="text-sm font-semibold text-slate-200">Scan Options</h2>

          {/* Model */}
          <div>
            <label className="text-xs text-slate-400 mb-2 block">Model</label>
            <div className="grid grid-cols-3 gap-2">
              {MODELS.map(m => (
                <button key={m.id} onClick={() => setModel(m.id)}
                  className={clsx('flex flex-col items-start p-3 rounded-lg border text-left transition-colors',
                    model === m.id
                      ? 'border-blue-500 bg-blue-900/20 text-blue-300'
                      : 'border-slate-700 bg-slate-800/50 text-slate-300 hover:border-slate-600')}>
                  <span className="text-xs font-medium">{m.label}</span>
                  <span className="text-xs text-slate-500 mt-0.5">{m.desc}</span>
                  {MODEL_PRICING[m.id] && (
                    <span className="text-xs text-slate-600 mt-1">
                      ${MODEL_PRICING[m.id].input}/M in
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Scope */}
          <div>
            <label className="text-xs text-slate-400 mb-2 block">Scan Scope</label>
            <div className="flex gap-2">
              {([
                { id: 'working-tree', label: 'Working Tree', desc: 'Current files only' },
                { id: 'history',      label: 'Git History',  desc: 'All past commits' },
                { id: 'both',         label: 'Both',         desc: 'Most thorough' }
              ] as const).map(s => (
                <button key={s.id} onClick={() => setScope(s.id)}
                  className={clsx('flex-1 flex flex-col items-start p-3 rounded-lg border text-left transition-colors',
                    scope === s.id
                      ? 'border-blue-500 bg-blue-900/20 text-blue-300'
                      : 'border-slate-700 bg-slate-800/50 text-slate-300 hover:border-slate-600')}>
                  <span className="text-xs font-medium">{s.label}</span>
                  <span className="text-xs text-slate-500 mt-0.5">{s.desc}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex gap-3">
          {!isScanning && !canResume && (
            <button onClick={handleStartScan} disabled={!apiKey.trim()}
              className="flex-1 flex items-center justify-center gap-3 py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-medium transition-colors">
              <ScanSearch className="w-5 h-5" />
              Scan Repository
            </button>
          )}

          {isScanning && (
            <>
              <div className="flex-1 flex items-center justify-center gap-3 py-3 bg-blue-900/40 border border-blue-700/50 text-blue-300 rounded-xl font-medium cursor-not-allowed">
                <RefreshCw className="w-5 h-5 animate-spin" />
                Scanning...
              </div>
              <button onClick={handleStopScan}
                className="flex items-center gap-2 px-5 py-3 bg-slate-700 hover:bg-red-900/50 hover:border-red-700 border border-slate-600 text-slate-200 hover:text-red-300 rounded-xl font-medium transition-colors">
                <Square className="w-4 h-4" />
                Stop
              </button>
            </>
          )}

          {canResume && !isScanning && (
            <>
              <button onClick={handleResumeScan} disabled={!apiKey.trim()}
                className="flex-1 flex items-center justify-center gap-3 py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl font-medium transition-colors">
                <Play className="w-5 h-5" />
                Resume Scan
                {remainingCount !== null && (
                  <span className="text-blue-200 font-normal text-sm">({remainingCount} files left)</span>
                )}
              </button>
              <button onClick={handleStartScan} disabled={!apiKey.trim()}
                className="flex items-center gap-2 px-5 py-3 bg-slate-700 hover:bg-slate-600 border border-slate-600 text-slate-200 rounded-xl font-medium transition-colors">
                <ScanSearch className="w-4 h-4" />
                Restart
              </button>
            </>
          )}
        </div>

        {/* Progress bar */}
        {(isScanning || canResume) && scanTotal > 0 && (
          <ProgressBar current={scanProgress} total={scanTotal} />
        )}

        {/* Status message */}
        {(isScanning || scanStatus) && !scanError && (
          <div className={clsx(
            'flex items-center gap-3 px-4 py-3 border rounded-lg',
            canResume
              ? 'bg-amber-900/20 border-amber-700/50'
              : 'bg-slate-800/50 border-slate-700'
          )}>
            {isScanning
              ? <RefreshCw className="w-4 h-4 text-blue-400 animate-spin flex-shrink-0" />
              : canResume
                ? <Square className="w-4 h-4 text-amber-400 flex-shrink-0" />
                : <CheckCircle2 className="w-4 h-4 text-green-400 flex-shrink-0" />
            }
            <p className="text-sm text-slate-300 truncate">{scanStatus}</p>
          </div>
        )}

        {/* Token usage display */}
        <UsageBar model={model} inputTokens={scanInputTokens} outputTokens={scanOutputTokens} />

        {/* Scan error */}
        {scanError && (
          <div className="flex items-start gap-3 p-4 bg-red-900/20 border border-red-800/50 rounded-lg">
            <XCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-red-300">{scanError}</p>
          </div>
        )}

        {/* Findings */}
        {findings.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-200">
                Findings ({findings.length})
              </h2>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => selectedFindingIds.size > 0 ? clearFindingSelection() : selectAllFindings()}
                  className="text-xs text-slate-400 hover:text-slate-200 transition-colors">
                  {selectedFindingIds.size > 0 ? 'Deselect all' : 'Select all'}
                </button>
                {selectedFindingIds.size > 0 && (
                  <button onClick={() => setShowRemoveConfirm(true)} disabled={isRemoving}
                    className="flex items-center gap-2 px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-medium transition-colors disabled:opacity-50">
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove {uniqueSelectedFiles.size} file{uniqueSelectedFiles.size !== 1 ? 's' : ''} from History
                  </button>
                )}
              </div>
            </div>

            {/* Summary badges */}
            <div className="flex gap-2 flex-wrap">
              {severityOrder.map(sev => {
                const count = findings.filter(f => f.severity === sev).length
                if (!count) return null
                const c = SEVERITY_CONFIG[sev]
                return (
                  <span key={sev} className={clsx('inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border', c.color, c.bg, c.border)}>
                    <span className={clsx('w-1.5 h-1.5 rounded-full', c.dot)} />
                    {count} {c.label}
                  </span>
                )
              })}
            </div>

            {/* Grouped findings */}
            {grouped.map(({ sev, items }) => {
              const c = SEVERITY_CONFIG[sev]
              return (
                <div key={sev}>
                  <h3 className={clsx('text-xs font-medium uppercase tracking-wider mb-2', c.color)}>
                    {c.label} ({items.length})
                  </h3>
                  <div className="space-y-2">
                    {items.map(f => (
                      <FindingRow key={f.id} finding={f}
                        selected={selectedFindingIds.has(f.id)}
                        onToggle={() => toggleFindingSelection(f.id)} />
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* All clear */}
        {!isScanning && !canResume && scanStatus && findings.length === 0 && !scanError && (
          <div className="flex items-center gap-3 p-5 bg-green-900/20 border border-green-800/50 rounded-xl">
            <CheckCircle2 className="w-6 h-6 text-green-400 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-green-300">No sensitive data found</p>
              <p className="text-xs text-slate-400 mt-0.5">{scanStatus}</p>
            </div>
          </div>
        )}
      </div>

      {/* Remove findings confirm modal */}
      {showRemoveConfirm && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-4">
              <div className="p-2 bg-red-900/40 rounded-lg flex-shrink-0">
                <AlertTriangle className="w-6 h-6 text-red-400" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-slate-100">Remove Files from History</h2>
                <p className="text-sm text-slate-400 mt-1">
                  This will permanently remove {uniqueSelectedFiles.size} file{uniqueSelectedFiles.size !== 1 ? 's' : ''} from all git commits.
                </p>
              </div>
            </div>
            <div className="bg-slate-950 rounded-lg p-3 max-h-32 overflow-y-auto space-y-1">
              {[...uniqueSelectedFiles].map(f => (
                <p key={f} className="text-xs font-mono text-slate-300 truncate">{f}</p>
              ))}
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button onClick={() => setShowRemoveConfirm(false)} className="text-sm text-slate-400 hover:text-white">
                Cancel
              </button>
              <button onClick={handleRemoveFindings} disabled={isRemoving}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white rounded-lg text-sm font-medium">
                {isRemoving ? 'Removing...' : 'Rewrite History'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
