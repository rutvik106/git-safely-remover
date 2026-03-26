import { useState } from 'react'
import { FolderOpen, GitBranch, Link, GitCommit, ChevronRight, AlertCircle } from 'lucide-react'
import { useAppStore } from '../store'

export function RepoConnect() {
  const { setRepo, repoInfo, setActiveTab } = useAppStore()
  const [isConnecting, setIsConnecting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSelectRepo() {
    setError(null)
    setIsConnecting(true)
    try {
      const selectedPath = await window.api.openFolderPicker()
      if (!selectedPath) {
        setIsConnecting(false)
        return
      }

      const info = await window.api.connectRepo({ repoPath: selectedPath })
      setRepo(selectedPath, info)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect to repository.')
    } finally {
      setIsConnecting(false)
    }
  }

  return (
    <div className="flex-1 p-8 overflow-auto">
      <div className="max-w-xl">
        <h1 className="text-2xl font-bold text-slate-100 mb-2">Connect Repository</h1>
        <p className="text-slate-400 mb-8">
          Select a local git repository to scan and clean sensitive information from its history.
        </p>

        {/* Select button */}
        <button
          onClick={handleSelectRepo}
          disabled={isConnecting}
          className="flex items-center gap-3 px-5 py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-wait text-white rounded-lg font-medium transition-colors"
        >
          <FolderOpen className="w-5 h-5" />
          {isConnecting ? 'Connecting...' : 'Select Repository'}
        </button>

        {/* Error */}
        {error && (
          <div className="mt-4 flex items-start gap-3 p-4 bg-red-900/30 border border-red-800 rounded-lg">
            <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-red-300">{error}</p>
          </div>
        )}

        {/* Repo info card */}
        {repoInfo && (
          <div className="mt-8 p-5 bg-slate-800/50 border border-slate-700 rounded-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-100">{repoInfo.name}</h2>
              <span className="text-xs px-2 py-1 bg-green-900/50 text-green-400 border border-green-800 rounded-full">
                Connected
              </span>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center gap-3 text-sm">
                <GitBranch className="w-4 h-4 text-slate-400 flex-shrink-0" />
                <span className="text-slate-400">Branch</span>
                <span className="ml-auto font-mono text-slate-200 bg-slate-900 px-2 py-0.5 rounded text-xs">
                  {repoInfo.currentBranch}
                </span>
              </div>

              <div className="flex items-center gap-3 text-sm">
                <GitCommit className="w-4 h-4 text-slate-400 flex-shrink-0" />
                <span className="text-slate-400">Commits</span>
                <span className="ml-auto font-mono text-slate-200">
                  {repoInfo.totalCommits.toLocaleString()}
                </span>
              </div>

              {repoInfo.remoteUrl && (
                <div className="flex items-start gap-3 text-sm">
                  <Link className="w-4 h-4 text-slate-400 flex-shrink-0 mt-0.5" />
                  <span className="text-slate-400 flex-shrink-0">Remote</span>
                  <span className="ml-auto font-mono text-slate-300 text-xs break-all text-right">
                    {repoInfo.remoteUrl}
                  </span>
                </div>
              )}

              <div className="flex items-start gap-3 text-sm">
                <FolderOpen className="w-4 h-4 text-slate-400 flex-shrink-0 mt-0.5" />
                <span className="text-slate-400 flex-shrink-0">Path</span>
                <span className="ml-auto font-mono text-slate-300 text-xs break-all text-right">
                  {repoInfo.repoPath}
                </span>
              </div>
            </div>

            {/* Next step CTAs */}
            <div className="pt-2 space-y-2">
              <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">
                What would you like to do?
              </p>
              <button
                onClick={() => setActiveTab('manual')}
                className="w-full flex items-center gap-3 p-3 bg-slate-700/50 hover:bg-slate-700 border border-slate-600 rounded-lg text-sm text-slate-200 transition-colors text-left"
              >
                <span className="flex-1">
                  <span className="font-medium block">Manual Removal</span>
                  <span className="text-slate-400 text-xs">
                    I know which files to remove from history
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>
              <button
                onClick={() => setActiveTab('ai')}
                className="w-full flex items-center gap-3 p-3 bg-slate-700/50 hover:bg-slate-700 border border-slate-600 rounded-lg text-sm text-slate-200 transition-colors text-left"
              >
                <span className="flex-1">
                  <span className="font-medium block">AI Scan</span>
                  <span className="text-slate-400 text-xs">
                    Let Claude scan for sensitive data automatically
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
