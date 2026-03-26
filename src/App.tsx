import { Sidebar } from './components/Sidebar'
import { RepoConnect } from './components/RepoConnect'
import { ManualRemoval } from './components/ManualRemoval'
import { AiScan } from './components/AiScan'
import { useAppStore } from './store'

export default function App() {
  const { activeTab } = useAppStore()

  return (
    <div className="flex h-full w-full bg-slate-950 text-slate-100">
      <Sidebar />
      <main className="flex-1 flex overflow-hidden">
        {activeTab === 'connect' && <RepoConnect />}
        {activeTab === 'manual' && <ManualRemoval />}
        {activeTab === 'ai' && <AiScan />}
      </main>
    </div>
  )
}
