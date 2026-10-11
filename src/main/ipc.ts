import { BrowserWindow, app, dialog, ipcMain, shell } from 'electron'
import type { OpenDialogOptions, OpenDialogReturnValue } from 'electron'
import { copyFileSync, mkdirSync } from 'node:fs'
import { extname, join } from 'node:path'
import type {
  ActivityLogFilter,
  AppInfo,
  AppUpdateStatus,
  AreaReportRange,
  AppPreferences,
  BillingDraftInput,
  BusinessInput,
  CreateBillInput,
  CreatePurchaseInput,
  DashboardAnalysisRange,
  InvoiceSettings,
  InventoryItemInput,
  PaymentBalanceAdjustmentInput,
  PaymentInput,
  PrintBatchInput,
  PrintBillInput,
  ProductReportRange,
  ReportExportInput,
  ReportPrintInput,
  StoreInput,
  StoreReportRange
} from '../shared/types'
import type { DatabaseContext } from './db/database'
import { setConfiguredDatabasePath } from './db/database'
import type { BackupService } from './services/backup-service'
import type { ExportService } from './services/export-service'
import type { LicenseService } from './services/license-service'
import type { NexusService } from './services/nexus-service'
import type { PrintService } from './services/print-service'

interface IpcServices {
  context: DatabaseContext
  nexus: NexusService
  backup: BackupService
  exports: ExportService
  print: PrintService
  license: LicenseService
  getMainWindow: () => BrowserWindow | null
}

const updatesRepo = 'vishal-singh-web/stent-billing-for-distributors'
const updatesReleasePage = `https://github.com/${updatesRepo}/releases/latest`

function normalizeVersion(value: string | null | undefined): string {
  return String(value ?? '').trim().replace(/^v/i, '')
}

function compareVersions(a: string, b: string): number {
  const left = normalizeVersion(a).split(/[.-]/).map((part) => Number.parseInt(part, 10) || 0)
  const right = normalizeVersion(b).split(/[.-]/).map((part) => Number.parseInt(part, 10) || 0)
  const length = Math.max(left.length, right.length)
  for (let index = 0; index < length; index += 1) {
    const diff = (left[index] ?? 0) - (right[index] ?? 0)
    if (diff !== 0) return diff > 0 ? 1 : -1
  }
  return 0
}

async function checkForUpdates(): Promise<AppUpdateStatus> {
  const currentVersion = app.getVersion()
  const checkedAt = new Date().toISOString()
  try {
    const response = await fetch(`https://api.github.com/repos/${updatesRepo}/releases/latest`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `Stent/${currentVersion}`
      }
    })
    if (!response.ok) throw new Error(`GitHub returned ${response.status}`)
    const release = await response.json() as {
      tag_name?: string
      name?: string
      html_url?: string
      published_at?: string
      draft?: boolean
      prerelease?: boolean
    }
    const latestVersion = normalizeVersion(release.tag_name)
    return {
      currentVersion,
      latestVersion: latestVersion || null,
      hasUpdate: Boolean(latestVersion) && compareVersions(latestVersion, currentVersion) > 0,
      releaseName: release.name || release.tag_name || null,
      releaseUrl: release.html_url || updatesReleasePage,
      publishedAt: release.published_at || null,
      checkedAt
    }
  } catch (error) {
    return {
      currentVersion,
      latestVersion: null,
      hasUpdate: false,
      releaseName: null,
      releaseUrl: updatesReleasePage,
      publishedAt: null,
      checkedAt,
      error: error instanceof Error ? error.message : String(error)
    }
  }
}

export function registerIpc({ context, nexus, backup, exports, print, license, getMainWindow }: IpcServices): void {
  const openDialog = (options: OpenDialogOptions): Promise<OpenDialogReturnValue> => {
    const owner = getMainWindow()
    return owner ? dialog.showOpenDialog(owner, options) : dialog.showOpenDialog(options)
  }

  ipcMain.handle('license:status', () => license.getStatus())
  ipcMain.handle('license:activate', (_event, licenseKey: string) => license.activate(licenseKey))
  ipcMain.handle('license:deactivate', () => license.deactivate())
  ipcMain.handle('app:info', (): AppInfo => ({ name: app.getName(), version: app.getVersion() }))

  const handleProtected = (channel: string, listener: Parameters<typeof ipcMain.handle>[1]): void => {
    ipcMain.handle(channel, async (event, ...args) => {
      await license.requireActivated()
      return listener(event, ...args)
    })
  }

  handleProtected('updates:check', () => checkForUpdates())
  handleProtected('updates:open-latest', async (_event, releaseUrl?: string | null) => {
    await shell.openExternal(releaseUrl || updatesReleasePage)
  })

  handleProtected('business:get', () => nexus.getBusiness())
  handleProtected('business:save', (_event, input: BusinessInput) => nexus.saveBusiness(input))
  handleProtected('business:choose-logo', async () => {
    const result = await openDialog({
      title: 'Choose business logo',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]
    })
    if (result.canceled || !result.filePaths[0]) return null
    const logoFolder = join(app.getPath('userData'), 'logos')
    mkdirSync(logoFolder, { recursive: true })
    const source = result.filePaths[0]
    const destination = join(logoFolder, `logo-${Date.now()}${extname(source)}`)
    copyFileSync(source, destination)
    return destination
  })

  handleProtected('areas:list', () => nexus.listAreas())
  handleProtected('areas:create', (_event, name: string) => nexus.createArea(name))
  handleProtected('areas:update', (_event, id: number, name: string) => nexus.updateArea(id, name))
  handleProtected('areas:delete', (_event, id: number) => nexus.deleteArea(id))
  handleProtected('areas:report', (_event, id: number, range: AreaReportRange) => {
    const report = nexus.getAreaReport(id, range)
    nexus.logActivity({ action: 'read', entityType: 'Area Report', entityId: id, entityLabel: report.area.name, details: `Range ${range}` })
    return report
  })

  handleProtected('stores:list', () => nexus.listStores())
  handleProtected('stores:create', (_event, input: StoreInput) => nexus.createStore(input))
  handleProtected('stores:update', (_event, id: number, input: StoreInput) => nexus.updateStore(id, input))
  handleProtected('stores:delete', (_event, id: number) => nexus.deleteStore(id))
  handleProtected('stores:report', (_event, id: number, range: StoreReportRange) => {
    const report = nexus.getStoreReport(id, range)
    nexus.logActivity({ action: 'read', entityType: 'Store Report', entityId: id, entityLabel: report.store.name, details: `Range ${range}` })
    return report
  })

  handleProtected('inventory:list', () => nexus.listInventory())
  handleProtected('inventory:create', (_event, input: InventoryItemInput) => nexus.createInventoryItem(input))
  handleProtected('inventory:update', (_event, id: number, input: Omit<InventoryItemInput, 'openingStock'>) =>
    nexus.updateInventoryItem(id, input)
  )
  handleProtected('inventory:delete', (_event, id: number) => nexus.deleteInventoryItem(id))
  handleProtected('inventory:move-type', (_event, typeName: string, direction: 'up' | 'down') =>
    nexus.moveProductType(typeName, direction)
  )
  handleProtected('inventory:move-item', (_event, id: number, direction: 'up' | 'down') =>
    nexus.moveInventoryItem(id, direction)
  )
  handleProtected('inventory:adjust-stock', (_event, itemId: number, quantity: number, reason: string) =>
    nexus.adjustStock(itemId, quantity, reason)
  )
  handleProtected('inventory:create-purchase', (_event, input: CreatePurchaseInput) => nexus.createPurchase(input))
  handleProtected('inventory:purchases', (_event, startDate?: string, endDate?: string) => nexus.listPurchases(startDate, endDate))
  handleProtected('inventory:purchase', (_event, purchaseId: number) => {
    const purchase = nexus.getPurchaseDetails(purchaseId)
    nexus.logActivity({ action: 'read', entityType: 'Purchase', entityId: purchaseId, entityLabel: purchase.invoiceNumber || `Purchase #${purchaseId}`, details: `${purchase.items.length} item(s), total ${purchase.totalAmount}` })
    return purchase
  })
  handleProtected('inventory:delete-purchase', (_event, purchaseId: number) => nexus.deletePurchase(purchaseId))
  handleProtected('inventory:report', (_event, id: number, range: ProductReportRange) => {
    const report = nexus.getProductReport(id, range)
    nexus.logActivity({ action: 'read', entityType: 'Product Report', entityId: id, entityLabel: `${report.item.sku} - ${report.item.name}`, details: `Range ${range}` })
    return report
  })

  handleProtected('billing:create', (_event, input: CreateBillInput) => nexus.createBill(input))
  handleProtected('billing:list', () => nexus.listBills())
  handleProtected('billing:get', (_event, billId: number) => {
    const bill = nexus.getBillDetails(billId)
    nexus.logActivity({ action: 'read', entityType: 'Bill', entityId: billId, entityLabel: bill.billNumber, details: `${bill.storeName}, total ${bill.totalAmount}` })
    return bill
  })
  handleProtected('billing:delete', (_event, billId: number) => nexus.deleteBill(billId))
  handleProtected('billing:delete-group', (_event, batchId: number) => nexus.deleteSalesGroup(batchId))
  handleProtected('billing:regenerate', (_event, billId: number) => nexus.regenerateBillPricing(billId))
  handleProtected('billing:regenerate-group', (_event, batchId: number) => nexus.regenerateSalesGroupPricing(batchId))
  handleProtected('billing:drafts', () => nexus.listBillingDrafts())
  handleProtected('billing:save-draft', (_event, input: BillingDraftInput) => nexus.saveBillingDraft(input))
  handleProtected('billing:delete-draft', (_event, id: number) => nexus.deleteBillingDraft(id))
  handleProtected('billing:sales', (_event, startDate?: string, endDate?: string) =>
    nexus.getSalesSummary(startDate, endDate)
  )
  handleProtected('billing:sales-groups', (_event, startDate?: string, endDate?: string) =>
    nexus.getSalesGroupSummary(startDate, endDate)
  )
  handleProtected('billing:sales-group', (_event, batchId: number, options?: { logRead?: boolean }) => {
    const group = nexus.getSalesGroupDetails(batchId)
    if (options?.logRead !== false) {
      nexus.logActivity({ action: 'read', entityType: 'Sales Group', entityId: batchId, entityLabel: `${group.type} #${batchId}`, details: `${group.areaName || 'Single'} - ${group.bills.length} bill(s)` })
    }
    return group
  })

  handleProtected('payments:record', (_event, input: PaymentInput) => nexus.recordPayment(input))
  handleProtected('payments:adjust-balance', (_event, input: PaymentBalanceAdjustmentInput) =>
    nexus.adjustPaymentBalance(input)
  )
  handleProtected('dashboard:get', () => nexus.getDashboardData())
  handleProtected('dashboard:stores-analysis', (_event, range: DashboardAnalysisRange) => {
    const analysis = nexus.getDashboardStoresAnalysis(range)
    nexus.logActivity({ action: 'read', entityType: 'Stores Analysis', entityId: null, entityLabel: 'Stores analysis', details: `Range ${range}` })
    return analysis
  })
  handleProtected('dashboard:products-analysis', (_event, range: DashboardAnalysisRange) => {
    const analysis = nexus.getDashboardProductsAnalysis(range)
    nexus.logActivity({ action: 'read', entityType: 'Product Analysis', entityId: null, entityLabel: 'Product analysis', details: `Range ${range}` })
    return analysis
  })

  handleProtected('history:list', (_event, filter?: ActivityLogFilter) => nexus.listActivityLogs(filter))

  handleProtected('reports:choose-folder', async () => {
    const result = await openDialog({
      title: 'Choose export folder',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || !result.filePaths[0]) return null
    return result.filePaths[0]
  })
  handleProtected('reports:export', async (_event, input: ReportExportInput) => {
    const result = await exports.exportReport(input)
    nexus.logActivity({ action: 'export', entityType: 'Report', entityId: null, entityLabel: 'Report export', details: `${input.kind} ${input.format}` })
    return result
  })
  handleProtected('reports:print', async (_event, input: ReportPrintInput) => {
    const result = await print.printReport(input)
    nexus.logActivity({ action: 'print', entityType: 'Report', entityId: null, entityLabel: input.title || 'Report print', details: 'A4 report preview/print' })
    return result
  })

  handleProtected('print:bill', async (_event, input: PrintBillInput) => {
    const result = await print.printBill(input)
    nexus.logActivity({ action: 'print', entityType: 'Bill', entityId: input.billId, entityLabel: `Bill #${input.billId}`, details: input.template })
    return result
  })
  handleProtected('print:batch', async (_event, input: PrintBatchInput) => {
    const result = await print.printBatch(input)
    nexus.logActivity({ action: 'print', entityType: 'Batch', entityId: input.batchId, entityLabel: `Batch #${input.batchId}`, details: input.template })
    return result
  })
  handleProtected('print:printers', async () => {
    const window = getMainWindow()
    if (!window) return []
    return window.webContents.getPrintersAsync()
  })

  handleProtected('settings:paths', () => context.paths)
  handleProtected('settings:set-backup-folder', async () => {
    const result = await openDialog({
      title: 'Choose backup folder',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || !result.filePaths[0]) return context.paths.backupFolder
    context.paths.backupFolder = result.filePaths[0]
    nexus.setSetting('backup_folder', context.paths.backupFolder)
    nexus.logActivity({ action: 'settings', entityType: 'Backup Folder', entityId: null, entityLabel: 'Backup folder', details: context.paths.backupFolder })
    return context.paths.backupFolder
  })
  handleProtected('settings:set-export-folder', async () => {
    const result = await openDialog({
      title: 'Choose export folder',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || !result.filePaths[0]) return context.paths.exportFolder
    context.paths.exportFolder = result.filePaths[0]
    mkdirSync(context.paths.exportFolder, { recursive: true })
    nexus.setSetting('export_folder', context.paths.exportFolder)
    nexus.logActivity({ action: 'settings', entityType: 'Export Folder', entityId: null, entityLabel: 'Export folder', details: context.paths.exportFolder })
    return context.paths.exportFolder
  })
  handleProtected('settings:set-database-folder', async () => {
    const result = await openDialog({
      title: 'Choose database folder',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || !result.filePaths[0]) return context.paths.databasePath
    const nextPath = join(result.filePaths[0], 'stent.db')
    mkdirSync(result.filePaths[0], { recursive: true })
    context.db.pragma('wal_checkpoint(TRUNCATE)')
    copyFileSync(context.paths.databasePath, nextPath)
    setConfiguredDatabasePath(nextPath)
    context.paths.databasePath = nextPath
    nexus.logActivity({ action: 'settings', entityType: 'Database Folder', entityId: null, entityLabel: 'Database folder', details: nextPath })
    return nextPath
  })
  handleProtected('settings:backup-now', () => {
    const path = backup.backupDatabase('manual')
    nexus.logActivity({ action: 'backup', entityType: 'Database', entityId: null, entityLabel: 'Manual backup', details: path })
    return path
  })
  handleProtected('settings:units', () => nexus.listUnits())
  handleProtected('settings:create-unit', (_event, name: string) => nexus.createUnit(name))
  handleProtected('settings:invoice', () => nexus.getInvoiceSettings())
  handleProtected('settings:save-invoice', (_event, input: InvoiceSettings) => nexus.saveInvoiceSettings(input))
  handleProtected('settings:preferences', () => nexus.getPreferences())
  handleProtected('settings:save-preferences', (_event, input: AppPreferences) => nexus.savePreferences(input))
  handleProtected('settings:choose-qr', async () => {
    const result = await openDialog({
      title: 'Choose payment QR code',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]
    })
    if (result.canceled || !result.filePaths[0]) return null
    const qrFolder = join(app.getPath('userData'), 'qr')
    mkdirSync(qrFolder, { recursive: true })
    const source = result.filePaths[0]
    const destination = join(qrFolder, `qr-${Date.now()}${extname(source)}`)
    copyFileSync(source, destination)
    return destination
  })
}
