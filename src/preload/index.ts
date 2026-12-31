import { contextBridge, ipcRenderer } from 'electron'
import type { DesktopApi } from '../shared/api.ts'

const api: DesktopApi = {
  loadRanges: () => ipcRenderer.invoke('ranges:load'),
  saveRanges: (ranges) => ipcRenderer.invoke('ranges:save', ranges),
  openRangesFolder: () => ipcRenderer.invoke('ranges:open-folder')
}

contextBridge.exposeInMainWorld('desktop', api)
