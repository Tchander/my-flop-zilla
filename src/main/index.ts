import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { BrowserWindow, Menu, app, ipcMain, screen, shell } from 'electron'
import { readChart } from '../core/chart.ts'
import { readCategory } from '../core/custom.ts'
import { readRecord } from '../core/trainer.ts'
import { readSavedRange } from '../shared/api.ts'
import { ListStore } from './listStore.ts'

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1400,
    height: Math.min(970, screen.getPrimaryDisplay().workAreaSize.height),
    minWidth: 1120,
    minHeight: 700,
    show: false,
    backgroundColor: '#12151b',
    title: 'RangeDesk',
    // Вместо заголовка окна — своя полоса с разделами; кнопки окна рисует Windows.
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#12151b', symbolColor: '#98a3b5', height: 36 },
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
    const stores = {
      ranges: new ListStore(join(folder, 'ranges.json'), readSavedRange),
      categories: new ListStore(join(folder, 'categories.json'), readCategory),
      charts: new ListStore(join(folder, 'charts.json'), readChart),
      training: new ListStore(join(folder, 'training.json'), readRecord)
    }
    for (const [name, store] of Object.entries(stores)) {
      ipcMain.handle(`${name}:load`, () => store.load())
      ipcMain.handle(`${name}:save`, (_event, items: unknown) => store.save(items))
    }
    ipcMain.handle('data:open-folder', async () => {
      await mkdir(folder, { recursive: true })
      const error = await shell.openPath(folder)
      if (error) throw new Error(error)
    })

    if (app.isPackaged) Menu.setApplicationMenu(null)
    createWindow()
  })

  app.on('window-all-closed', () => app.quit())
}
