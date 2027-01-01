import { contextBridge, ipcRenderer } from 'electron'
import type { DesktopApi } from '../shared/api.ts'

const api: DesktopApi = {
  loadRanges: () => ipcRenderer.invoke('ranges:load'),
  saveRanges: (ranges) => ipcRenderer.invoke('ranges:save', ranges),
  loadCategories: () => ipcRenderer.invoke('categories:load'),
  saveCategories: (categories) => ipcRenderer.invoke('categories:save', categories),
  loadCharts: () => ipcRenderer.invoke('charts:load'),
  saveCharts: (charts) => ipcRenderer.invoke('charts:save', charts),
  loadRecords: () => ipcRenderer.invoke('training:load'),
  saveRecords: (records) => ipcRenderer.invoke('training:save', records),
  openDataFolder: () => ipcRenderer.invoke('data:open-folder')
}

contextBridge.exposeInMainWorld('desktop', api)
