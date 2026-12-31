import { mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { BrowserWindow, Menu, app, ipcMain, shell } from 'electron'
import type { SavedRange } from '../shared/api.ts'
import { RangeStore } from './rangeStore.ts'

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1400,
    height: 860,
    minWidth: 1120,
    minHeight: 700,
    show: false,
    backgroundColor: '#12151b',
    title: 'RangeDesk',
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  window.once('ready-to-show', () => window.show())

  // Приложение локальное: никаких новых окон и переходов на сайты.
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) void window.loadURL(devUrl)
  else void window.loadFile(join(import.meta.dirname, '../renderer/index.html'))
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const [window] = BrowserWindow.getAllWindows()
    if (window?.isMinimized()) window.restore()
    window?.focus()
  })

  void app.whenReady().then(() => {
    const folder = process.env['RANGEDESK_DATA'] ?? join(app.getPath('documents'), 'RangeDesk')
    const store = new RangeStore(join(folder, 'ranges.json'))

    ipcMain.handle('ranges:load', () => store.load())
    ipcMain.handle('ranges:save', (_event, ranges: SavedRange[]) => store.save(ranges))
    ipcMain.handle('ranges:open-folder', async () => {
      await mkdir(dirname(store.file), { recursive: true })
      const error = await shell.openPath(dirname(store.file))
      if (error) throw new Error(error)
    })

    if (app.isPackaged) Menu.setApplicationMenu(null)
    createWindow()
  })

  app.on('window-all-closed', () => app.quit())
}
