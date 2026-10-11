import { contextBridge, ipcRenderer } from 'electron'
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
  PaymentBalanceAdjustmentInput,
  PaymentInput,
  ProductReportRange,
  InvoiceSettings,
  LicenseActivationResult,
  LicenseStatus,
  PrintBatchInput,
  PrintBillInput,
  ReportExportInput,
  ReportPrintInput,
  StoreInput,
  StoreReportRange,
  InventoryItemInput
} from '../shared/types'

const api = {
  app: {
    info: (): Promise<AppInfo> => ipcRenderer.invoke('app:info')
  },
  license: {
    status: (): Promise<LicenseStatus> => ipcRenderer.invoke('license:status'),
    activate: (licenseKey: string): Promise<LicenseActivationResult> => ipcRenderer.invoke('license:activate', licenseKey),
    deactivate: (): Promise<LicenseStatus> => ipcRenderer.invoke('license:deactivate')
  },
  business: {
    get: () => ipcRenderer.invoke('business:get'),
    save: (input: BusinessInput) => ipcRenderer.invoke('business:save', input),
    chooseLogo: () => ipcRenderer.invoke('business:choose-logo')
  },
  areas: {
    list: () => ipcRenderer.invoke('areas:list'),
    create: (name: string) => ipcRenderer.invoke('areas:create', name),
    update: (id: number, name: string) => ipcRenderer.invoke('areas:update', id, name),
    delete: (id: number) => ipcRenderer.invoke('areas:delete', id),
    report: (id: number, range: AreaReportRange) => ipcRenderer.invoke('areas:report', id, range)
  },
  stores: {
    list: () => ipcRenderer.invoke('stores:list'),
    create: (input: StoreInput) => ipcRenderer.invoke('stores:create', input),
    update: (id: number, input: StoreInput) => ipcRenderer.invoke('stores:update', id, input),
    delete: (id: number) => ipcRenderer.invoke('stores:delete', id),
    report: (id: number, range: StoreReportRange) => ipcRenderer.invoke('stores:report', id, range)
  },
  inventory: {
    list: () => ipcRenderer.invoke('inventory:list'),
    create: (input: InventoryItemInput) => ipcRenderer.invoke('inventory:create', input),
    update: (id: number, input: Omit<InventoryItemInput, 'openingStock'>) =>
      ipcRenderer.invoke('inventory:update', id, input),
    delete: (id: number) => ipcRenderer.invoke('inventory:delete', id),
    moveType: (typeName: string, direction: 'up' | 'down') => ipcRenderer.invoke('inventory:move-type', typeName, direction),
    moveItem: (id: number, direction: 'up' | 'down') => ipcRenderer.invoke('inventory:move-item', id, direction),
    adjustStock: (itemId: number, quantity: number, reason: string) =>
      ipcRenderer.invoke('inventory:adjust-stock', itemId, quantity, reason),
    createPurchase: (input: CreatePurchaseInput) => ipcRenderer.invoke('inventory:create-purchase', input),
    purchases: (startDate?: string, endDate?: string) => ipcRenderer.invoke('inventory:purchases', startDate, endDate),
    purchase: (purchaseId: number) => ipcRenderer.invoke('inventory:purchase', purchaseId),
    deletePurchase: (purchaseId: number) => ipcRenderer.invoke('inventory:delete-purchase', purchaseId),
    report: (id: number, range: ProductReportRange) => ipcRenderer.invoke('inventory:report', id, range)
  },
  billing: {
    create: (input: CreateBillInput) => ipcRenderer.invoke('billing:create', input),
    list: () => ipcRenderer.invoke('billing:list'),
    get: (billId: number) => ipcRenderer.invoke('billing:get', billId),
    delete: (billId: number) => ipcRenderer.invoke('billing:delete', billId),
    deleteGroup: (batchId: number) => ipcRenderer.invoke('billing:delete-group', batchId),
    regenerate: (billId: number) => ipcRenderer.invoke('billing:regenerate', billId),
    regenerateGroup: (batchId: number) => ipcRenderer.invoke('billing:regenerate-group', batchId),
    drafts: () => ipcRenderer.invoke('billing:drafts'),
    saveDraft: (input: BillingDraftInput) => ipcRenderer.invoke('billing:save-draft', input),
    deleteDraft: (id: number) => ipcRenderer.invoke('billing:delete-draft', id),
    sales: (startDate?: string, endDate?: string) => ipcRenderer.invoke('billing:sales', startDate, endDate),
    salesGroups: (startDate?: string, endDate?: string) => ipcRenderer.invoke('billing:sales-groups', startDate, endDate),
    salesGroup: (batchId: number, options?: { logRead?: boolean }) => ipcRenderer.invoke('billing:sales-group', batchId, options)
  },
  payments: {
    record: (input: PaymentInput) => ipcRenderer.invoke('payments:record', input),
    adjustBalance: (input: PaymentBalanceAdjustmentInput) => ipcRenderer.invoke('payments:adjust-balance', input)
  },
  dashboard: {
    get: () => ipcRenderer.invoke('dashboard:get'),
    storesAnalysis: (range: DashboardAnalysisRange) => ipcRenderer.invoke('dashboard:stores-analysis', range),
    productsAnalysis: (range: DashboardAnalysisRange) => ipcRenderer.invoke('dashboard:products-analysis', range)
  },
  history: {
    list: (filter?: ActivityLogFilter) => ipcRenderer.invoke('history:list', filter)
  },
  updates: {
    check: (): Promise<AppUpdateStatus> => ipcRenderer.invoke('updates:check'),
    openLatest: (releaseUrl?: string | null): Promise<void> => ipcRenderer.invoke('updates:open-latest', releaseUrl)
  },
  reports: {
    export: (input: ReportExportInput) => ipcRenderer.invoke('reports:export', input),
    chooseFolder: () => ipcRenderer.invoke('reports:choose-folder'),
    print: (input: ReportPrintInput) => ipcRenderer.invoke('reports:print', input)
  },
  print: {
    bill: (input: PrintBillInput) => ipcRenderer.invoke('print:bill', input),
    batch: (input: PrintBatchInput) => ipcRenderer.invoke('print:batch', input),
    printers: () => ipcRenderer.invoke('print:printers')
  },
  settings: {
    paths: () => ipcRenderer.invoke('settings:paths'),
    setDatabaseFolder: () => ipcRenderer.invoke('settings:set-database-folder'),
    setBackupFolder: () => ipcRenderer.invoke('settings:set-backup-folder'),
    setExportFolder: () => ipcRenderer.invoke('settings:set-export-folder'),
    backupNow: () => ipcRenderer.invoke('settings:backup-now'),
    units: () => ipcRenderer.invoke('settings:units'),
    createUnit: (name: string) => ipcRenderer.invoke('settings:create-unit', name),
    invoice: () => ipcRenderer.invoke('settings:invoice'),
    saveInvoice: (input: InvoiceSettings) => ipcRenderer.invoke('settings:save-invoice', input),
    preferences: (): Promise<AppPreferences> => ipcRenderer.invoke('settings:preferences'),
    savePreferences: (input: AppPreferences): Promise<AppPreferences> => ipcRenderer.invoke('settings:save-preferences', input),
    chooseQr: () => ipcRenderer.invoke('settings:choose-qr')
  }
}

contextBridge.exposeInMainWorld('nexus', api)

export type NexusApi = typeof api
