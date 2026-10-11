export type StoreType = 'Wholesale' | 'Retail'
export type BillMode = 'Single' | 'Legion'
export type BillStatus = 'Paid' | 'Pending' | 'Partial'
export type StockMovementType = 'IN' | 'OUT' | 'ADJUSTMENT'
export type PrintTemplate = 'a4' | 'a4-concise'
export type AppThemeMode = 'light' | 'dark' | 'warm-light' | 'warm-dark'
export type ActivityAction = 'create' | 'update' | 'delete' | 'read' | 'print' | 'export' | 'backup' | 'settings'

export interface ActivityLog {
  id: number
  action: ActivityAction
  entityType: string
  entityId: number | null
  entityLabel: string
  details: string | null
  createdAt: string
}

export interface ActivityLogFilter {
  action?: ActivityAction | 'all'
  entityType?: string
  search?: string
  startDate?: string
  endDate?: string
  limit?: number
}

export interface AppUpdateStatus {
  currentVersion: string
  latestVersion: string | null
  hasUpdate: boolean
  releaseName: string | null
  releaseUrl: string | null
  publishedAt: string | null
  checkedAt: string
  error?: string
}

export interface AppInfo {
  name: string
  version: string
}

export interface Business {
  id: number
  name: string
  gstNumber: string | null
  taxId: string | null
  address: string | null
  phone: string | null
  logoPath: string | null
  createdAt: string
}

export interface BusinessInput {
  name: string
  gstNumber?: string
  taxId?: string
  address?: string
  phone?: string
  logoPath?: string
}

export interface LicenseStatus {
  activated: boolean
  configured: boolean
  hardwareId: string
  licenseId?: string
  machineId?: string
  expiresAt?: string
  licenseExpiresAt?: string
  issuedAt?: string
  reason?: string
}

export interface LicenseActivationResult {
  status: LicenseStatus
  message: string
}

export interface AppPreferences {
  theme: AppThemeMode
  showPendingPrintList: boolean
  printTemplate: PrintTemplate
  skipStartupIntro: boolean
}

export interface Area {
  id: number
  name: string
  createdAt: string
}

export interface Unit {
  id: number
  name: string
  createdAt: string
}

export interface Store {
  id: number
  areaId: number
  areaName: string
  name: string
  type: StoreType
  phone: string | null
  address: string | null
  createdAt: string
}

export interface StoreInput {
  areaId: number
  name: string
  type: StoreType
  phone?: string
  address?: string
}

export interface InventoryItem {
  id: number
  sku: string
  name: string
  itemCode: string | null
  productType: string | null
  unit: string
  secondaryUnit: string | null
  conversionQuantity: number
  hsnSac: string | null
  salePrice: number
  purchasePrice: number
  secondarySalePrice: number
  quantity: number
  sortOrder: number
  createdAt: string
}

export interface InventoryItemInput {
  sku: string
  name: string
  itemCode?: string
  productType?: string
  unit: string
  secondaryUnit?: string
  conversionQuantity?: number
  hsnSac?: string
  salePrice: number
  purchasePrice: number
  secondarySalePrice?: number
  openingStock: number
}

export interface PurchaseLineInput {
  itemId: number
  quantity: number
  unitPrice: number
}

export interface CreatePurchaseInput {
  supplierName?: string
  supplierPhone?: string
  supplierGst?: string
  supplierAddress?: string
  invoiceNumber?: string
  purchaseDate: string
  notes?: string
  items: PurchaseLineInput[]
}

export interface Purchase {
  id: number
  supplierName: string | null
  supplierPhone: string | null
  supplierGst: string | null
  supplierAddress: string | null
  invoiceNumber: string | null
  purchaseDate: string
  subtotal: number
  totalAmount: number
  notes: string | null
  createdAt: string
}

export interface PurchaseItem {
  id: number
  purchaseId: number
  itemId: number
  sku: string
  name: string
  itemCode: string | null
  productType: string | null
  unit: string
  quantity: number
  unitPrice: number
  lineTotal: number
}

export interface PurchaseDetails extends Purchase {
  items: PurchaseItem[]
}

export interface BillLineInput {
  itemId: number
  quantity: number
  unitPrice: number
  saleUnit?: string
}

export interface LegionStoreBillInput {
  storeId: number
  items: BillLineInput[]
  paidAmount: number
  expectedPaymentDate?: string
  notes?: string
  replacementQuantity?: number
  replacementUnit?: string
}

export interface CreateBillInput {
  mode: BillMode
  areaId?: number
  storeId?: number
  billDate: string
  items?: BillLineInput[]
  paidAmount?: number
  expectedPaymentDate?: string
  taxRate: number
  notes?: string
  replacementQuantity?: number
  replacementUnit?: string
  includeAmountSummary?: boolean
  includeProductSummary?: boolean
  storeBills?: LegionStoreBillInput[]
}

export interface BillingDraftInput {
  label: string
  total: number
  payload: string
}

export interface BillingDraftRecord extends BillingDraftInput {
  id: number
  createdAt: string
}

export interface Bill {
  id: number
  batchId: number | null
  batchType: BillMode
  storeId: number
  storeName: string
  storePhone: string | null
  storeAddress: string | null
  areaName: string
  billNumber: string
  billDate: string
  subtotal: number
  taxAmount: number
  totalAmount: number
  paidAmount: number
  status: BillStatus
  expectedPaymentDate: string | null
  replacementName: string | null
  replacementQuantity: number
  replacementUnit: string | null
  createdAt: string
}

export interface BillItem {
  id: number
  billId: number
  itemId: number
  sku: string
  name: string
  itemCode: string | null
  productType: string | null
  unit: string
  stockUnit: string
  secondaryUnit: string | null
  conversionQuantity: number
  hsnSac: string | null
  quantity: number
  stockQuantity: number
  unitPrice: number
  lineTotal: number
  sortOrder: number
  productTypeSortOrder: number
}

export interface BillDetails extends Bill {
  items: BillItem[]
}

export interface BillBatchResult {
  batchId: number
  mode: BillMode
  billIds: number[]
}

export interface PaymentInput {
  billId: number
  amount: number
  paymentDate: string
  method?: string
  notes?: string
  expectedPaymentDate?: string
}

export interface PaymentBalanceAdjustmentInput {
  billId: number
  balance: number
  notes?: string
}

export interface DashboardData {
  todaySales: number
  todayProfit: number
  weekSales: number
  weekProfit: number
  monthSales: number
  monthProfit: number
  yearSales: number
  yearProfit: number
  pendingCollections: number
  dueTomorrow: Bill[]
  lowStockItems: InventoryItem[]
  weeklySales: Array<{ date: string; total: number }>
  recentBills: Bill[]
}

export interface InvoiceSettings {
  terms: string
  accountNumber: string
  bankName: string
  ifsc: string
  branch: string
  accountName: string
  qrCodePath: string | null
  placeOfSupply: string
  reverseCharge: string
  cgstRate: number
  sgstRate: number
}

export interface SalesRow extends Bill {
  quantityTotal: number
  itemCount: number
  profitAmount: number
}

export interface SalesSummary {
  rows: SalesRow[]
  amountTotal: number
  quantityTotal: number
  profitTotal: number
}

export type SalesGroupStatus = BillStatus | 'Mixed'

export interface SalesGroup {
  batchId: number
  type: BillMode
  billDate: string
  areaName: string
  billCount: number
  billNumbers: string
  totalAmount: number
  paidAmount: number
  pendingAmount: number
  profitAmount: number
  quantityTotal: number
  status: SalesGroupStatus
  includeAmountSummary: boolean
  includeProductSummary: boolean
}

export interface SalesGroupSummary {
  groups: SalesGroup[]
  amountTotal: number
  quantityTotal: number
  profitTotal: number
}

export interface SalesGroupDetails extends SalesGroup {
  bills: BillDetails[]
}

export type StoreReportRange = '1m' | '6m' | '1y' | 'all'

export interface StoreReportItem {
  name: string
  sku: string
  productType: string
  quantity: number
  amount: number
  profit: number
}

export interface StoreReportTimelinePoint {
  label: string
  amount: number
  profit: number
  quantity: number
}

export interface StoreReportStatusPoint {
  status: BillStatus
  count: number
  amount: number
}

export interface StoreReport {
  store: Store
  range: StoreReportRange
  billCount: number
  totalAmount: number
  paidAmount: number
  pendingAmount: number
  profitAmount: number
  quantityTotal: number
  averageBillAmount: number
  topItems: StoreReportItem[]
  productTypes: StoreReportItem[]
  timeline: StoreReportTimelinePoint[]
  statusSplit: StoreReportStatusPoint[]
  recentBills: Bill[]
}

export type AreaReportRange = StoreReportRange

export interface AreaReportStore {
  id: number
  name: string
  type: StoreType
  totalAmount: number
  pendingAmount: number
  paidAmount: number
  profitAmount: number
  quantityTotal: number
  billCount: number
}

export interface AreaReportItem extends StoreReportItem {}

export interface AreaReport {
  area: Area
  range: AreaReportRange
  storeCount: number
  activeStoreCount: number
  billCount: number
  totalAmount: number
  paidAmount: number
  pendingAmount: number
  profitAmount: number
  quantityTotal: number
  averageStoreAmount: number
  averageBillAmount: number
  highestSaleStores: AreaReportStore[]
  lowestSaleStores: AreaReportStore[]
  highestSellingItems: AreaReportItem[]
  lowestSellingItems: AreaReportItem[]
  productTypes: StoreReportItem[]
  timeline: StoreReportTimelinePoint[]
  statusSplit: StoreReportStatusPoint[]
  recentBills: Bill[]
}

export type ProductReportRange = StoreReportRange

export interface ProductReportStore {
  id: number
  name: string
  areaName: string
  type: StoreType
  quantity: number
  amount: number
  pendingAmount: number
  profit: number
  billCount: number
}

export interface ProductReportArea {
  id: number
  name: string
  quantity: number
  amount: number
  pendingAmount: number
  profit: number
  storeCount: number
  billCount: number
}

export interface ProductReport {
  item: InventoryItem
  range: ProductReportRange
  billCount: number
  storeCount: number
  areaCount: number
  quantityTotal: number
  totalAmount: number
  pendingAmount: number
  profitAmount: number
  averageLineAmount: number
  averageUnitPrice: number
  topStores: ProductReportStore[]
  lowestStores: ProductReportStore[]
  topAreas: ProductReportArea[]
  timeline: StoreReportTimelinePoint[]
  statusSplit: StoreReportStatusPoint[]
  recentBills: Bill[]
}

export type DashboardAnalysisRange = StoreReportRange

export interface DashboardStoreAnalysisStore {
  id: number
  name: string
  areaName: string
  type: StoreType
  totalAmount: number
  pendingAmount: number
  profitAmount: number
  quantityTotal: number
  billCount: number
}

export interface DashboardStoreAnalysisArea {
  id: number
  name: string
  storeCount: number
  activeStoreCount: number
  totalAmount: number
  pendingAmount: number
  profitAmount: number
  quantityTotal: number
  billCount: number
}

export interface DashboardStoresAnalysis {
  range: DashboardAnalysisRange
  areaCount: number
  storeCount: number
  activeStoreCount: number
  billCount: number
  totalAmount: number
  pendingAmount: number
  profitAmount: number
  quantityTotal: number
  highestAreas: DashboardStoreAnalysisArea[]
  lowestAreas: DashboardStoreAnalysisArea[]
  highestStores: DashboardStoreAnalysisStore[]
  lowestStores: DashboardStoreAnalysisStore[]
  timeline: StoreReportTimelinePoint[]
  statusSplit: StoreReportStatusPoint[]
  recentBills: Bill[]
}

export interface DashboardProductAnalysisItem {
  id: number
  sku: string
  itemCode: string | null
  name: string
  productType: string | null
  quantity: number
  amount: number
  pendingAmount: number
  profit: number
  storeCount: number
  billCount: number
}

export interface DashboardProductsAnalysis {
  range: DashboardAnalysisRange
  itemCount: number
  activeItemCount: number
  billCount: number
  totalAmount: number
  pendingAmount: number
  profitAmount: number
  quantityTotal: number
  highestProducts: DashboardProductAnalysisItem[]
  lowestProducts: DashboardProductAnalysisItem[]
  productTypes: StoreReportItem[]
  topStores: DashboardStoreAnalysisStore[]
  timeline: StoreReportTimelinePoint[]
  statusSplit: StoreReportStatusPoint[]
  recentBills: Bill[]
}

export interface ReportExportInput {
  kind: 'pending-payments' | 'inventory' | 'sales'
  format: 'xlsx' | 'pdf'
  folderPath?: string
}

export interface ReportExportResult {
  filePath: string
}

export interface ReportPrintInput {
  title: string
  html: string
}

export interface PrintBillInput {
  billId: number
  template: PrintTemplate
  silent: boolean
  printerName?: string
  includePendingPayments?: boolean
}

export interface PrintBatchInput {
  batchId: number
  template: PrintTemplate
  silent: boolean
  printerName?: string
  includeAmountSummary?: boolean
  includeProductSummary?: boolean
  includePendingPayments?: boolean
}

export interface AppPaths {
  databasePath: string
  backupFolder: string
  exportFolder: string
}
