import { contextBridge, ipcRenderer } from 'electron'
import type {
  ConnectRepoPayload,
  ListHistoryFilesPayload,
  RemoveFromHistoryPayload,
  VerifyRemovalPayload,
  SaveApiKeyPayload,
  StartScanPayload,
  ScanProgressEvent,
  ElectronAPI
} from '../../src/types/ipc'

const api: ElectronAPI = {
  // Repo connect
  openFolderPicker: () => ipcRenderer.invoke('git:open-folder-picker'),
  connectRepo: (payload: ConnectRepoPayload) => ipcRenderer.invoke('git:connect-repo', payload),

  // Manual removal
  listHistoryFiles: (payload: ListHistoryFilesPayload) =>
    ipcRenderer.invoke('git:list-history-files', payload),
  removeFromHistory: (payload: RemoveFromHistoryPayload) =>
    ipcRenderer.invoke('git:remove-from-history', payload),
  verifyRemoval: (payload: VerifyRemovalPayload) =>
    ipcRenderer.invoke('git:verify-removal', payload),

  // AI scan
  saveApiKey: (payload: SaveApiKeyPayload) => ipcRenderer.invoke('ai:save-api-key', payload),
  loadApiKey: () => ipcRenderer.invoke('ai:load-api-key'),
  startScan: (payload: StartScanPayload) => ipcRenderer.invoke('ai:start-scan', payload),
  stopScan: () => ipcRenderer.invoke('ai:stop-scan'),
  onScanProgress: (callback: (event: ScanProgressEvent) => void) => {
    ipcRenderer.on('ai:scan-progress', (_, data: ScanProgressEvent) => callback(data))
  },
  offScanProgress: () => {
    ipcRenderer.removeAllListeners('ai:scan-progress')
  }
}

contextBridge.exposeInMainWorld('api', api)
