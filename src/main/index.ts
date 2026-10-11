import { electronApp, is, optimizer } from '@electron-toolkit/utils'
import { app, BrowserWindow, Menu, shell } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { initializeDatabase } from './db/database'
import { registerIpc } from './ipc'
import { BackupService } from './services/backup-service'
import { ExportService } from './services/export-service'
import { LicenseService } from './services/license-service'
import { NexusService } from './services/nexus-service'
import { PrintService } from './services/print-service'

let mainWindow: BrowserWindow | null = null
let backupService: BackupService | null = null
let quitAfterBackup = false
const appDisplayName = 'Stent'

app.setName(appDisplayName)

function appIconPath(): string | undefined {
  const candidates = [
    join(app.getAppPath(), 'src/images/logo.png'),
    join(process.resourcesPath, 'src/images/logo.png')
  ]
  return candidates.find((candidate) => existsSync(candidate))
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1100,
    minHeight: 720,
    title: appDisplayName,
    icon: appIconPath(),
    backgroundColor: '#f8faf9',
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  mainWindow.setMenuBarVisibility(false)
  mainWindow.removeMenu()
  mainWindow.setTitle(appDisplayName)

  mainWindow.on('page-title-updated', (event) => {
    event.preventDefault()
    mainWindow?.setTitle(appDisplayName)
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow?.setTitle(appDisplayName)
    mainWindow?.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.stent.desktop')
  app.setPath('userData', join(app.getPath('appData'), 'Stent'))
  Menu.setApplicationMenu(null)
  app.on('browser-window-created', (_, window) => optimizer.watchWindowShortcuts(window))

  const context = initializeDatabase()
  const nexus = new NexusService(context)
  backupService = new BackupService(context)
  const exports = new ExportService(context, nexus)
  const print = new PrintService(nexus)
  const license = new LicenseService()

  registerIpc({
    context,
    nexus,
    backup: backupService,
    exports,
    print,
    license,
    getMainWindow: () => mainWindow
  })

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', (event) => {
  if (quitAfterBackup || !backupService) return
  event.preventDefault()
  try {
    backupService.backupDatabase('auto-close')
  } finally {
    quitAfterBackup = true
    app.quit()
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
