import type Database from 'better-sqlite3'
import type {
  ActivityAction,
  ActivityLog,
  ActivityLogFilter,
  Area,
  AppPreferences,
  AreaReport,
  AreaReportItem,
  AreaReportRange,
  AreaReportStore,
  Bill,
  BillBatchResult,
  BillDetails,
  BillingDraftInput,
  BillingDraftRecord,
  BillItem,
  BillLineInput,
  BillMode,
  BillStatus,
  Business,
  BusinessInput,
  CreatePurchaseInput,
  CreateBillInput,
  DashboardData,
  DashboardAnalysisRange,
  DashboardProductAnalysisItem,
  DashboardProductsAnalysis,
  DashboardStoreAnalysisArea,
  DashboardStoreAnalysisStore,
  DashboardStoresAnalysis,
  InvoiceSettings,
  InventoryItem,
  InventoryItemInput,
  LegionStoreBillInput,
  PaymentBalanceAdjustmentInput,
  PaymentInput,
  ProductReport,
  ProductReportArea,
  ProductReportRange,
  ProductReportStore,
  Purchase,
  PurchaseDetails,
  PurchaseItem,
  SalesGroup,
  SalesGroupDetails,
  SalesGroupSummary,
  SalesSummary,
  Store,
  StoreInput,
  StoreReport,
  StoreReportItem,
  StoreReportRange,
  StoreReportStatusPoint,
  StoreReportTimelinePoint,
  Unit
} from '../../shared/types'
import type { DatabaseContext } from '../db/database'

const now = (): string => new Date().toISOString()

const toLocalDate = (date = new Date()): string => {
  const copy = new Date(date)
  copy.setMinutes(copy.getMinutes() - copy.getTimezoneOffset())
  return copy.toISOString().slice(0, 10)
}

const addDays = (date: Date, days: number): Date => {
  const copy = new Date(date)
  copy.setDate(copy.getDate() + days)
  return copy
}

const money = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100

const rangeStartDate = (range: DashboardAnalysisRange): string | null => {
  if (range === 'all') return null
  const date = new Date()
  if (range === '1m') date.setMonth(date.getMonth() - 1)
  if (range === '6m') date.setMonth(date.getMonth() - 6)
  if (range === '1y') date.setFullYear(date.getFullYear() - 1)
  return toLocalDate(date)
}

const billStatus = (paid: number, total: number): BillStatus => {
  if (paid >= total && total > 0) return 'Paid'
  if (paid > 0) return 'Partial'
  return 'Pending'
}

type Db = Database.Database
type Row = Record<string, unknown>

interface ResolvedBillDraft {
  store: Store
  items: NonNullable<CreateBillInput['items']>
  paidAmount: number
  expectedPaymentDate?: string
  notes?: string
  replacementQuantity: number
  replacementUnit?: string
}

function businessRow(row: Row): Business {
  return {
    id: Number(row.id),
    name: String(row.name),
    gstNumber: (row.gst_number as string | null) ?? null,
    taxId: (row.tax_id as string | null) ?? null,
    address: (row.address as string | null) ?? null,
    phone: (row.phone as string | null) ?? null,
    logoPath: (row.logo_path as string | null) ?? null,
    createdAt: String(row.created_at)
  }
}

function areaRow(row: Row): Area {
  return {
    id: Number(row.id),
    name: String(row.name),
    createdAt: String(row.created_at)
  }
}

function unitRow(row: Row): Unit {
  return {
    id: Number(row.id),
    name: String(row.name),
    createdAt: String(row.created_at)
  }
}

function storeRow(row: Row): Store {
  return {
    id: Number(row.id),
    areaId: Number(row.area_id),
    areaName: String(row.area_name),
    name: String(row.name),
    type: row.type as Store['type'],
    phone: (row.phone as string | null) ?? null,
    address: (row.address as string | null) ?? null,
    createdAt: String(row.created_at)
  }
}

function itemRow(row: Row): InventoryItem {
  return {
    id: Number(row.id),
    sku: String(row.sku),
    name: String(row.name),
    itemCode: (row.item_code as string | null) ?? null,
    productType: (row.product_type as string | null) ?? null,
    unit: String(row.unit),
    secondaryUnit: (row.secondary_unit as string | null) ?? null,
    conversionQuantity: Number(row.conversion_quantity ?? 0),
    hsnSac: (row.hsn_sac as string | null) ?? null,
    salePrice: Number(row.sale_price),
    purchasePrice: Number(row.purchase_price ?? 0),
    secondarySalePrice: Number(row.secondary_sale_price ?? 0),
    quantity: Number(row.quantity ?? 0),
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: String(row.created_at)
  }
}

function billRow(row: Row): Bill {
  return {
    id: Number(row.id),
    batchId: row.batch_id === null ? null : Number(row.batch_id),
    batchType: (row.batch_type as BillMode | undefined) ?? 'Single',
    storeId: Number(row.store_id),
    storeName: String(row.store_name),
    storePhone: (row.store_phone as string | null) ?? null,
    storeAddress: (row.store_address as string | null) ?? null,
    areaName: String(row.area_name),
    billNumber: String(row.bill_number),
    billDate: String(row.bill_date),
    subtotal: Number(row.subtotal),
    taxAmount: Number(row.tax_amount),
    totalAmount: Number(row.total_amount),
    paidAmount: Number(row.paid_amount),
    status: row.status as BillStatus,
    expectedPaymentDate: (row.expected_payment_date as string | null) ?? null,
    replacementName: (row.replacement_name as string | null) ?? null,
    replacementQuantity: Number(row.replacement_quantity ?? 0),
    replacementUnit: (row.replacement_unit as string | null) ?? null,
    createdAt: String(row.created_at)
  }
}

function billItemRow(row: Row): BillItem {
  return {
    id: Number(row.id),
    billId: Number(row.bill_id),
    itemId: Number(row.item_id),
    sku: String(row.sku),
    name: String(row.name),
    itemCode: (row.item_code as string | null) ?? null,
    productType: (row.product_type as string | null) ?? null,
    unit: String(row.unit),
    stockUnit: String(row.stock_unit ?? row.unit),
    secondaryUnit: (row.secondary_unit as string | null) ?? null,
    conversionQuantity: Number(row.conversion_quantity ?? 0),
    hsnSac: (row.hsn_sac as string | null) ?? null,
    quantity: Number(row.quantity),
    stockQuantity: Number(row.stock_quantity ?? row.quantity),
    unitPrice: Number(row.unit_price),
    lineTotal: Number(row.line_total),
    sortOrder: Number(row.sort_order ?? 0),
    productTypeSortOrder: Number(row.product_type_sort_order ?? 0)
  }
}

function billingDraftRow(row: Row): BillingDraftRecord {
  return {
    id: Number(row.id),
    label: String(row.label),
    total: Number(row.total),
    payload: String(row.payload),
    createdAt: String(row.created_at)
  }
}

function purchaseRow(row: Row): Purchase {
  return {
    id: Number(row.id),
    supplierName: (row.supplier_name as string | null) ?? null,
    supplierPhone: (row.supplier_phone as string | null) ?? null,
    supplierGst: (row.supplier_gst as string | null) ?? null,
    supplierAddress: (row.supplier_address as string | null) ?? null,
    invoiceNumber: (row.invoice_number as string | null) ?? null,
    purchaseDate: String(row.purchase_date),
    subtotal: Number(row.subtotal ?? 0),
    totalAmount: Number(row.total_amount ?? 0),
    notes: (row.notes as string | null) ?? null,
    createdAt: String(row.created_at)
  }
}

function purchaseItemRow(row: Row): PurchaseItem {
  return {
    id: Number(row.id),
    purchaseId: Number(row.purchase_id),
    itemId: Number(row.item_id),
    sku: String(row.sku),
    name: String(row.name),
    itemCode: (row.item_code as string | null) ?? null,
    productType: (row.product_type as string | null) ?? null,
    unit: String(row.unit),
    quantity: Number(row.quantity),
    unitPrice: Number(row.unit_price),
    lineTotal: Number(row.line_total)
  }
}

const batchPrintOptions = (row: Row): { includeAmountSummary: boolean; includeProductSummary: boolean } => ({
  includeAmountSummary: Number(row.include_amount_summary ?? 1) === 1,
  includeProductSummary: Number(row.include_product_summary ?? 1) === 1
})

function activityLogRow(row: Row): ActivityLog {
  return {
    id: Number(row.id),
    action: row.action as ActivityAction,
    entityType: String(row.entity_type),
    entityId: row.entity_id === null ? null : Number(row.entity_id),
    entityLabel: String(row.entity_label),
    details: (row.details as string | null) ?? null,
    createdAt: String(row.created_at)
  }
}

function stockQuantityForLine(item: InventoryItem, line: BillLineInput): number {
  if (line.saleUnit && item.secondaryUnit && line.saleUnit === item.secondaryUnit) {
    if (item.conversionQuantity <= 0) throw new Error(`Conversion quantity is missing for ${item.name}`)
    return line.quantity / item.conversionQuantity
  }
  return line.quantity
}

function currentRateForBillItem(item: InventoryItem, billedUnit: string): number {
  if (item.secondaryUnit && billedUnit === item.secondaryUnit) {
    return Number(item.secondarySalePrice || item.salePrice || 0)
  }
  return Number(item.salePrice || 0)
}

export class NexusService {
  constructor(private readonly context: DatabaseContext) {}

  private get db(): Db {
    return this.context.db
  }

  logActivity(input: {
    action: ActivityAction
    entityType: string
    entityId?: number | null
    entityLabel: string
    details?: string | null
  }): void {
    this.db
      .prepare(
        `INSERT INTO activity_logs (action, entity_type, entity_id, entity_label, details, created_at)
         VALUES (@action, @entityType, @entityId, @entityLabel, @details, @createdAt)`
      )
      .run({
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        entityLabel: input.entityLabel.trim() || input.entityType,
        details: input.details?.trim() || null,
        createdAt: now()
      })
  }

  listActivityLogs(filter: ActivityLogFilter = {}): ActivityLog[] {
    const where: string[] = []
    const params: Record<string, string | number> = {
      limit: Math.min(Math.max(Number(filter.limit ?? 300), 1), 1000)
    }
    if (filter.action && filter.action !== 'all') {
      where.push('action = @action')
      params.action = filter.action
    }
    if (filter.entityType && filter.entityType !== 'all') {
      where.push('entity_type = @entityType')
      params.entityType = filter.entityType
    }
    if (filter.startDate) {
      where.push('date(created_at) >= date(@startDate)')
      params.startDate = filter.startDate
    }
    if (filter.endDate) {
      where.push('date(created_at) <= date(@endDate)')
      params.endDate = filter.endDate
    }
    if (filter.search?.trim()) {
      where.push('(entity_label LIKE @search OR details LIKE @search OR entity_type LIKE @search OR action LIKE @search)')
      params.search = `%${filter.search.trim()}%`
    }
    const query = `
      SELECT *
      FROM activity_logs
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY datetime(created_at) DESC, id DESC
      LIMIT @limit`
    return (this.db.prepare(query).all(params) as Row[]).map(activityLogRow)
  }

  getBusiness(): Business | null {
    const row = this.db.prepare('SELECT * FROM businesses WHERE id = 1').get() as Row | undefined
    return row ? businessRow(row) : null
  }

  saveBusiness(input: BusinessInput): Business {
    if (!input.name.trim()) throw new Error('Business name is required')

    const existing = this.getBusiness()
    const createdAt = existing?.createdAt ?? now()
    this.db
      .prepare(
        `INSERT INTO businesses (id, name, gst_number, tax_id, address, phone, logo_path, created_at)
         VALUES (1, @name, @gstNumber, @taxId, @address, @phone, @logoPath, @createdAt)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           gst_number = excluded.gst_number,
           tax_id = excluded.tax_id,
           address = excluded.address,
           phone = excluded.phone,
           logo_path = excluded.logo_path`
      )
      .run({
        name: input.name.trim(),
        gstNumber: input.gstNumber?.trim() || null,
        taxId: input.taxId?.trim() || null,
        address: input.address?.trim() || null,
        phone: input.phone?.trim() || null,
        logoPath: input.logoPath?.trim() || null,
        createdAt
      })

    const business = this.getBusiness()!
    this.logActivity({
      action: existing ? 'update' : 'create',
      entityType: 'Business',
      entityId: business.id,
      entityLabel: business.name,
      details: existing ? 'Business details updated' : 'Business profile created'
    })
    return business
  }

  listAreas(): Area[] {
    return (this.db.prepare('SELECT * FROM areas ORDER BY name').all() as Row[]).map(areaRow)
  }

  createArea(name: string): Area {
    const trimmed = name.trim()
    if (!trimmed) throw new Error('Area name is required')
    const result = this.db
      .prepare('INSERT INTO areas (name, created_at) VALUES (?, ?)')
      .run(trimmed, now())
    const area = areaRow(this.db.prepare('SELECT * FROM areas WHERE id = ?').get(result.lastInsertRowid) as Row)
    this.logActivity({ action: 'create', entityType: 'Area', entityId: area.id, entityLabel: area.name })
    return area
  }

  updateArea(id: number, name: string): Area {
    const trimmed = name.trim()
    if (!trimmed) throw new Error('Area name is required')
    const before = this.db.prepare('SELECT name FROM areas WHERE id = ?').get(id) as { name: string } | undefined
    const result = this.db.prepare('UPDATE areas SET name = ? WHERE id = ?').run(trimmed, id)
    if (result.changes === 0) throw new Error('Area not found')
    const area = areaRow(this.db.prepare('SELECT * FROM areas WHERE id = ?').get(id) as Row)
    this.logActivity({
      action: 'update',
      entityType: 'Area',
      entityId: area.id,
      entityLabel: area.name,
      details: before?.name && before.name !== area.name ? `Renamed from ${before.name}` : 'Area updated'
    })
    return area
  }

  deleteArea(id: number): void {
    const area = this.db.prepare('SELECT id, name FROM areas WHERE id = ?').get(id) as { id: number; name: string } | undefined
    if (!area) throw new Error('Area not found')

    this.db.transaction(() => {
      const stores = this.db.prepare('SELECT id FROM stores WHERE area_id = ?').all(id) as Array<{ id: number }>
      for (const store of stores) {
        this.deleteStoreData(store.id)
      }
      this.db.prepare('DELETE FROM areas WHERE id = ?').run(id)
      this.logActivity({
        action: 'delete',
        entityType: 'Area',
        entityId: id,
        entityLabel: area.name,
        details: `Deleted area and ${stores.length} store${stores.length === 1 ? '' : 's'} inside it`
      })
    })()
  }

  getAreaReport(areaId: number, range: AreaReportRange = '1m'): AreaReport {
    const area = this.listAreas().find((entry) => entry.id === areaId)
    if (!area) throw new Error('Area not found')

    const rangeStart = (() => {
      if (range === 'all') return null
      const date = new Date()
      if (range === '1m') date.setMonth(date.getMonth() - 1)
      if (range === '6m') date.setMonth(date.getMonth() - 6)
      if (range === '1y') date.setFullYear(date.getFullYear() - 1)
      return toLocalDate(date)
    })()
    const dateWhere = rangeStart ? 'AND date(bills.bill_date) >= date(@rangeStart)' : ''
    const params = { areaId, rangeStart }

    const areaStores = this.listStores().filter((store) => store.areaId === areaId)
    const bills = (
      this.db
        .prepare(
          `SELECT bills.*, bill_batches.type AS batch_type, stores.name AS store_name, stores.phone AS store_phone, stores.address AS store_address, areas.name AS area_name
           FROM bills
           LEFT JOIN bill_batches ON bill_batches.id = bills.batch_id
           JOIN stores ON stores.id = bills.store_id
           JOIN areas ON areas.id = stores.area_id
           WHERE stores.area_id = @areaId
             ${dateWhere}
           ORDER BY bills.bill_date DESC, bills.id DESC`
        )
        .all(params) as Row[]
    ).map(billRow)
    const billLookup = new Map(bills.map((bill) => [bill.id, bill]))

    const itemRows = this.db
      .prepare(
        `SELECT
           bills.id AS bill_id,
           bills.bill_date,
           stores.id AS store_id,
           stores.name AS store_name,
           stores.type AS store_type,
           bill_items.quantity,
           bill_items.stock_quantity,
           bill_items.line_total,
           items.sku,
           items.name,
           COALESCE(items.product_type, 'Uncategorized') AS product_type,
           items.purchase_price
         FROM bills
         JOIN stores ON stores.id = bills.store_id
         JOIN bill_items ON bill_items.bill_id = bills.id
         JOIN items ON items.id = bill_items.item_id
         WHERE stores.area_id = @areaId
           ${dateWhere}
         ORDER BY bills.bill_date, bills.id`
      )
      .all(params) as Row[]

    const grossProfitByBill = new Map<number, number>()
    for (const row of itemRows) {
      const billId = Number(row.bill_id)
      const grossProfit = Number(row.line_total ?? 0) - Number(row.stock_quantity ?? 0) * Number(row.purchase_price ?? 0)
      grossProfitByBill.set(billId, (grossProfitByBill.get(billId) ?? 0) + grossProfit)
    }

    const paidRatioForBill = (billId: number): number => {
      const bill = billLookup.get(billId)
      if (!bill || bill.totalAmount <= 0) return 0
      return Math.min(bill.paidAmount, bill.totalAmount) / bill.totalAmount
    }

    const storeGroups = new Map<number, AreaReportStore>()
    for (const store of areaStores) {
      storeGroups.set(store.id, {
        id: store.id,
        name: store.name,
        type: store.type,
        totalAmount: 0,
        pendingAmount: 0,
        paidAmount: 0,
        profitAmount: 0,
        quantityTotal: 0,
        billCount: 0
      })
    }

    for (const bill of bills) {
      const group = storeGroups.get(bill.storeId)
      if (!group) continue
      group.totalAmount += bill.totalAmount
      group.pendingAmount += bill.totalAmount - bill.paidAmount
      group.paidAmount += bill.paidAmount
      group.profitAmount += (grossProfitByBill.get(bill.id) ?? 0) * paidRatioForBill(bill.id)
      group.billCount += 1
    }
    for (const row of itemRows) {
      const group = storeGroups.get(Number(row.store_id))
      if (group) group.quantityTotal += Number(row.quantity ?? 0)
    }

    const itemGroups = new Map<string, AreaReportItem>()
    const typeGroups = new Map<string, AreaReportItem>()
    for (const row of itemRows) {
      const billId = Number(row.bill_id)
      const quantity = Number(row.quantity ?? 0)
      const amount = Number(row.line_total ?? 0)
      const grossProfit = amount - Number(row.stock_quantity ?? 0) * Number(row.purchase_price ?? 0)
      const profit = grossProfit * paidRatioForBill(billId)
      const sku = String(row.sku)
      const name = String(row.name)
      const productType = String(row.product_type || 'Uncategorized')
      const itemKey = `${sku}|${name}`
      const itemGroup = itemGroups.get(itemKey) ?? { sku, name, productType, quantity: 0, amount: 0, profit: 0 }
      itemGroup.quantity += quantity
      itemGroup.amount += amount
      itemGroup.profit += profit
      itemGroups.set(itemKey, itemGroup)

      const typeGroup = typeGroups.get(productType) ?? { sku: '', name: productType, productType, quantity: 0, amount: 0, profit: 0 }
      typeGroup.quantity += quantity
      typeGroup.amount += amount
      typeGroup.profit += profit
      typeGroups.set(productType, typeGroup)
    }

    const timelineGroups = new Map<string, StoreReportTimelinePoint>()
    for (const bill of bills) {
      const label = range === '1m' ? bill.billDate : bill.billDate.slice(0, 7)
      const point = timelineGroups.get(label) ?? { label, amount: 0, profit: 0, quantity: 0 }
      point.amount += bill.totalAmount
      point.profit += (grossProfitByBill.get(bill.id) ?? 0) * paidRatioForBill(bill.id)
      timelineGroups.set(label, point)
    }
    for (const row of itemRows) {
      const label = range === '1m' ? String(row.bill_date) : String(row.bill_date).slice(0, 7)
      const point = timelineGroups.get(label) ?? { label, amount: 0, profit: 0, quantity: 0 }
      point.quantity += Number(row.quantity ?? 0)
      timelineGroups.set(label, point)
    }

    const statusGroups = new Map<string, StoreReportStatusPoint>()
    for (const bill of bills) {
      const statusGroup = statusGroups.get(bill.status) ?? { status: bill.status, count: 0, amount: 0 }
      statusGroup.count += 1
      statusGroup.amount += bill.totalAmount - bill.paidAmount
      statusGroups.set(bill.status, statusGroup)
    }

    const totalAmount = bills.reduce((sum, bill) => sum + bill.totalAmount, 0)
    const paidAmount = bills.reduce((sum, bill) => sum + bill.paidAmount, 0)
    const quantityTotal = itemRows.reduce((sum, row) => sum + Number(row.quantity ?? 0), 0)
    const profitAmount = bills.reduce(
      (sum, bill) => sum + (grossProfitByBill.get(bill.id) ?? 0) * paidRatioForBill(bill.id),
      0
    )
    const activeStoreCount = Array.from(storeGroups.values()).filter((store) => store.billCount > 0).length

    const roundStore = (store: AreaReportStore): AreaReportStore => ({
      ...store,
      totalAmount: money(store.totalAmount),
      pendingAmount: money(store.pendingAmount),
      paidAmount: money(store.paidAmount),
      profitAmount: money(store.profitAmount),
      quantityTotal: money(store.quantityTotal)
    })
    const roundItem = (item: AreaReportItem): AreaReportItem => ({
      ...item,
      quantity: money(item.quantity),
      amount: money(item.amount),
      profit: money(item.profit)
    })
    const storeRows = Array.from(storeGroups.values()).map(roundStore)
    const itemRowsGrouped = Array.from(itemGroups.values()).map(roundItem)

    return {
      area,
      range,
      storeCount: areaStores.length,
      activeStoreCount,
      billCount: bills.length,
      totalAmount: money(totalAmount),
      paidAmount: money(paidAmount),
      pendingAmount: money(totalAmount - paidAmount),
      profitAmount: money(profitAmount),
      quantityTotal: money(quantityTotal),
      averageStoreAmount: activeStoreCount ? money(totalAmount / activeStoreCount) : 0,
      averageBillAmount: bills.length ? money(totalAmount / bills.length) : 0,
      highestSaleStores: [...storeRows].sort((a, b) => b.totalAmount - a.totalAmount),
      lowestSaleStores: [...storeRows].sort((a, b) => a.totalAmount - b.totalAmount),
      highestSellingItems: [...itemRowsGrouped].sort((a, b) => b.amount - a.amount),
      lowestSellingItems: [...itemRowsGrouped].sort((a, b) => a.amount - b.amount),
      productTypes: Array.from(typeGroups.values()).map(roundItem).sort((a, b) => b.amount - a.amount),
      timeline: Array.from(timelineGroups.values())
        .map((point) => ({
          label: point.label,
          amount: money(point.amount),
          profit: money(point.profit),
          quantity: money(point.quantity)
        }))
        .sort((a, b) => a.label.localeCompare(b.label)),
      statusSplit: Array.from(statusGroups.values()).map((point) => ({
        ...point,
        amount: money(point.amount)
      })),
      recentBills: bills
    }
  }

  listUnits(): Unit[] {
    return (this.db.prepare('SELECT * FROM units ORDER BY name').all() as Row[]).map(unitRow)
  }

  createUnit(name: string): Unit {
    const trimmed = name.trim()
    if (!trimmed) throw new Error('Unit name is required')
    const result = this.db
      .prepare('INSERT INTO units (name, created_at) VALUES (?, ?)')
      .run(trimmed, now())
    const unit = unitRow(this.db.prepare('SELECT * FROM units WHERE id = ?').get(result.lastInsertRowid) as Row)
    this.logActivity({ action: 'create', entityType: 'Unit', entityId: unit.id, entityLabel: unit.name })
    return unit
  }

  listStores(): Store[] {
    return (
      this.db
        .prepare(
          `SELECT stores.*, areas.name AS area_name
           FROM stores
           JOIN areas ON areas.id = stores.area_id
           ORDER BY areas.name, stores.name`
        )
        .all() as Row[]
    ).map(storeRow)
  }

  createStore(input: StoreInput): Store {
    if (!input.name.trim()) throw new Error('Store name is required')
    const area = this.db.prepare('SELECT id FROM areas WHERE id = ?').get(input.areaId)
    if (!area) throw new Error('Area not found')

    const result = this.db
      .prepare(
        `INSERT INTO stores (area_id, name, type, phone, address, created_at)
         VALUES (@areaId, @name, @type, @phone, @address, @createdAt)`
      )
      .run({
        areaId: input.areaId,
        name: input.name.trim(),
        type: input.type,
        phone: input.phone?.trim() || null,
        address: input.address?.trim() || null,
        createdAt: now()
      })

    const store = this.listStores().find((store) => store.id === Number(result.lastInsertRowid))!
    this.logActivity({
      action: 'create',
      entityType: 'Store',
      entityId: store.id,
      entityLabel: store.name,
      details: `${store.areaName} - ${store.type}`
    })
    return store
  }

  updateStore(id: number, input: StoreInput): Store {
    if (!input.name.trim()) throw new Error('Store name is required')
    const area = this.db.prepare('SELECT id FROM areas WHERE id = ?').get(input.areaId)
    if (!area) throw new Error('Area not found')

    const before = this.listStores().find((store) => store.id === id)
    const result = this.db
      .prepare(
        `UPDATE stores
         SET area_id = @areaId, name = @name, type = @type, phone = @phone, address = @address
         WHERE id = @id`
      )
      .run({
        id,
        areaId: input.areaId,
        name: input.name.trim(),
        type: input.type,
        phone: input.phone?.trim() || null,
        address: input.address?.trim() || null
      })
    if (result.changes === 0) throw new Error('Store not found')

    const store = this.listStores().find((store) => store.id === id)!
    this.logActivity({
      action: 'update',
      entityType: 'Store',
      entityId: store.id,
      entityLabel: store.name,
      details: before ? `Updated from ${before.name} (${before.areaName})` : 'Store updated'
    })
    return store
  }

  deleteStore(id: number): void {
    const store = this.listStores().find((entry) => entry.id === id)
    if (!store) throw new Error('Store not found')

    this.db.transaction(() => {
      this.deleteStoreData(id)
      this.logActivity({
        action: 'delete',
        entityType: 'Store',
        entityId: id,
        entityLabel: store.name,
        details: `Deleted from ${store.areaName}`
      })
    })()
  }

  getStoreReport(storeId: number, range: StoreReportRange = '1m'): StoreReport {
    const store = this.listStores().find((entry) => entry.id === storeId)
    if (!store) throw new Error('Store not found')

    const rangeStart = (() => {
      if (range === 'all') return null
      const date = new Date()
      if (range === '1m') date.setMonth(date.getMonth() - 1)
      if (range === '6m') date.setMonth(date.getMonth() - 6)
      if (range === '1y') date.setFullYear(date.getFullYear() - 1)
      return toLocalDate(date)
    })()
    const dateWhere = rangeStart ? 'AND date(bills.bill_date) >= date(@rangeStart)' : ''
    const params = { storeId, rangeStart }

    const bills = (
      this.db
        .prepare(
          `SELECT bills.*, bill_batches.type AS batch_type, stores.name AS store_name, stores.phone AS store_phone, stores.address AS store_address, areas.name AS area_name
           FROM bills
           LEFT JOIN bill_batches ON bill_batches.id = bills.batch_id
           JOIN stores ON stores.id = bills.store_id
           JOIN areas ON areas.id = stores.area_id
           WHERE bills.store_id = @storeId
             ${dateWhere}
           ORDER BY bills.bill_date DESC, bills.id DESC`
        )
        .all(params) as Row[]
    ).map(billRow)
    const billLookup = new Map(bills.map((bill) => [bill.id, bill]))

    const itemRows = this.db
      .prepare(
        `SELECT
           bills.id AS bill_id,
           bills.bill_date,
           bill_items.quantity,
           bill_items.stock_quantity,
           bill_items.line_total,
           items.sku,
           items.name,
           COALESCE(items.product_type, 'Uncategorized') AS product_type,
           items.purchase_price
         FROM bills
         JOIN bill_items ON bill_items.bill_id = bills.id
         JOIN items ON items.id = bill_items.item_id
         WHERE bills.store_id = @storeId
           ${dateWhere}
         ORDER BY bills.bill_date, bills.id`
      )
      .all(params) as Row[]

    const grossProfitByBill = new Map<number, number>()
    for (const row of itemRows) {
      const billId = Number(row.bill_id)
      const grossProfit = Number(row.line_total ?? 0) - Number(row.stock_quantity ?? 0) * Number(row.purchase_price ?? 0)
      grossProfitByBill.set(billId, (grossProfitByBill.get(billId) ?? 0) + grossProfit)
    }

    const paidRatioForBill = (billId: number): number => {
      const bill = billLookup.get(billId)
      if (!bill || bill.totalAmount <= 0) return 0
      return Math.min(bill.paidAmount, bill.totalAmount) / bill.totalAmount
    }

    const itemGroups = new Map<string, StoreReportItem>()
    const typeGroups = new Map<string, StoreReportItem>()
    for (const row of itemRows) {
      const billId = Number(row.bill_id)
      const quantity = Number(row.quantity ?? 0)
      const amount = Number(row.line_total ?? 0)
      const grossProfit = amount - Number(row.stock_quantity ?? 0) * Number(row.purchase_price ?? 0)
      const profit = grossProfit * paidRatioForBill(billId)
      const sku = String(row.sku)
      const name = String(row.name)
      const productType = String(row.product_type || 'Uncategorized')
      const itemKey = `${sku}|${name}`
      const itemGroup = itemGroups.get(itemKey) ?? { sku, name, productType, quantity: 0, amount: 0, profit: 0 }
      itemGroup.quantity += quantity
      itemGroup.amount += amount
      itemGroup.profit += profit
      itemGroups.set(itemKey, itemGroup)

      const typeGroup = typeGroups.get(productType) ?? { sku: '', name: productType, productType, quantity: 0, amount: 0, profit: 0 }
      typeGroup.quantity += quantity
      typeGroup.amount += amount
      typeGroup.profit += profit
      typeGroups.set(productType, typeGroup)
    }

    const timelineGroups = new Map<string, StoreReportTimelinePoint>()
    for (const bill of bills) {
      const label = range === '1m' ? bill.billDate : bill.billDate.slice(0, 7)
      const point = timelineGroups.get(label) ?? { label, amount: 0, profit: 0, quantity: 0 }
      point.amount += bill.totalAmount
      point.profit += (grossProfitByBill.get(bill.id) ?? 0) * paidRatioForBill(bill.id)
      timelineGroups.set(label, point)
    }
    for (const row of itemRows) {
      const label = range === '1m' ? String(row.bill_date) : String(row.bill_date).slice(0, 7)
      const point = timelineGroups.get(label) ?? { label, amount: 0, profit: 0, quantity: 0 }
      point.quantity += Number(row.quantity ?? 0)
      timelineGroups.set(label, point)
    }

    const statusGroups = new Map<string, StoreReportStatusPoint>()
    for (const bill of bills) {
      const statusGroup = statusGroups.get(bill.status) ?? { status: bill.status, count: 0, amount: 0 }
      statusGroup.count += 1
      statusGroup.amount += bill.totalAmount - bill.paidAmount
      statusGroups.set(bill.status, statusGroup)
    }

    const totalAmount = bills.reduce((sum, bill) => sum + bill.totalAmount, 0)
    const paidAmount = bills.reduce((sum, bill) => sum + bill.paidAmount, 0)
    const quantityTotal = itemRows.reduce((sum, row) => sum + Number(row.quantity ?? 0), 0)
    const profitAmount = bills.reduce(
      (sum, bill) => sum + (grossProfitByBill.get(bill.id) ?? 0) * paidRatioForBill(bill.id),
      0
    )

    const roundItem = (item: StoreReportItem): StoreReportItem => ({
      ...item,
      quantity: money(item.quantity),
      amount: money(item.amount),
      profit: money(item.profit)
    })

    return {
      store,
      range,
      billCount: bills.length,
      totalAmount: money(totalAmount),
      paidAmount: money(paidAmount),
      pendingAmount: money(totalAmount - paidAmount),
      profitAmount: money(profitAmount),
      quantityTotal: money(quantityTotal),
      averageBillAmount: bills.length ? money(totalAmount / bills.length) : 0,
      topItems: Array.from(itemGroups.values()).map(roundItem).sort((a, b) => b.amount - a.amount).slice(0, 10),
      productTypes: Array.from(typeGroups.values()).map(roundItem).sort((a, b) => b.amount - a.amount).slice(0, 8),
      timeline: Array.from(timelineGroups.values())
        .map((point) => ({
          label: point.label,
          amount: money(point.amount),
          profit: money(point.profit),
          quantity: money(point.quantity)
        }))
        .sort((a, b) => a.label.localeCompare(b.label)),
      statusSplit: Array.from(statusGroups.values()).map((point) => ({
        ...point,
        amount: money(point.amount)
      })),
      recentBills: bills.slice(0, 8)
    }
  }

  listInventory(): InventoryItem[] {
    this.syncProductOrdering()
    return (
      this.db
      .prepare(
          `SELECT items.*, COALESCE(stock.quantity, 0) AS quantity
           FROM items
           LEFT JOIN stock ON stock.item_id = items.id
           LEFT JOIN product_type_orders ON product_type_orders.type_name = COALESCE(NULLIF(TRIM(items.product_type), ''), 'Uncategorized')
           ORDER BY COALESCE(product_type_orders.sort_order, 999999), items.sort_order, items.name, items.id`
        )
        .all() as Row[]
    ).map(itemRow)
  }

  private productTypeName(value: string | null | undefined): string {
    return value?.trim() || 'Uncategorized'
  }

  private syncProductOrdering(): void {
    const types = this.db
      .prepare(
        `SELECT COALESCE(NULLIF(TRIM(product_type), ''), 'Uncategorized') AS type_name
         FROM items
         GROUP BY type_name
         ORDER BY type_name`
      )
      .all() as Array<{ type_name: string }>
    const maxType = this.db.prepare('SELECT COALESCE(MAX(sort_order), -1) AS value FROM product_type_orders').get() as { value: number }
    let nextTypeOrder = Number(maxType.value) + 1
    const insertType = this.db.prepare('INSERT OR IGNORE INTO product_type_orders (type_name, sort_order) VALUES (?, ?)')
    for (const type of types) {
      insertType.run(type.type_name, nextTypeOrder)
      nextTypeOrder += 1
    }

    const selectItems = this.db.prepare(
      `SELECT id
       FROM items
       WHERE COALESCE(NULLIF(TRIM(product_type), ''), 'Uncategorized') = ?
       ORDER BY sort_order, name, id`
    )
    const updateItem = this.db.prepare('UPDATE items SET sort_order = ? WHERE id = ?')
    for (const type of types) {
      const items = selectItems.all(type.type_name) as Array<{ id: number }>
      items.forEach((item, index) => updateItem.run(index, item.id))
    }
  }

  moveProductType(typeName: string, direction: 'up' | 'down'): void {
    this.syncProductOrdering()
    const types = this.db
      .prepare(
        `SELECT product_type_orders.type_name, product_type_orders.sort_order
         FROM product_type_orders
         WHERE product_type_orders.type_name IN (
           SELECT COALESCE(NULLIF(TRIM(product_type), ''), 'Uncategorized') FROM items GROUP BY COALESCE(NULLIF(TRIM(product_type), ''), 'Uncategorized')
         )
         ORDER BY product_type_orders.sort_order, product_type_orders.type_name`
      )
      .all() as Array<{ type_name: string; sort_order: number }>
    const index = types.findIndex((type) => type.type_name === this.productTypeName(typeName))
    const swapIndex = direction === 'up' ? index - 1 : index + 1
    if (index < 0 || swapIndex < 0 || swapIndex >= types.length) return
    const current = types[index]
    const other = types[swapIndex]
    this.db.transaction(() => {
      this.db.prepare('UPDATE product_type_orders SET sort_order = ? WHERE type_name = ?').run(other.sort_order, current.type_name)
      this.db.prepare('UPDATE product_type_orders SET sort_order = ? WHERE type_name = ?').run(current.sort_order, other.type_name)
    })()
    this.logActivity({
      action: 'update',
      entityType: 'Product Type Order',
      entityId: null,
      entityLabel: current.type_name,
      details: `Moved ${direction}`
    })
  }

  moveInventoryItem(itemId: number, direction: 'up' | 'down'): void {
    this.syncProductOrdering()
    const item = this.db
      .prepare("SELECT id, COALESCE(NULLIF(TRIM(product_type), ''), 'Uncategorized') AS type_name FROM items WHERE id = ?")
      .get(itemId) as { id: number; type_name: string } | undefined
    if (!item) throw new Error('Item not found')
    const items = this.db
      .prepare(
        `SELECT id, sort_order
         FROM items
         WHERE COALESCE(NULLIF(TRIM(product_type), ''), 'Uncategorized') = ?
         ORDER BY sort_order, name, id`
      )
      .all(item.type_name) as Array<{ id: number; sort_order: number }>
    const index = items.findIndex((entry) => entry.id === itemId)
    const swapIndex = direction === 'up' ? index - 1 : index + 1
    if (index < 0 || swapIndex < 0 || swapIndex >= items.length) return
    const current = items[index]
    const other = items[swapIndex]
    this.db.transaction(() => {
      this.db.prepare('UPDATE items SET sort_order = ? WHERE id = ?').run(other.sort_order, current.id)
      this.db.prepare('UPDATE items SET sort_order = ? WHERE id = ?').run(current.sort_order, other.id)
    })()
    const moved = this.listInventory().find((entry) => entry.id === itemId)
    if (moved) {
      this.logActivity({
        action: 'update',
        entityType: 'Product Order',
        entityId: itemId,
        entityLabel: `${moved.sku} - ${moved.name}`,
        details: `Moved ${direction} within ${item.type_name}`
      })
    }
  }

  getProductReport(itemId: number, range: ProductReportRange = '1m'): ProductReport {
    const item = this.listInventory().find((entry) => entry.id === itemId)
    if (!item) throw new Error('Product not found')

    const rangeStart = (() => {
      if (range === 'all') return null
      const date = new Date()
      if (range === '1m') date.setMonth(date.getMonth() - 1)
      if (range === '6m') date.setMonth(date.getMonth() - 6)
      if (range === '1y') date.setFullYear(date.getFullYear() - 1)
      return toLocalDate(date)
    })()
    const dateWhere = rangeStart ? 'AND date(bills.bill_date) >= date(@rangeStart)' : ''
    const params = { itemId, rangeStart }

    const bills = (
      this.db
        .prepare(
          `SELECT bills.*, bill_batches.type AS batch_type, stores.name AS store_name, stores.phone AS store_phone, stores.address AS store_address, areas.name AS area_name
           FROM bills
           JOIN bill_items ON bill_items.bill_id = bills.id
           LEFT JOIN bill_batches ON bill_batches.id = bills.batch_id
           JOIN stores ON stores.id = bills.store_id
           JOIN areas ON areas.id = stores.area_id
           WHERE bill_items.item_id = @itemId
             ${dateWhere}
           GROUP BY bills.id
           ORDER BY bills.bill_date DESC, bills.id DESC`
        )
        .all(params) as Row[]
    ).map(billRow)
    const billLookup = new Map(bills.map((bill) => [bill.id, bill]))

    const rows = this.db
      .prepare(
        `SELECT
           bills.id AS bill_id,
           bills.bill_date,
           bills.total_amount,
           bills.paid_amount,
           bills.status,
           stores.id AS store_id,
           stores.name AS store_name,
           stores.type AS store_type,
           areas.id AS area_id,
           areas.name AS area_name,
           bill_items.quantity,
           bill_items.stock_quantity,
           bill_items.unit_price,
           bill_items.line_total,
           items.purchase_price
         FROM bill_items
         JOIN bills ON bills.id = bill_items.bill_id
         JOIN stores ON stores.id = bills.store_id
         JOIN areas ON areas.id = stores.area_id
         JOIN items ON items.id = bill_items.item_id
         WHERE bill_items.item_id = @itemId
           ${dateWhere}
         ORDER BY bills.bill_date, bills.id`
      )
      .all(params) as Row[]

    const paidRatioForBill = (billId: number): number => {
      const bill = billLookup.get(billId)
      if (!bill || bill.totalAmount <= 0) return 0
      return Math.min(bill.paidAmount, bill.totalAmount) / bill.totalAmount
    }
    const pendingShareForLine = (billId: number, lineTotal: number): number => {
      const bill = billLookup.get(billId)
      if (!bill || bill.totalAmount <= 0) return 0
      return Math.max(0, bill.totalAmount - bill.paidAmount) * lineTotal / bill.totalAmount
    }

    const storeGroups = new Map<number, ProductReportStore>()
    const areaGroups = new Map<number, ProductReportArea>()
    const timelineGroups = new Map<string, StoreReportTimelinePoint>()
    const statusGroups = new Map<string, StoreReportStatusPoint>()
    const billIdsByStore = new Map<number, Set<number>>()
    const billIdsByArea = new Map<number, Set<number>>()
    const storeIdsByArea = new Map<number, Set<number>>()
    const countedStatusBills = new Set<number>()

    for (const row of rows) {
      const billId = Number(row.bill_id)
      const storeId = Number(row.store_id)
      const areaId = Number(row.area_id)
      const quantity = Number(row.quantity ?? 0)
      const amount = Number(row.line_total ?? 0)
      const grossProfit = amount - Number(row.stock_quantity ?? 0) * Number(row.purchase_price ?? 0)
      const profit = grossProfit * paidRatioForBill(billId)
      const pendingAmount = pendingShareForLine(billId, amount)

      const storeGroup = storeGroups.get(storeId) ?? {
        id: storeId,
        name: String(row.store_name),
        areaName: String(row.area_name),
        type: row.store_type as Store['type'],
        quantity: 0,
        amount: 0,
        pendingAmount: 0,
        profit: 0,
        billCount: 0
      }
      storeGroup.quantity += quantity
      storeGroup.amount += amount
      storeGroup.pendingAmount += pendingAmount
      storeGroup.profit += profit
      storeGroups.set(storeId, storeGroup)

      const areaGroup = areaGroups.get(areaId) ?? {
        id: areaId,
        name: String(row.area_name),
        quantity: 0,
        amount: 0,
        pendingAmount: 0,
        profit: 0,
        storeCount: 0,
        billCount: 0
      }
      areaGroup.quantity += quantity
      areaGroup.amount += amount
      areaGroup.pendingAmount += pendingAmount
      areaGroup.profit += profit
      areaGroups.set(areaId, areaGroup)

      const label = range === '1m' ? String(row.bill_date) : String(row.bill_date).slice(0, 7)
      const point = timelineGroups.get(label) ?? { label, amount: 0, profit: 0, quantity: 0 }
      point.quantity += quantity
      point.amount += amount
      point.profit += profit
      timelineGroups.set(label, point)

      if (!countedStatusBills.has(billId)) {
        countedStatusBills.add(billId)
        const bill = billLookup.get(billId)
        if (bill) {
          const statusGroup = statusGroups.get(bill.status) ?? { status: bill.status, count: 0, amount: 0 }
          statusGroup.count += 1
          statusGroup.amount += pendingShareForLine(billId, amount)
          statusGroups.set(bill.status, statusGroup)
        }
      } else {
        const bill = billLookup.get(billId)
        if (bill) {
          const statusGroup = statusGroups.get(bill.status)
          if (statusGroup) statusGroup.amount += pendingShareForLine(billId, amount)
        }
      }

      const storeBills = billIdsByStore.get(storeId) ?? new Set<number>()
      storeBills.add(billId)
      billIdsByStore.set(storeId, storeBills)

      const areaBills = billIdsByArea.get(areaId) ?? new Set<number>()
      areaBills.add(billId)
      billIdsByArea.set(areaId, areaBills)

      const areaStores = storeIdsByArea.get(areaId) ?? new Set<number>()
      areaStores.add(storeId)
      storeIdsByArea.set(areaId, areaStores)
    }

    for (const [storeId, group] of storeGroups.entries()) {
      group.billCount = billIdsByStore.get(storeId)?.size ?? 0
    }
    for (const [areaId, group] of areaGroups.entries()) {
      group.billCount = billIdsByArea.get(areaId)?.size ?? 0
      group.storeCount = storeIdsByArea.get(areaId)?.size ?? 0
    }

    const roundStore = (store: ProductReportStore): ProductReportStore => ({
      ...store,
      quantity: money(store.quantity),
      amount: money(store.amount),
      pendingAmount: money(store.pendingAmount),
      profit: money(store.profit)
    })
    const roundArea = (area: ProductReportArea): ProductReportArea => ({
      ...area,
      quantity: money(area.quantity),
      amount: money(area.amount),
      pendingAmount: money(area.pendingAmount),
      profit: money(area.profit)
    })

    const totalAmount = rows.reduce((sum, row) => sum + Number(row.line_total ?? 0), 0)
    const quantityTotal = rows.reduce((sum, row) => sum + Number(row.quantity ?? 0), 0)
    const profitAmount = rows.reduce((sum, row) => {
      const amount = Number(row.line_total ?? 0)
      const grossProfit = amount - Number(row.stock_quantity ?? 0) * Number(row.purchase_price ?? 0)
      return sum + grossProfit * paidRatioForBill(Number(row.bill_id))
    }, 0)
    const pendingAmount = rows.reduce((sum, row) => sum + pendingShareForLine(Number(row.bill_id), Number(row.line_total ?? 0)), 0)
    const storeRows = Array.from(storeGroups.values()).map(roundStore)

    return {
      item,
      range,
      billCount: bills.length,
      storeCount: storeGroups.size,
      areaCount: areaGroups.size,
      quantityTotal: money(quantityTotal),
      totalAmount: money(totalAmount),
      pendingAmount: money(pendingAmount),
      profitAmount: money(profitAmount),
      averageLineAmount: rows.length ? money(totalAmount / rows.length) : 0,
      averageUnitPrice: quantityTotal ? money(totalAmount / quantityTotal) : 0,
      topStores: [...storeRows].sort((a, b) => b.amount - a.amount),
      lowestStores: [...storeRows].sort((a, b) => a.amount - b.amount),
      topAreas: Array.from(areaGroups.values()).map(roundArea).sort((a, b) => b.amount - a.amount),
      timeline: Array.from(timelineGroups.values())
        .map((point) => ({
          label: point.label,
          amount: money(point.amount),
          profit: money(point.profit),
          quantity: money(point.quantity)
        }))
        .sort((a, b) => a.label.localeCompare(b.label)),
      statusSplit: Array.from(statusGroups.values()).map((point) => ({
        ...point,
        amount: money(point.amount)
      })),
      recentBills: bills
    }
  }

  createInventoryItem(input: InventoryItemInput): InventoryItem {
    if (!input.sku.trim()) throw new Error('SKU is required')
    if (!input.name.trim()) throw new Error('Item name is required')
    if (!input.unit.trim()) throw new Error('Unit is required')
    if (input.salePrice < 0) throw new Error('Sale price cannot be negative')
    if (input.purchasePrice < 0) throw new Error('Buying price cannot be negative')
    if ((input.secondarySalePrice ?? 0) < 0) throw new Error('Secondary sale price cannot be negative')
    if (input.secondaryUnit?.trim() && !input.conversionQuantity) throw new Error('Conversion quantity is required for secondary unit')
    if (input.openingStock < 0) throw new Error('Opening stock cannot be negative')
    this.db
      .prepare('INSERT OR IGNORE INTO units (name, created_at) VALUES (?, ?)')
      .run(input.unit.trim(), now())
    if (input.secondaryUnit?.trim()) {
      this.db.prepare('INSERT OR IGNORE INTO units (name, created_at) VALUES (?, ?)').run(input.secondaryUnit.trim(), now())
    }
    this.syncProductOrdering()
    const productType = input.productType?.trim() || null
    const normalizedType = this.productTypeName(productType)
    const maxSortOrder = this.db
      .prepare("SELECT COALESCE(MAX(sort_order), -1) AS value FROM items WHERE COALESCE(NULLIF(TRIM(product_type), ''), 'Uncategorized') = ?")
      .get(normalizedType) as { value: number }

    const create = this.db.transaction(() => {
      this.db.prepare('INSERT OR IGNORE INTO product_type_orders (type_name, sort_order) VALUES (?, (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM product_type_orders))').run(normalizedType)
      const result = this.db
        .prepare(
          `INSERT INTO items (
             sku, name, item_code, product_type, unit, secondary_unit, conversion_quantity, hsn_sac,
             sale_price, purchase_price, secondary_sale_price, sort_order, created_at
           )
           VALUES (
             @sku, @name, @itemCode, @productType, @unit, @secondaryUnit, @conversionQuantity, @hsnSac,
             @salePrice, @purchasePrice, @secondarySalePrice, @sortOrder, @createdAt
           )`
        )
        .run({
          sku: input.sku.trim(),
          name: input.name.trim(),
          itemCode: input.itemCode?.trim() || null,
          productType,
          unit: input.unit.trim(),
          secondaryUnit: input.secondaryUnit?.trim() || null,
          conversionQuantity: input.secondaryUnit?.trim() ? Number(input.conversionQuantity ?? 0) : 0,
          hsnSac: input.hsnSac?.trim() || null,
          salePrice: input.salePrice,
          purchasePrice: input.purchasePrice,
          secondarySalePrice: input.secondaryUnit?.trim() ? Number(input.secondarySalePrice ?? 0) : 0,
          sortOrder: Number(maxSortOrder.value) + 1,
          createdAt: now()
        })
      const itemId = Number(result.lastInsertRowid)
      this.db.prepare('INSERT INTO stock (item_id, quantity) VALUES (?, ?)').run(itemId, input.openingStock)
      if (input.openingStock > 0) {
        this.db
          .prepare(
            `INSERT INTO stock_movements (item_id, type, quantity, reason, created_at)
             VALUES (?, 'IN', ?, 'Opening stock', ?)`
          )
          .run(itemId, input.openingStock, now())
      }
      return itemId
    })

    const itemId = create()
    const item = this.listInventory().find((item) => item.id === itemId)!
    this.logActivity({
      action: 'create',
      entityType: 'Product',
      entityId: item.id,
      entityLabel: `${item.sku} - ${item.name}`,
      details: `Opening stock ${item.quantity} ${item.unit}`
    })
    return item
  }

  updateInventoryItem(id: number, input: Omit<InventoryItemInput, 'openingStock'>): InventoryItem {
    if (!input.sku.trim()) throw new Error('SKU is required')
    if (!input.name.trim()) throw new Error('Item name is required')
    if (!input.unit.trim()) throw new Error('Unit is required')
    if (input.salePrice < 0) throw new Error('Sale price cannot be negative')
    if (input.purchasePrice < 0) throw new Error('Buying price cannot be negative')
    if ((input.secondarySalePrice ?? 0) < 0) throw new Error('Secondary sale price cannot be negative')
    if (input.secondaryUnit?.trim() && !input.conversionQuantity) throw new Error('Conversion quantity is required for secondary unit')

    this.db.prepare('INSERT OR IGNORE INTO units (name, created_at) VALUES (?, ?)').run(input.unit.trim(), now())
    if (input.secondaryUnit?.trim()) {
      this.db.prepare('INSERT OR IGNORE INTO units (name, created_at) VALUES (?, ?)').run(input.secondaryUnit.trim(), now())
    }
    this.db.prepare('INSERT OR IGNORE INTO product_type_orders (type_name, sort_order) VALUES (?, (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM product_type_orders))').run(this.productTypeName(input.productType))
    const before = this.listInventory().find((item) => item.id === id)
    const result = this.db
      .prepare(
        `UPDATE items
         SET sku = @sku,
             name = @name,
             item_code = @itemCode,
             product_type = @productType,
             unit = @unit,
             secondary_unit = @secondaryUnit,
             conversion_quantity = @conversionQuantity,
             hsn_sac = @hsnSac,
             sale_price = @salePrice,
             purchase_price = @purchasePrice,
             secondary_sale_price = @secondarySalePrice
         WHERE id = @id`
      )
      .run({
        id,
        sku: input.sku.trim(),
        name: input.name.trim(),
        itemCode: input.itemCode?.trim() || null,
        productType: input.productType?.trim() || null,
        unit: input.unit.trim(),
        secondaryUnit: input.secondaryUnit?.trim() || null,
        conversionQuantity: input.secondaryUnit?.trim() ? Number(input.conversionQuantity ?? 0) : 0,
        hsnSac: input.hsnSac?.trim() || null,
        salePrice: input.salePrice,
        purchasePrice: input.purchasePrice,
        secondarySalePrice: input.secondaryUnit?.trim() ? Number(input.secondarySalePrice ?? 0) : 0
      })
    if (result.changes === 0) throw new Error('Item not found')
    const item = this.listInventory().find((item) => item.id === id)!
    this.logActivity({
      action: 'update',
      entityType: 'Product',
      entityId: item.id,
      entityLabel: `${item.sku} - ${item.name}`,
      details: before ? `Updated from ${before.sku} - ${before.name}` : 'Product updated'
    })
    return item
  }

  deleteInventoryItem(id: number): void {
    const item = this.listInventory().find((entry) => entry.id === id)
    if (!item) throw new Error('Item not found')

    this.db.transaction(() => {
      this.db.prepare('DELETE FROM bill_items WHERE item_id = ?').run(id)
      this.db.prepare('DELETE FROM stock_movements WHERE item_id = ?').run(id)
      this.db.prepare('DELETE FROM stock WHERE item_id = ?').run(id)
      this.db.prepare('DELETE FROM items WHERE id = ?').run(id)
      this.logActivity({
        action: 'delete',
        entityType: 'Product',
        entityId: id,
        entityLabel: `${item.sku} - ${item.name}`,
        details: `Deleted product and related stock entries`
      })
    })()
  }

  adjustStock(itemId: number, quantity: number, reason: string): InventoryItem {
    if (!Number.isFinite(quantity) || quantity === 0) throw new Error('Adjustment quantity is required')
    const item = this.db.prepare('SELECT id FROM items WHERE id = ?').get(itemId)
    if (!item) throw new Error('Item not found')

    this.db.transaction(() => {
      const current = this.db.prepare('SELECT quantity FROM stock WHERE item_id = ?').get(itemId) as
        | { quantity: number }
        | undefined
      const nextQuantity = Number(current?.quantity ?? 0) + quantity
      if (nextQuantity < 0) throw new Error('Stock cannot go below zero')
      this.db.prepare('UPDATE stock SET quantity = ? WHERE item_id = ?').run(nextQuantity, itemId)
      this.db
        .prepare(
          `INSERT INTO stock_movements (item_id, type, quantity, reason, created_at)
           VALUES (?, 'ADJUSTMENT', ?, ?, ?)`
        )
        .run(itemId, quantity, reason.trim() || 'Manual adjustment', now())
    })()

    const updated = this.listInventory().find((item) => item.id === itemId)!
    this.logActivity({
      action: 'update',
      entityType: 'Stock',
      entityId: itemId,
      entityLabel: `${updated.sku} - ${updated.name}`,
      details: `Adjusted by ${quantity} ${updated.unit}. ${reason.trim() || 'Manual adjustment'}`
    })
    return updated
  }

  createPurchase(input: CreatePurchaseInput): PurchaseDetails {
    const purchaseDate = input.purchaseDate || toLocalDate()
    const lines = (input.items ?? []).filter((line) => line.itemId && Number(line.quantity) > 0)
    if (!lines.length) throw new Error('Add at least one purchased product')

    const inventory = new Map(this.listInventory().map((item) => [item.id, item]))
    for (const line of lines) {
      const item = inventory.get(line.itemId)
      if (!item) throw new Error('Purchase item not found')
      if (!Number.isFinite(Number(line.quantity)) || Number(line.quantity) <= 0) throw new Error(`Quantity must be greater than zero for ${item.name}`)
      if (!Number.isFinite(Number(line.unitPrice)) || Number(line.unitPrice) < 0) throw new Error(`Buying price cannot be negative for ${item.name}`)
    }

    const create = this.db.transaction(() => {
      const subtotal = money(lines.reduce((sum, line) => sum + Number(line.quantity) * Number(line.unitPrice), 0))
      const result = this.db
        .prepare(
          `INSERT INTO purchases (
            supplier_name, supplier_phone, supplier_gst, supplier_address, invoice_number,
            purchase_date, subtotal, total_amount, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          input.supplierName?.trim() || null,
          input.supplierPhone?.trim() || null,
          input.supplierGst?.trim() || null,
          input.supplierAddress?.trim() || null,
          input.invoiceNumber?.trim() || null,
          purchaseDate,
          subtotal,
          subtotal,
          input.notes?.trim() || null,
          now()
        )
      const purchaseId = Number(result.lastInsertRowid)

      for (const line of lines) {
        const item = inventory.get(line.itemId)!
        const quantity = money(Number(line.quantity))
        const unitPrice = money(Number(line.unitPrice))
        const lineTotal = money(quantity * unitPrice)
        this.db
          .prepare(
            `INSERT INTO purchase_items (purchase_id, item_id, quantity, unit_price, line_total)
             VALUES (?, ?, ?, ?, ?)`
          )
          .run(purchaseId, line.itemId, quantity, unitPrice, lineTotal)
        this.db
          .prepare(
            `INSERT INTO stock (item_id, quantity)
             VALUES (?, ?)
             ON CONFLICT(item_id) DO UPDATE SET quantity = quantity + excluded.quantity`
          )
          .run(line.itemId, quantity)
        this.db.prepare('UPDATE items SET purchase_price = ? WHERE id = ?').run(unitPrice, line.itemId)
        this.db
          .prepare(
            `INSERT INTO stock_movements (
              item_id, type, quantity, reason, reference_type, reference_id, created_at
            ) VALUES (?, 'IN', ?, ?, 'purchase', ?, ?)`
          )
          .run(line.itemId, quantity, `Purchase${input.invoiceNumber?.trim() ? ` ${input.invoiceNumber.trim()}` : ''}`, purchaseId, now())
        inventory.set(line.itemId, { ...item, purchasePrice: unitPrice, quantity: item.quantity + quantity })
      }

      return purchaseId
    })

    const purchaseId = create()
    const purchase = this.getPurchaseDetails(purchaseId)
    this.logActivity({
      action: 'create',
      entityType: 'Purchase',
      entityId: purchase.id,
      entityLabel: purchase.invoiceNumber || `Purchase #${purchase.id}`,
      details: `${purchase.items.length} item${purchase.items.length === 1 ? '' : 's'}, total ${money(purchase.totalAmount)}`
    })
    return purchase
  }

  listPurchases(startDate?: string, endDate?: string): Purchase[] {
    const start = startDate || '0000-01-01'
    const end = endDate || '9999-12-31'
    return (this.db
      .prepare(
        `SELECT *
         FROM purchases
         WHERE date(purchase_date) BETWEEN date(?) AND date(?)
         ORDER BY date(purchase_date) DESC, id DESC`
      )
      .all(start, end) as Row[]).map(purchaseRow)
  }

  getPurchaseDetails(purchaseId: number): PurchaseDetails {
    const purchase = this.db.prepare('SELECT * FROM purchases WHERE id = ?').get(purchaseId) as Row | undefined
    if (!purchase) throw new Error('Purchase not found')
    const items = (this.db
      .prepare(
        `SELECT
           purchase_items.*,
           items.sku,
           items.name,
           items.item_code,
           items.product_type,
           items.unit
         FROM purchase_items
         JOIN items ON items.id = purchase_items.item_id
         WHERE purchase_items.purchase_id = ?
         ORDER BY purchase_items.id`
      )
      .all(purchaseId) as Row[]).map(purchaseItemRow)
    return { ...purchaseRow(purchase), items }
  }

  deletePurchase(purchaseId: number): void {
    const purchase = this.getPurchaseDetails(purchaseId)
    this.db.transaction(() => {
      for (const item of purchase.items) {
        this.db
          .prepare(
            `INSERT INTO stock (item_id, quantity)
             VALUES (?, ?)
             ON CONFLICT(item_id) DO UPDATE SET quantity = quantity - excluded.quantity`
          )
          .run(item.itemId, item.quantity)
      }
      this.db.prepare("DELETE FROM stock_movements WHERE reference_type = 'purchase' AND reference_id = ?").run(purchaseId)
      this.db.prepare('DELETE FROM purchases WHERE id = ?').run(purchaseId)
      this.logActivity({
        action: 'delete',
        entityType: 'Purchase',
        entityId: purchaseId,
        entityLabel: purchase.invoiceNumber || `Purchase #${purchaseId}`,
        details: `Deleted purchase and reversed ${purchase.items.length} stock line${purchase.items.length === 1 ? '' : 's'}`
      })
    })()
  }

  listBillingDrafts(): BillingDraftRecord[] {
    return (this.db
      .prepare('SELECT * FROM billing_drafts ORDER BY datetime(created_at) DESC, id DESC LIMIT 30')
      .all() as Row[]).map(billingDraftRow)
  }

  saveBillingDraft(input: BillingDraftInput): BillingDraftRecord {
    const label = input.label.trim() || 'Billing draft'
    const payload = input.payload.trim()
    if (!payload) throw new Error('Draft payload is required')

    const result = this.db
      .prepare(
        `INSERT INTO billing_drafts (label, total, payload, created_at)
         VALUES (@label, @total, @payload, @createdAt)`
      )
      .run({
        label,
        total: Number(input.total || 0),
        payload,
        createdAt: now()
      })

    const draft = billingDraftRow(this.db.prepare('SELECT * FROM billing_drafts WHERE id = ?').get(result.lastInsertRowid) as Row)
    this.logActivity({
      action: 'create',
      entityType: 'Billing Draft',
      entityId: draft.id,
      entityLabel: draft.label,
      details: `Draft total ${money(draft.total)}`
    })
    return draft
  }

  deleteBillingDraft(id: number): void {
    const draft = this.db.prepare('SELECT label FROM billing_drafts WHERE id = ?').get(id) as { label: string } | undefined
    this.db.prepare('DELETE FROM billing_drafts WHERE id = ?').run(id)
    if (draft) this.logActivity({ action: 'delete', entityType: 'Billing Draft', entityId: id, entityLabel: draft.label })
  }

  createBill(input: CreateBillInput): BillBatchResult {
    if (input.taxRate < 0) throw new Error('Tax rate cannot be negative')

    const billDate = input.billDate || toLocalDate()
    const drafts = this.resolveBillDrafts(input)
    const inventory = new Map(this.listInventory().map((item) => [item.id, item]))
    const requiredStock = new Map<number, number>()

    for (const draft of drafts) {
      if (!draft.items.length) throw new Error(`Add at least one item for ${draft.store.name}`)
      if (draft.paidAmount < 0) throw new Error(`Paid amount cannot be negative for ${draft.store.name}`)
      if (draft.replacementQuantity < 0) throw new Error(`Replacement quantity cannot be negative for ${draft.store.name}`)

      for (const line of draft.items) {
        if (!line.itemId) throw new Error(`Select an item for ${draft.store.name}`)
        if (line.quantity <= 0) throw new Error(`Item quantity must be greater than zero for ${draft.store.name}`)
        if (line.unitPrice < 0) throw new Error(`Item price cannot be negative for ${draft.store.name}`)
        const item = inventory.get(line.itemId)
        if (!item) throw new Error('Bill item not found')
        const stockQuantity = stockQuantityForLine(item, line)
        requiredStock.set(line.itemId, (requiredStock.get(line.itemId) ?? 0) + stockQuantity)
      }
    }

    for (const [itemId, quantity] of requiredStock.entries()) {
      const item = inventory.get(itemId)!
      if (item.quantity < quantity) {
        throw new Error(`Insufficient stock for ${item.name}. Required ${quantity}, available ${item.quantity}.`)
      }
    }

    const create = this.db.transaction(() => {
      const includeAmountSummary = input.mode === 'Legion' ? input.includeAmountSummary !== false : false
      const includeProductSummary = input.mode === 'Legion' ? input.includeProductSummary !== false : false
      const batchResult = this.db
        .prepare(
          `INSERT INTO bill_batches (
            area_id, type, bill_date, include_amount_summary, include_product_summary, created_at
          ) VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(
          input.mode === 'Legion' ? input.areaId ?? null : null,
          input.mode,
          billDate,
          includeAmountSummary ? 1 : 0,
          includeProductSummary ? 1 : 0,
          now()
        )
      const batchId = Number(batchResult.lastInsertRowid)
      const billIds: number[] = []
      let nextSeq = this.nextBillSequence()

      for (const draft of drafts) {
        const subtotal = money(draft.items.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0))
        const taxAmount = money((subtotal * input.taxRate) / 100)
        const totalAmount = money(subtotal + taxAmount)
        if (draft.paidAmount > totalAmount) throw new Error(`Paid amount exceeds total for ${draft.store.name}`)

        const status = billStatus(draft.paidAmount, totalAmount)
        const billNumber = this.formatBillNumber(nextSeq++)
        const billResult = this.db
          .prepare(
            `INSERT INTO bills (
              batch_id, store_id, bill_number, bill_date, subtotal, tax_amount, total_amount,
              paid_amount, status, expected_payment_date, notes, replacement_name, replacement_quantity,
              replacement_unit, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            batchId,
            draft.store.id,
            billNumber,
            billDate,
            subtotal,
            taxAmount,
            totalAmount,
            draft.paidAmount,
            status,
            draft.expectedPaymentDate || null,
            draft.notes?.trim() || null,
            null,
            draft.replacementQuantity || 0,
            draft.replacementUnit?.trim() || null,
            now()
          )
        const billId = Number(billResult.lastInsertRowid)
        billIds.push(billId)

        for (const line of draft.items) {
          const item = inventory.get(line.itemId)!
          const billedUnit = line.saleUnit || item.unit
          const stockQuantity = stockQuantityForLine(item, line)
          const lineTotal = money(line.quantity * line.unitPrice)
          this.db
            .prepare(
              `INSERT INTO bill_items (bill_id, item_id, quantity, stock_quantity, billed_unit, unit_price, line_total)
               VALUES (?, ?, ?, ?, ?, ?, ?)`
            )
            .run(billId, line.itemId, line.quantity, stockQuantity, billedUnit, line.unitPrice, lineTotal)
          this.db
            .prepare('UPDATE stock SET quantity = quantity - ? WHERE item_id = ?')
            .run(stockQuantity, line.itemId)
          this.db
            .prepare(
              `INSERT INTO stock_movements (
                item_id, type, quantity, reason, reference_type, reference_id, created_at
              ) VALUES (?, 'OUT', ?, 'Bill generated', 'bill', ?, ?)`
            )
            .run(line.itemId, stockQuantity, billId, now())
        }

        if (draft.paidAmount > 0) {
          this.db
            .prepare(
              `INSERT INTO payments (bill_id, amount, payment_date, method, notes, created_at)
               VALUES (?, ?, ?, 'Opening bill payment', ?, ?)`
            )
            .run(billId, draft.paidAmount, billDate, draft.notes?.trim() || null, now())
        }

        this.db
          .prepare(
            `INSERT INTO payment_history (bill_id, old_status, new_status, expected_payment_date, notes, created_at)
             VALUES (?, NULL, ?, ?, 'Bill created', ?)`
          )
          .run(billId, status, draft.expectedPaymentDate || null, now())
      }

      const total = this.db
        .prepare(`SELECT COALESCE(SUM(total_amount), 0) AS total FROM bills WHERE batch_id = ?`)
        .get(batchId) as { total: number }
      this.logActivity({
        action: 'create',
        entityType: input.mode === 'Legion' ? 'Legion Bill' : 'Single Bill',
        entityId: batchId,
        entityLabel: input.mode === 'Legion' ? `Legion batch #${batchId}` : `Single bill #${billIds[0] ?? batchId}`,
        details: `${billIds.length} bill${billIds.length === 1 ? '' : 's'} created, total ${money(Number(total.total || 0))}`
      })
      return { batchId, mode: input.mode, billIds }
    })

    return create()
  }

  listBills(): Bill[] {
    return (
      this.db
        .prepare(
          `SELECT bills.*, bill_batches.type AS batch_type, stores.name AS store_name, stores.phone AS store_phone, stores.address AS store_address, areas.name AS area_name
           FROM bills
           LEFT JOIN bill_batches ON bill_batches.id = bills.batch_id
           JOIN stores ON stores.id = bills.store_id
           JOIN areas ON areas.id = stores.area_id
           ORDER BY bills.created_at DESC, bills.id DESC
           LIMIT 250`
        )
        .all() as Row[]
    ).map(billRow)
  }

  deleteBill(billId: number): void {
    const bill = this.db.prepare('SELECT id, batch_id, bill_number, total_amount FROM bills WHERE id = ?').get(billId) as
      | { id: number; batch_id: number | null; bill_number: string; total_amount: number }
      | undefined
    if (!bill) throw new Error('Bill not found')
    this.db.transaction(() => {
      this.deleteBillData(billId)
      if (bill.batch_id) this.deleteEmptyBatch(bill.batch_id)
      this.logActivity({
        action: 'delete',
        entityType: 'Bill',
        entityId: billId,
        entityLabel: bill.bill_number,
        details: `Deleted bill total ${money(Number(bill.total_amount || 0))}`
      })
    })()
  }

  deleteSalesGroup(batchId: number): void {
    const batch = this.db.prepare('SELECT id FROM bill_batches WHERE id = ?').get(batchId)
    if (!batch) throw new Error('Sales group not found')
    const bills = this.db.prepare('SELECT id, bill_number, total_amount FROM bills WHERE batch_id = ?').all(batchId) as Array<{ id: number; bill_number: string; total_amount: number }>
    this.db.transaction(() => {
      for (const bill of bills) {
        this.deleteBillData(bill.id)
      }
      this.db.prepare('DELETE FROM bill_batches WHERE id = ?').run(batchId)
      const total = bills.reduce((sum, bill) => sum + Number(bill.total_amount || 0), 0)
      this.logActivity({
        action: 'delete',
        entityType: 'Sales Group',
        entityId: batchId,
        entityLabel: `Batch #${batchId}`,
        details: `Deleted ${bills.length} bill${bills.length === 1 ? '' : 's'}, total ${money(total)}`
      })
    })()
  }

  regenerateBillPricing(billId: number): BillDetails {
    const bill = this.getBillDetails(billId)
    const inventory = new Map(this.listInventory().map((item) => [item.id, item]))
    const taxRate = Number(this.getInvoiceSettings().cgstRate || 0) + Number(this.getInvoiceSettings().sgstRate || 0)

    this.db.transaction(() => {
      let subtotal = 0
      for (const line of bill.items) {
        const item = inventory.get(line.itemId)
        if (!item) throw new Error(`Current item rate not found for ${line.name}`)
        const unitPrice = money(currentRateForBillItem(item, line.unit))
        const lineTotal = money(line.quantity * unitPrice)
        subtotal = money(subtotal + lineTotal)
        this.db
          .prepare('UPDATE bill_items SET unit_price = ?, line_total = ? WHERE id = ?')
          .run(unitPrice, lineTotal, line.id)
      }

      const taxAmount = money((subtotal * taxRate) / 100)
      const totalAmount = money(subtotal + taxAmount)
      const nextStatus = billStatus(bill.paidAmount, totalAmount)
      this.db
        .prepare(
          `UPDATE bills
           SET subtotal = ?, tax_amount = ?, total_amount = ?, status = ?
           WHERE id = ?`
        )
        .run(subtotal, taxAmount, totalAmount, nextStatus, billId)

      if (bill.status !== nextStatus) {
        this.db
          .prepare(
            `INSERT INTO payment_history (bill_id, old_status, new_status, expected_payment_date, notes, created_at)
             VALUES (?, ?, ?, ?, 'Bill regenerated with current rates', ?)`
          )
          .run(billId, bill.status, nextStatus, bill.expectedPaymentDate, now())
      }

      this.logActivity({
        action: 'update',
        entityType: 'Bill',
        entityId: billId,
        entityLabel: bill.billNumber,
        details: `Regenerated with current rates, total ${money(totalAmount)}`
      })
    })()

    return this.getBillDetails(billId)
  }

  regenerateSalesGroupPricing(batchId: number): SalesGroupDetails {
    const billIds = (this.db.prepare('SELECT id FROM bills WHERE batch_id = ? ORDER BY id').all(batchId) as Array<{ id: number }>).map((bill) => bill.id)
    if (!billIds.length) throw new Error('Sales group has no bills')
    for (const billId of billIds) this.regenerateBillPricing(billId)
    this.logActivity({
      action: 'update',
      entityType: 'Sales Group',
      entityId: batchId,
      entityLabel: `Batch #${batchId}`,
      details: `Regenerated ${billIds.length} bill${billIds.length === 1 ? '' : 's'} with current rates`
    })
    return this.getSalesGroupDetails(batchId)
  }

  getSalesSummary(startDate?: string, endDate?: string): SalesSummary {
    const start = startDate || '0000-01-01'
    const end = endDate || '9999-12-31'
    const rows = (
      this.db
        .prepare(
          `SELECT
             bills.*,
             bill_batches.type AS batch_type,
             stores.name AS store_name,
             stores.phone AS store_phone,
             stores.address AS store_address,
             areas.name AS area_name,
             COALESCE(SUM(bill_items.quantity), 0) AS quantity_total,
             COALESCE(SUM(bill_items.line_total - (bill_items.stock_quantity * items.purchase_price)), 0) AS gross_profit,
             COUNT(bill_items.id) AS item_count
           FROM bills
           LEFT JOIN bill_batches ON bill_batches.id = bills.batch_id
           JOIN stores ON stores.id = bills.store_id
           JOIN areas ON areas.id = stores.area_id
           LEFT JOIN bill_items ON bill_items.bill_id = bills.id
           LEFT JOIN items ON items.id = bill_items.item_id
           WHERE date(bills.bill_date) BETWEEN date(?) AND date(?)
           GROUP BY bills.id
           ORDER BY bills.bill_date DESC, bills.id DESC`
        )
        .all(start, end) as Row[]
    ).map((row) => ({
      ...billRow(row),
      quantityTotal: Number(row.quantity_total ?? 0),
      profitAmount: Number(row.total_amount) > 0 ? money(Number(row.gross_profit ?? 0) * Math.min(Number(row.paid_amount ?? 0), Number(row.total_amount)) / Number(row.total_amount)) : 0,
      itemCount: Number(row.item_count ?? 0)
    }))

    return {
      rows,
      amountTotal: money(rows.reduce((sum, row) => sum + row.totalAmount, 0)),
      quantityTotal: money(rows.reduce((sum, row) => sum + row.quantityTotal, 0)),
      profitTotal: money(rows.reduce((sum, row) => sum + row.profitAmount, 0))
    }
  }

  getSalesGroupSummary(startDate?: string, endDate?: string): SalesGroupSummary {
    const start = startDate || '0000-01-01'
    const end = endDate || '9999-12-31'
    const quantityForBatch = this.db.prepare(
      `SELECT COALESCE(SUM(bill_items.quantity), 0) AS quantity_total
       FROM bills
       JOIN bill_items ON bill_items.bill_id = bills.id
       WHERE bills.batch_id = ?`
    )
    const profitForBatch = this.db.prepare(
      `WITH bill_profit AS (
         SELECT
           bills.id AS bill_id,
           bills.total_amount,
           bills.paid_amount,
           COALESCE(SUM(bill_items.line_total - (bill_items.stock_quantity * items.purchase_price)), 0) AS gross_profit
         FROM bills
         LEFT JOIN bill_items ON bill_items.bill_id = bills.id
         LEFT JOIN items ON items.id = bill_items.item_id
         WHERE bills.batch_id = ?
         GROUP BY bills.id
       )
       SELECT COALESCE(SUM(
         CASE
           WHEN total_amount > 0 THEN gross_profit * MIN(paid_amount, total_amount) / total_amount
           ELSE 0
         END
       ), 0) AS profit_amount
       FROM bill_profit`
    )
    const rows = this.db
      .prepare(
        `SELECT
           bill_batches.id AS batch_id,
           bill_batches.type AS batch_type,
           bill_batches.bill_date AS batch_bill_date,
           batch_areas.name AS batch_area_name,
           MIN(store_areas.name) AS first_area_name,
           COUNT(bills.id) AS bill_count,
           GROUP_CONCAT(bills.bill_number, ', ') AS bill_numbers,
           COALESCE(SUM(bills.total_amount), 0) AS total_amount,
           COALESCE(SUM(bills.paid_amount), 0) AS paid_amount,
           COALESCE(SUM(bills.total_amount - bills.paid_amount), 0) AS pending_amount,
           SUM(CASE WHEN bills.status = 'Paid' THEN 1 ELSE 0 END) AS paid_count,
           SUM(CASE WHEN bills.status = 'Pending' THEN 1 ELSE 0 END) AS pending_count,
           SUM(CASE WHEN bills.status = 'Partial' THEN 1 ELSE 0 END) AS partial_count,
           bill_batches.include_amount_summary,
           bill_batches.include_product_summary
         FROM bill_batches
         JOIN bills ON bills.batch_id = bill_batches.id
         JOIN stores ON stores.id = bills.store_id
         JOIN areas store_areas ON store_areas.id = stores.area_id
         LEFT JOIN areas batch_areas ON batch_areas.id = bill_batches.area_id
         WHERE date(bill_batches.bill_date) BETWEEN date(?) AND date(?)
         GROUP BY bill_batches.id
         ORDER BY bill_batches.bill_date DESC, bill_batches.id DESC`
      )
      .all(start, end) as Row[]

    const groups = rows.map((row) => {
      const batchId = Number(row.batch_id)
      const billCount = Number(row.bill_count)
      const statusCounts = [
        { status: 'Paid' as BillStatus, count: Number(row.paid_count ?? 0) },
        { status: 'Pending' as BillStatus, count: Number(row.pending_count ?? 0) },
        { status: 'Partial' as BillStatus, count: Number(row.partial_count ?? 0) }
      ].filter((entry) => entry.count > 0)
      const quantity = quantityForBatch.get(batchId) as Row | undefined
      const profit = profitForBatch.get(batchId) as Row | undefined
      const type = row.batch_type as BillMode

      return {
        batchId,
        type,
        billDate: String(row.batch_bill_date),
        areaName: String(row.batch_area_name ?? row.first_area_name ?? '-'),
        billCount,
        billNumbers: String(row.bill_numbers ?? ''),
        totalAmount: Number(row.total_amount ?? 0),
        paidAmount: Number(row.paid_amount ?? 0),
        pendingAmount: Number(row.pending_amount ?? 0),
        profitAmount: Number(profit?.profit_amount ?? 0),
        quantityTotal: Number(quantity?.quantity_total ?? 0),
        status: statusCounts.length === 1 ? statusCounts[0].status : 'Mixed',
        ...batchPrintOptions(row)
      } satisfies SalesGroup
    })

    return {
      groups,
      amountTotal: money(groups.reduce((sum, group) => sum + group.totalAmount, 0)),
      quantityTotal: money(groups.reduce((sum, group) => sum + group.quantityTotal, 0)),
      profitTotal: money(groups.reduce((sum, group) => sum + group.profitAmount, 0))
    }
  }

  getSalesGroupDetails(batchId: number): SalesGroupDetails {
    const batch = this.db
      .prepare(
        `SELECT bill_batches.*, areas.name AS area_name
         FROM bill_batches
         LEFT JOIN areas ON areas.id = bill_batches.area_id
         WHERE bill_batches.id = ?`
      )
      .get(batchId) as Row | undefined
    if (!batch) throw new Error('Sales group not found')

    const bills = this.listBillsForBatch(batchId)
    if (!bills.length) throw new Error('Sales group has no bills')

    const statusSet = new Set(bills.map((bill) => bill.status))
    const type = batch.type as BillMode
    const quantityTotal = bills.reduce(
      (sum, bill) => sum + bill.items.reduce((itemSum, item) => itemSum + item.quantity, 0),
      0
    )
    const profit = this.db
      .prepare(
        `WITH bill_profit AS (
           SELECT
             bills.id AS bill_id,
             bills.total_amount,
             bills.paid_amount,
             COALESCE(SUM(bill_items.line_total - (bill_items.stock_quantity * items.purchase_price)), 0) AS gross_profit
           FROM bills
           LEFT JOIN bill_items ON bill_items.bill_id = bills.id
           LEFT JOIN items ON items.id = bill_items.item_id
           WHERE bills.batch_id = ?
           GROUP BY bills.id
         )
         SELECT COALESCE(SUM(
           CASE
             WHEN total_amount > 0 THEN gross_profit * MIN(paid_amount, total_amount) / total_amount
             ELSE 0
           END
         ), 0) AS profit_amount
         FROM bill_profit`
      )
      .get(batchId) as Row | undefined

    return {
      batchId,
      type,
      billDate: String(batch.bill_date),
      areaName: String(batch.area_name ?? bills[0].areaName),
      billCount: bills.length,
      billNumbers: bills.map((bill) => bill.billNumber).join(', '),
      totalAmount: money(bills.reduce((sum, bill) => sum + bill.totalAmount, 0)),
      paidAmount: money(bills.reduce((sum, bill) => sum + bill.paidAmount, 0)),
      pendingAmount: money(bills.reduce((sum, bill) => sum + bill.totalAmount - bill.paidAmount, 0)),
      profitAmount: money(Number(profit?.profit_amount ?? 0)),
      quantityTotal: money(quantityTotal),
      status: statusSet.size === 1 ? bills[0].status : 'Mixed',
      ...batchPrintOptions(batch),
      bills
    }
  }

  getBatchPrintOptions(batchId: number): { includeAmountSummary: boolean; includeProductSummary: boolean } {
    const batch = this.db
      .prepare('SELECT include_amount_summary, include_product_summary FROM bill_batches WHERE id = ?')
      .get(batchId) as Row | undefined
    if (!batch) throw new Error('Sales group not found')
    return batchPrintOptions(batch)
  }

  getBillDetails(billId: number): BillDetails {
    const bill = (
      this.db
        .prepare(
          `SELECT bills.*, bill_batches.type AS batch_type, stores.name AS store_name, stores.phone AS store_phone, stores.address AS store_address, areas.name AS area_name
           FROM bills
           LEFT JOIN bill_batches ON bill_batches.id = bills.batch_id
           JOIN stores ON stores.id = bills.store_id
           JOIN areas ON areas.id = stores.area_id
           WHERE bills.id = ?`
        )
        .get(billId) as Row | undefined
    )
    if (!bill) throw new Error('Bill not found')

    const items = (
      this.db
        .prepare(
          `SELECT
             bill_items.*,
             items.sku,
             items.name,
             items.item_code,
             items.product_type,
             COALESCE(bill_items.billed_unit, items.unit) AS unit,
             items.unit AS stock_unit,
             items.secondary_unit,
             items.conversion_quantity,
             items.hsn_sac,
             items.sort_order,
             COALESCE(product_type_orders.sort_order, 999999) AS product_type_sort_order
           FROM bill_items
           JOIN items ON items.id = bill_items.item_id
           LEFT JOIN product_type_orders ON product_type_orders.type_name = COALESCE(NULLIF(TRIM(items.product_type), ''), 'Uncategorized')
           WHERE bill_items.bill_id = ?
           ORDER BY COALESCE(product_type_orders.sort_order, 999999), items.sort_order, items.name, bill_items.id`
        )
        .all(billId) as Row[]
    ).map(billItemRow)

    return { ...billRow(bill), items }
  }

  listBillsForBatch(batchId: number): BillDetails[] {
    const bills = (
      this.db
        .prepare(
          `SELECT bills.id
           FROM bills
           WHERE bills.batch_id = ?
           ORDER BY bills.id`
        )
        .all(batchId) as Array<{ id: number }>
    ).map((row) => row.id)
    return bills.map((id) => this.getBillDetails(id))
  }

  recordPayment(input: PaymentInput): Bill {
    if (input.amount <= 0) throw new Error('Payment amount must be greater than zero')
    const bill = this.getBillDetails(input.billId)
    const nextPaid = money(bill.paidAmount + input.amount)
    if (nextPaid > bill.totalAmount) throw new Error('Payment exceeds remaining bill balance')
    const nextStatus = billStatus(nextPaid, bill.totalAmount)
    const expectedDate = input.expectedPaymentDate || bill.expectedPaymentDate

    this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO payments (bill_id, amount, payment_date, method, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(
          input.billId,
          input.amount,
          input.paymentDate || toLocalDate(),
          input.method?.trim() || null,
          input.notes?.trim() || null,
          now()
        )
      this.db
        .prepare(
          `UPDATE bills
           SET paid_amount = ?, status = ?, expected_payment_date = ?
           WHERE id = ?`
        )
        .run(nextPaid, nextStatus, expectedDate || null, input.billId)
      if (bill.status !== nextStatus || bill.expectedPaymentDate !== expectedDate) {
        this.db
          .prepare(
            `INSERT INTO payment_history (bill_id, old_status, new_status, expected_payment_date, notes, created_at)
             VALUES (?, ?, ?, ?, ?, ?)`
          )
          .run(input.billId, bill.status, nextStatus, expectedDate || null, input.notes?.trim() || null, now())
      }
    })()

    const updated = this.listBills().find((row) => row.id === input.billId)!
    this.logActivity({
      action: 'create',
      entityType: 'Payment',
      entityId: input.billId,
      entityLabel: updated.billNumber,
      details: `Recorded ${money(input.amount)} for ${updated.storeName}. Status ${nextStatus}`
    })
    return updated
  }

  adjustPaymentBalance(input: PaymentBalanceAdjustmentInput): Bill {
    const nextBalance = money(Number(input.balance))
    if (!Number.isFinite(nextBalance) || nextBalance < 0) throw new Error('Balance cannot be negative')

    const bill = this.getBillDetails(input.billId)
    const nextTotal = money(bill.paidAmount + nextBalance)
    const nextStatus = billStatus(bill.paidAmount, nextTotal)
    const note = input.notes?.trim() || 'Balance adjusted for returned products'

    this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE bills
           SET total_amount = ?, status = ?
           WHERE id = ?`
        )
        .run(nextTotal, nextStatus, input.billId)
      this.db
        .prepare(
          `INSERT INTO payment_history (bill_id, old_status, new_status, expected_payment_date, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(input.billId, bill.status, nextStatus, bill.expectedPaymentDate || null, note, now())
    })()

    const updated = this.listBills().find((row) => row.id === input.billId)!
    this.logActivity({
      action: 'update',
      entityType: 'Payment Balance',
      entityId: input.billId,
      entityLabel: updated.billNumber,
      details: `${note}. New balance ${money(Math.max(0, updated.totalAmount - updated.paidAmount))}`
    })
    return updated
  }

  getDashboardData(): DashboardData {
    const today = toLocalDate()
    const dueTomorrowDate = toLocalDate(addDays(new Date(), 1))
    const weekStart = toLocalDate(addDays(new Date(), -6))
    const currentDate = new Date()
    const weekStartDate = new Date(currentDate)
    weekStartDate.setDate(currentDate.getDate() - ((currentDate.getDay() + 6) % 7))
    const currentWeekStart = toLocalDate(weekStartDate)
    const weekEndDate = new Date(weekStartDate)
    weekEndDate.setDate(weekStartDate.getDate() + 6)
    const currentWeekEnd = toLocalDate(weekEndDate)
    const monthStartDate = new Date()
    monthStartDate.setDate(1)
    const monthStart = toLocalDate(monthStartDate)
    const monthEndDate = new Date(monthStartDate)
    monthEndDate.setMonth(monthEndDate.getMonth() + 1)
    monthEndDate.setDate(0)
    const monthEnd = toLocalDate(monthEndDate)
    const yearStartDate = new Date(currentDate.getFullYear(), 0, 1)
    const yearEndDate = new Date(currentDate.getFullYear(), 11, 31)
    const yearStart = toLocalDate(yearStartDate)
    const yearEnd = toLocalDate(yearEndDate)
    const profitBetween = (startDate: string, endDate: string): number => {
      const row = this.db
        .prepare(
          `WITH bill_profit AS (
             SELECT
               bill_items.bill_id,
               COALESCE(SUM(bill_items.line_total - (bill_items.stock_quantity * items.purchase_price)), 0) AS gross_profit
             FROM bill_items
             JOIN items ON items.id = bill_items.item_id
             GROUP BY bill_items.bill_id
           )
           SELECT COALESCE(SUM(
             CASE
               WHEN bills.total_amount > 0 THEN payments.amount * COALESCE(bill_profit.gross_profit, 0) / bills.total_amount
               ELSE 0
             END
           ), 0) AS total
           FROM payments
           JOIN bills ON bills.id = payments.bill_id
           LEFT JOIN bill_profit ON bill_profit.bill_id = bills.id
           WHERE date(payments.payment_date) BETWEEN date(?) AND date(?)`
        )
        .get(startDate, endDate) as { total: number }
      return Number(row.total)
    }

    const todaySales = this.db
      .prepare(`SELECT COALESCE(SUM(total_amount), 0) AS total FROM bills WHERE bill_date = ?`)
      .get(today) as { total: number }
    const weekSales = this.db
      .prepare(`SELECT COALESCE(SUM(total_amount), 0) AS total FROM bills WHERE date(bill_date) BETWEEN date(?) AND date(?)`)
      .get(currentWeekStart, currentWeekEnd) as { total: number }
    const monthSales = this.db
      .prepare(`SELECT COALESCE(SUM(total_amount), 0) AS total FROM bills WHERE date(bill_date) BETWEEN date(?) AND date(?)`)
      .get(monthStart, monthEnd) as { total: number }
    const yearSales = this.db
      .prepare(`SELECT COALESCE(SUM(total_amount), 0) AS total FROM bills WHERE date(bill_date) BETWEEN date(?) AND date(?)`)
      .get(yearStart, yearEnd) as { total: number }
    const todayProfit = this.db
      .prepare(
        `WITH bill_profit AS (
           SELECT
             bill_items.bill_id,
             COALESCE(SUM(bill_items.line_total - (bill_items.stock_quantity * items.purchase_price)), 0) AS gross_profit
           FROM bill_items
           JOIN items ON items.id = bill_items.item_id
           GROUP BY bill_items.bill_id
         )
         SELECT COALESCE(SUM(
           CASE
             WHEN bills.total_amount > 0 THEN payments.amount * COALESCE(bill_profit.gross_profit, 0) / bills.total_amount
             ELSE 0
           END
         ), 0) AS total
         FROM payments
         JOIN bills ON bills.id = payments.bill_id
         LEFT JOIN bill_profit ON bill_profit.bill_id = bills.id
         WHERE payments.payment_date = ?`
      )
      .get(today) as { total: number }
    const weekProfit = profitBetween(currentWeekStart, currentWeekEnd)
    const monthProfit = profitBetween(monthStart, monthEnd)
    const yearProfit = profitBetween(yearStart, yearEnd)
    const pendingCollections = this.db
      .prepare(`SELECT COALESCE(SUM(total_amount - paid_amount), 0) AS total FROM bills WHERE status IN ('Pending', 'Partial')`)
      .get() as { total: number }
    const dueTomorrow = (
      this.db
        .prepare(
          `SELECT bills.*, bill_batches.type AS batch_type, stores.name AS store_name, stores.phone AS store_phone, stores.address AS store_address, areas.name AS area_name
           FROM bills
           LEFT JOIN bill_batches ON bill_batches.id = bills.batch_id
           JOIN stores ON stores.id = bills.store_id
           JOIN areas ON areas.id = stores.area_id
           WHERE bills.status IN ('Pending', 'Partial')
             AND bills.expected_payment_date = ?
           ORDER BY areas.name, stores.name`
        )
        .all(dueTomorrowDate) as Row[]
    ).map(billRow)
    const lowStockItems = (
      this.db
        .prepare(
          `SELECT items.*, COALESCE(stock.quantity, 0) AS quantity
           FROM items
           LEFT JOIN stock ON stock.item_id = items.id
           WHERE COALESCE(stock.quantity, 0) <= 10
           ORDER BY quantity ASC, items.name
           LIMIT 8`
        )
        .all() as Row[]
    ).map(itemRow)
    const weeklyRows = this.db
      .prepare(
        `SELECT bill_date AS date, COALESCE(SUM(total_amount), 0) AS total
         FROM bills
         WHERE bill_date >= ?
         GROUP BY bill_date
         ORDER BY bill_date`
      )
      .all(weekStart) as Array<{ date: string; total: number }>
    const weeklyMap = new Map(weeklyRows.map((row) => [row.date, Number(row.total)]))
    const weeklySales = Array.from({ length: 7 }, (_, index) => {
      const date = toLocalDate(addDays(new Date(), index - 6))
      return { date, total: weeklyMap.get(date) ?? 0 }
    })

    return {
      todaySales: Number(todaySales.total),
      todayProfit: Number(todayProfit.total),
      weekSales: Number(weekSales.total),
      weekProfit,
      monthSales: Number(monthSales.total),
      monthProfit,
      yearSales: Number(yearSales.total),
      yearProfit,
      pendingCollections: Number(pendingCollections.total),
      dueTomorrow,
      lowStockItems,
      weeklySales,
      recentBills: this.listBills().slice(0, 8)
    }
  }

  getDashboardStoresAnalysis(range: DashboardAnalysisRange = '1m'): DashboardStoresAnalysis {
    const rangeStart = rangeStartDate(range)
    const dateWhere = rangeStart ? 'AND date(bills.bill_date) >= date(@rangeStart)' : ''
    const params = { rangeStart }
    const stores = this.listStores()
    const areas = this.listAreas()
    const bills = (this.db.prepare(
      `SELECT bills.*, bill_batches.type AS batch_type, stores.name AS store_name, stores.phone AS store_phone, stores.address AS store_address, areas.name AS area_name
       FROM bills
       LEFT JOIN bill_batches ON bill_batches.id = bills.batch_id
       JOIN stores ON stores.id = bills.store_id
       JOIN areas ON areas.id = stores.area_id
       WHERE 1 = 1 ${dateWhere}
       ORDER BY bills.bill_date DESC, bills.id DESC`
    ).all(params) as Row[]).map(billRow)
    const billLookup = new Map(bills.map((bill) => [bill.id, bill]))
    const itemRows = this.db.prepare(
      `SELECT bills.id AS bill_id, bills.bill_date, stores.id AS store_id, stores.area_id, bill_items.quantity, bill_items.stock_quantity, bill_items.line_total, items.purchase_price
       FROM bills
       JOIN stores ON stores.id = bills.store_id
       JOIN bill_items ON bill_items.bill_id = bills.id
       JOIN items ON items.id = bill_items.item_id
       WHERE 1 = 1 ${dateWhere}`
    ).all(params) as Row[]
    const paidRatio = (billId: number): number => {
      const bill = billLookup.get(billId)
      return bill && bill.totalAmount > 0 ? Math.min(bill.paidAmount, bill.totalAmount) / bill.totalAmount : 0
    }
    const profitByBill = new Map<number, number>()
    for (const row of itemRows) {
      const billId = Number(row.bill_id)
      profitByBill.set(billId, (profitByBill.get(billId) ?? 0) + Number(row.line_total ?? 0) - Number(row.stock_quantity ?? 0) * Number(row.purchase_price ?? 0))
    }
    const storeGroups = new Map<number, DashboardStoreAnalysisStore>()
    for (const store of stores) storeGroups.set(store.id, { id: store.id, name: store.name, areaName: store.areaName, type: store.type, totalAmount: 0, pendingAmount: 0, profitAmount: 0, quantityTotal: 0, billCount: 0 })
    const areaGroups = new Map<number, DashboardStoreAnalysisArea>()
    for (const area of areas) areaGroups.set(area.id, { id: area.id, name: area.name, storeCount: stores.filter((store) => store.areaId === area.id).length, activeStoreCount: 0, totalAmount: 0, pendingAmount: 0, profitAmount: 0, quantityTotal: 0, billCount: 0 })
    const activeStoresByArea = new Map<number, Set<number>>()
    for (const bill of bills) {
      const store = stores.find((entry) => entry.id === bill.storeId)
      const profit = (profitByBill.get(bill.id) ?? 0) * paidRatio(bill.id)
      const storeGroup = storeGroups.get(bill.storeId)
      if (storeGroup) {
        storeGroup.totalAmount += bill.totalAmount
        storeGroup.pendingAmount += bill.totalAmount - bill.paidAmount
        storeGroup.profitAmount += profit
        storeGroup.billCount += 1
      }
      if (store) {
        const areaGroup = areaGroups.get(store.areaId)
        if (areaGroup) {
          areaGroup.totalAmount += bill.totalAmount
          areaGroup.pendingAmount += bill.totalAmount - bill.paidAmount
          areaGroup.profitAmount += profit
          areaGroup.billCount += 1
        }
        const set = activeStoresByArea.get(store.areaId) ?? new Set<number>()
        set.add(store.id)
        activeStoresByArea.set(store.areaId, set)
      }
    }
    const timelineGroups = new Map<string, StoreReportTimelinePoint>()
    for (const bill of bills) {
      const label = range === '1m' ? bill.billDate : bill.billDate.slice(0, 7)
      const point = timelineGroups.get(label) ?? { label, amount: 0, profit: 0, quantity: 0 }
      point.amount += bill.totalAmount
      point.profit += (profitByBill.get(bill.id) ?? 0) * paidRatio(bill.id)
      timelineGroups.set(label, point)
    }
    for (const row of itemRows) {
      const storeGroup = storeGroups.get(Number(row.store_id))
      const areaGroup = areaGroups.get(Number(row.area_id))
      if (storeGroup) storeGroup.quantityTotal += Number(row.quantity ?? 0)
      if (areaGroup) areaGroup.quantityTotal += Number(row.quantity ?? 0)
      const label = range === '1m' ? String(row.bill_date) : String(row.bill_date).slice(0, 7)
      const point = timelineGroups.get(label) ?? { label, amount: 0, profit: 0, quantity: 0 }
      point.quantity += Number(row.quantity ?? 0)
      timelineGroups.set(label, point)
    }
    for (const [areaId, set] of activeStoresByArea.entries()) {
      const area = areaGroups.get(areaId)
      if (area) area.activeStoreCount = set.size
    }
    const statusSplit = Array.from(bills.reduce((map, bill) => {
      const current = map.get(bill.status) ?? { status: bill.status, count: 0, amount: 0 }
      current.count += 1
      current.amount += bill.totalAmount - bill.paidAmount
      map.set(bill.status, current)
      return map
    }, new Map<string, StoreReportStatusPoint>()).values()).map((entry) => ({ ...entry, amount: money(entry.amount) }))
    const storeRows = Array.from(storeGroups.values()).map((entry) => ({ ...entry, totalAmount: money(entry.totalAmount), pendingAmount: money(entry.pendingAmount), profitAmount: money(entry.profitAmount), quantityTotal: money(entry.quantityTotal) }))
    const areaRows = Array.from(areaGroups.values()).map((entry) => ({ ...entry, totalAmount: money(entry.totalAmount), pendingAmount: money(entry.pendingAmount), profitAmount: money(entry.profitAmount), quantityTotal: money(entry.quantityTotal) }))
    return {
      range,
      areaCount: areas.length,
      storeCount: stores.length,
      activeStoreCount: storeRows.filter((store) => store.billCount > 0).length,
      billCount: bills.length,
      totalAmount: money(bills.reduce((sum, bill) => sum + bill.totalAmount, 0)),
      pendingAmount: money(bills.reduce((sum, bill) => sum + bill.totalAmount - bill.paidAmount, 0)),
      profitAmount: money(bills.reduce((sum, bill) => sum + (profitByBill.get(bill.id) ?? 0) * paidRatio(bill.id), 0)),
      quantityTotal: money(itemRows.reduce((sum, row) => sum + Number(row.quantity ?? 0), 0)),
      highestAreas: [...areaRows].sort((a, b) => b.totalAmount - a.totalAmount),
      lowestAreas: [...areaRows].sort((a, b) => a.totalAmount - b.totalAmount),
      highestStores: [...storeRows].sort((a, b) => b.totalAmount - a.totalAmount),
      lowestStores: [...storeRows].sort((a, b) => a.totalAmount - b.totalAmount),
      timeline: Array.from(timelineGroups.values()).map((point) => ({ label: point.label, amount: money(point.amount), profit: money(point.profit), quantity: money(point.quantity) })).sort((a, b) => a.label.localeCompare(b.label)),
      statusSplit,
      recentBills: bills.slice(0, 10)
    }
  }

  getDashboardProductsAnalysis(range: DashboardAnalysisRange = '1m'): DashboardProductsAnalysis {
    const rangeStart = rangeStartDate(range)
    const dateWhere = rangeStart ? 'AND date(bills.bill_date) >= date(@rangeStart)' : ''
    const params = { rangeStart }
    const inventory = this.listInventory()
    const bills = (this.db.prepare(
      `SELECT bills.*, bill_batches.type AS batch_type, stores.name AS store_name, stores.phone AS store_phone, stores.address AS store_address, areas.name AS area_name
       FROM bills
       JOIN bill_items ON bill_items.bill_id = bills.id
       LEFT JOIN bill_batches ON bill_batches.id = bills.batch_id
       JOIN stores ON stores.id = bills.store_id
       JOIN areas ON areas.id = stores.area_id
       WHERE 1 = 1 ${dateWhere}
       GROUP BY bills.id
       ORDER BY bills.bill_date DESC, bills.id DESC`
    ).all(params) as Row[]).map(billRow)
    const billLookup = new Map(bills.map((bill) => [bill.id, bill]))
    const rows = this.db.prepare(
      `SELECT bills.id AS bill_id, bills.bill_date, stores.id AS store_id, stores.name AS store_name, bill_items.item_id, bill_items.quantity, bill_items.stock_quantity, bill_items.line_total, items.sku, items.item_code, items.name, items.product_type, items.purchase_price
       FROM bill_items
       JOIN bills ON bills.id = bill_items.bill_id
       JOIN stores ON stores.id = bills.store_id
       JOIN items ON items.id = bill_items.item_id
       WHERE 1 = 1 ${dateWhere}`
    ).all(params) as Row[]
    const paidRatio = (billId: number): number => {
      const bill = billLookup.get(billId)
      return bill && bill.totalAmount > 0 ? Math.min(bill.paidAmount, bill.totalAmount) / bill.totalAmount : 0
    }
    const pendingShare = (billId: number, lineTotal: number): number => {
      const bill = billLookup.get(billId)
      return bill && bill.totalAmount > 0 ? Math.max(0, bill.totalAmount - bill.paidAmount) * lineTotal / bill.totalAmount : 0
    }
    const productGroups = new Map<number, DashboardProductAnalysisItem>()
    for (const item of inventory) productGroups.set(item.id, { id: item.id, sku: item.sku, itemCode: item.itemCode, name: item.name, productType: item.productType, quantity: 0, amount: 0, pendingAmount: 0, profit: 0, storeCount: 0, billCount: 0 })
    const storesByProduct = new Map<number, Set<number>>()
    const billsByProduct = new Map<number, Set<number>>()
    const typeGroups = new Map<string, StoreReportItem>()
    const storeGroups = new Map<number, DashboardStoreAnalysisStore>()
    const timelineGroups = new Map<string, StoreReportTimelinePoint>()
    for (const row of rows) {
      const itemId = Number(row.item_id)
      const billId = Number(row.bill_id)
      const amount = Number(row.line_total ?? 0)
      const quantity = Number(row.quantity ?? 0)
      const profit = (amount - Number(row.stock_quantity ?? 0) * Number(row.purchase_price ?? 0)) * paidRatio(billId)
      const pendingAmount = pendingShare(billId, amount)
      const product = productGroups.get(itemId)
      if (product) {
        product.quantity += quantity
        product.amount += amount
        product.pendingAmount += pendingAmount
        product.profit += profit
      }
      const storeSet = storesByProduct.get(itemId) ?? new Set<number>()
      storeSet.add(Number(row.store_id))
      storesByProduct.set(itemId, storeSet)
      const billSet = billsByProduct.get(itemId) ?? new Set<number>()
      billSet.add(billId)
      billsByProduct.set(itemId, billSet)
      const type = String(row.product_type || 'Uncategorized')
      const typeGroup = typeGroups.get(type) ?? { sku: '', name: type, productType: type, quantity: 0, amount: 0, profit: 0 }
      typeGroup.quantity += quantity
      typeGroup.amount += amount
      typeGroup.profit += profit
      typeGroups.set(type, typeGroup)
      const storeId = Number(row.store_id)
      const storeGroup = storeGroups.get(storeId) ?? { id: storeId, name: String(row.store_name), areaName: '', type: 'Retail', totalAmount: 0, pendingAmount: 0, profitAmount: 0, quantityTotal: 0, billCount: 0 }
      storeGroup.totalAmount += amount
      storeGroup.pendingAmount += pendingAmount
      storeGroup.profitAmount += profit
      storeGroup.quantityTotal += quantity
      storeGroups.set(storeId, storeGroup)
      const label = range === '1m' ? String(row.bill_date) : String(row.bill_date).slice(0, 7)
      const point = timelineGroups.get(label) ?? { label, amount: 0, profit: 0, quantity: 0 }
      point.amount += amount
      point.profit += profit
      point.quantity += quantity
      timelineGroups.set(label, point)
    }
    const productRows = Array.from(productGroups.values()).map((item) => ({ ...item, quantity: money(item.quantity), amount: money(item.amount), pendingAmount: money(item.pendingAmount), profit: money(item.profit), storeCount: storesByProduct.get(item.id)?.size ?? 0, billCount: billsByProduct.get(item.id)?.size ?? 0 }))
    const statusSplit = Array.from(bills.reduce((map, bill) => {
      const current = map.get(bill.status) ?? { status: bill.status, count: 0, amount: 0 }
      current.count += 1
      current.amount += bill.totalAmount - bill.paidAmount
      map.set(bill.status, current)
      return map
    }, new Map<string, StoreReportStatusPoint>()).values()).map((entry) => ({ ...entry, amount: money(entry.amount) }))
    return {
      range,
      itemCount: inventory.length,
      activeItemCount: productRows.filter((item) => item.billCount > 0).length,
      billCount: bills.length,
      totalAmount: money(rows.reduce((sum, row) => sum + Number(row.line_total ?? 0), 0)),
      pendingAmount: money(productRows.reduce((sum, row) => sum + row.pendingAmount, 0)),
      profitAmount: money(productRows.reduce((sum, row) => sum + row.profit, 0)),
      quantityTotal: money(productRows.reduce((sum, row) => sum + row.quantity, 0)),
      highestProducts: [...productRows].sort((a, b) => b.amount - a.amount),
      lowestProducts: [...productRows].sort((a, b) => a.amount - b.amount),
      productTypes: Array.from(typeGroups.values()).map((entry) => ({ ...entry, quantity: money(entry.quantity), amount: money(entry.amount), profit: money(entry.profit) })).sort((a, b) => b.amount - a.amount),
      topStores: Array.from(storeGroups.values()).map((entry) => ({ ...entry, totalAmount: money(entry.totalAmount), pendingAmount: money(entry.pendingAmount), profitAmount: money(entry.profitAmount), quantityTotal: money(entry.quantityTotal) })).sort((a, b) => b.totalAmount - a.totalAmount),
      timeline: Array.from(timelineGroups.values()).map((point) => ({ label: point.label, amount: money(point.amount), profit: money(point.profit), quantity: money(point.quantity) })).sort((a, b) => a.label.localeCompare(b.label)),
      statusSplit,
      recentBills: bills.slice(0, 10)
    }
  }

  getSetting(key: string): string | null {
    const row = this.db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined
    return row?.value ?? null
  }

  setSetting(key: string, value: string): void {
    this.db
      .prepare(
        `INSERT INTO app_settings (key, value)
         VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      )
      .run(key, value)
  }

  getInvoiceSettings(): InvoiceSettings {
    const raw = this.getSetting('invoice_settings')
    const defaults: InvoiceSettings = {
      terms:
        "E & O.E\n1. Goods once sold will not be taken back.\n2. Interest @ 18% p.a. will be charged if payment is not made within the stipulated time.\n3. Subject to local jurisdiction only.",
      accountNumber: '',
      bankName: '',
      ifsc: '',
      branch: '',
      accountName: '',
      qrCodePath: null,
      placeOfSupply: '',
      reverseCharge: 'No',
      cgstRate: 0,
      sgstRate: 0
    }
    if (!raw) return defaults
    try {
      return { ...defaults, ...(JSON.parse(raw) as Partial<InvoiceSettings>) }
    } catch {
      return defaults
    }
  }

  saveInvoiceSettings(input: InvoiceSettings): InvoiceSettings {
    const settings: InvoiceSettings = {
      terms: input.terms,
      accountNumber: input.accountNumber,
      bankName: input.bankName,
      ifsc: input.ifsc,
      branch: input.branch,
      accountName: input.accountName,
      qrCodePath: input.qrCodePath || null,
      placeOfSupply: input.placeOfSupply,
      reverseCharge: input.reverseCharge || 'No',
      cgstRate: Number(input.cgstRate) || 0,
      sgstRate: Number(input.sgstRate) || 0
    }
    this.setSetting('invoice_settings', JSON.stringify(settings))
    this.logActivity({
      action: 'settings',
      entityType: 'Invoice Settings',
      entityId: null,
      entityLabel: 'Invoice format',
      details: 'Invoice terms, account, tax, or QR settings updated'
    })
    return settings
  }

  getPreferences(): AppPreferences {
    const defaults: AppPreferences = {
      theme: 'light',
      showPendingPrintList: false,
      printTemplate: 'a4',
      skipStartupIntro: false
    }
    const raw = this.getSetting('app_preferences')
    if (!raw) return defaults
    try {
      const parsed = JSON.parse(raw) as Partial<AppPreferences>
      return {
        theme: ['light', 'dark', 'warm-light', 'warm-dark'].includes(String(parsed.theme))
          ? parsed.theme as AppPreferences['theme']
          : defaults.theme,
        showPendingPrintList: Boolean(parsed.showPendingPrintList),
        printTemplate: ['a4', 'a4-concise'].includes(String(parsed.printTemplate))
          ? parsed.printTemplate as AppPreferences['printTemplate']
          : defaults.printTemplate,
        skipStartupIntro: Boolean(parsed.skipStartupIntro)
      }
    } catch {
      return defaults
    }
  }

  savePreferences(input: AppPreferences): AppPreferences {
    const preferences: AppPreferences = {
      theme: ['light', 'dark', 'warm-light', 'warm-dark'].includes(input.theme) ? input.theme : 'light',
      showPendingPrintList: Boolean(input.showPendingPrintList),
      printTemplate: ['a4', 'a4-concise'].includes(input.printTemplate) ? input.printTemplate : 'a4',
      skipStartupIntro: Boolean(input.skipStartupIntro)
    }
    this.setSetting('app_preferences', JSON.stringify(preferences))
    this.logActivity({
      action: 'settings',
      entityType: 'Preferences',
      entityId: null,
      entityLabel: 'Appearance preferences',
      details: `Theme ${preferences.theme}, template ${preferences.printTemplate}`
    })
    return preferences
  }

  private resolveBillDrafts(input: CreateBillInput): ResolvedBillDraft[] {
    if (input.mode === 'Single') {
      if (!input.storeId) throw new Error('Store is required for a single bill')
      const store = this.listStores().find((row) => row.id === input.storeId)
      if (!store) throw new Error('Store not found')
      return [
        {
          store,
          items: input.items ?? [],
          paidAmount: input.paidAmount ?? 0,
          expectedPaymentDate: input.expectedPaymentDate,
          notes: input.notes,
          replacementQuantity: Number(input.replacementQuantity ?? 0),
          replacementUnit: input.replacementUnit
        }
      ]
    }

    if (!input.areaId) throw new Error('Area is required for a Legion bill')
    if (!input.storeBills?.length) throw new Error('Add at least one store bill to this Legion batch')
    const storeIds = input.storeBills.map((storeBill) => storeBill.storeId)
    if (new Set(storeIds).size !== storeIds.length) throw new Error('A store can be billed only once in the same Legion batch')
    const areaStores = new Map(this.listStores().filter((store) => store.areaId === input.areaId).map((store) => [store.id, store]))
    if (!areaStores.size) throw new Error('The selected area has no stores')

    return input.storeBills.map((storeBill: LegionStoreBillInput) => {
      const store = areaStores.get(storeBill.storeId)
      if (!store) throw new Error('One of the selected stores is not in this area')
      return {
        store,
        items: storeBill.items,
        paidAmount: storeBill.paidAmount,
        expectedPaymentDate: storeBill.expectedPaymentDate,
        notes: storeBill.notes,
        replacementQuantity: Number(storeBill.replacementQuantity ?? 0),
        replacementUnit: storeBill.replacementUnit
      }
    })
  }

  private nextBillSequence(): number {
    const row = this.db.prepare(`SELECT seq FROM sqlite_sequence WHERE name = 'bills'`).get() as
      | { seq: number }
      | undefined
    return Number(row?.seq ?? 0) + 1
  }

  private formatBillNumber(sequence: number): string {
    return String(sequence).padStart(5, '0')
  }

  private deleteBillData(billId: number): void {
    const soldItems = this.db
      .prepare(
        `SELECT item_id, COALESCE(stock_quantity, 0) AS stock_quantity
         FROM bill_items
         WHERE bill_id = ?`
      )
      .all(billId) as Array<{ item_id: number; stock_quantity: number }>

    for (const item of soldItems) {
      const stockQuantity = Number(item.stock_quantity ?? 0)
      if (stockQuantity <= 0) continue
      this.db
        .prepare(
          `INSERT INTO stock (item_id, quantity)
           VALUES (?, ?)
           ON CONFLICT(item_id) DO UPDATE SET quantity = quantity + excluded.quantity`
        )
        .run(item.item_id, stockQuantity)
      this.db
        .prepare(
          `INSERT INTO stock_movements (
            item_id, type, quantity, reason, reference_type, reference_id, created_at
          ) VALUES (?, 'IN', ?, 'Deleted sale returned to stock', 'bill-delete', ?, ?)`
        )
        .run(item.item_id, stockQuantity, billId, now())
    }

    this.db.prepare('DELETE FROM bill_items WHERE bill_id = ?').run(billId)
    this.db.prepare('DELETE FROM payments WHERE bill_id = ?').run(billId)
    this.db.prepare('DELETE FROM payment_history WHERE bill_id = ?').run(billId)
    this.db.prepare('DELETE FROM bills WHERE id = ?').run(billId)
  }

  private deleteEmptyBatch(batchId: number): void {
    const remaining = this.db.prepare('SELECT COUNT(*) AS count FROM bills WHERE batch_id = ?').get(batchId) as
      | { count: number }
      | undefined
    if (!Number(remaining?.count ?? 0)) {
      this.db.prepare('DELETE FROM bill_batches WHERE id = ?').run(batchId)
    }
  }

  private deleteStoreData(storeId: number): void {
    const bills = this.db.prepare('SELECT id FROM bills WHERE store_id = ?').all(storeId) as Array<{ id: number }>
    for (const bill of bills) {
      this.deleteBillData(bill.id)
    }
    this.db.prepare('DELETE FROM stores WHERE id = ?').run(storeId)
  }
}
