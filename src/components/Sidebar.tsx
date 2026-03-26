import { FolderGit2, Trash2, ScanSearch, Shield } from 'lucide-react'
import { useAppStore } from '../store'
import { clsx } from 'clsx'

type Tab = 'connect' | 'manual' | 'ai'

const TABS: { id: Tab; label: string; icon: React.ElementType; requiresRepo: boolean }[] = [
  { id: 'connect', label: 'Connect Repo', icon: FolderGit2, requiresRepo: false },
  { id: 'manual', label: 'Manual Removal', icon: Trash2, requiresRepo: true },
  { id: 'ai', label: 'AI Scan', icon: ScanSearch, requiresRepo: true }
]

export function Sidebar() {
  const { activeTab, setActiveTab, repoInfo } = useAppStore()

  return (
    <aside className="w-56 flex-shrink-0 bg-slate-900 border-r border-slate-800 flex flex-col">
      {/* Logo */}
      <div className="px-4 py-5 border-b border-slate-800">
        <div className="flex items-center gap-2.5">
          <Shield className="text-red-400 w-5 h-5 flex-shrink-0" />
          <span className="text-sm font-semibold text-slate-100 leading-tight">
            Git Safely<br />Remover
          </span>
        </div>
      </div>

      {/* Repo indicator */}
      {repoInfo && (
        <div className="px-4 py-3 border-b border-slate-800">
          <p className="text-xs text-slate-400 mb-1">Connected repo</p>
          <p className="text-xs text-slate-200 font-medium truncate">{repoInfo.name}</p>
          <div className="flex items-center gap-1.5 mt-1">
            <span className="w-1.5 h-1.5 rounded-full bg-green-400 flex-shrink-0" />
            <span className="text-xs text-slate-400 truncate">{repoInfo.currentBranch}</span>
          </div>
        </div>
      )}

      {/* Nav */}
      <nav className="flex-1 p-2 space-y-0.5">
        {TABS.map(({ id, label, icon: Icon, requiresRepo }) => {
          const disabled = requiresRepo && !repoInfo
          const active = activeTab === id
          return (
            <button
              key={id}
              onClick={() => !disabled && setActiveTab(id)}
              disabled={disabled}
              className={clsx(
                'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors text-left',
                active
                  ? 'bg-blue-600 text-white'
                  : disabled
                    ? 'text-slate-600 cursor-not-allowed'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              )}
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              <span>{label}</span>
              {requiresRepo && repoInfo && !active && (
                <span className="ml-auto w-1.5 h-1.5 rounded-full bg-green-400" />
              )}
            </button>
          )
        })}
      </nav>

      {/* Footer */}
      <div className="p-4 border-t border-slate-800">
        <p className="text-xs text-slate-600 leading-relaxed">
          All operations are local. Nothing is pushed automatically.
        </p>
      </div>
    </aside>
  )
}
