import { contextBridge, ipcRenderer } from 'electron'
import type { DesktopApi } from '../shared/api.ts'

const api: DesktopApi = {
  loadRanges: () => ipcRenderer.invoke('ranges:load'),
  saveRanges: (ranges) => ipcRenderer.invoke('ranges:save', ranges),
  loadCategories: () => ipcRenderer.invoke('categories:load'),
  saveCategories: (categories) => ipcRenderer.invoke('categories:save', categories),
  openDataFolder: () => ipcRenderer.invoke('data:open-folder')
}

contextBridge.exposeInMainWorld('desktop', api)
