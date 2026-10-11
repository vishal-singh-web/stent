import clsx from 'clsx'
import {
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  Boxes,
  BarChart3,
  CalendarClock,
  Calculator,
  ChevronDown,
  ChevronRight,
  DatabaseBackup,
  Edit3,
  Eye,
  FileDown,
  FolderOpen,
  IndianRupee,
  KeyRound,
  LayoutDashboard,
  MapPinned,
  PackagePlus,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Store as StoreIcon,
  Trash2,
  Warehouse,
  X
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import appLogo from '../../images/logo.png'
import openingVideo from '../../images/opening.mp4'
import type {
  ActivityAction,
  ActivityLog,
  AppInfo,
  AppPaths,
  AppPreferences,
  AppThemeMode,
  AppUpdateStatus,
  Area,
  AreaReport,
  AreaReportRange,
  AreaReportStore,
  Bill,
  BillDetails,
  BillingDraftRecord,
  BillLineInput,
  BillMode,
  Business,
  CreateBillInput,
  CreatePurchaseInput,
  DashboardAnalysisRange,
  DashboardData,
  DashboardProductAnalysisItem,
  DashboardProductsAnalysis,
  DashboardStoresAnalysis,
  InvoiceSettings,
  InventoryItem,
  InventoryItemInput,
  LegionStoreBillInput,
  LicenseStatus,
  PrintTemplate,
  ProductReport,
  ProductReportArea,
  ProductReportRange,
  ProductReportStore,
  Purchase,
  PurchaseDetails,
  PurchaseLineInput,
  Store,
  StoreInput,
  StoreReport,
  StoreReportRange,
  StoreReportStatusPoint,
  StoreReportTimelinePoint,
  Unit,
  SalesGroup,
  SalesGroupDetails,
  SalesGroupStatus,
  SalesGroupSummary
} from '../../shared/types'

type View = 'dashboard' | 'areas' | 'inventory' | 'billing' | 'payments' | 'sales' | 'reports' | 'history' | 'settings'
type ThemeMode = AppThemeMode
const appDisplayName = 'Stent - Billing for Distributors'

interface BillLineState {
  itemId: number
  quantity: number
  unitPrice: number
  saleUnit: string
}

interface PurchaseLineState {
  itemId: number
  quantity: number
  unitPrice: number
}

interface LegionDraft {
  storeId: number
  items: BillLineState[]
  paidAmount: number
  expectedPaymentDate: string
  notes: string
  replacementQuantity: number
  replacementUnit: string
}

interface BillingDraftPayload {
  mode: BillMode
  areaId: number
  storeId: number
  billDate: string
  singlePaidAmount: number
  singleNotes: string
  singleReplacementQuantity: number
  singleReplacementUnit: string
  expectedPaymentDate: string
  template: PrintTemplate
  singleLines: BillLineState[]
  drafts: LegionDraft[]
}

interface SavedBillingDraft {
  id: number
  createdAt: string
  label: string
  total: number
  payload: BillingDraftPayload
}

interface SalesFocus {
  batchId?: number
  billId?: number
}

interface PaymentFocus {
  areaId: number
  status: 'Pending' | 'Partial'
}

const today = (): string => {
  const date = new Date()
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 10)
}

const localDate = (date: Date): string => {
  const copy = new Date(date)
  copy.setMinutes(copy.getMinutes() - copy.getTimezoneOffset())
  return copy.toISOString().slice(0, 10)
}

const money = (value: number): string =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value || 0)

const normalize = (value: string | number | null | undefined): string => String(value ?? '').toLowerCase()

const isTruthySessionStorage = (key: string): boolean => sessionStorage.getItem(key) === 'true'

const friendlyError = (err: unknown): string => {
  let message = err instanceof Error ? err.message : String(err)
  message = message.replace(/^Error invoking remote method '[^']+':\s*/i, '')
  message = message.replace(/^SqliteError:\s*/i, '')
  message = message.replace(/^Error:\s*/i, '')

  if (/payment exceeds remaining bill balance/i.test(message)) {
    return 'Payment is more than the remaining bill balance.'
  }
  if (/print job canceled/i.test(message)) {
    return 'Print was cancelled.'
  }
  if (/stores with bills cannot be deleted/i.test(message)) {
    return 'This store has bills. Confirm deletion to remove the store and its bill history.'
  }
  if (/foreign key constraint failed/i.test(message)) {
    return 'This record is linked to other data. Confirm deletion or remove the linked records first.'
  }

  return message || 'Something went wrong.'
}

const confirmDelete = (message: string): boolean => window.confirm(message)

const inputClass =
  'h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-ink outline-none transition focus:border-moss focus:ring-2 focus:ring-moss/15'

const moduleHeaderClass =
  'sticky top-14 z-10 -mx-6 -mt-6 mb-6 flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-6 py-3 backdrop-blur'

const navItems: Array<{ id: View; label: string; icon: LucideIcon }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'areas', label: 'Areas & Stores', icon: MapPinned },
  { id: 'inventory', label: 'Inventory', icon: Warehouse },
  { id: 'billing', label: 'Billing', icon: ReceiptText },
  { id: 'payments', label: 'Payments', icon: IndianRupee },
  { id: 'sales', label: 'Sales', icon: BarChart3 },
  { id: 'reports', label: 'Reports', icon: FileDown },
  { id: 'history', label: 'History', icon: CalendarClock },
  { id: 'settings', label: 'Settings', icon: Settings }
]

const mainNavItems = navItems.filter((item) => item.id !== 'settings')
const settingsNavItem = navItems.find((item) => item.id === 'settings')!
const printTemplates: PrintTemplate[] = ['a4', 'a4-concise']
const storeReportRanges: Array<{ value: StoreReportRange; label: string }> = [
  { value: '1m', label: '1 Month' },
  { value: '6m', label: '6 Months' },
  { value: '1y', label: '1 Year' },
  { value: 'all', label: 'All Time' }
]
const areaReportRanges: Array<{ value: AreaReportRange; label: string }> = storeReportRanges
const productReportRanges: Array<{ value: ProductReportRange; label: string }> = storeReportRanges
const dashboardAnalysisRanges: Array<{ value: DashboardAnalysisRange; label: string }> = storeReportRanges
const themeOptions: Array<{ value: ThemeMode; label: string }> = [
  { value: 'light', label: 'Light' },
  { value: 'warm-light', label: 'Warm Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'warm-dark', label: 'Warm Dark' }
]
const activityActions: Array<{ value: ActivityAction | 'all'; label: string }> = [
  { value: 'all', label: 'All actions' },
  { value: 'create', label: 'Create' },
  { value: 'update', label: 'Update' },
  { value: 'delete', label: 'Delete' },
  { value: 'read', label: 'Read' },
  { value: 'print', label: 'Print' },
  { value: 'export', label: 'Export' },
  { value: 'backup', label: 'Backup' },
  { value: 'settings', label: 'Settings' }
]

const savedTheme = (): ThemeMode => {
  const saved = localStorage.getItem('stent-theme') as ThemeMode | null
  return saved && themeOptions.some((theme) => theme.value === saved) ? saved : 'light'
}

const savedPendingPrintList = (): boolean => localStorage.getItem('stent-print-pending-list') === 'true'
const savedSkipStartupIntro = (): boolean => localStorage.getItem('stent-skip-startup-intro') === 'true'
const savedBatchSummaryOptions = (): { includeAmountSummary: boolean; includeProductSummary: boolean } => ({
  includeAmountSummary: localStorage.getItem('stent-print-amount-summary') !== 'false',
  includeProductSummary: localStorage.getItem('stent-print-product-summary') !== 'false'
})

const saveBatchSummaryOptions = (options: Partial<{ includeAmountSummary: boolean; includeProductSummary: boolean }>) => {
  if (typeof options.includeAmountSummary === 'boolean') {
    localStorage.setItem('stent-print-amount-summary', String(options.includeAmountSummary))
  }
  if (typeof options.includeProductSummary === 'boolean') {
    localStorage.setItem('stent-print-product-summary', String(options.includeProductSummary))
  }
}

const defaultPrintTemplate = (): PrintTemplate => {
  const saved = localStorage.getItem('stent-print-template') as PrintTemplate | null
  return saved && printTemplates.includes(saved) ? saved : 'a4'
}

const normalizePrintTemplate = (template: PrintTemplate): PrintTemplate => {
  const safeTemplate = printTemplates.includes(template) ? template : 'a4'
  return safeTemplate
}

const initialsFromType = (type: string): string => {
  const words = type.replace(/[^a-z0-9 ]/gi, ' ').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return 'IT'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return words.map((word) => word[0]).join('').slice(0, 3).toUpperCase()
}

const nextSkuForProductType = (items: InventoryItem[], type: string): string => {
  const typedItems = items.filter((item) => (item.productType || 'Uncategorized') === type)
  const parsed = typedItems
    .map((item) => {
      const match = item.sku.match(/^(.+?)(\d+)$/)
      return match ? { prefix: match[1], value: Number(match[2]) } : null
    })
    .filter((entry): entry is { prefix: string; value: number } => Boolean(entry))
  if (!parsed.length) return `${initialsFromType(type)}1`
  const highest = parsed.reduce((best, entry) => entry.value > best.value ? entry : best, parsed[0])
  return `${highest.prefix}${highest.value + 1}`
}

const itemDefaultsForProductType = (items: InventoryItem[], type: string, units: Unit[]): Partial<InventoryItemInput> => {
  const typedItems = items.filter((item) => (item.productType || 'Uncategorized') === type)
  const latest = typedItems[typedItems.length - 1]
  return {
    sku: nextSkuForProductType(items, type),
    productType: type === 'Uncategorized' ? '' : type,
    unit: latest?.unit ?? units[0]?.name ?? 'pc',
    secondaryUnit: latest?.secondaryUnit ?? '',
    conversionQuantity: latest?.conversionQuantity ?? 0,
    secondarySalePrice: latest?.secondarySalePrice ?? 0,
    hsnSac: latest?.hsnSac ?? ''
  }
}

const loadSavedBillingDrafts = (): SavedBillingDraft[] => {
  try {
    const raw = localStorage.getItem('stent-billing-drafts')
    return raw ? JSON.parse(raw) as SavedBillingDraft[] : []
  } catch {
    return []
  }
}

const parseSavedBillingDraft = (record: BillingDraftRecord): SavedBillingDraft | null => {
  try {
    return {
      id: record.id,
      createdAt: record.createdAt,
      label: record.label,
      total: record.total,
      payload: JSON.parse(record.payload) as BillingDraftPayload
    }
  } catch {
    return null
  }
}

const normalizeLegionDrafts = (drafts: LegionDraft[] = []): LegionDraft[] =>
  drafts.map((draft) => ({
    ...draft,
    paidAmount: Number(draft.paidAmount || 0),
    expectedPaymentDate: draft.expectedPaymentDate || '',
    notes: draft.notes || '',
    replacementQuantity: Number(draft.replacementQuantity || 0),
    replacementUnit: draft.replacementUnit || ''
  }))

const durationPart = (value: number, unit: string): string => `${value} ${unit}${value === 1 ? '' : 's'}`

const licenseTimeLeft = (expiresAt?: string): string => {
  if (!expiresAt) return 'No expiry date available'
  const expiry = new Date(expiresAt).getTime()
  if (!Number.isFinite(expiry)) return 'No expiry date available'
  const diff = expiry - Date.now()
  if (diff <= 0) return 'Expired'
  const totalDays = Math.floor(diff / 86_400_000)
  const years = Math.floor(totalDays / 365)
  const months = Math.floor((totalDays % 365) / 30)
  const days = totalDays % 30
  const hours = Math.floor((diff % 86_400_000) / 3_600_000)
  const minutes = Math.floor((diff % 3_600_000) / 60_000)

  if (years > 0) return `${durationPart(years, 'year')}${months > 0 ? ` ${durationPart(months, 'month')}` : ''} left`
  if (months > 0) return `${durationPart(months, 'month')}${days > 0 ? ` ${durationPart(days, 'day')}` : ''} left`
  if (days > 0) return `${durationPart(days, 'day')}${hours > 0 ? ` ${durationPart(hours, 'hour')}` : ''} left`
  if (hours > 0) return `${durationPart(hours, 'hour')}${minutes > 0 ? ` ${durationPart(minutes, 'minute')}` : ''} left`
  return `${durationPart(Math.max(1, minutes), 'minute')} left`
}

function Button({
  icon: Icon,
  children,
  variant = 'primary',
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: LucideIcon
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
}) {
  return (
    <button
      className={clsx(
        'inline-flex h-10 items-center justify-center gap-2 rounded-md px-3 text-sm font-semibold transition duration-200 disabled:cursor-not-allowed disabled:opacity-50',
        variant === 'primary' && 'border border-moss/20 bg-gradient-to-b from-moss to-moss/90 text-white shadow-sm hover:-translate-y-px hover:shadow-soft',
        variant === 'secondary' && 'border border-slate-200 bg-white text-ink hover:bg-slate-50',
        variant === 'ghost' && 'text-slate-600 hover:bg-slate-100',
        variant === 'danger' && 'bg-cranberry text-white hover:bg-cranberry/90',
        className
      )}
      {...props}
    >
      {Icon ? <Icon className="h-4 w-4" /> : null}
      {children}
    </button>
  )
}

function IconButton({
  icon: Icon,
  label,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string }) {
  return (
    <button
      title={label}
      aria-label={label}
      className={clsx('grid h-9 w-9 place-items-center rounded-md text-slate-600 hover:bg-slate-100', className)}
      {...props}
    >
      <Icon className="h-4 w-4" />
    </button>
  )
}

function Card({ children, className }: React.PropsWithChildren<{ className?: string }>) {
  return <section className={clsx('rounded-md border border-slate-200 bg-white p-6 shadow-soft transition-colors', className)}>{children}</section>
}

function ModuleHeader({
  title,
  subtitle,
  back,
  left,
  children
}: React.PropsWithChildren<{ title: string; subtitle?: string; back?: () => void; left?: React.ReactNode }>) {
  return (
    <div className={moduleHeaderClass}>
      <div className="flex min-w-0 items-center gap-2">
        {back ? <IconButton icon={ArrowLeft} label="Back" onClick={back} /> : null}
        <div className="min-w-0">
          <h2 className="truncate text-base font-bold">{title}</h2>
          {subtitle ? <p className="truncate text-xs font-semibold text-slate-500">{subtitle}</p> : null}
        </div>
        {left ? <div className="ml-4 flex flex-wrap items-center gap-2">{left}</div> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center justify-end gap-2">{children}</div> : null}
    </div>
  )
}

function Field({ label, children, className }: React.PropsWithChildren<{ label: string; className?: string }>) {
  return (
    <label className={clsx('grid gap-1 text-sm font-medium text-slate-700', className)}>
      <span>{label}</span>
      {children}
    </label>
  )
}

function SearchInput({
  value,
  onChange,
  placeholder
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
}) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input className={clsx(inputClass, 'w-full pl-9')} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
    </div>
  )
}

function Modal({
  title,
  children,
  onClose
}: React.PropsWithChildren<{ title: string; onClose: () => void }>) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/35 p-6">
      <div className="w-full max-w-4xl rounded-lg bg-white shadow-soft">
        <div className="flex h-14 items-center justify-between border-b border-slate-200 px-5">
          <h2 className="font-bold">{title}</h2>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </div>
        <div className="max-h-[calc(90vh-56px)] overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  )
}

function StartupIntro({ onDone }: { onDone: () => void }) {
  return (
    <div className="fixed inset-0 z-[100] grid place-items-center overflow-hidden bg-[#0B0E14] text-white">
      <video
        className="h-full w-full object-cover"
        src={openingVideo}
        autoPlay
        muted
        playsInline
        onEnded={onDone}
        onError={onDone}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/25" />
      <button
        type="button"
        onClick={onDone}
        className="absolute right-6 top-6 rounded-md border border-white/15 bg-black/35 px-4 py-2 text-sm font-bold text-white shadow-soft backdrop-blur transition hover:bg-black/50"
      >
        Skip startup video
      </button>
    </div>
  )
}

function Empty({ text }: { text: string }) {
  return <div className="rounded-md border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">{text}</div>
}

function evaluateCalculator(raw: string): string {
  const input = raw.replaceAll('x', '*').replaceAll('X', '*').replace(/\s/g, '')
  let index = 0

  const parseNumber = (): number => {
    const start = index
    while (index < input.length && /[0-9.]/.test(input[index])) index += 1
    if (start === index) throw new Error('Number expected')
    const value = Number(input.slice(start, index))
    if (!Number.isFinite(value)) throw new Error('Invalid number')
    return value
  }

  const parseFactor = (): number => {
    if (input[index] === '+') {
      index += 1
      return parseFactor()
    }
    if (input[index] === '-') {
      index += 1
      return -parseFactor()
    }
    if (input[index] === '(') {
      index += 1
      const value = parseExpression()
      if (input[index] !== ')') throw new Error('Closing bracket expected')
      index += 1
      return value
    }
    return parseNumber()
  }

  const parseTerm = (): number => {
    let value = parseFactor()
    while (input[index] === '*' || input[index] === '/') {
      const operator = input[index]
      index += 1
      const right = parseFactor()
      value = operator === '*' ? value * right : value / right
    }
    return value
  }

  const parseExpression = (): number => {
    let value = parseTerm()
    while (input[index] === '+' || input[index] === '-') {
      const operator = input[index]
      index += 1
      const right = parseTerm()
      value = operator === '+' ? value + right : value - right
    }
    return value
  }

  try {
    if (!input || !/^[0-9+\-*/().]+$/.test(input)) return '0'
    const value = parseExpression()
    if (index !== input.length || !Number.isFinite(value)) return '0'
    return String(Math.round((value + Number.EPSILON) * 100000000) / 100000000)
  } catch {
    return '0'
  }
}

function CalculatorWindow({ onClose }: { onClose: () => void }) {
  const [expression, setExpression] = useState('0')
  const [position, setPosition] = useState({ x: 92, y: 96 })
  const dragRef = useRef<{ startX: number; startY: number; baseX: number; baseY: number } | null>(null)
  const calculatorButtons = ['C', 'Back', '%', '/', '7', '8', '9', '*', '4', '5', '6', '-', '1', '2', '3', '+', 'root', '0', '.', '=']
  const press = (value: string) => {
    if (value === 'C') {
      setExpression('0')
      return
    }
    if (value === 'Back') {
      setExpression((current) => current.length > 1 ? current.slice(0, -1) : '0')
      return
    }
    if (value === '=') {
      setExpression((current) => evaluateCalculator(current))
      return
    }
    if (value === '%') {
      setExpression((current) => String(Number(evaluateCalculator(current)) / 100))
      return
    }
    if (value === 'root') {
      setExpression((current) => {
        const result = Number(evaluateCalculator(current))
        return result >= 0 ? String(Math.sqrt(result)) : '0'
      })
      return
    }
    setExpression((current) => current === '0' ? value : `${current}${value}`)
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const isTypingField = Boolean(target?.closest('input, textarea, select, [contenteditable="true"]'))
      if (isTypingField) return
      event.stopPropagation()
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }
      if (event.key === 'Enter' || event.key === '=') {
        event.preventDefault()
        press('=')
        return
      }
      if (event.key === 'Backspace') {
        event.preventDefault()
        press('Back')
        return
      }
      if (event.key === 'Delete') {
        event.preventDefault()
        press('C')
        return
      }
      if (event.key === '*' || event.key.toLowerCase() === 'x') {
        event.preventDefault()
        press('*')
        return
      }
      if (event.key === '/') {
        event.preventDefault()
        press('/')
        return
      }
      if (event.key.toLowerCase() === 'r') {
        event.preventDefault()
        press('root')
        return
      }
      if (/^[0-9+\-.%()]$/.test(event.key)) {
        event.preventDefault()
        press(event.key)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [expression, onClose])

  const startDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = { startX: event.clientX, startY: event.clientY, baseX: position.x, baseY: position.y }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const moveDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return
    const nextX = Math.max(16, Math.min(window.innerWidth - 304, dragRef.current.baseX + event.clientX - dragRef.current.startX))
    const nextY = Math.max(16, Math.min(window.innerHeight - 420, dragRef.current.baseY + event.clientY - dragRef.current.startY))
    setPosition({ x: nextX, y: nextY })
  }

  const endDrag = () => {
    dragRef.current = null
  }

  return (
    <div
      className="fixed z-50 w-72 rounded-lg border border-slate-200 bg-white p-3 shadow-soft"
      style={{ left: position.x, top: position.y }}
    >
      <div
        className="mb-3 flex cursor-move select-none items-center justify-between rounded-md px-1 py-0.5"
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div className="font-bold">Calculator</div>
        <IconButton icon={X} label="Close calculator" onClick={onClose} onPointerDown={(event) => event.stopPropagation()} />
      </div>
      <input
        className={clsx(inputClass, 'mb-3 w-full text-right text-lg font-bold')}
        value={expression.replaceAll('*', 'x')}
        readOnly
        tabIndex={-1}
      />
      <div className="grid grid-cols-4 gap-2">
        {calculatorButtons.map((button) => (
          <button
            key={button}
            type="button"
            onClick={() => press(button)}
            className={clsx(
              'h-10 rounded-md border border-slate-200 bg-slate-50 text-sm font-bold text-ink hover:bg-slate-100',
              button === '=' && 'bg-moss text-white hover:bg-moss/90',
              button === 'C' && 'text-cranberry'
            )}
          >
            {button === 'Back' ? 'Back' : button === '*' ? 'x' : button}
          </button>
        ))}
      </div>
      <div className="mt-2 text-center text-[11px] font-semibold text-slate-500">Keyboard: numbers, + - x /, Enter, Backspace, Esc</div>
    </div>
  )
}

function linesTotal(lines: BillLineState[], taxRate = 0): number {
  const subtotal = lines.filter((line) => line.itemId).reduce((sum, line) => sum + line.quantity * line.unitPrice, 0)
  return subtotal + (subtotal * taxRate) / 100
}

function toBillLines(lines: BillLineState[]): BillLineInput[] {
  return lines
    .filter((line) => line.itemId)
    .map((line) => ({ itemId: line.itemId, quantity: line.quantity, unitPrice: line.unitPrice, saleUnit: line.saleUnit }))
}

function blankLine(_inventory?: InventoryItem[]): BillLineState {
  return { itemId: 0, quantity: 1, unitPrice: 0, saleUnit: '' }
}

function formatStock(item: InventoryItem): string {
  if (!item.secondaryUnit || item.conversionQuantity <= 0) return `${item.quantity} ${item.unit}`
  const whole = Math.floor(item.quantity)
  const secondary = Math.round((item.quantity - whole) * item.conversionQuantity * 100) / 100
  return `${whole} ${item.unit}${secondary > 0 ? ` ${secondary} ${item.secondaryUnit}` : ''}`
}

function productLabel(item: InventoryItem): string {
  return `${item.sku}${item.itemCode ? ` / ${item.itemCode}` : ''} - ${item.name}${item.productType ? ` (${item.productType})` : ''} [${formatStock(item)}]`
}

function storeLabel(store: Store): string {
  return `${store.name} - ${store.areaName}${store.phone ? ` | ${store.phone}` : ''}${store.address ? ` | ${store.address}` : ''}`
}

function shortAddress(address?: string | null, limit = 42): string {
  const trimmed = address?.trim() || ''
  if (trimmed.length <= limit) return trimmed
  return `${trimmed.slice(0, limit).trim()}...`
}

function StorePicker({
  stores,
  value,
  onChange
}: {
  stores: Store[]
  value: number
  onChange: (storeId: number) => void
}) {
  const selected = stores.find((store) => store.id === value)
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)

  useEffect(() => {
    setText(selected ? storeLabel(selected) : '')
  }, [selected?.id, selected?.name, selected?.phone, selected?.address, selected?.areaName])

  const searchText = text.trim()
  const matches = searchText
    ? stores
        .filter((store) => [store.name, store.phone, store.address, store.areaName, store.type].some((part) => normalize(part).includes(normalize(searchText))))
        .slice(0, 8)
    : []

  const selectStore = (store: Store) => {
    setText(storeLabel(store))
    setOpen(false)
    onChange(store.id)
  }

  return (
    <div className="relative">
      <input
        className={inputClass}
        value={text}
        placeholder="Search store name, phone, address, area, or type"
        onChange={(event) => {
          setText(event.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(Boolean(text.trim()))}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && matches.length === 1) {
            event.preventDefault()
            selectStore(matches[0])
          }
          if (event.key === 'Escape') setOpen(false)
        }}
        onBlur={() => window.setTimeout(() => {
          setOpen(false)
          setText(selected ? storeLabel(selected) : '')
        }, 120)}
      />
      {open && matches.length ? (
        <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-[9999] max-h-64 overflow-y-auto rounded-md border border-slate-200 bg-white shadow-soft">
          {matches.map((store) => (
            <button
              key={store.id}
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => selectStore(store)}
              className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
            >
              <span className="font-semibold">{store.name}</span>
              <span className="text-slate-600"> - {store.areaName}</span>
              <span className="text-slate-400"> ({store.type})</span>
              <span className="block truncate text-xs text-slate-500" title={[store.phone, store.address].filter(Boolean).join(' | ')}>
                {[store.phone, shortAddress(store.address)].filter(Boolean).join(' | ')}
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function AreaPicker({
  areas,
  value,
  onChange,
  disabled = false
}: {
  areas: Area[]
  value: number
  onChange: (areaId: number) => void
  disabled?: boolean
}) {
  const selected = areas.find((area) => area.id === value)
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)

  useEffect(() => {
    setText(selected?.name ?? '')
  }, [selected?.id, selected?.name])

  const searchText = text.trim()
  const matches = searchText
    ? areas.filter((area) => normalize(area.name).includes(normalize(searchText))).slice(0, 8)
    : []

  const selectArea = (area: Area) => {
    setText(area.name)
    setOpen(false)
    onChange(area.id)
  }

  return (
    <div className="relative">
      <input
        className={clsx(inputClass, 'w-full')}
        value={text}
        placeholder="Search area"
        disabled={disabled}
        onChange={(event) => {
          setText(event.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(Boolean(text.trim()))}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && matches.length === 1) {
            event.preventDefault()
            selectArea(matches[0])
          }
          if (event.key === 'Escape') setOpen(false)
        }}
        onBlur={() => window.setTimeout(() => {
          setOpen(false)
          setText(selected?.name ?? '')
        }, 120)}
      />
      {open && matches.length ? (
        <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-50 max-h-56 overflow-y-auto rounded-md border border-slate-200 bg-white shadow-soft">
          {matches.map((area) => (
            <button
              key={area.id}
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => selectArea(area)}
              className="block w-full px-3 py-2 text-left text-sm font-semibold hover:bg-slate-50"
            >
              {area.name}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function ProductPicker({
  inventory,
  value,
  onChange,
  excludedItemIds = [],
  inputRef,
  onSelectComplete
}: {
  inventory: InventoryItem[]
  value: number
  onChange: (itemId: number) => void
  excludedItemIds?: number[]
  inputRef?: React.Ref<HTMLInputElement>
  onSelectComplete?: () => void
}) {
  const selected = inventory.find((item) => item.id === value)
  const selectableInventory = inventory.filter((item) => item.id === value || !excludedItemIds.includes(item.id))
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)

  useEffect(() => {
    setText(selected ? productLabel(selected) : '')
  }, [selected?.id, selected?.quantity, selected?.productType])

  const searchText = text.trim()
  const selectedLabel = selected ? productLabel(selected) : ''
  const exactCodeMatch = searchText
    ? selectableInventory.find((item) =>
        normalize(item.sku) === normalize(searchText) ||
        normalize(item.itemCode) === normalize(searchText)
      )
    : null
  const matches = searchText
    ? exactCodeMatch
      ? [exactCodeMatch]
      : selectableInventory
          .filter((item) => [item.sku, item.itemCode, item.name, item.productType].some((part) => normalize(part).includes(normalize(searchText))))
          .slice(0, 8)
    : []

  const selectItem = (item: InventoryItem) => {
    setText(productLabel(item))
    setOpen(false)
    onChange(item.id)
    window.setTimeout(() => onSelectComplete?.(), 0)
  }

  return (
    <div className="relative">
      <input
        ref={inputRef}
        className={inputClass}
        value={text}
        placeholder="Search SKU, code, name, or type"
        onChange={(event) => {
          if (selected && event.target.value !== selectedLabel) onChange(0)
          setText(event.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(Boolean(text.trim()))}
        onKeyDown={(event) => {
          if (selected) {
            if (event.key === 'Backspace' || event.key === 'Delete') {
              event.preventDefault()
              onChange(0)
              setText('')
              setOpen(false)
              return
            }
            if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
              event.preventDefault()
              onChange(0)
              setText(event.key)
              setOpen(true)
              return
            }
          }
          if (event.key === 'Enter' && matches.length === 1) {
            event.preventDefault()
            selectItem(matches[0])
          }
          if (event.key === 'Escape') setOpen(false)
        }}
        onBlur={() => window.setTimeout(() => {
          setOpen(false)
          setText(selected ? productLabel(selected) : '')
        }, 120)}
      />
      {open && matches.length ? (
        <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-[9999] max-h-64 overflow-y-auto rounded-md border border-slate-200 bg-white shadow-soft">
          {matches.map((item) => (
            <button
              key={item.id}
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => selectItem(item)}
              className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
            >
              <span className="font-semibold">{item.sku}{item.itemCode ? ` / ${item.itemCode}` : ''}</span>
              <span className="text-slate-600"> - {item.name}</span>
              {item.productType ? <span className="text-slate-400"> ({item.productType})</span> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export default function App() {
  const [view, setView] = useState<View>('dashboard')
  const [business, setBusiness] = useState<Business | null>(null)
  const [areas, setAreas] = useState<Area[]>([])
  const [stores, setStores] = useState<Store[]>([])
  const [inventory, setInventory] = useState<InventoryItem[]>([])
  const [units, setUnits] = useState<Unit[]>([])
  const [bills, setBills] = useState<Bill[]>([])
  const [dashboard, setDashboard] = useState<DashboardData | null>(null)
  const [invoiceSettings, setInvoiceSettings] = useState<InvoiceSettings | null>(null)
  const [paths, setPaths] = useState<AppPaths | null>(null)
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [theme, setTheme] = useState<ThemeMode>(() => savedTheme())
  const [showPendingPrintList, setShowPendingPrintList] = useState(() => savedPendingPrintList())
  const [skipStartupIntro, setSkipStartupIntro] = useState(() => savedSkipStartupIntro())
  const [defaultTemplate, setDefaultTemplate] = useState<PrintTemplate>(() => defaultPrintTemplate())
  const [salesFocus, setSalesFocus] = useState<SalesFocus | null>(null)
  const [paymentFocus, setPaymentFocus] = useState<PaymentFocus | null>(null)
  const [calculatorOpen, setCalculatorOpen] = useState(false)
  const [licenseStatus, setLicenseStatus] = useState<LicenseStatus | null>(null)
  const [updateStatus, setUpdateStatus] = useState<AppUpdateStatus | null>(null)
  const [updateChecking, setUpdateChecking] = useState(false)
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null)
  const [startupIntroDone, setStartupIntroDone] = useState(() => isTruthySessionStorage('stent-intro-played-session'))

  const checkUpdates = async (manual = false) => {
    if (updateChecking) return
    setUpdateChecking(true)
    try {
      const status = await window.nexus.updates.check()
      setUpdateStatus(status)
      if (manual) {
        if (status.error) {
          setError(`Could not check updates: ${status.error}`)
        } else if (status.hasUpdate) {
          setNotice(`New version available: ${status.latestVersion}`)
        } else {
          setNotice(`Stent is up to date (${status.currentVersion})`)
        }
      }
    } catch (err) {
      if (manual) setError(friendlyError(err))
    } finally {
      setUpdateChecking(false)
    }
  }

  const refreshAll = async (): Promise<Business | null> => {
    const [businessData, areaData, storeData, itemData, unitData, billData, dashboardData, invoiceData, pathData, preferenceData] = (await Promise.all([
      window.nexus.business.get(),
      window.nexus.areas.list(),
      window.nexus.stores.list(),
      window.nexus.inventory.list(),
      window.nexus.settings.units(),
      window.nexus.billing.list(),
      window.nexus.dashboard.get(),
      window.nexus.settings.invoice(),
      window.nexus.settings.paths(),
      window.nexus.settings.preferences()
    ])) as [Business | null, Area[], Store[], InventoryItem[], Unit[], Bill[], DashboardData, InvoiceSettings, AppPaths, AppPreferences]

    setBusiness(businessData)
    setAreas(areaData)
    setStores(storeData)
    setInventory(itemData)
    setUnits(unitData)
    setBills(billData)
    setDashboard(dashboardData)
    setInvoiceSettings(invoiceData)
    setPaths(pathData)
    setTheme(preferenceData.theme)
    setShowPendingPrintList(preferenceData.showPendingPrintList)
    setSkipStartupIntro(Boolean(preferenceData.skipStartupIntro))
    setDefaultTemplate(normalizePrintTemplate(preferenceData.printTemplate))
    localStorage.setItem('stent-theme', preferenceData.theme)
    localStorage.setItem('stent-print-pending-list', String(preferenceData.showPendingPrintList))
    localStorage.setItem('stent-skip-startup-intro', String(Boolean(preferenceData.skipStartupIntro)))
    localStorage.setItem('stent-print-template', normalizePrintTemplate(preferenceData.printTemplate))
    return businessData
  }

  const finishStartupIntro = () => {
    sessionStorage.setItem('stent-intro-played-session', 'true')
    setStartupIntroDone(true)
  }

  useEffect(() => {
    const boot = async () => {
      setAppInfo(await window.nexus.app.info())
      const status = await window.nexus.license.status()
      setLicenseStatus(status)
      if (status.activated) await refreshAll()
    }
    boot()
      .catch((err: unknown) => setError(friendlyError(err)))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (!licenseStatus?.activated) return
    void checkUpdates(false)
  }, [licenseStatus?.activated])

  useEffect(() => {
    if (!notice && !error) return
    const timer = window.setTimeout(() => {
      setNotice(null)
      setError(null)
    }, 3000)
    return () => window.clearTimeout(timer)
  }, [notice, error])

  const run = async (action: () => Promise<string | void>) => {
    setError(null)
    setNotice(null)
    try {
      const message = await action()
      if (message) setNotice(message)
      await refreshAll()
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  const savePreferences = async (preferences: AppPreferences) => {
    try {
      await window.nexus.settings.savePreferences(preferences)
      setNotice('Preferences saved')
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  const changeTheme = (next: ThemeMode) => {
    localStorage.setItem('stent-theme', next)
    setTheme(next)
    savePreferences({ theme: next, showPendingPrintList, printTemplate: defaultTemplate, skipStartupIntro })
  }
  const changeShowPendingPrintList = (enabled: boolean) => {
    localStorage.setItem('stent-print-pending-list', String(enabled))
    setShowPendingPrintList(enabled)
    savePreferences({ theme, showPendingPrintList: enabled, printTemplate: defaultTemplate, skipStartupIntro })
  }
  const changeDefaultTemplate = (next: PrintTemplate) => {
    const safeTemplate = normalizePrintTemplate(next)
    localStorage.setItem('stent-print-template', safeTemplate)
    setDefaultTemplate(safeTemplate)
    savePreferences({ theme, showPendingPrintList, printTemplate: safeTemplate, skipStartupIntro })
  }
  const changeSkipStartupIntro = (enabled: boolean) => {
    localStorage.setItem('stent-skip-startup-intro', String(enabled))
    setSkipStartupIntro(enabled)
    if (enabled) finishStartupIntro()
    savePreferences({ theme, showPendingPrintList, printTemplate: defaultTemplate, skipStartupIntro: enabled })
  }
  const activeLogo = appLogo

  const activateLicense = async (licenseKey: string) => {
    setLoading(true)
    setError(null)
    setNotice(null)
    try {
      const result = await window.nexus.license.activate(licenseKey)
      setLicenseStatus(result.status)
      setNotice(result.message)
      await refreshAll()
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setLoading(false)
    }
  }

  const deactivateLicense = async () => {
    if (!confirm('Deactivate this computer? You will need the license key to activate Stent again.')) return
    setLoading(true)
    setError(null)
    setNotice(null)
    try {
      const status = await window.nexus.license.deactivate()
      setLicenseStatus(status)
      setNotice('Account deactivated')
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setLoading(false)
    }
  }

  const openSalesTarget = (target: SalesFocus) => {
    setSalesFocus(target)
    setView('sales')
  }

  const openPaymentTarget = (target: PaymentFocus) => {
    setPaymentFocus(target)
    setView('payments')
  }

  const renderNavItem = (item: (typeof navItems)[number]) => {
    const Icon = item.icon
    return (
      <button
        key={item.id}
        title={item.label}
        onClick={() => setView(item.id)}
        className={clsx(
          'flex h-11 w-full items-center gap-3 rounded-md px-3 text-left text-sm font-semibold transition',
          view === item.id ? 'bg-moss text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-ink'
        )}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span className="min-w-max overflow-hidden opacity-0 transition-opacity group-hover/sidebar:opacity-100">{item.label}</span>
      </button>
    )
  }

  if (loading) {
    return (
      <div className="relative grid min-h-screen place-items-center overflow-hidden bg-[#0B0E14] text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(59,130,246,0.18),transparent_34%),radial-gradient(circle_at_bottom_right,rgba(16,185,129,0.12),transparent_30%)]" />
        <div className="relative font-semibold">Loading {appDisplayName}...</div>
      </div>
    )
  }

  if (!licenseStatus?.activated) {
    return (
      <LicenseActivationScreen
        status={licenseStatus}
        logo={activeLogo}
        error={error}
        notice={notice}
        onActivate={activateLicense}
      />
    )
  }

  if (!business) {
    return (
      <Onboarding
        onSave={(input) =>
          run(async () => {
            await window.nexus.business.save(input)
            return 'Business profile saved'
          })
        }
        error={error}
        logo={activeLogo}
      />
    )
  }

  if (!skipStartupIntro && !startupIntroDone) {
    return <StartupIntro onDone={finishStartupIntro} />
  }

  return (
    <div data-theme={theme} className="relative flex min-h-screen bg-[#0B0E14] text-ink transition-colors duration-200">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_top_left,rgba(59,130,246,0.18),transparent_34%),radial-gradient(circle_at_bottom_right,rgba(16,185,129,0.12),transparent_30%)]" />
      <aside className="group/sidebar fixed left-0 top-0 z-40 flex h-screen w-16 shrink-0 flex-col overflow-hidden border-r border-slate-200 bg-white shadow-soft transition-all duration-200 hover:w-64">
        <div className="flex h-[82px] items-center gap-3 border-b border-slate-200 px-3 py-5">
          <img src={activeLogo} alt={appDisplayName} className="h-10 w-10 shrink-0 rounded-md object-contain" />
          <div className="min-w-0 flex-1 opacity-0 transition-opacity group-hover/sidebar:opacity-100">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xl font-bold tracking-normal text-ink">
                  <span>Stent</span>
                  <span className="text-xs font-semibold text-slate-400">
                    v{appInfo?.version || updateStatus?.currentVersion || '0.1.0'}
                  </span>
                </div>
                <div className="truncate text-xs font-semibold uppercase tracking-wide text-slate-400">Billing for Distributors</div>
              </div>
              <IconButton icon={Calculator} label="Calculator" onClick={() => setCalculatorOpen(true)} className="shrink-0" />
            </div>
            <div className="mt-1 max-w-44 truncate text-sm text-slate-500">{business.name}</div>
          </div>
        </div>
        <nav className="grid gap-1 p-3">
          {mainNavItems.map(renderNavItem)}
        </nav>
        <div className="mt-auto border-t border-slate-200 p-3">{renderNavItem(settingsNavItem)}</div>
      </aside>

      <main className="relative z-10 ml-16 min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur">
          <div>
            <h1 className="text-lg font-bold">{navItems.find((item) => item.id === view)?.label}</h1>
            <p className="text-sm text-slate-500">{today()}</p>
          </div>
          <div className="flex gap-2">
            <Button icon={DatabaseBackup} variant="secondary" onClick={() => run(() => window.nexus.settings.backupNow().then((path) => `Backup saved: ${path}`))}>
              Backup
            </Button>
            <div className="relative">
              {updateStatus?.hasUpdate ? <span className="absolute -right-1 -top-1 z-10 h-3 w-3 rounded-full border-2 border-white bg-cranberry" /> : null}
              <Button
                icon={RefreshCw}
                variant="secondary"
                title={updateStatus?.hasUpdate ? `New version ${updateStatus.latestVersion} available` : 'Check for updates'}
                disabled={updateChecking}
                onClick={() => {
                  if (updateStatus?.hasUpdate) {
                    void window.nexus.updates.openLatest(updateStatus.releaseUrl)
                    return
                  }
                  void checkUpdates(true)
                }}
              >
                {updateChecking ? 'Checking...' : updateStatus?.hasUpdate ? 'Update' : 'Check Updates'}
              </Button>
            </div>
          </div>
        </header>

        <div className="animate-view min-h-[calc(100vh-56px)] space-y-0 p-0">
          {view === 'dashboard' && dashboard ? (
            <Dashboard
              dashboard={dashboard}
              bills={bills}
              openView={setView}
              openSalesTarget={openSalesTarget}
            />
          ) : null}
          {view === 'areas' ? <AreasStores areas={areas} stores={stores} run={run} openPaymentTarget={openPaymentTarget} /> : null}
          {view === 'inventory' ? <Inventory inventory={inventory} units={units} run={run} /> : null}
          {view === 'billing' && invoiceSettings ? <Billing areas={areas} stores={stores} inventory={inventory} units={units} bills={bills} invoiceSettings={invoiceSettings} defaultTemplate={defaultTemplate} showPendingPrintList={showPendingPrintList} run={run} /> : null}
          {view === 'payments' ? <Payments bills={bills} areas={areas} run={run} openSalesTarget={openSalesTarget} focus={paymentFocus} clearFocus={() => setPaymentFocus(null)} /> : null}
          {view === 'sales' ? <Sales areas={areas} defaultTemplate={defaultTemplate} showPendingPrintList={showPendingPrintList} run={run} focus={salesFocus} clearFocus={() => setSalesFocus(null)} /> : null}
          {view === 'reports' ? <Reports areas={areas} stores={stores} inventory={inventory} run={run} /> : null}
          {view === 'history' ? <HistoryView /> : null}
          {view === 'settings' && invoiceSettings ? <SettingsView paths={paths} business={business} units={units} invoiceSettings={invoiceSettings} theme={theme} onThemeChange={changeTheme} defaultTemplate={defaultTemplate} onDefaultTemplateChange={changeDefaultTemplate} showPendingPrintList={showPendingPrintList} onShowPendingPrintListChange={changeShowPendingPrintList} skipStartupIntro={skipStartupIntro} onSkipStartupIntroChange={changeSkipStartupIntro} licenseStatus={licenseStatus} onDeactivateLicense={deactivateLicense} run={run} /> : null}
        </div>
      </main>
      {(notice || error) ? (
        <div className={clsx(
          'fixed bottom-5 right-5 z-[60] max-w-md rounded-md border px-4 py-3 text-sm font-semibold shadow-soft toast-in',
          error ? 'border-cranberry/30 bg-cranberry text-white' : 'border-moss/30 bg-moss text-white'
        )}>
          {error || notice}
        </div>
      ) : null}
      {calculatorOpen ? <CalculatorWindow onClose={() => setCalculatorOpen(false)} /> : null}
    </div>
  )
}

function LicenseActivationScreen({
  status,
  logo,
  error,
  notice,
  onActivate
}: {
  status: LicenseStatus | null
  logo: string
  error: string | null
  notice: string | null
  onActivate: (licenseKey: string) => Promise<void>
}) {
  const [licenseKey, setLicenseKey] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const submit = async () => {
    setSubmitting(true)
    try {
      await onActivate(licenseKey)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div data-theme="dark" className="grid min-h-screen place-items-center bg-[#0B0E14] px-6 text-white">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(59,130,246,0.18),transparent_34%),radial-gradient(circle_at_bottom_right,rgba(16,185,129,0.12),transparent_30%)]" />
      <div className="relative grid w-full max-w-5xl overflow-hidden rounded-xl border border-white/10 bg-[#151921]/90 shadow-2xl backdrop-blur md:grid-cols-[0.9fr_1.1fr]">
        <div className="border-b border-white/10 bg-white/[0.03] p-8 md:border-b-0 md:border-r">
          <div className="flex items-center gap-3">
            <img src={logo} alt={appDisplayName} className="h-12 w-12 rounded-lg object-contain" />
            <div>
              <h1 className="text-2xl font-bold">{appDisplayName}</h1>
              <p className="text-sm text-slate-400">Secure desktop licensing</p>
            </div>
          </div>
          <div className="mt-10 grid gap-4">
            <div className="rounded-lg border border-white/10 bg-white/[0.04] p-4">
              <div className="flex items-center gap-3 text-sm font-bold text-slate-200">
                <ShieldCheck className="h-5 w-5 text-moss" />
                Protected activation
              </div>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                Activate this PC with your license key to start using {appDisplayName}.
              </p>
            </div>
          </div>
        </div>

        <form className="p-8" onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}>
          <div className="mb-6">
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-blue-400/20 bg-blue-400/10 px-3 py-1 text-xs font-bold uppercase tracking-wide text-blue-200">
              <KeyRound className="h-3.5 w-3.5" />
              License Required
            </div>
            <h2 className="text-3xl font-bold tracking-normal">Activate this computer</h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-400">
              Enter your license key to continue.
            </p>
          </div>

          {status?.configured === false ? (
            <div className="mb-4 rounded-md border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm font-semibold text-amber-100">
              Licensing is not configured yet.
            </div>
          ) : null}
          {status?.reason ? (
            <div className="mb-4 rounded-md border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-slate-300">
              {status.reason}
            </div>
          ) : null}
          {error ? <div className="mb-4 rounded-md bg-cranberry/20 px-4 py-3 text-sm font-semibold text-red-100">{error}</div> : null}
          {notice ? <div className="mb-4 rounded-md bg-moss/20 px-4 py-3 text-sm font-semibold text-emerald-100">{notice}</div> : null}

          <Field label="License Key" className="text-slate-300">
            <input
              className="h-12 rounded-md border border-white/10 bg-black/25 px-4 font-mono text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-blue-400 focus:ring-2 focus:ring-blue-400/20"
              value={licenseKey}
              onChange={(event) => setLicenseKey(event.target.value)}
              placeholder="XXXXXX-XXXXXX-XXXXXX-XXXXXX"
              autoFocus
            />
          </Field>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-500">The license key will not work on another PC.</div>
            <Button icon={ShieldCheck} type="submit" disabled={submitting || status?.configured === false}>
              {submitting ? 'Activating...' : 'Activate'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

function Onboarding({
  onSave,
  error,
  logo
}: {
  onSave: (input: { name: string; gstNumber?: string; taxId?: string; address?: string; phone?: string; logoPath?: string }) => void
  error: string | null
  logo: string
}) {
  const [form, setForm] = useState({ name: '', gstNumber: '', taxId: '', address: '', phone: '', logoPath: '' })
  const setupInputClass =
    'h-10 rounded-md border border-white/10 bg-black/25 px-3 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-blue-400 focus:ring-2 focus:ring-blue-400/20'

  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-[#0B0E14] px-6">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_top_left,rgba(59,130,246,0.18),transparent_34%),radial-gradient(circle_at_bottom_right,rgba(16,185,129,0.12),transparent_30%)]" />
      <section className="relative w-full max-w-2xl rounded-xl border border-white/10 bg-[#151921]/90 p-6 text-white shadow-2xl backdrop-blur">
        <div className="mb-5 flex items-center gap-3">
          <img src={logo} alt={appDisplayName} className="h-12 w-12 rounded-lg object-contain" />
          <div>
            <h1 className="text-2xl font-bold">{appDisplayName} Setup</h1>
            <p className="text-sm text-slate-400">Business details</p>
          </div>
        </div>
        {error ? <div className="mb-4 rounded-md bg-cranberry/10 px-4 py-3 text-sm text-cranberry">{error}</div> : null}
        <form className="grid gap-4" onSubmit={(event) => {
          event.preventDefault()
          onSave(form)
        }}>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Business Name" className="text-slate-300">
              <input className={setupInputClass} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
            </Field>
            <Field label="Phone" className="text-slate-300">
              <input className={setupInputClass} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
            </Field>
            <Field label="GST Number" className="text-slate-300">
              <input className={setupInputClass} value={form.gstNumber} onChange={(event) => setForm({ ...form, gstNumber: event.target.value })} />
            </Field>
            <Field label="Tax ID" className="text-slate-300">
              <input className={setupInputClass} value={form.taxId} onChange={(event) => setForm({ ...form, taxId: event.target.value })} />
            </Field>
          </div>
          <Field label="Address" className="text-slate-300">
            <textarea className={clsx(setupInputClass, 'h-24 py-2')} value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} />
          </Field>
          <div className="flex items-end gap-3">
            <Field label="Logo Path" className="flex-1 text-slate-300">
              <input className={setupInputClass} value={form.logoPath} onChange={(event) => setForm({ ...form, logoPath: event.target.value })} />
            </Field>
            <Button type="button" icon={FolderOpen} variant="secondary" className="border-white/10 bg-white/10 text-white hover:bg-white/15" onClick={async () => {
              const logoPath = (await window.nexus.business.chooseLogo()) as string | null
              if (logoPath) setForm({ ...form, logoPath })
            }}>
              Choose
            </Button>
          </div>
          <Button icon={Save} type="submit" className="w-fit">Save</Button>
        </form>
      </section>
    </div>
  )
}

function Dashboard({
  dashboard,
  bills,
  openView,
  openSalesTarget
}: {
  dashboard: DashboardData
  bills: Bill[]
  openView: (view: View) => void
  openSalesTarget: (target: SalesFocus) => void
}) {
  const [timeframe, setTimeframe] = useState<'weekly' | 'monthly' | 'quarterly' | 'yearly'>('monthly')
  const [analysisView, setAnalysisView] = useState<'stores' | 'products' | null>(null)
  const timeframeLabel = timeframe === 'weekly' ? 'Weekly' : timeframe === 'quarterly' ? 'Quarterly' : timeframe === 'yearly' ? 'Yearly' : 'Monthly'
  const chartData = useMemo(() => {
    const now = new Date()
    const start = new Date(now)
    let end = new Date(now)
    if (timeframe === 'weekly') {
      start.setDate(now.getDate() - ((now.getDay() + 6) % 7))
      end = new Date(start)
      end.setDate(start.getDate() + 6)
    }
    if (timeframe === 'monthly') {
      start.setDate(1)
      end = new Date(now.getFullYear(), now.getMonth() + 1, 0)
    }
    if (timeframe === 'quarterly') {
      start.setMonth(now.getMonth() - 2)
      start.setDate(1)
    }
    if (timeframe === 'yearly') {
      start.setMonth(0, 1)
      end = new Date(now.getFullYear(), 11, 31)
    }
    const filtered = bills.filter((bill) => {
      const billDate = new Date(`${bill.billDate}T00:00:00`)
      return billDate >= start && billDate <= end
    })
    if (timeframe === 'quarterly' || timeframe === 'yearly') {
      const monthTotals = new Map<string, number>()
      for (const bill of filtered) {
        const label = bill.billDate.slice(0, 7)
        monthTotals.set(label, (monthTotals.get(label) ?? 0) + bill.totalAmount)
      }
      return Array.from(monthTotals.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([date, total]) => ({ date, total }))
    }
    const dayTotals = new Map<string, number>()
    for (const bill of filtered) dayTotals.set(bill.billDate, (dayTotals.get(bill.billDate) ?? 0) + bill.totalAmount)
    const days: Array<{ date: string; total: number }> = []
    const cursor = new Date(start)
    while (cursor <= end) {
      const date = localDate(cursor)
      days.push({ date, total: dayTotals.get(date) ?? 0 })
      cursor.setDate(cursor.getDate() + 1)
    }
    return days
  }, [bills, timeframe])
  const salesValue = timeframe === 'weekly'
    ? dashboard.weekSales
    : timeframe === 'monthly'
      ? dashboard.monthSales
      : timeframe === 'yearly'
        ? dashboard.yearSales
        : chartData.reduce((sum, row) => sum + row.total, 0)
  const profitValue = timeframe === 'weekly'
    ? dashboard.weekProfit
    : timeframe === 'monthly'
      ? dashboard.monthProfit
      : timeframe === 'yearly'
        ? dashboard.yearProfit
        : dashboard.todayProfit
  if (analysisView === 'stores') return <DashboardStoresAnalysisView onBack={() => setAnalysisView(null)} />
  if (analysisView === 'products') return <DashboardProductsAnalysisView onBack={() => setAnalysisView(null)} />
  return (
    <div className="space-y-4 p-6">
      <ModuleHeader title="Dashboard" subtitle={`${timeframeLabel} performance overview`}>
        <Button icon={StoreIcon} variant="secondary" onClick={() => setAnalysisView('stores')}>Stores Analysis</Button>
        <Button icon={PackagePlus} variant="secondary" onClick={() => setAnalysisView('products')}>Product Analysis</Button>
        <label className="relative">
          <select className={clsx(inputClass, 'w-40 appearance-none pr-9')} value={timeframe} onChange={(event) => setTimeframe(event.target.value as typeof timeframe)}>
            <option value="monthly">Monthly</option>
            <option value="weekly">Weekly</option>
            <option value="quarterly">Quarterly</option>
            <option value="yearly">Yearly</option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        </label>
      </ModuleHeader>
      <div className="grid grid-cols-5 gap-4">
        <Metric title={`${timeframeLabel} Sales`} value={money(salesValue)} icon={ReceiptText} onClick={() => openView('sales')} />
        <Metric title={`${timeframeLabel} Gross Revenue`} value={money(profitValue)} icon={BarChart3} onClick={() => openView('sales')} />
        <Metric title="Pending Collections" value={money(dashboard.pendingCollections)} icon={IndianRupee} onClick={() => openView('payments')} />
        <Metric title="Due Tomorrow" value={String(dashboard.dueTomorrow.length)} icon={CalendarClock} onClick={() => openView('payments')} />
        <Metric title="Low Stock" value={String(dashboard.lowStockItems.length)} icon={Boxes} onClick={() => openView('inventory')} />
      </div>
      <div className="grid grid-cols-[1.5fr_1fr] gap-4">
        <Card>
          <h2 className="mb-4 text-sm font-bold uppercase text-slate-500">{timeframeLabel} Sales</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(value) => money(Number(value))} />
                <Line type="monotone" dataKey="total" stroke="#3f6f64" strokeWidth={3} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <h2 className="mb-4 text-sm font-bold uppercase text-slate-500">Due Tomorrow</h2>
          <div className="space-y-3">
            {dashboard.dueTomorrow.length ? (
              dashboard.dueTomorrow.slice(0, 5).map((bill) => (
                <button key={bill.id} type="button" onClick={() => openView('payments')} className="block w-full rounded-md border border-slate-200 p-3 text-left hover:bg-slate-50">
                  <div className="font-semibold">{bill.storeName}</div>
                  <div className="text-sm text-slate-500">{bill.billNumber}</div>
                  <div className="mt-1 text-sm font-semibold text-cranberry">{money(bill.totalAmount - bill.paidAmount)}</div>
                </button>
              ))
            ) : (
              <Empty text="No payments due tomorrow." />
            )}
          </div>
        </Card>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <SimpleList
          title="Recent Bills"
          rows={dashboard.recentBills.slice(0, 5).map((bill) => [bill.billNumber, bill.storeName, money(bill.totalAmount), bill.status])}
          onRowClick={(index) => {
            const bill = dashboard.recentBills.slice(0, 5)[index]
            if (bill) openSalesTarget({ batchId: bill.batchId ?? undefined, billId: bill.id })
          }}
        />
        <SimpleList
          title="Low Stock Items"
          rows={dashboard.lowStockItems.slice(0, 5).map((item) => [item.sku, item.name, formatStock(item)])}
          onRowClick={() => openView('inventory')}
        />
      </div>
    </div>
  )
}

function DashboardStoresAnalysisView({ onBack }: { onBack: () => void }) {
  const [range, setRange] = useState<DashboardAnalysisRange>('1m')
  const [report, setReport] = useState<DashboardStoresAnalysis | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let mounted = true
    setLoading(true)
    setError('')
    window.nexus.dashboard.storesAnalysis(range)
      .then((next) => {
        if (mounted) setReport(next as DashboardStoresAnalysis)
      })
      .catch((reason) => {
        if (mounted) setError(reason instanceof Error ? reason.message : String(reason))
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [range])

  return (
    <div className="space-y-4 p-6">
      <ModuleHeader title="Stores Analysis" subtitle="All areas and stores performance" back={onBack}>
        <select className={inputClass} value={range} onChange={(event) => setRange(event.target.value as DashboardAnalysisRange)}>
          {dashboardAnalysisRanges.map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}
        </select>
      </ModuleHeader>
      {loading ? <Card><Empty text="Loading stores analysis..." /></Card> : error ? <Card><Empty text={error} /></Card> : report ? (
        <div className="grid gap-4">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
            <StoreReportMetric title="Total Sales" value={money(report.totalAmount)} />
            <StoreReportMetric title="Pending" value={money(report.pendingAmount)} tone={report.pendingAmount > 0 ? 'danger' : 'good'} />
            <StoreReportMetric title="Gross Revenue" value={money(report.profitAmount)} tone="good" />
            <StoreReportMetric title="Quantity" value={String(report.quantityTotal)} />
            <StoreReportMetric title="Stores Active" value={`${report.activeStoreCount}/${report.storeCount}`} />
            <StoreReportMetric title="Bills" value={String(report.billCount)} />
          </div>
          <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
            <DashboardTrend title="Sales, Gross Revenue & Quantity" data={report.timeline} />
            <DashboardStatus title="Collection Health" data={report.statusSplit} />
          </div>
          <div className="grid gap-4 xl:grid-cols-3">
            <StoreBarChart title="Highest Sale Areas" data={report.highestAreas.map((area) => ({ name: area.name, amount: area.totalAmount, quantity: area.quantityTotal, profit: area.profitAmount }))} dataKey="amount" />
            <StoreBarChart title="Highest Sale Stores" data={report.highestStores.map((store) => ({ name: store.name, amount: store.totalAmount, quantity: store.quantityTotal, profit: store.profitAmount }))} dataKey="amount" />
            <StoreBarChart title="Store Quantity" data={report.highestStores.map((store) => ({ name: store.name, amount: store.totalAmount, quantity: store.quantityTotal, profit: store.profitAmount }))} dataKey="quantity" />
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            <DashboardAreaList title="Highest Areas" areas={report.highestAreas} />
            <DashboardAreaList title="Lowest Areas" areas={report.lowestAreas} />
            <DashboardStoreList title="Highest Stores" stores={report.highestStores} />
            <DashboardStoreList title="Lowest Stores" stores={report.lowestStores} />
          </div>
        </div>
      ) : null}
    </div>
  )
}

function DashboardProductsAnalysisView({ onBack }: { onBack: () => void }) {
  const [range, setRange] = useState<DashboardAnalysisRange>('1m')
  const [report, setReport] = useState<DashboardProductsAnalysis | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let mounted = true
    setLoading(true)
    setError('')
    window.nexus.dashboard.productsAnalysis(range)
      .then((next) => {
        if (mounted) setReport(next as DashboardProductsAnalysis)
      })
      .catch((reason) => {
        if (mounted) setError(reason instanceof Error ? reason.message : String(reason))
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [range])

  return (
    <div className="space-y-4 p-6">
      <ModuleHeader title="Product Analysis" subtitle="All product demand, gross revenue, and movement" back={onBack}>
        <select className={inputClass} value={range} onChange={(event) => setRange(event.target.value as DashboardAnalysisRange)}>
          {dashboardAnalysisRanges.map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}
        </select>
      </ModuleHeader>
      {loading ? <Card><Empty text="Loading product analysis..." /></Card> : error ? <Card><Empty text={error} /></Card> : report ? (
        <div className="grid gap-4">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
            <StoreReportMetric title="Product Sales" value={money(report.totalAmount)} />
            <StoreReportMetric title="Pending" value={money(report.pendingAmount)} tone={report.pendingAmount > 0 ? 'danger' : 'good'} />
            <StoreReportMetric title="Gross Revenue" value={money(report.profitAmount)} tone="good" />
            <StoreReportMetric title="Quantity Sold" value={String(report.quantityTotal)} />
            <StoreReportMetric title="Items Active" value={`${report.activeItemCount}/${report.itemCount}`} />
            <StoreReportMetric title="Bills" value={String(report.billCount)} />
          </div>
          <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
            <DashboardTrend title="Product Sales, Gross Revenue & Quantity" data={report.timeline} />
            <DashboardStatus title="Payment Exposure" data={report.statusSplit} />
          </div>
          <div className="grid gap-4 xl:grid-cols-3">
            <StoreBarChart title="Highest Selling Products" data={report.highestProducts.map((item) => ({ name: item.itemCode || item.sku, amount: item.amount, quantity: item.quantity, profit: item.profit }))} dataKey="amount" />
            <StoreBarChart title="Product Type Mix" data={report.productTypes} dataKey="amount" />
            <StoreBarChart title="Top Product Stores" data={report.topStores.map((store) => ({ name: store.name, amount: store.totalAmount, quantity: store.quantityTotal, profit: store.profitAmount }))} dataKey="amount" />
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            <DashboardProductList title="Highest Selling Products" products={report.highestProducts} />
            <DashboardProductList title="Lowest Selling Products" products={report.lowestProducts} />
            <DashboardStoreList title="Top Stores Buying Products" stores={report.topStores} />
          </div>
        </div>
      ) : null}
    </div>
  )
}

function DashboardTrend({ title, data }: { title: string; data: StoreReportTimelinePoint[] }) {
  return (
    <Card>
      <h2 className="mb-4 text-sm font-bold uppercase text-slate-500">{title}</h2>
      <div className="h-72">
        {data.length ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.25)" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(value) => money(Number(value))} />
              <Line type="monotone" dataKey="amount" name="Sales" stroke="#3B82F6" strokeWidth={2.5} dot={false} />
              <Line type="monotone" dataKey="profit" name="Gross Revenue" stroke="#10B981" strokeWidth={2.5} dot={false} />
              <Line type="monotone" dataKey="quantity" name="Quantity" stroke="#F59E0B" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        ) : <Empty text="No trend data for this range." />}
      </div>
    </Card>
  )
}

function DashboardStatus({ title, data }: { title: string; data: StoreReportStatusPoint[] }) {
  const total = data.reduce((sum, entry) => sum + entry.amount, 0)
  return (
    <Card>
      <h2 className="mb-4 text-sm font-bold uppercase text-slate-500">{title}</h2>
      <div className="grid gap-3">
        {data.length ? data.map((entry) => {
          const width = total > 0 ? Math.max(6, (entry.amount / total) * 100) : 0
          return (
            <div key={entry.status} className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <div className="mb-2 flex justify-between text-sm">
                <span className="font-bold">{entry.status}</span>
                <span className="font-semibold text-slate-600">{entry.count} bills - {money(entry.amount)}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white">
                <div className={clsx('h-full rounded-full', entry.status === 'Paid' ? 'bg-moss' : entry.status === 'Partial' ? 'bg-saffron' : 'bg-cranberry')} style={{ width: `${width}%` }} />
              </div>
            </div>
          )
        }) : <Empty text="No status data." />}
      </div>
    </Card>
  )
}

function DashboardAreaList({ title, areas }: { title: string; areas: DashboardStoresAnalysis['highestAreas'] }) {
  return <DashboardRows title={title} rows={areas.map((area) => [area.name, `${area.activeStoreCount}/${area.storeCount} stores`, money(area.totalAmount), money(area.profitAmount), money(area.pendingAmount)])} />
}

function DashboardStoreList({ title, stores }: { title: string; stores: DashboardStoresAnalysis['highestStores'] }) {
  return <DashboardRows title={title} rows={stores.map((store) => [store.name, store.areaName || store.type, money(store.totalAmount), money(store.profitAmount), money(store.pendingAmount)])} />
}

function DashboardProductList({ title, products }: { title: string; products: DashboardProductAnalysisItem[] }) {
  return <DashboardRows title={title} rows={products.map((item) => [item.itemCode || item.sku, item.name, item.quantity, money(item.amount), money(item.profit)])} />
}

function DashboardRows({ title, rows }: { title: string; rows: Array<Array<string | number>> }) {
  const [expanded, setExpanded] = useState(false)
  const visible = expanded ? rows : rows.slice(0, 5)
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-bold uppercase text-slate-500">{title}</h2>
        {rows.length > 5 ? <Button type="button" variant="ghost" onClick={() => setExpanded(!expanded)}>{expanded ? 'Show Less' : `Show More (${rows.length - 5})`}</Button> : null}
      </div>
      <div className="divide-y divide-slate-100">
        {visible.length ? visible.map((row, index) => (
          <div key={`${title}-${index}`} className="grid grid-cols-5 gap-3 py-3 text-sm">
            {row.map((cell, cellIndex) => <span key={cellIndex} className={cellIndex === 0 ? 'font-bold' : 'text-slate-600'}>{cell}</span>)}
          </div>
        )) : <Empty text="No records for this range." />}
      </div>
    </Card>
  )
}

function Metric({ title, value, icon: Icon, onClick }: { title: string; value: string; icon: LucideIcon; onClick?: () => void }) {
  const content = (
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-500">{title}</p>
          <p className="mt-2 text-2xl font-bold">{value}</p>
        </div>
        <div className="grid h-10 w-10 place-items-center rounded-md bg-saffron/15 text-saffron">
          <Icon className="h-5 w-5" />
        </div>
      </div>
  )
  if (!onClick) return <Card>{content}</Card>
  return (
    <button type="button" onClick={onClick} className="rounded-lg text-left transition hover:-translate-y-0.5 hover:shadow-soft">
      <Card className="h-full">{content}</Card>
    </button>
  )
}

function SimpleList({ title, rows, onRowClick }: { title: string; rows: Array<Array<string | number>>; onRowClick?: (index: number) => void }) {
  return (
    <Card>
      <h2 className="mb-3 text-sm font-bold uppercase text-slate-500">{title}</h2>
      <div className="divide-y divide-slate-100">
        {rows.length ? (
          rows.map((row, index) => (
            <button
              key={`${title}-${index}`}
              type="button"
              onClick={() => onRowClick?.(index)}
              className={clsx('grid w-full grid-cols-4 gap-3 py-3 text-left text-sm', onRowClick && 'hover:bg-slate-50')}
            >
              {row.map((cell, cellIndex) => (
                <span key={`${title}-${index}-${cellIndex}`} className={cellIndex === 0 ? 'font-semibold' : 'text-slate-600'}>
                  {cell}
                </span>
              ))}
            </button>
          ))
        ) : (
          <div className="py-3 text-sm text-slate-500">No records yet.</div>
        )}
      </div>
    </Card>
  )
}

function AreasStores({
  areas,
  stores,
  run,
  openPaymentTarget
}: {
  areas: Area[]
  stores: Store[]
  run: (action: () => Promise<string | void>) => Promise<void>
  openPaymentTarget: (target: PaymentFocus) => void
}) {
  const [areaName, setAreaName] = useState('')
  const [editingArea, setEditingArea] = useState<Area | null>(null)
  const [storeModal, setStoreModal] = useState<Store | 'new' | null>(null)
  const [search, setSearch] = useState('')
  const [selectedAreaId, setSelectedAreaId] = useState<number | null>(null)
  const [typeFilter, setTypeFilter] = useState<'all' | Store['type']>('all')
  const [selectedStores, setSelectedStores] = useState<number[]>([])
  const [reportArea, setReportArea] = useState<Area | null>(null)
  const [reportStore, setReportStore] = useState<Store | null>(null)

  useEffect(() => {
    if (selectedAreaId && !areas.some((area) => area.id === selectedAreaId)) setSelectedAreaId(areas[0]?.id ?? null)
  }, [areas, selectedAreaId])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && selectedAreaId) {
        setSelectedAreaId(null)
        setSelectedStores([])
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedAreaId])

  const filteredStores = stores.filter((store) => {
    const matchesSearch = [store.name, store.areaName, store.phone, store.address, store.type].some((value) => normalize(value).includes(normalize(search)))
    const matchesArea = selectedAreaId === null || store.areaId === selectedAreaId
    const matchesType = typeFilter === 'all' || store.type === typeFilter
    return matchesSearch && matchesArea && matchesType
  })
  const selectedArea = areas.find((area) => area.id === selectedAreaId) ?? null

  if (reportStore) {
    return <StoreReportView store={reportStore} onBack={() => setReportStore(null)} />
  }
  if (reportArea) {
    return <AreaReportView area={reportArea} onBack={() => setReportArea(null)} openPaymentTarget={openPaymentTarget} />
  }

  return (
    <div className="min-h-[calc(100vh-56px)] p-6">
      {!selectedArea ? (
        <Card>
          <ModuleHeader title="Areas" subtitle={`${areas.length} areas`}>
            <form className="flex gap-2" onSubmit={(event) => {
              event.preventDefault()
              run(async () => {
                await window.nexus.areas.create(areaName)
                setAreaName('')
                return 'Area added'
              })
            }}>
              <input className={clsx(inputClass, 'w-64')} value={areaName} onChange={(event) => setAreaName(event.target.value)} placeholder="Area name" />
              <Button icon={Plus} type="submit">Add Area</Button>
            </form>
          </ModuleHeader>
          <div className="grid gap-2">
            {areas.map((area) => (
              <div key={area.id} className="flex items-center gap-2 border-b border-slate-100 p-3">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAreaId(area.id)
                    setSelectedStores([])
                  }}
                  className="min-w-0 flex-1 text-left"
                >
                  {editingArea?.id === area.id ? (
                    <input className={clsx(inputClass, 'w-full')} value={editingArea.name} onClick={(event) => event.stopPropagation()} onChange={(event) => setEditingArea({ ...editingArea, name: event.target.value })} />
                  ) : (
                    <>
                      <div className="font-semibold">{area.name}</div>
                      <div className="text-xs text-slate-500">{stores.filter((store) => store.areaId === area.id).length} stores</div>
                    </>
                  )}
                </button>
                {editingArea?.id === area.id ? (
                  <IconButton icon={Save} label="Save area" onClick={() => run(async () => {
                    await window.nexus.areas.update(area.id, editingArea.name)
                    setEditingArea(null)
                    return 'Area updated'
                  })} />
                ) : (
                  <>
                    <IconButton icon={BarChart3} label="Area analysis" onClick={() => setReportArea(area)} />
                    <IconButton icon={Edit3} label="Edit area" onClick={() => setEditingArea(area)} />
                  </>
                )}
                <IconButton
                  icon={Trash2}
                  label="Delete area"
                  className="text-cranberry"
                  onClick={() => {
                    if (!confirmDelete(`Delete area "${area.name}" and all stores, bills, payments, and history inside it?`)) return
                    run(async () => {
                      await window.nexus.areas.delete(area.id)
                      return 'Area deleted'
                    })
                  }}
                />
              </div>
            ))}
          </div>
        </Card>
      ) : (
      <Card className="animate-slide-in">
        <ModuleHeader title={`${selectedArea.name} Stores`} subtitle={`${filteredStores.length} stores`} back={() => {
          setSelectedAreaId(null)
          setSelectedStores([])
        }}>
          <SearchInput value={search} onChange={setSearch} placeholder="Search stores" />
          <select className={inputClass} value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as typeof typeFilter)}>
            <option value="all">All types</option>
            <option value="Retail">Retail</option>
            <option value="Wholesale">Wholesale</option>
          </select>
          <Button
            icon={Trash2}
            variant="danger"
            disabled={!selectedStores.length}
            onClick={() => {
              if (!confirmDelete(`Delete ${selectedStores.length} selected store(s) and all related bills, payments, and history?`)) return
              run(async () => {
                for (const id of selectedStores) await window.nexus.stores.delete(id)
                setSelectedStores([])
                return 'Selected stores deleted'
              })
            }}
          >
            Delete
          </Button>
          <Button icon={StoreIcon} onClick={() => setStoreModal('new')} disabled={!areas.length}>Add Store</Button>
        </ModuleHeader>
        <div className="overflow-hidden rounded-md border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                <th className="w-10 p-3">
                  <input
                    type="checkbox"
                    checked={filteredStores.length > 0 && filteredStores.every((store) => selectedStores.includes(store.id))}
                    onChange={(event) => setSelectedStores(event.target.checked ? filteredStores.map((store) => store.id) : [])}
                  />
                </th>
                <th className="p-3">Store</th>
                <th className="p-3">Area</th>
                <th className="p-3">Type</th>
                <th className="p-3">Phone</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStores.map((store) => (
                <tr key={store.id}>
                  <td className="p-3">
                    <input
                      type="checkbox"
                      checked={selectedStores.includes(store.id)}
                      onChange={(event) =>
                        setSelectedStores((current) =>
                          event.target.checked ? [...current, store.id] : current.filter((id) => id !== store.id)
                        )
                      }
                    />
                  </td>
                  <td className="p-3 font-semibold">{store.name}</td>
                  <td className="p-3">{store.areaName}</td>
                  <td className="p-3"><span className="rounded-full bg-steel/10 px-2 py-1 text-xs font-bold text-steel">{store.type}</span></td>
                  <td className="p-3">{store.phone || '-'}</td>
                  <td className="p-3">
                    <div className="flex justify-end gap-1">
                      <IconButton icon={BarChart3} label="Store report" onClick={() => setReportStore(store)} />
                      <IconButton icon={Edit3} label="Edit store" onClick={() => setStoreModal(store)} />
                      <IconButton
                        icon={Trash2}
                        label="Delete store"
                        className="text-cranberry"
                        onClick={() => {
                          if (!confirmDelete(`Delete store "${store.name}" and all its bills, payments, and history?`)) return
                          run(async () => {
                            await window.nexus.stores.delete(store.id)
                            return 'Store deleted'
                          })
                        }}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!filteredStores.length ? <div className="mt-4"><Empty text="No stores match the current filters." /></div> : null}
      </Card>
      )}
      {storeModal ? (
        <StoreModal
          areas={areas}
          defaultAreaId={selectedAreaId ?? areas[0]?.id ?? 0}
          store={storeModal === 'new' ? null : storeModal}
          onClose={() => setStoreModal(null)}
          run={run}
        />
      ) : null}
    </div>
  )
}

function AreaReportView({
  area,
  onBack,
  openPaymentTarget
}: {
  area: Area
  onBack: () => void
  openPaymentTarget: (target: PaymentFocus) => void
}) {
  const [range, setRange] = useState<AreaReportRange>('1m')
  const [report, setReport] = useState<AreaReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let mounted = true
    setLoading(true)
    setError('')

    window.nexus.areas.report(area.id, range)
      .then((next) => {
        if (mounted) setReport(next as AreaReport)
      })
      .catch((reason) => {
        if (mounted) setError(reason instanceof Error ? reason.message : String(reason))
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })

    return () => {
      mounted = false
    }
  }, [area.id, range])

  const statusTotal = report?.statusSplit.reduce((sum, item) => sum + item.amount, 0) ?? 0

  return (
    <div className="min-h-[calc(100vh-56px)] p-6">
      <Card className="animate-slide-in">
        <ModuleHeader title={`${area.name} Analysis`} subtitle="Area sales, collections, store performance, and item mix" back={onBack}>
          <select className={inputClass} value={range} onChange={(event) => setRange(event.target.value as AreaReportRange)}>
            {areaReportRanges.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </ModuleHeader>

        {loading ? (
          <Empty text="Loading area analysis..." />
        ) : error ? (
          <Empty text={error} />
        ) : report ? (
          <div className="grid gap-5">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-7">
              <StoreReportMetric title="Total Sales" value={money(report.totalAmount)} />
              <StoreReportMetric title="Pending" value={money(report.pendingAmount)} tone={report.pendingAmount > 0 ? 'danger' : 'good'} />
              <StoreReportMetric title="Gross Revenue" value={money(report.profitAmount)} tone="good" />
              <StoreReportMetric title="Quantity" value={String(report.quantityTotal)} />
              <StoreReportMetric title="Stores" value={`${report.activeStoreCount}/${report.storeCount}`} />
              <StoreReportMetric title="Bills" value={String(report.billCount)} />
              <StoreReportMetric title="Avg Bill" value={money(report.averageBillAmount)} />
            </div>

            <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
              <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-bold uppercase text-slate-500">Area Sales & Gross Revenue Trend</h3>
                  <span className="text-xs font-semibold text-slate-500">{areaReportRanges.find((item) => item.value === range)?.label}</span>
                </div>
                <div className="h-72">
                  {report.timeline.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={report.timeline}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.25)" />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(value) => money(Number(value))} />
                        <Line type="monotone" dataKey="amount" name="Sales" stroke="#3B82F6" strokeWidth={2.5} dot={false} />
                        <Line type="monotone" dataKey="profit" name="Gross Revenue" stroke="#10B981" strokeWidth={2.5} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : <Empty text="No trend data for this range." />}
                </div>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
                <h3 className="mb-3 text-sm font-bold uppercase text-slate-500">Collection Health</h3>
                <div className="grid gap-3">
                  {report.statusSplit.length ? report.statusSplit.map((item) => {
                    const width = statusTotal > 0 ? Math.max(6, (item.amount / statusTotal) * 100) : 0
                    return (
                      <div key={item.status} className="rounded-md border border-slate-200 bg-white p-3">
                        <div className="mb-2 flex items-center justify-between gap-2 text-sm">
                          <span className="font-bold text-ink">{item.status}</span>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-600">{item.count} bills - {money(item.amount)}</span>
                            {(item.status === 'Pending' || item.status === 'Partial') ? (
                              <IconButton
                                icon={ChevronRight}
                                label={`Open ${item.status.toLowerCase()} payments`}
                                className="h-7 w-7 bg-white text-moss hover:bg-moss/10"
                                onClick={() => openPaymentTarget({ areaId: area.id, status: item.status as 'Pending' | 'Partial' })}
                              />
                            ) : null}
                          </div>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                          <div className={clsx('h-full rounded-full', item.status === 'Paid' ? 'bg-moss' : item.status === 'Partial' ? 'bg-saffron' : 'bg-cranberry')} style={{ width: `${width}%` }} />
                        </div>
                      </div>
                    )
                  }) : <Empty text="No collection data." />}
                </div>
              </div>
            </div>

            <div className="grid gap-4 xl:grid-cols-3">
              <StoreBarChart
                title="Highest Sale Stores"
                data={report.highestSaleStores.map((store) => ({ name: store.name, amount: store.totalAmount, quantity: store.quantityTotal, profit: store.profitAmount }))}
                dataKey="amount"
              />
              <StoreBarChart title="Highest Selling Items" data={report.highestSellingItems} dataKey="amount" />
              <StoreBarChart title="Product Type Mix" data={report.productTypes} dataKey="amount" />
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <AreaStoreList title="Highest Sale Stores" stores={report.highestSaleStores} />
              <AreaStoreList title="Lowest Sale Stores" stores={report.lowestSaleStores} />
              <AreaItemList title="Highest Selling Items" items={report.highestSellingItems} />
              <AreaItemList title="Lowest Selling Items" items={report.lowestSellingItems} />
            </div>

            <AreaBillsList bills={report.recentBills} />
          </div>
        ) : null}
      </Card>
    </div>
  )
}

function AreaStoreList({ title, stores }: { title: string; stores: AreaReportStore[] }) {
  const [expanded, setExpanded] = useState(false)
  const visible = expanded ? stores : stores.slice(0, 5)

  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-bold uppercase text-slate-500">{title}</h3>
        {stores.length > 5 ? (
          <Button type="button" variant="ghost" onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Show Less' : `Show More (${stores.length - 5})`}
          </Button>
        ) : null}
      </div>
      <div className="overflow-hidden rounded-md border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500">
            <tr>
              <th className="p-3">Store</th>
              <th className="p-3 text-right">Sales</th>
              <th className="p-3 text-right">Pending</th>
              <th className="p-3 text-right">Gross Revenue</th>
              <th className="p-3 text-right">Bills</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visible.map((store) => (
              <tr key={store.id}>
                <td className="p-3">
                  <div className="font-bold text-ink">{store.name}</div>
                  <div className="text-xs font-semibold text-slate-500">{store.type}</div>
                </td>
                <td className="p-3 text-right font-semibold">{money(store.totalAmount)}</td>
                <td className="p-3 text-right font-semibold text-cranberry">{money(store.pendingAmount)}</td>
                <td className="p-3 text-right font-bold text-moss">{money(store.profitAmount)}</td>
                <td className="p-3 text-right font-semibold">{store.billCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!stores.length ? <Empty text="No store data for this range." /> : null}
      </div>
    </div>
  )
}

function AreaItemList({ title, items }: { title: string; items: StoreReport['topItems'] }) {
  const [expanded, setExpanded] = useState(false)
  const visible = expanded ? items : items.slice(0, 5)

  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-bold uppercase text-slate-500">{title}</h3>
        {items.length > 5 ? (
          <Button type="button" variant="ghost" onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Show Less' : `Show More (${items.length - 5})`}
          </Button>
        ) : null}
      </div>
      <div className="overflow-hidden rounded-md border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500">
            <tr>
              <th className="p-3">Item</th>
              <th className="p-3 text-right">Qty</th>
              <th className="p-3 text-right">Sales</th>
              <th className="p-3 text-right">Gross Revenue</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visible.map((item) => (
              <tr key={`${item.sku}-${item.name}`}>
                <td className="p-3">
                  <div className="font-bold text-ink">{item.name}</div>
                  <div className="text-xs font-semibold text-slate-500">{item.sku} - {item.productType}</div>
                </td>
                <td className="p-3 text-right font-semibold">{item.quantity}</td>
                <td className="p-3 text-right font-semibold">{money(item.amount)}</td>
                <td className="p-3 text-right font-bold text-moss">{money(item.profit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!items.length ? <Empty text="No item data for this range." /> : null}
      </div>
    </div>
  )
}

function AreaBillsList({ bills }: { bills: Bill[] }) {
  const [expanded, setExpanded] = useState(false)
  const visible = expanded ? bills : bills.slice(0, 5)

  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-bold uppercase text-slate-500">Recent Area Bills</h3>
        {bills.length > 5 ? (
          <Button type="button" variant="ghost" onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Show Less' : `Show More (${bills.length - 5})`}
          </Button>
        ) : null}
      </div>
      <div className="overflow-hidden rounded-md border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500">
            <tr>
              <th className="p-3">Bill</th>
              <th className="p-3">Store</th>
              <th className="p-3">Date</th>
              <th className="p-3 text-right">Amount</th>
              <th className="p-3 text-right">Pending</th>
              <th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visible.map((bill) => (
              <tr key={bill.id}>
                <td className="p-3 font-bold">{bill.billNumber}</td>
                <td className="p-3">{bill.storeName}</td>
                <td className="p-3">{bill.billDate}</td>
                <td className="p-3 text-right font-semibold">{money(bill.totalAmount)}</td>
                <td className="p-3 text-right font-semibold text-cranberry">{money(bill.totalAmount - bill.paidAmount)}</td>
                <td className="p-3">{bill.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!bills.length ? <Empty text="No bills for this area in this range." /> : null}
      </div>
    </div>
  )
}

function StoreReportView({ store, onBack }: { store: Store; onBack: () => void }) {
  const [range, setRange] = useState<StoreReportRange>('1m')
  const [report, setReport] = useState<StoreReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let mounted = true
    setLoading(true)
    setError('')

    window.nexus.stores.report(store.id, range)
      .then((next) => {
        if (mounted) setReport(next as StoreReport)
      })
      .catch((reason) => {
        if (mounted) setError(reason instanceof Error ? reason.message : String(reason))
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })

    return () => {
      mounted = false
    }
  }, [store.id, range])

  const statusTotal = report?.statusSplit.reduce((sum, item) => sum + item.amount, 0) ?? 0

  return (
    <div className="min-h-[calc(100vh-56px)] p-6">
      <Card className="animate-slide-in">
        <ModuleHeader
          title={store.name}
          subtitle={`${store.areaName} - ${store.type} store analysis`}
          back={onBack}
        >
          <select className={inputClass} value={range} onChange={(event) => setRange(event.target.value as StoreReportRange)}>
            {storeReportRanges.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </ModuleHeader>

        {loading ? (
          <Empty text="Loading store analysis..." />
        ) : error ? (
          <Empty text={error} />
        ) : report ? (
          <div className="grid gap-5">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
              <StoreReportMetric title="Total Bought" value={money(report.totalAmount)} />
              <StoreReportMetric title="Pending" value={money(report.pendingAmount)} tone={report.pendingAmount > 0 ? 'danger' : 'good'} />
              <StoreReportMetric title="Gross Revenue Given" value={money(report.profitAmount)} tone="good" />
              <StoreReportMetric title="Items Bought" value={String(report.quantityTotal)} />
              <StoreReportMetric title="Bills" value={String(report.billCount)} />
              <StoreReportMetric title="Avg Bill" value={money(report.averageBillAmount)} />
            </div>

            <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
              <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-bold uppercase text-slate-500">Sales & Gross Revenue Trend</h3>
                  <span className="text-xs font-semibold text-slate-500">{storeReportRanges.find((item) => item.value === range)?.label}</span>
                </div>
                <div className="h-72">
                  {report.timeline.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={report.timeline}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.25)" />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(value) => money(Number(value))} />
                        <Line type="monotone" dataKey="amount" name="Sales" stroke="#3B82F6" strokeWidth={2.5} dot={false} />
                        <Line type="monotone" dataKey="profit" name="Gross Revenue" stroke="#10B981" strokeWidth={2.5} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : <Empty text="No trend data for this range." />}
                </div>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
                <h3 className="mb-3 text-sm font-bold uppercase text-slate-500">Payment Health</h3>
                <div className="grid gap-3">
                  {report.statusSplit.length ? report.statusSplit.map((item) => {
                    const width = statusTotal > 0 ? Math.max(6, (item.amount / statusTotal) * 100) : 0
                    return (
                      <div key={item.status} className="rounded-md border border-slate-200 bg-white p-3">
                        <div className="mb-2 flex items-center justify-between text-sm">
                          <span className="font-bold text-ink">{item.status}</span>
                          <span className="font-semibold text-slate-600">{item.count} bills · {money(item.amount)}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                          <div className={clsx('h-full rounded-full', item.status === 'Paid' ? 'bg-moss' : item.status === 'Partial' ? 'bg-saffron' : 'bg-cranberry')} style={{ width: `${width}%` }} />
                        </div>
                      </div>
                    )
                  }) : <Empty text="No payment status data." />}
                </div>
              </div>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <StoreBarChart title="Top Items By Amount" data={report.topItems} dataKey="amount" />
              <StoreBarChart title="Product Type Mix" data={report.productTypes} dataKey="amount" />
            </div>

            <div className="grid gap-4 xl:grid-cols-[1fr_1.1fr]">
              <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
                <h3 className="mb-3 text-sm font-bold uppercase text-slate-500">Top Items Detail</h3>
                <div className="overflow-hidden rounded-md border border-slate-200 bg-white">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-left text-slate-500">
                      <tr>
                        <th className="p-3">Item</th>
                        <th className="p-3 text-right">Qty</th>
                        <th className="p-3 text-right">Amount</th>
                        <th className="p-3 text-right">Gross Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.topItems.slice(0, 5).map((item) => (
                        <tr key={`${item.sku}-${item.name}`}>
                          <td className="p-3">
                            <div className="font-bold text-ink">{item.name}</div>
                            <div className="text-xs font-semibold text-slate-500">{item.sku} · {item.productType}</div>
                          </td>
                          <td className="p-3 text-right font-semibold">{item.quantity}</td>
                          <td className="p-3 text-right font-semibold">{money(item.amount)}</td>
                          <td className="p-3 text-right font-bold text-moss">{money(item.profit)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!report.topItems.length ? <Empty text="No item history for this range." /> : null}
                </div>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
                <h3 className="mb-3 text-sm font-bold uppercase text-slate-500">Recent Store Bills</h3>
                <div className="overflow-hidden rounded-md border border-slate-200 bg-white">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-left text-slate-500">
                      <tr>
                        <th className="p-3">Bill</th>
                        <th className="p-3">Date</th>
                        <th className="p-3 text-right">Amount</th>
                        <th className="p-3 text-right">Pending</th>
                        <th className="p-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.recentBills.slice(0, 5).map((bill) => (
                        <tr key={bill.id}>
                          <td className="p-3 font-bold">{bill.billNumber}</td>
                          <td className="p-3">{bill.billDate}</td>
                          <td className="p-3 text-right font-semibold">{money(bill.totalAmount)}</td>
                          <td className="p-3 text-right font-semibold text-cranberry">{money(bill.totalAmount - bill.paidAmount)}</td>
                          <td className="p-3">{bill.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!report.recentBills.length ? <Empty text="No bills for this store in this range." /> : null}
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  )
}

function StoreReportMetric({ title, value, tone = 'neutral' }: { title: string; value: string; tone?: 'neutral' | 'good' | 'danger' }) {
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
      <div className="text-xs font-bold uppercase text-slate-500">{title}</div>
      <div className={clsx('mt-2 text-xl font-black', tone === 'good' && 'text-moss', tone === 'danger' && 'text-cranberry', tone === 'neutral' && 'text-ink')}>
        {value}
      </div>
    </div>
  )
}

function StoreBarChart({ title, data, dataKey }: { title: string; data: Array<{ name: string; amount: number; quantity?: number; profit?: number }>; dataKey: 'amount' | 'quantity' | 'profit' }) {
  const metricLabel = dataKey === 'profit' ? 'Gross Revenue' : dataKey === 'quantity' ? 'Quantity' : 'Amount'
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
      <h3 className="mb-3 text-sm font-bold uppercase text-slate-500">{title}</h3>
      <div className="h-72">
        {data.length ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.slice(0, 8)} layout="vertical" margin={{ left: 12, right: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.25)" />
              <XAxis type="number" tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(value) => [dataKey === 'quantity' ? Number(value) : money(Number(value)), metricLabel]} />
              <Bar dataKey={dataKey} name={metricLabel} fill="#3B82F6" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : <Empty text="No chart data for this range." />}
      </div>
    </div>
  )
}

function StoreModal({
  areas,
  defaultAreaId,
  store,
  onClose,
  run
}: {
  areas: Area[]
  defaultAreaId: number
  store: Store | null
  onClose: () => void
  run: (action: () => Promise<string | void>) => Promise<void>
}) {
  const [form, setForm] = useState<StoreInput>({
    areaId: store?.areaId ?? defaultAreaId,
    name: store?.name ?? '',
    type: store?.type ?? 'Retail',
    phone: store?.phone ?? '',
    address: store?.address ?? ''
  })

  return (
    <Modal title={store ? 'Edit Store' : 'Add Store'} onClose={onClose}>
      <form className="grid gap-3" onSubmit={(event) => {
        event.preventDefault()
        run(async () => {
          if (store) await window.nexus.stores.update(store.id, form)
          else await window.nexus.stores.create(form)
          onClose()
          return store ? 'Store updated' : 'Store added'
        })
      }}>
        <Field label="Area">
          <select className={inputClass} value={form.areaId} onChange={(event) => setForm({ ...form, areaId: Number(event.target.value) })}>
            {areas.map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
          </select>
        </Field>
        <Field label="Store Name">
          <input className={inputClass} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
        </Field>
        <Field label="Type">
          <select className={inputClass} value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value as Store['type'] })}>
            <option value="Retail">Retail</option>
            <option value="Wholesale">Wholesale</option>
          </select>
        </Field>
        <Field label="Phone">
          <input className={inputClass} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
        </Field>
        <Field label="Address">
          <textarea className={clsx(inputClass, 'h-24 py-2')} value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button icon={Save} type="submit">Save</Button>
        </div>
      </form>
    </Modal>
  )
}

function Inventory({
  inventory,
  units,
  run
}: {
  inventory: InventoryItem[]
  units: Unit[]
  run: (action: () => Promise<string | void>) => Promise<void>
}) {
  const [editingItem, setEditingItem] = useState<InventoryItem | 'new' | null>(null)
  const [search, setSearch] = useState('')
  const [unitFilter, setUnitFilter] = useState('all')
  const [stockFilter, setStockFilter] = useState<'all' | 'low'>('all')
  const [selectedItems, setSelectedItems] = useState<number[]>([])
  const [adjust, setAdjust] = useState({ itemId: 0, quantity: 0, reason: '' })
  const [selectedType, setSelectedType] = useState<string | null>(null)
  const [reportItem, setReportItem] = useState<InventoryItem | null>(null)
  const [recordPurchase, setRecordPurchase] = useState(false)
  const [movingType, setMovingType] = useState<string | null>(null)
  const [movingItemId, setMovingItemId] = useState<number | null>(null)

  const filteredInventory = inventory.filter((item) => {
    const matchesSearch = [item.sku, item.itemCode, item.name, item.productType, item.unit, item.hsnSac].some((value) => normalize(value).includes(normalize(search)))
    const matchesType = !selectedType || (item.productType || 'Uncategorized') === selectedType
    const matchesUnit = unitFilter === 'all' || item.unit === unitFilter
    const matchesStock = stockFilter === 'all' || item.quantity <= 10
    return matchesSearch && matchesType && matchesUnit && matchesStock
  })
  const productTypes = Array.from(
    inventory.reduce((map, item) => {
      const type = item.productType || 'Uncategorized'
      map.set(type, (map.get(type) ?? 0) + 1)
      return map
    }, new Map<string, number>())
  )
  const selectedTypeItems = selectedType
    ? inventory.filter((item) => (item.productType || 'Uncategorized') === selectedType)
    : []

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && selectedType) {
        setSelectedType(null)
        setSelectedItems([])
        setSearch('')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedType])

  if (reportItem) {
    return <ProductReportView item={reportItem} onBack={() => setReportItem(null)} />
  }

  if (recordPurchase) {
    return <PurchaseRecorder inventory={inventory} units={units} run={run} onBack={() => setRecordPurchase(false)} />
  }

  return (
    <div className="p-6 pt-0">
      <Card className="rounded-t-none border-t-0">
        <ModuleHeader
          title={selectedType ? selectedType : 'Product Types'}
          subtitle={selectedType ? `${filteredInventory.length} products` : `${productTypes.length} categories`}
          back={selectedType ? () => {
            setSelectedType(null)
            setSelectedItems([])
            setSearch('')
          } : undefined}
        >
          {selectedType ? (
            <>
              <SearchInput value={search} onChange={setSearch} placeholder="Search products" />
              <select className={inputClass} value={unitFilter} onChange={(event) => setUnitFilter(event.target.value)}>
                <option value="all">All units</option>
                {units.map((unit) => <option key={unit.id} value={unit.name}>{unit.name}</option>)}
              </select>
              <select className={inputClass} value={stockFilter} onChange={(event) => setStockFilter(event.target.value as typeof stockFilter)}>
                <option value="all">All stock</option>
                <option value="low">Low stock</option>
              </select>
              <Button icon={Trash2} variant="danger" disabled={!selectedItems.length} onClick={() => {
                if (!confirmDelete(`Delete ${selectedItems.length} selected item(s)? Old bill item rows for these products will also be removed.`)) return
                run(async () => {
                  for (const id of selectedItems) await window.nexus.inventory.delete(id)
                  setSelectedItems([])
                  return 'Selected items deleted'
                })
              }}>Delete</Button>
            </>
          ) : null}
          <Button icon={ReceiptText} variant="secondary" onClick={() => setRecordPurchase(true)}>Record Purchase</Button>
          <Button icon={PackagePlus} onClick={() => setEditingItem('new')}>Add Product</Button>
        </ModuleHeader>
        {!selectedType ? (
          <div className="grid gap-2">
            {productTypes.map(([type, count]) => (
              <div
                key={type}
                className={clsx(
                  'flex items-center gap-2 border-b border-slate-100 p-4 hover:bg-slate-50 reorder-row',
                  movingType === type && 'reorder-row-active'
                )}
              >
                <button type="button" onClick={() => setSelectedType(type)} className="min-w-0 flex-1 text-left">
                  <span className="block font-bold">{type}</span>
                  <span className="text-sm text-slate-500">{count} products</span>
                </button>
                <div className="flex gap-1">
                  <IconButton
                    icon={ArrowUp}
                    label="Move product type up"
                    disabled={productTypes.findIndex(([entry]) => entry === type) === 0}
                    onClick={() => run(async () => {
                      setMovingType(type)
                      await window.nexus.inventory.moveType(type, 'up')
                      window.setTimeout(() => setMovingType(null), 360)
                      return 'Product type moved'
                    })}
                  />
                  <IconButton
                    icon={ArrowDown}
                    label="Move product type down"
                    disabled={productTypes.findIndex(([entry]) => entry === type) === productTypes.length - 1}
                    onClick={() => run(async () => {
                      setMovingType(type)
                      await window.nexus.inventory.moveType(type, 'down')
                      window.setTimeout(() => setMovingType(null), 360)
                      return 'Product type moved'
                    })}
                  />
                </div>
                <span className="text-sm font-semibold text-slate-500">Open</span>
              </div>
            ))}
            {!productTypes.length ? <Empty text="No product types yet." /> : null}
          </div>
        ) : (
        <div className="animate-slide-in">
        <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
          <h3 className="mb-3 text-sm font-bold uppercase text-slate-500">Stock Adjustment</h3>
          <form className="grid grid-cols-1 items-end gap-4 md:grid-cols-2 xl:grid-cols-[minmax(280px,1.5fr)_minmax(170px,0.7fr)_minmax(260px,1.2fr)_120px]" onSubmit={(event) => {
          event.preventDefault()
          run(async () => {
            await window.nexus.inventory.adjustStock(adjust.itemId, adjust.quantity, adjust.reason)
            setAdjust({ ...adjust, quantity: 0, reason: '' })
            return 'Stock adjusted'
          })
        }}>
            <Field label="Item" className="min-w-0">
              <ProductPicker inventory={inventory} value={adjust.itemId} onChange={(itemId) => setAdjust({ ...adjust, itemId })} />
            </Field>
            <Field label="Quantity Change" className="min-w-0">
              <input className={clsx(inputClass, 'w-full min-w-0')} type="number" value={adjust.quantity} onChange={(event) => setAdjust({ ...adjust, quantity: Number(event.target.value) })} />
            </Field>
            <Field label="Reason" className="min-w-0">
              <input className={clsx(inputClass, 'w-full min-w-0')} value={adjust.reason} onChange={(event) => setAdjust({ ...adjust, reason: event.target.value })} />
            </Field>
            <Button icon={Plus} type="submit" className="w-full" disabled={!inventory.length || !adjust.itemId}>Apply</Button>
          </form>
        </div>
        <div className="mb-4 mt-5 flex items-center justify-between">
          <h3 className="text-sm font-bold uppercase text-slate-500">Primary Stock</h3>
          <div className="flex items-center gap-2">
            <span className="text-sm text-slate-500">{filteredInventory.length} items</span>
          </div>
        </div>
        <div className="overflow-hidden rounded-md border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                <th className="w-10 p-3">
                  <input
                    type="checkbox"
                    checked={filteredInventory.length > 0 && filteredInventory.every((item) => selectedItems.includes(item.id))}
                    onChange={(event) => setSelectedItems(event.target.checked ? filteredInventory.map((item) => item.id) : [])}
                  />
                </th>
                <th className="p-3">SKU</th>
                <th className="p-3">Code</th>
                <th className="p-3">Name</th>
                <th className="p-3">Type</th>
                <th className="p-3">HSN/SAC</th>
                <th className="p-3">Unit</th>
                <th className="p-3">Sale</th>
                <th className="p-3">Buying</th>
                <th className="p-3">Secondary</th>
                <th className="p-3">Stock</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredInventory.map((item) => (
                <tr key={item.id} className={clsx('reorder-row', movingItemId === item.id && 'reorder-row-active')}>
                  <td className="p-3">
                    <input
                      type="checkbox"
                      checked={selectedItems.includes(item.id)}
                      onChange={(event) =>
                        setSelectedItems((current) =>
                          event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id)
                        )
                      }
                    />
                  </td>
                  <td className="p-3 font-semibold">{item.sku}</td>
                  <td className="p-3 font-semibold">{item.itemCode || '-'}</td>
                  <td className="p-3">{item.name}</td>
                  <td className="p-3">{item.productType || '-'}</td>
                  <td className="p-3">{item.hsnSac || '-'}</td>
                  <td className="p-3">{item.unit}</td>
                  <td className="p-3">{money(item.salePrice)}</td>
                  <td className="p-3">{money(item.purchasePrice)}</td>
                  <td className="p-3">{item.secondaryUnit ? `${item.conversionQuantity} ${item.secondaryUnit} / ${item.unit} @ ${money(item.secondarySalePrice)}` : '-'}</td>
                  <td className={clsx('p-3 font-bold', item.quantity <= 10 ? 'text-cranberry' : 'text-moss')}>{formatStock(item)}</td>
                  <td className="p-3">
                    <div className="flex justify-end gap-1">
                      <IconButton
                        icon={ArrowUp}
                        label="Move product up"
                        disabled={selectedTypeItems.findIndex((entry) => entry.id === item.id) === 0}
                        onClick={() => run(async () => {
                          setMovingItemId(item.id)
                          await window.nexus.inventory.moveItem(item.id, 'up')
                          window.setTimeout(() => setMovingItemId(null), 360)
                          return 'Product moved'
                        })}
                      />
                      <IconButton
                        icon={ArrowDown}
                        label="Move product down"
                        disabled={selectedTypeItems.findIndex((entry) => entry.id === item.id) === selectedTypeItems.length - 1}
                        onClick={() => run(async () => {
                          setMovingItemId(item.id)
                          await window.nexus.inventory.moveItem(item.id, 'down')
                          window.setTimeout(() => setMovingItemId(null), 360)
                          return 'Product moved'
                        })}
                      />
                      <IconButton icon={BarChart3} label="Product analysis" onClick={() => setReportItem(item)} />
                      <IconButton icon={Edit3} label="Edit item" onClick={() => setEditingItem(item)} />
                      <IconButton
                        icon={Trash2}
                        label="Delete item"
                        className="text-cranberry"
                        onClick={() => {
                          if (!confirmDelete(`Delete item "${item.name}"? Old bill item rows for this product will also be removed.`)) return
                          run(async () => {
                            await window.nexus.inventory.delete(item.id)
                            return 'Item deleted'
                          })
                        }}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!filteredInventory.length ? <div className="mt-4"><Empty text="No inventory items match the filters." /></div> : null}
        </div>
        )}
      </Card>
      {editingItem ? (
        <ItemModal
          units={units}
          item={editingItem === 'new' ? null : editingItem}
          defaults={editingItem === 'new' && selectedType ? itemDefaultsForProductType(inventory, selectedType, units) : undefined}
          run={run}
          onClose={() => setEditingItem(null)}
        />
      ) : null}
    </div>
  )
}

function PurchaseRecorder({
  inventory,
  units,
  run,
  onBack
}: {
  inventory: InventoryItem[]
  units: Unit[]
  run: (action: () => Promise<string | void>) => Promise<void>
  onBack: () => void
}) {
  const [supplier, setSupplier] = useState({
    supplierName: '',
    supplierPhone: '',
    supplierGst: '',
    supplierAddress: '',
    invoiceNumber: '',
    purchaseDate: today(),
    notes: ''
  })
  const [lines, setLines] = useState<PurchaseLineState[]>([{ itemId: 0, quantity: 1, unitPrice: 0 }])
  const [editingItem, setEditingItem] = useState<InventoryItem | 'new' | null>(null)
  const productInputRefs = useRef<Array<HTMLInputElement | null>>([])
  const quantityInputRefs = useRef<Array<HTMLInputElement | null>>([])
  const selectedLineItems = lines.map((line) => inventory.find((item) => item.id === line.itemId)).filter(Boolean) as InventoryItem[]
  const total = lines.reduce((sum, line) => sum + (line.itemId ? line.quantity * line.unitPrice : 0), 0)

  const updateLine = (index: number, next: Partial<PurchaseLineState>) => {
    setLines((current) => current.map((line, lineIndex) => lineIndex === index ? { ...line, ...next } : line))
  }

  const selectItem = (index: number, itemId: number) => {
    const item = inventory.find((entry) => entry.id === itemId)
    updateLine(index, {
      itemId,
      unitPrice: item?.purchasePrice ?? 0
    })
  }

  const addPurchaseLineAndFocus = () => {
    const nextIndex = lines.length
    setLines((current) => [...current, { itemId: 0, quantity: 1, unitPrice: 0 }])
    window.setTimeout(() => productInputRefs.current[nextIndex]?.focus(), 0)
  }

  const purchaseInput = (): CreatePurchaseInput => ({
    ...supplier,
    items: lines
      .filter((line) => line.itemId && line.quantity > 0)
      .map((line): PurchaseLineInput => ({
        itemId: line.itemId,
        quantity: Number(line.quantity || 0),
        unitPrice: Number(line.unitPrice || 0)
      }))
  })

  return (
    <div className="p-6 pt-0">
      <Card className="rounded-t-none border-t-0">
        <ModuleHeader title="Record Purchase" subtitle="Generate purchase bill and increase stock" back={onBack}>
          <Button icon={PackagePlus} variant="secondary" onClick={() => setEditingItem('new')}>Add Product</Button>
          <Button icon={Save} onClick={() => run(async () => {
            await window.nexus.inventory.createPurchase(purchaseInput())
            onBack()
            return 'Purchase recorded'
          })}>Save Purchase</Button>
        </ModuleHeader>

        <div className="grid gap-4">
          <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
              <Field label="Company / Supplier" className="min-w-0">
                <input className={clsx(inputClass, 'w-full min-w-0')} value={supplier.supplierName} onChange={(event) => setSupplier({ ...supplier, supplierName: event.target.value })} />
              </Field>
              <Field label="Phone" className="min-w-0">
                <input className={clsx(inputClass, 'w-full min-w-0')} value={supplier.supplierPhone} onChange={(event) => setSupplier({ ...supplier, supplierPhone: event.target.value })} />
              </Field>
              <Field label="GST / Tax ID" className="min-w-0">
                <input className={clsx(inputClass, 'w-full min-w-0')} value={supplier.supplierGst} onChange={(event) => setSupplier({ ...supplier, supplierGst: event.target.value })} />
              </Field>
              <Field label="Purchase Bill No." className="min-w-0">
                <input className={clsx(inputClass, 'w-full min-w-0')} value={supplier.invoiceNumber} onChange={(event) => setSupplier({ ...supplier, invoiceNumber: event.target.value })} />
              </Field>
              <Field label="Date" className="min-w-0">
                <input className={clsx(inputClass, 'w-full min-w-0')} type="date" value={supplier.purchaseDate} onChange={(event) => setSupplier({ ...supplier, purchaseDate: event.target.value })} />
              </Field>
              <Field label="Total" className="min-w-0">
                <div className="flex h-10 min-w-0 items-center rounded-md border border-slate-200 bg-white px-3 text-sm font-black text-moss">{money(total)}</div>
              </Field>
            </div>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <Field label="Address" className="min-w-0">
                <input className={clsx(inputClass, 'w-full min-w-0')} value={supplier.supplierAddress} onChange={(event) => setSupplier({ ...supplier, supplierAddress: event.target.value })} />
              </Field>
              <Field label="Notes" className="min-w-0">
                <input className={clsx(inputClass, 'w-full min-w-0')} value={supplier.notes} onChange={(event) => setSupplier({ ...supplier, notes: event.target.value })} />
              </Field>
            </div>
          </div>

          <div className="overflow-visible rounded-md border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-500">
                <tr>
                  <th className="p-3">Product</th>
                  <th className="w-32 p-3">Qty</th>
                  <th className="w-40 p-3">Buying Rate</th>
                  <th className="w-40 p-3">Amount</th>
                  <th className="w-40 p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lines.map((line, index) => {
                  const item = inventory.find((entry) => entry.id === line.itemId)
                  return (
                    <tr key={index}>
                      <td className="p-3">
                        <ProductPicker
                          inventory={inventory}
                          value={line.itemId}
                          onChange={(itemId) => selectItem(index, itemId)}
                          inputRef={(element) => {
                            productInputRefs.current[index] = element
                          }}
                          onSelectComplete={() => quantityInputRefs.current[index]?.focus()}
                        />
                      </td>
                      <td className="p-3">
                        <input
                          ref={(element) => {
                            quantityInputRefs.current[index] = element
                          }}
                          className={inputClass}
                          type="number"
                          min="0"
                          step="1"
                          value={line.quantity}
                          onChange={(event) => updateLine(index, { quantity: Number(event.target.value) })}
                          onKeyDown={(event) => {
                            if (event.key !== 'Enter') return
                            event.preventDefault()
                            addPurchaseLineAndFocus()
                          }}
                        />
                      </td>
                      <td className="p-3">
                        <input className={inputClass} type="number" min="0" step="0.01" value={line.unitPrice} onChange={(event) => updateLine(index, { unitPrice: Number(event.target.value) })} />
                      </td>
                      <td className="p-3 font-bold">{money(line.quantity * line.unitPrice)}</td>
                      <td className="p-3">
                        <div className="flex justify-end gap-1">
                          <Button type="button" variant="secondary" disabled={!item} onClick={() => item && setEditingItem(item)}>Edit Product</Button>
                          <IconButton icon={Trash2} label="Remove line" onClick={() => setLines((current) => current.length === 1 ? [{ itemId: 0, quantity: 1, unitPrice: 0 }] : current.filter((_, lineIndex) => lineIndex !== index))} />
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-semibold text-slate-500">
              {selectedLineItems.length} products selected. Stock will increase only after saving this purchase.
            </div>
            <div className="flex gap-2">
              <Button type="button" icon={Plus} variant="secondary" onClick={addPurchaseLineAndFocus}>Add Line</Button>
              <Button type="button" icon={Save} onClick={() => run(async () => {
                await window.nexus.inventory.createPurchase(purchaseInput())
                onBack()
                return 'Purchase recorded'
              })}>Save Purchase</Button>
            </div>
          </div>
        </div>
      </Card>

      {editingItem ? (
        <ItemModal
          units={units}
          item={editingItem === 'new' ? null : editingItem}
          run={run}
          onClose={() => setEditingItem(null)}
        />
      ) : null}
    </div>
  )
}

function ProductReportView({ item, onBack }: { item: InventoryItem; onBack: () => void }) {
  const [range, setRange] = useState<ProductReportRange>('1m')
  const [report, setReport] = useState<ProductReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let mounted = true
    setLoading(true)
    setError('')

    window.nexus.inventory.report(item.id, range)
      .then((next) => {
        if (mounted) setReport(next as ProductReport)
      })
      .catch((reason) => {
        if (mounted) setError(reason instanceof Error ? reason.message : String(reason))
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })

    return () => {
      mounted = false
    }
  }, [item.id, range])

  const statusTotal = report?.statusSplit.reduce((sum, entry) => sum + entry.amount, 0) ?? 0

  return (
    <div className="min-h-[calc(100vh-56px)] p-6">
      <Card className="animate-slide-in">
        <ModuleHeader
          title={`${item.name} Analysis`}
          subtitle={`${item.sku}${item.itemCode ? ` / ${item.itemCode}` : ''} - ${item.productType || 'Uncategorized'}`}
          back={onBack}
        >
          <select className={inputClass} value={range} onChange={(event) => setRange(event.target.value as ProductReportRange)}>
            {productReportRanges.map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}
          </select>
        </ModuleHeader>

        {loading ? (
          <Empty text="Loading product analysis..." />
        ) : error ? (
          <Empty text={error} />
        ) : report ? (
          <div className="grid gap-5">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-7">
              <StoreReportMetric title="Product Sales" value={money(report.totalAmount)} />
              <StoreReportMetric title="Pending Exposure" value={money(report.pendingAmount)} tone={report.pendingAmount > 0 ? 'danger' : 'good'} />
              <StoreReportMetric title="Gross Revenue" value={money(report.profitAmount)} tone="good" />
              <StoreReportMetric title="Quantity Sold" value={String(report.quantityTotal)} />
              <StoreReportMetric title="Stores" value={String(report.storeCount)} />
              <StoreReportMetric title="Areas" value={String(report.areaCount)} />
              <StoreReportMetric title="Avg Unit" value={money(report.averageUnitPrice)} />
            </div>

            <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
              <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-bold uppercase text-slate-500">Product Sales, Gross Revenue & Quantity</h3>
                  <span className="text-xs font-semibold text-slate-500">{productReportRanges.find((entry) => entry.value === range)?.label}</span>
                </div>
                <div className="h-72">
                  {report.timeline.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={report.timeline}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.25)" />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(value) => money(Number(value))} />
                        <Line type="monotone" dataKey="amount" name="Sales" stroke="#3B82F6" strokeWidth={2.5} dot={false} />
                        <Line type="monotone" dataKey="profit" name="Gross Revenue" stroke="#10B981" strokeWidth={2.5} dot={false} />
                        <Line type="monotone" dataKey="quantity" name="Quantity" stroke="#F59E0B" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : <Empty text="No trend data for this range." />}
                </div>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
                <h3 className="mb-3 text-sm font-bold uppercase text-slate-500">Payment Exposure</h3>
                <div className="grid gap-3">
                  {report.statusSplit.length ? report.statusSplit.map((entry) => {
                    const width = statusTotal > 0 ? Math.max(6, (entry.amount / statusTotal) * 100) : 0
                    return (
                      <div key={entry.status} className="rounded-md border border-slate-200 bg-white p-3">
                        <div className="mb-2 flex items-center justify-between text-sm">
                          <span className="font-bold text-ink">{entry.status}</span>
                          <span className="font-semibold text-slate-600">{entry.count} bills - {money(entry.amount)}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                          <div className={clsx('h-full rounded-full', entry.status === 'Paid' ? 'bg-moss' : entry.status === 'Partial' ? 'bg-saffron' : 'bg-cranberry')} style={{ width: `${width}%` }} />
                        </div>
                      </div>
                    )
                  }) : <Empty text="No payment exposure data." />}
                </div>
              </div>
            </div>

            <div className="grid gap-4 xl:grid-cols-3">
              <StoreBarChart
                title="Top Buying Stores"
                data={report.topStores.map((store) => ({ name: store.name, amount: store.amount, quantity: store.quantity, profit: store.profit }))}
                dataKey="amount"
              />
              <StoreBarChart
                title="Area Demand Mix"
                data={report.topAreas.map((area) => ({ name: area.name, amount: area.amount, quantity: area.quantity, profit: area.profit }))}
                dataKey="amount"
              />
              <StoreBarChart
                title="Quantity By Store"
                data={report.topStores.map((store) => ({ name: store.name, amount: store.amount, quantity: store.quantity, profit: store.profit }))}
                dataKey="quantity"
              />
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <ProductStoreList title="Top Buying Stores" stores={report.topStores} />
              <ProductStoreList title="Lowest Buying Stores" stores={report.lowestStores} />
              <ProductAreaList title="Area Performance" areas={report.topAreas} />
              <ProductBillsList bills={report.recentBills} />
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  )
}

function ProductStoreList({ title, stores }: { title: string; stores: ProductReportStore[] }) {
  const [expanded, setExpanded] = useState(false)
  const visible = expanded ? stores : stores.slice(0, 5)

  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-bold uppercase text-slate-500">{title}</h3>
        {stores.length > 5 ? (
          <Button type="button" variant="ghost" onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Show Less' : `Show More (${stores.length - 5})`}
          </Button>
        ) : null}
      </div>
      <div className="overflow-hidden rounded-md border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500">
            <tr>
              <th className="p-3">Store</th>
              <th className="p-3 text-right">Qty</th>
              <th className="p-3 text-right">Sales</th>
              <th className="p-3 text-right">Pending</th>
              <th className="p-3 text-right">Gross Revenue</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visible.map((store) => (
              <tr key={store.id}>
                <td className="p-3">
                  <div className="font-bold text-ink">{store.name}</div>
                  <div className="text-xs font-semibold text-slate-500">{store.areaName} - {store.type}</div>
                </td>
                <td className="p-3 text-right font-semibold">{store.quantity}</td>
                <td className="p-3 text-right font-semibold">{money(store.amount)}</td>
                <td className="p-3 text-right font-semibold text-cranberry">{money(store.pendingAmount)}</td>
                <td className="p-3 text-right font-bold text-moss">{money(store.profit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!stores.length ? <Empty text="No store data for this range." /> : null}
      </div>
    </div>
  )
}

function ProductAreaList({ title, areas }: { title: string; areas: ProductReportArea[] }) {
  const [expanded, setExpanded] = useState(false)
  const visible = expanded ? areas : areas.slice(0, 5)

  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-bold uppercase text-slate-500">{title}</h3>
        {areas.length > 5 ? (
          <Button type="button" variant="ghost" onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Show Less' : `Show More (${areas.length - 5})`}
          </Button>
        ) : null}
      </div>
      <div className="overflow-hidden rounded-md border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500">
            <tr>
              <th className="p-3">Area</th>
              <th className="p-3 text-right">Stores</th>
              <th className="p-3 text-right">Qty</th>
              <th className="p-3 text-right">Sales</th>
              <th className="p-3 text-right">Gross Revenue</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visible.map((area) => (
              <tr key={area.id}>
                <td className="p-3 font-bold text-ink">{area.name}</td>
                <td className="p-3 text-right font-semibold">{area.storeCount}</td>
                <td className="p-3 text-right font-semibold">{area.quantity}</td>
                <td className="p-3 text-right font-semibold">{money(area.amount)}</td>
                <td className="p-3 text-right font-bold text-moss">{money(area.profit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!areas.length ? <Empty text="No area data for this range." /> : null}
      </div>
    </div>
  )
}

function ProductBillsList({ bills }: { bills: Bill[] }) {
  const [expanded, setExpanded] = useState(false)
  const visible = expanded ? bills : bills.slice(0, 5)

  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-bold uppercase text-slate-500">Recent Product Bills</h3>
        {bills.length > 5 ? (
          <Button type="button" variant="ghost" onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Show Less' : `Show More (${bills.length - 5})`}
          </Button>
        ) : null}
      </div>
      <div className="overflow-hidden rounded-md border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500">
            <tr>
              <th className="p-3">Bill</th>
              <th className="p-3">Store</th>
              <th className="p-3">Area</th>
              <th className="p-3">Date</th>
              <th className="p-3 text-right">Bill Amount</th>
              <th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visible.map((bill) => (
              <tr key={bill.id}>
                <td className="p-3 font-bold">{bill.billNumber}</td>
                <td className="p-3">{bill.storeName}</td>
                <td className="p-3">{bill.areaName}</td>
                <td className="p-3">{bill.billDate}</td>
                <td className="p-3 text-right font-semibold">{money(bill.totalAmount)}</td>
                <td className="p-3">{bill.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!bills.length ? <Empty text="No bills contain this product in this range." /> : null}
      </div>
    </div>
  )
}

function ItemModal({
  units,
  item,
  defaults,
  onClose,
  run
}: {
  units: Unit[]
  item: InventoryItem | null
  defaults?: Partial<InventoryItemInput>
  onClose: () => void
  run: (action: () => Promise<string | void>) => Promise<void>
}) {
  const [form, setForm] = useState<InventoryItemInput>({
    sku: item?.sku ?? defaults?.sku ?? '',
    name: item?.name ?? '',
    itemCode: item?.itemCode ?? '',
    productType: item?.productType ?? defaults?.productType ?? '',
    unit: item?.unit ?? defaults?.unit ?? units[0]?.name ?? 'pc',
    secondaryUnit: item?.secondaryUnit ?? defaults?.secondaryUnit ?? '',
    conversionQuantity: item?.conversionQuantity ?? defaults?.conversionQuantity ?? 0,
    hsnSac: item?.hsnSac ?? defaults?.hsnSac ?? '',
    salePrice: item?.salePrice ?? 0,
    purchasePrice: item?.purchasePrice ?? 0,
    secondarySalePrice: item?.secondarySalePrice ?? defaults?.secondarySalePrice ?? 0,
    openingStock: 0
  })

  return (
    <Modal title={item ? 'Edit Item' : 'Add Item'} onClose={onClose}>
      <form className="grid gap-3" onSubmit={(event) => {
        event.preventDefault()
        run(async () => {
          if (item) await window.nexus.inventory.update(item.id, form)
          else await window.nexus.inventory.create(form)
          onClose()
          return item ? 'Item updated' : 'Item added'
        })
      }}>
        <div className="grid grid-cols-3 gap-3">
          <Field label="SKU">
            <input className={inputClass} value={form.sku} onChange={(event) => setForm({ ...form, sku: event.target.value })} />
          </Field>
          <Field label="Print Code">
            <input className={inputClass} value={form.itemCode ?? ''} onChange={(event) => setForm({ ...form, itemCode: event.target.value.toUpperCase() })} placeholder="PL" />
          </Field>
          <Field label="Name">
            <input className={inputClass} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Product Type">
            <input className={inputClass} value={form.productType ?? ''} onChange={(event) => setForm({ ...form, productType: event.target.value })} placeholder="e.g. Stent, Balloon, Wire" />
          </Field>
          <Field label="HSN/SAC">
            <input className={inputClass} value={form.hsnSac ?? ''} onChange={(event) => setForm({ ...form, hsnSac: event.target.value })} />
          </Field>
        </div>
        <div className="grid grid-cols-4 gap-3">
          <Field label="Unit">
            <select className={inputClass} value={form.unit} onChange={(event) => setForm({ ...form, unit: event.target.value })}>
              {units.map((unit) => <option key={unit.id} value={unit.name}>{unit.name}</option>)}
            </select>
          </Field>
          <Field label="Sale Price">
            <input className={inputClass} type="number" min="0" step="0.01" value={form.salePrice} onChange={(event) => setForm({ ...form, salePrice: Number(event.target.value) })} />
          </Field>
          <Field label="Buying Price">
            <input className={inputClass} type="number" min="0" step="0.01" value={form.purchasePrice} onChange={(event) => setForm({ ...form, purchasePrice: Number(event.target.value) })} />
          </Field>
          {!item ? (
            <Field label="Opening Stock">
              <input className={inputClass} type="number" min="0" value={form.openingStock} onChange={(event) => setForm({ ...form, openingStock: Number(event.target.value) })} />
            </Field>
          ) : <div />}
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Secondary Unit">
            <input className={inputClass} value={form.secondaryUnit ?? ''} onChange={(event) => setForm({ ...form, secondaryUnit: event.target.value })} placeholder="strip" />
          </Field>
          <Field label={`How many in 1 ${form.unit || 'unit'}`}>
            <input className={inputClass} type="number" min="0" step="0.01" value={form.conversionQuantity ?? 0} onChange={(event) => setForm({ ...form, conversionQuantity: Number(event.target.value) })} />
          </Field>
          <Field label="Secondary Price">
            <input className={inputClass} type="number" min="0" step="0.01" value={form.secondarySalePrice ?? 0} onChange={(event) => setForm({ ...form, secondarySalePrice: Number(event.target.value) })} />
          </Field>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button icon={Save} type="submit">Save</Button>
        </div>
      </form>
    </Modal>
  )
}

function Billing({
  areas,
  stores,
  inventory,
  units,
  bills,
  invoiceSettings,
  defaultTemplate,
  showPendingPrintList,
  run
}: {
  areas: Area[]
  stores: Store[]
  inventory: InventoryItem[]
  units: Unit[]
  bills: Bill[]
  invoiceSettings: InvoiceSettings
  defaultTemplate: PrintTemplate
  showPendingPrintList: boolean
  run: (action: () => Promise<string | void>) => Promise<void>
}) {
  const restoredDraft = useRef(false)
  const [mode, setMode] = useState<BillMode>('Single')
  const [areaId, setAreaId] = useState(areas[0]?.id ?? 0)
  const [storeId, setStoreId] = useState(0)
  const [billDate, setBillDate] = useState(today())
  const [singlePaidAmount, setSinglePaidAmount] = useState(0)
  const [singleNotes, setSingleNotes] = useState('')
  const [singleReplacementQuantity, setSingleReplacementQuantity] = useState(0)
  const [singleReplacementUnit, setSingleReplacementUnit] = useState('')
  const [expectedPaymentDate, setExpectedPaymentDate] = useState('')
  const [template, setTemplate] = useState<PrintTemplate>(() => defaultTemplate)
  const [includeProductSummary, setIncludeProductSummary] = useState(() => savedBatchSummaryOptions().includeProductSummary)
  const [includeAmountSummary, setIncludeAmountSummary] = useState(() => savedBatchSummaryOptions().includeAmountSummary)
  const [lastBatchId, setLastBatchId] = useState<number | null>(null)
  const [lastBillId, setLastBillId] = useState<number | null>(null)
  const [printBusy, setPrintBusy] = useState(false)
  const [singleLines, setSingleLines] = useState<BillLineState[]>([])
  const [drafts, setDrafts] = useState<LegionDraft[]>([])
  const [savedDrafts, setSavedDrafts] = useState<SavedBillingDraft[]>(() => loadSavedBillingDrafts())
  const [storeSearch, setStoreSearch] = useState('')
  const [preferredSaleUnit, setPreferredSaleUnit] = useState('')
  const storeSearchRef = useRef<HTMLInputElement>(null)
  const storeSearchShellRef = useRef<HTMLLabelElement>(null)
  const storeSearchFocusRequestedRef = useRef(false)
  const latestProductSearchFocusRef = useRef<(() => void) | null>(null)
  const printBusyRef = useRef(false)

  const focusStoreSearch = (select = false) => {
    storeSearchFocusRequestedRef.current = true
    window.requestAnimationFrame(() => {
      storeSearchRef.current?.focus()
      if (select) storeSearchRef.current?.select()
    })
  }

  useEffect(() => {
    setTemplate(defaultTemplate)
  }, [defaultTemplate])

  useEffect(() => {
    if (restoredDraft.current) return
    restoredDraft.current = true
    const saved = localStorage.getItem('stent-billing-draft')
    if (!saved) return
    try {
      const draft = JSON.parse(saved) as {
        mode?: BillMode
        areaId?: number
        storeId?: number
        billDate?: string
        singlePaidAmount?: number
        singleNotes?: string
        singleReplacementQuantity?: number
        singleReplacementUnit?: string
        expectedPaymentDate?: string
        template?: PrintTemplate
        singleLines?: BillLineState[]
        drafts?: LegionDraft[]
      }
      if (draft.mode) setMode(draft.mode)
      if (draft.areaId) setAreaId(draft.areaId)
      if (draft.storeId) setStoreId(draft.storeId)
      setBillDate(today())
      if (typeof draft.singlePaidAmount === 'number') setSinglePaidAmount(draft.singlePaidAmount)
      if (draft.singleNotes !== undefined) setSingleNotes(draft.singleNotes)
      if (typeof draft.singleReplacementQuantity === 'number') setSingleReplacementQuantity(draft.singleReplacementQuantity)
      if (draft.singleReplacementUnit !== undefined) setSingleReplacementUnit(draft.singleReplacementUnit)
      if (draft.expectedPaymentDate !== undefined) setExpectedPaymentDate(draft.expectedPaymentDate)
      if (draft.template) setTemplate(normalizePrintTemplate(draft.template))
      if (draft.singleLines?.length) setSingleLines(draft.singleLines)
      if (draft.drafts?.length) setDrafts(normalizeLegionDrafts(draft.drafts))
    } catch {
      localStorage.removeItem('stent-billing-draft')
    }
  }, [])

  useEffect(() => {
    let mounted = true

    const loadDrafts = async () => {
      const records = await window.nexus.billing.drafts() as BillingDraftRecord[]
      const databaseDrafts = records
        .map(parseSavedBillingDraft)
        .filter((draft): draft is SavedBillingDraft => Boolean(draft))

      const legacyDrafts = loadSavedBillingDrafts()
      if (legacyDrafts.length) {
        for (const draft of legacyDrafts) {
          await window.nexus.billing.saveDraft({
            label: draft.label,
            total: draft.total,
            payload: JSON.stringify(draft.payload)
          })
        }
        localStorage.removeItem('stent-billing-drafts')
        const migratedRecords = await window.nexus.billing.drafts() as BillingDraftRecord[]
        const migratedDrafts = migratedRecords
          .map(parseSavedBillingDraft)
          .filter((draft): draft is SavedBillingDraft => Boolean(draft))
        if (mounted) setSavedDrafts(migratedDrafts)
        return
      }

      if (mounted) setSavedDrafts(databaseDrafts)
    }

    void loadDrafts()

    return () => {
      mounted = false
    }
  }, [])

  useEffect(() => {
    if (!restoredDraft.current) return
    localStorage.setItem(
      'stent-billing-draft',
      JSON.stringify(currentDraftPayload())
    )
  }, [mode, areaId, storeId, billDate, singlePaidAmount, singleNotes, singleReplacementQuantity, singleReplacementUnit, expectedPaymentDate, template, singleLines, drafts])

  useEffect(() => {
    if (!areaId && areas[0]) setAreaId(areas[0].id)
  }, [areas, areaId])

  useEffect(() => {
    if (!storeSearchFocusRequestedRef.current) return
    const timer = window.setTimeout(() => {
      storeSearchRef.current?.focus()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [stores, inventory, bills, areaId, mode])

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (target && storeSearchShellRef.current?.contains(target)) return
      storeSearchFocusRequestedRef.current = false
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    return () => window.removeEventListener('pointerdown', onPointerDown, true)
  }, [])

  useEffect(() => {
    if (mode === 'Legion') {
      const savedOptions = savedBatchSummaryOptions()
      setIncludeAmountSummary(savedOptions.includeAmountSummary)
      setIncludeProductSummary(savedOptions.includeProductSummary)
    } else {
      setIncludeAmountSummary(false)
      setIncludeProductSummary(false)
    }
  }, [mode])

  const areaStores = stores.filter((store) => store.areaId === areaId)
  const taxRate = Number(invoiceSettings.cgstRate || 0) + Number(invoiceSettings.sgstRate || 0)
  const trimmedStoreSearch = normalize(storeSearch)
  const addableAreaStores = trimmedStoreSearch ? areaStores.filter((store) => {
    const matchesSearch = [store.name, store.phone, store.address, store.type].some((value) => normalize(value).includes(trimmedStoreSearch))
    return matchesSearch && (mode === 'Single' || !drafts.some((draft) => draft.storeId === store.id))
  }) : []
  const singleTotal = linesTotal(singleLines, taxRate)
  const legionTotal = drafts.reduce((sum, draft) => sum + linesTotal(draft.items, taxRate), 0)
  const selectedSingleStore = stores.find((store) => store.id === storeId)
  const hasActiveBill = mode === 'Single' ? singleLines.length > 0 : drafts.length > 0
  const canSaveDraft = mode === 'Single' ? Boolean(storeId && singleLines.length) : drafts.length > 0
  const singleValidLines = singleLines.filter((line) => line.itemId)
  const draftsWithValidLines = drafts.filter((draft) => draft.items.some((line) => line.itemId))
  const canGenerate = mode === 'Single'
    ? Boolean(storeId && inventory.length && singleValidLines.length)
    : Boolean(draftsWithValidLines.length && inventory.length)
  const saveSavedDrafts = (next: SavedBillingDraft[]) => {
    setSavedDrafts(next)
  }
  const currentDraftPayload = (): BillingDraftPayload => ({
    mode,
    areaId,
    storeId,
    billDate,
    singlePaidAmount,
    singleNotes,
    singleReplacementQuantity,
    singleReplacementUnit,
    expectedPaymentDate,
    template,
    singleLines,
    drafts
  })
  const saveDraft = async () => {
    if (!canSaveDraft) return
    const total = mode === 'Single' ? singleTotal : legionTotal
    const label = mode === 'Single'
      ? selectedSingleStore?.name || 'Single bill'
      : `${areas.find((area) => area.id === areaId)?.name || 'Legion'} batch`
    const payload = currentDraftPayload()
    const record = await window.nexus.billing.saveDraft({
      label,
      total,
      payload: JSON.stringify(payload)
    }) as BillingDraftRecord
    const nextDraft = parseSavedBillingDraft(record)
    if (nextDraft) saveSavedDrafts([nextDraft, ...savedDrafts].slice(0, 30))
    localStorage.setItem(
      'stent-billing-draft',
      JSON.stringify(payload)
    )
  }
  const restoreSavedDraft = (draft: SavedBillingDraft) => {
    const payload = draft.payload
    setMode(payload.mode)
    setAreaId(payload.areaId || areas[0]?.id || 0)
    setStoreId(payload.storeId || 0)
    setBillDate(payload.billDate || today())
    setSinglePaidAmount(payload.singlePaidAmount || 0)
    setSingleNotes(payload.singleNotes || '')
    setSingleReplacementQuantity(payload.singleReplacementQuantity || 0)
    setSingleReplacementUnit(payload.singleReplacementUnit || '')
    setExpectedPaymentDate(payload.expectedPaymentDate || '')
    setTemplate(normalizePrintTemplate(payload.template || defaultTemplate))
    setSingleLines(payload.singleLines || [])
    setDrafts(normalizeLegionDrafts(payload.drafts || []))
  }
  const deleteSavedDraft = async (id: number) => {
    await window.nexus.billing.deleteDraft(id)
    saveSavedDrafts(savedDrafts.filter((draft) => draft.id !== id))
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        void saveDraft()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mode, areaId, storeId, billDate, singlePaidAmount, singleNotes, singleReplacementQuantity, singleReplacementUnit, expectedPaymentDate, template, singleLines, drafts, savedDrafts, canSaveDraft])

  const updateLine = (lines: BillLineState[], setLines: (lines: BillLineState[]) => void, index: number, next: Partial<BillLineState>) => {
    if (next.itemId && lines.some((line, lineIndex) => lineIndex !== index && line.itemId === next.itemId)) return
    if (next.saleUnit) setPreferredSaleUnit(next.saleUnit)
    setLines(lines.map((line, lineIndex) => {
      if (lineIndex !== index) return line
      const item = next.itemId ? inventory.find((entry) => entry.id === next.itemId) : null
      const merged = { ...line, ...next }
      const activeItem = item ?? inventory.find((entry) => entry.id === merged.itemId)
      if (item) {
        const nextUnit = preferredSaleUnit && (item.unit === preferredSaleUnit || item.secondaryUnit === preferredSaleUnit) ? preferredSaleUnit : item.unit
        merged.saleUnit = nextUnit
        merged.unitPrice = nextUnit === item.secondaryUnit ? item.secondarySalePrice : item.salePrice
      } else if (next.saleUnit && activeItem) {
        merged.unitPrice = next.saleUnit === activeItem.secondaryUnit ? activeItem.secondarySalePrice : activeItem.salePrice
      }
      return merged
    }))
  }

  const updateDraft = (storeIdForDraft: number, next: Partial<LegionDraft>) => {
    setDrafts((current) => current.map((draft) => draft.storeId === storeIdForDraft ? { ...draft, ...next } : draft))
  }

  const addDraft = (store: Store) => {
    if (drafts.some((draft) => draft.storeId === store.id)) return
    storeSearchFocusRequestedRef.current = false
    setDrafts([...drafts, {
      storeId: store.id,
      items: [blankLine(inventory)],
      paidAmount: 0,
      expectedPaymentDate: '',
      notes: '',
      replacementQuantity: 0,
      replacementUnit: ''
    }])
    setStoreSearch('')
    window.setTimeout(() => latestProductSearchFocusRef.current?.(), 0)
  }

  const selectSingleStore = (store: Store) => {
    storeSearchFocusRequestedRef.current = false
    setStoreId(store.id)
    setStoreSearch('')
    setSingleLines((current) => current.length ? current : [blankLine(inventory)])
    window.setTimeout(() => latestProductSearchFocusRef.current?.(), 0)
  }

  const selectBillingArea = (nextAreaId: number) => {
    setAreaId(nextAreaId)
    setStoreId(0)
    setDrafts([])
    setStoreSearch('')
  }

  const currentBillInput = (): CreateBillInput => {
    if (mode === 'Single') {
      return {
        mode: 'Single',
        storeId,
        billDate,
        items: toBillLines(singleLines),
        paidAmount: singlePaidAmount,
        expectedPaymentDate: expectedPaymentDate || undefined,
        notes: singleNotes || undefined,
        replacementQuantity: singleReplacementQuantity || undefined,
        replacementUnit: singleReplacementUnit || undefined,
        taxRate
      }
    }
    return {
      mode: 'Legion',
      areaId,
      billDate,
      taxRate,
      includeAmountSummary,
      includeProductSummary,
      storeBills: drafts
        .map((draft) => ({
          storeId: draft.storeId,
          items: toBillLines(draft.items),
          paidAmount: draft.paidAmount,
          expectedPaymentDate: draft.expectedPaymentDate || expectedPaymentDate || undefined,
          notes: draft.notes || undefined,
          replacementQuantity: draft.replacementQuantity || undefined,
          replacementUnit: draft.replacementUnit || undefined
        }))
        .filter((draft) => draft.items.length)
    }
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === '/') {
        event.preventDefault()
        focusStoreSearch(true)
        return
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'n') {
        event.preventDefault()
        if (!inventory.length) return
        if (mode === 'Single') {
          if (!storeId) {
            focusStoreSearch(true)
            return
          }
          setSingleLines((current) => [...current, blankLine(inventory)])
          window.setTimeout(() => latestProductSearchFocusRef.current?.(), 0)
          return
        }
        setDrafts((current) => {
          if (!current.length) {
            focusStoreSearch(true)
            return current
          }
          const latestStoreId = current[current.length - 1].storeId
          return current.map((draft) => draft.storeId === latestStoreId ? { ...draft, items: [...draft.items, blankLine(inventory)] } : draft)
        })
        window.setTimeout(() => latestProductSearchFocusRef.current?.(), 0)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [inventory, mode, storeId])

  const generateCurrentBill = () =>
    run(async () => {
      const result = await window.nexus.billing.create(currentBillInput())
      setLastBatchId(result.batchId)
      setLastBillId(result.billIds[0] ?? null)
      localStorage.removeItem('stent-billing-draft')
      return mode === 'Single' ? 'Single bill created' : 'Legion batch created'
    })

  const printCurrentBill = () => {
    if (printBusyRef.current) return
    printBusyRef.current = true
    setPrintBusy(true)
    void run(async () => {
      try {
        if (mode === 'Legion') {
          await window.nexus.print.batch({ batchId: lastBatchId!, template, silent: false, includeAmountSummary, includeProductSummary, includePendingPayments: showPendingPrintList })
          return 'Batch print preview opened'
        }
        await window.nexus.print.bill({ billId: lastBillId!, template, silent: false })
        return 'Print preview opened'
      } finally {
        printBusyRef.current = false
        setPrintBusy(false)
      }
    })
  }

  const changeIncludeAmountSummary = (enabled: boolean) => {
    setIncludeAmountSummary(enabled)
    saveBatchSummaryOptions({ includeAmountSummary: enabled })
  }

  const changeIncludeProductSummary = (enabled: boolean) => {
    setIncludeProductSummary(enabled)
    saveBatchSummaryOptions({ includeProductSummary: enabled })
  }

  return (
    <div className="p-6 pt-0">
      <Card className="rounded-t-none border-t-0">
      <div className="sticky top-14 z-10 -mx-6 -mt-6 mb-6 border-b border-slate-200 bg-white/95 px-6 py-3 backdrop-blur">
        <div className="mb-2 flex min-h-10 flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold">Billing</h2>
            <p className="text-xs font-semibold text-slate-500">{mode} workflow</p>
          </div>
          <div className="grid flex-1 grid-cols-7 items-center gap-2">
          <div className="flex h-10 rounded-md border border-slate-200 bg-white p-1">
            {(['Single', 'Legion'] as BillMode[]).map((item) => (
              <button key={item} type="button" onClick={() => setMode(item)} className={clsx('h-8 flex-1 rounded px-3 text-sm font-bold', mode === item ? 'bg-moss text-white' : 'text-slate-600')}>
                {item}
              </button>
            ))}
          </div>
          <input className={clsx(inputClass, 'w-full')} type="date" value={billDate} onChange={(event) => setBillDate(event.target.value)} />
          <label className="flex h-10 items-center justify-center gap-1 rounded-md border border-slate-200 px-2 text-xs font-semibold text-slate-600"><input type="checkbox" checked={includeAmountSummary} onChange={(event) => changeIncludeAmountSummary(event.target.checked)} /> Amount Summary</label>
          <label className="flex h-10 items-center justify-center gap-1 rounded-md border border-slate-200 px-2 text-xs font-semibold text-slate-600"><input type="checkbox" checked={includeProductSummary} onChange={(event) => changeIncludeProductSummary(event.target.checked)} /> Product Summary</label>
          <Button icon={Save} className="w-full" variant="secondary" type="button" disabled={!canSaveDraft} onClick={() => run(async () => {
            await saveDraft()
            return 'Draft saved'
          })}>Save Draft</Button>
          <Button icon={Printer} className="w-full" variant="secondary" disabled={printBusy || (mode === 'Legion' ? !lastBatchId : !lastBillId)} onClick={printCurrentBill}>
            {printBusy ? 'Opening...' : 'Print'}
          </Button>
          </div>
        </div>
          <div className="grid w-full grid-cols-6 items-end gap-2">
            <label ref={storeSearchShellRef} className="relative grid gap-1 text-xs font-semibold text-slate-500">
              <span>Search</span>
              <input
                ref={storeSearchRef}
                className={clsx(inputClass, 'w-full')}
                value={storeSearch}
                onPointerDownCapture={() => focusStoreSearch(false)}
                onFocus={() => {
                  storeSearchFocusRequestedRef.current = true
                }}
                onChange={(event) => setStoreSearch(event.target.value)}
                placeholder="Search store"
              />
              {addableAreaStores.length ? (
                <div className="absolute left-0 top-[calc(100%+6px)] z-50 grid max-h-[220px] w-72 gap-1 overflow-y-auto rounded-md border border-slate-200 bg-white p-2 shadow-soft">
                  {addableAreaStores.map((store) => (
                    <button
                      key={store.id}
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => mode === 'Single' ? selectSingleStore(store) : addDraft(store)}
                      disabled={!inventory.length}
                      className="flex w-full items-center justify-between rounded px-2 py-2 text-left text-sm hover:bg-slate-50 disabled:opacity-50"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-ink">{store.name}</span>
                        <span className="block truncate text-xs text-slate-500" title={[store.type, store.phone, store.address].filter(Boolean).join(' | ')}>
                          {[store.type, shortAddress(store.address, 34)].filter(Boolean).join(' | ')}
                        </span>
                      </span>
                      <Plus className="ml-2 h-4 w-4 shrink-0" />
                    </button>
                  ))}
                </div>
              ) : null}
              {trimmedStoreSearch && !addableAreaStores.length ? (
                <div className="absolute left-0 top-[calc(100%+6px)] z-50 w-72 rounded-md border border-slate-200 bg-white p-3 text-sm text-slate-500 shadow-soft">
                  No matching stores to add.
                </div>
              ) : null}
            </label>
            <label className="grid gap-1 text-xs font-semibold text-slate-500">
              <span>Expected</span>
              <input className={clsx(inputClass, 'w-full')} type="date" value={expectedPaymentDate} onChange={(event) => setExpectedPaymentDate(event.target.value)} />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-slate-500">
              <span>CGST + SGST</span>
              <input className={clsx(inputClass, 'w-full')} value={`${invoiceSettings.cgstRate || 0}% + ${invoiceSettings.sgstRate || 0}% = ${taxRate}%`} readOnly />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-slate-500">
              <span>Area</span>
              <AreaPicker areas={areas} value={areaId} disabled={mode === 'Legion' ? drafts.length > 0 : Boolean(storeId)} onChange={selectBillingArea} />
            </label>
            <div className="grid gap-1 text-xs font-semibold text-slate-500">
              <span>Total</span>
              <div className="flex h-10 w-full items-center justify-end rounded-md border border-slate-200 bg-slate-50 px-3 text-base font-bold text-moss">
                {money(mode === 'Single' ? singleTotal : legionTotal)}
              </div>
            </div>
            <Button icon={ReceiptText} type="button" className="mb-0 w-full" disabled={!canGenerate} onClick={generateCurrentBill}>
              Generate
            </Button>
          </div>
      </div>

        {!hasActiveBill && savedDrafts.length ? (
          <div className="mb-5 rounded-md border border-slate-200 bg-slate-50/70">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div>
                <h3 className="text-sm font-bold text-ink">Saved Drafts</h3>
                <p className="text-xs font-semibold text-slate-500">Open a saved billing session and continue later.</p>
              </div>
              <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-600">{savedDrafts.length}</span>
            </div>
            <div className="divide-y divide-slate-200">
              {savedDrafts.map((draft) => (
                <div key={draft.id} className="grid grid-cols-[1fr_120px_170px_96px_44px] items-center gap-3 px-4 py-3 transition hover:bg-white">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-ink">{draft.label}</div>
                    <div className="text-xs font-semibold text-slate-500">
                      {draft.payload.mode} - {new Date(draft.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="text-sm font-bold text-moss">{money(draft.total)}</div>
                  <div className="truncate text-xs font-semibold text-slate-500">
                    {draft.payload.mode === 'Legion'
                      ? `${draft.payload.drafts.length} store bill${draft.payload.drafts.length === 1 ? '' : 's'}`
                      : `${draft.payload.singleLines.length} item${draft.payload.singleLines.length === 1 ? '' : 's'}`}
                  </div>
                  <Button type="button" icon={FolderOpen} variant="secondary" onClick={() => restoreSavedDraft(draft)}>
                    Open
                  </Button>
                  <IconButton icon={Trash2} label="Delete draft" onClick={() => run(async () => {
                    await deleteSavedDraft(draft.id)
                    return 'Draft deleted'
                  })} />
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {mode === 'Single' ? (
          <div className="grid gap-4">
            <div className="flex min-h-12 items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-4">
              <div>
                <div className="text-xs font-semibold uppercase text-slate-500">Recipient</div>
                <div className="font-bold text-ink">{selectedSingleStore ? selectedSingleStore.name : 'Search and select a store from the top menu'}</div>
                {selectedSingleStore?.address ? <div className="mt-1 text-sm font-semibold text-slate-500">{selectedSingleStore.address}</div> : null}
              </div>
              {selectedSingleStore ? (
                <Button type="button" variant="secondary" onClick={() => {
                  setStoreId(0)
                  window.setTimeout(() => storeSearchRef.current?.focus(), 0)
                }}>
                  Change Store
                </Button>
              ) : null}
            </div>
            <BillLines lines={singleLines} inventory={inventory} setLines={setSingleLines} updateLine={updateLine} registerLatestProductFocus={(focus) => { latestProductSearchFocusRef.current = focus }} />
            <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-5">
              <Field label="Paid Amount">
                <input className={inputClass} type="number" min="0" step="0.01" value={singlePaidAmount} onChange={(event) => setSinglePaidAmount(Number(event.target.value))} />
              </Field>
              <Field label="Expected">
                <input className={inputClass} type="date" value={expectedPaymentDate} onChange={(event) => setExpectedPaymentDate(event.target.value)} />
              </Field>
              <Field label="Notes">
                <input className={inputClass} value={singleNotes} onChange={(event) => setSingleNotes(event.target.value)} />
              </Field>
              <Field label="Replacement Qty">
                <input className={inputClass} type="number" min="0" step="1" value={singleReplacementQuantity} onChange={(event) => setSingleReplacementQuantity(Number(event.target.value))} />
              </Field>
              <Field label="Unit">
                <select className={inputClass} value={singleReplacementUnit} onChange={(event) => setSingleReplacementUnit(event.target.value)}>
                  <option value="">Unit</option>
                  {units.map((unit) => <option key={unit.id} value={unit.name}>{unit.name}</option>)}
                </select>
              </Field>
            </div>
          </div>
        ) : (
          <div className="grid gap-4">
            <div>
              <div className="space-y-3">
                {drafts.map((draft) => {
                  const store = stores.find((item) => item.id === draft.storeId)
                  if (!store) return null
                  return (
                    <div key={draft.storeId} className="rounded-md border border-slate-200 p-3">
                      <div className="mb-3 flex items-center justify-between">
                        <div>
                          <div className="font-bold">{store.name}</div>
                          <div className="text-sm text-slate-500">{store.address || 'No address added'} | {money(linesTotal(draft.items, taxRate))}</div>
                        </div>
                        <IconButton icon={X} label="Remove store bill" onClick={() => setDrafts(drafts.filter((item) => item.storeId !== draft.storeId))} />
                      </div>
                      <BillLines
                        lines={draft.items}
                        inventory={inventory}
                        setLines={(nextLines) => updateDraft(draft.storeId, { items: nextLines })}
                        updateLine={updateLine}
                        registerLatestProductFocus={(focus) => { latestProductSearchFocusRef.current = focus }}
                      />
                      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-5">
                        <Field label="Paid">
                          <input className={inputClass} type="number" min="0" step="0.01" value={draft.paidAmount} onChange={(event) => updateDraft(draft.storeId, { paidAmount: Number(event.target.value) })} />
                        </Field>
                        <Field label="Expected">
                          <input className={inputClass} type="date" value={draft.expectedPaymentDate} onChange={(event) => updateDraft(draft.storeId, { expectedPaymentDate: event.target.value })} />
                        </Field>
                        <Field label="Notes">
                          <input className={inputClass} value={draft.notes} onChange={(event) => updateDraft(draft.storeId, { notes: event.target.value })} />
                        </Field>
                        <Field label="Replacement Qty">
                          <input className={inputClass} type="number" min="0" step="1" value={draft.replacementQuantity} onChange={(event) => updateDraft(draft.storeId, { replacementQuantity: Number(event.target.value) })} />
                        </Field>
                        <Field label="Unit">
                          <select className={inputClass} value={draft.replacementUnit} onChange={(event) => updateDraft(draft.storeId, { replacementUnit: event.target.value })}>
                            <option value="">Unit</option>
                            {units.map((unit) => <option key={unit.id} value={unit.name}>{unit.name}</option>)}
                          </select>
                        </Field>
                      </div>
                    </div>
                  )
                })}
                {!drafts.length ? <Empty text="Choose an area, then add store bills to this Legion batch." /> : null}
              </div>
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}

function BillLines({
  lines,
  inventory,
  setLines,
  updateLine,
  registerLatestProductFocus
}: {
  lines: BillLineState[]
  inventory: InventoryItem[]
  setLines: (lines: BillLineState[]) => void
  updateLine: (lines: BillLineState[], setLines: (lines: BillLineState[]) => void, index: number, next: Partial<BillLineState>) => void
  registerLatestProductFocus?: (focus: () => void) => void
}) {
  const quantityRefs = useRef<Array<HTMLInputElement | null>>([])
  const productRefs = useRef<Array<HTMLInputElement | null>>([])
  const selectedItemIds = lines.map((line) => line.itemId).filter(Boolean)
  const hasAvailableProduct = selectedItemIds.length < inventory.length

  const addLineAndFocus = () => {
    if (!inventory.length || !hasAvailableProduct) return
    const nextIndex = lines.length
    setLines([...lines, blankLine(inventory)])
    window.setTimeout(() => {
      productRefs.current[nextIndex]?.focus()
      productRefs.current[nextIndex]?.select()
    }, 0)
  }

  useEffect(() => {
    registerLatestProductFocus?.(() => {
      const target = productRefs.current[lines.length - 1]
      target?.focus()
      target?.select()
    })
  }, [lines.length, registerLatestProductFocus])

  return (
    <div className="space-y-2">
      {lines.map((line, index) => (
        <div key={index} className="grid grid-cols-[1fr_110px_110px_130px_44px] gap-2">
          <ProductPicker
            inventory={inventory}
            value={line.itemId}
            onChange={(itemId) => updateLine(lines, setLines, index, { itemId })}
            excludedItemIds={lines
              .filter((_, lineIndex) => lineIndex !== index)
              .map((entry) => entry.itemId)
              .filter(Boolean)}
            inputRef={(element) => {
              productRefs.current[index] = element
            }}
            onSelectComplete={() => quantityRefs.current[index]?.focus()}
          />
          <select className={inputClass} value={line.saleUnit} onChange={(event) => updateLine(lines, setLines, index, { saleUnit: event.target.value })}>
            {(() => {
              const item = inventory.find((entry) => entry.id === line.itemId)
              return item ? (
                <>
                  <option value={item.unit}>{item.unit}</option>
                  {item.secondaryUnit ? <option value={item.secondaryUnit}>{item.secondaryUnit}</option> : null}
                </>
              ) : null
            })()}
          </select>
          <input
            ref={(element) => {
              quantityRefs.current[index] = element
            }}
            className={inputClass}
            type="number"
            min="0"
            step="1"
            value={line.quantity}
            onChange={(event) => updateLine(lines, setLines, index, { quantity: Number(event.target.value) })}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                addLineAndFocus()
              }
            }}
          />
          <input className={inputClass} type="number" min="0" step="0.01" value={line.unitPrice} onChange={(event) => updateLine(lines, setLines, index, { unitPrice: Number(event.target.value) })} />
          <IconButton icon={X} label="Remove item" onClick={() => setLines(lines.filter((_, lineIndex) => lineIndex !== index))} />
        </div>
      ))}
      <Button type="button" icon={Plus} variant="secondary" onClick={addLineAndFocus} disabled={!inventory.length || !hasAvailableProduct}>
        Add Item
      </Button>
    </div>
  )
}

function Payments({
  bills,
  areas,
  run,
  openSalesTarget,
  focus,
  clearFocus
}: {
  bills: Bill[]
  areas: Area[]
  run: (action: () => Promise<string | void>) => Promise<void>
  openSalesTarget: (target: SalesFocus) => void
  focus: PaymentFocus | null
  clearFocus: () => void
}) {
  const unpaid = bills.filter((bill) => bill.status !== 'Paid')
  const [search, setSearch] = useState('')
  const [areaFilter, setAreaFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'Pending' | 'Partial'>('all')
  const [selectedBills, setSelectedBills] = useState<number[]>([])
  const [selectedPaymentGroup, setSelectedPaymentGroup] = useState<{ batchId: number; type: BillMode; areaName: string; bills: Bill[] } | null>(null)
  const [balanceAdjustBill, setBalanceAdjustBill] = useState<Bill | null>(null)
  const [balanceAdjustForm, setBalanceAdjustForm] = useState({ balance: 0, notes: 'Returned products' })
  const [form, setForm] = useState({ billId: unpaid[0]?.id ?? 0, amount: 0, paymentDate: today(), method: 'Cash', notes: '', expectedPaymentDate: '' })

  useEffect(() => {
    if (!form.billId && unpaid[0]) setForm((current) => ({ ...current, billId: unpaid[0].id }))
  }, [unpaid, form.billId])

  useEffect(() => {
    if (!focus) return
    setAreaFilter(String(focus.areaId))
    setStatusFilter(focus.status)
    setSearch('')
    setSelectedBills([])
    setSelectedPaymentGroup(null)
    const focusedBill = unpaid.find((bill) => bill.status === focus.status && bill.areaName === areas.find((area) => area.id === focus.areaId)?.name)
    if (focusedBill) setForm((current) => ({ ...current, billId: focusedBill.id }))
    clearFocus()
  }, [focus, unpaid, areas, clearFocus])

  const filtered = unpaid.filter((bill) => {
    const matchesSearch = [bill.billNumber, bill.storeName, bill.areaName, bill.status].some((value) => normalize(value).includes(normalize(search)))
    const matchesArea = areaFilter === 'all' || bill.areaName === areas.find((area) => area.id === Number(areaFilter))?.name
    const matchesStatus = statusFilter === 'all' || bill.status === statusFilter
    return matchesSearch && matchesArea && matchesStatus
  })
  const selected = unpaid.find((bill) => bill.id === form.billId)
  const paymentGroups = Array.from(
    filtered.reduce((map, bill) => {
      const batchId = bill.batchId ?? bill.id
      const current = map.get(batchId) ?? {
        batchId,
        type: bill.batchType,
        areaName: bill.areaName,
        bills: [] as Bill[]
      }
      current.bills.push(bill)
      current.type = bill.batchType
      map.set(batchId, current)
      return map
    }, new Map<number, { batchId: number; type: BillMode; areaName: string; bills: Bill[] }>())
      .values()
  ).sort((a, b) => b.batchId - a.batchId)
  const bulkTargets = selectedBills
    .map((id) => unpaid.find((bill) => bill.id === id))
    .filter((bill): bill is Bill => Boolean(bill))
  const paymentTargets = bulkTargets.length ? bulkTargets : selected ? [selected] : []
  const paymentTargetTotal = paymentTargets.reduce((sum, bill) => sum + bill.totalAmount - bill.paidAmount, 0)
  const openBalanceAdjustment = (bill: Bill) => {
    setBalanceAdjustBill(bill)
    setBalanceAdjustForm({ balance: Math.max(0, bill.totalAmount - bill.paidAmount), notes: 'Returned products' })
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setBalanceAdjustBill(null)
        setSelectedPaymentGroup(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className="space-y-4 p-6">
      <Card>
        <ModuleHeader title="Payments" subtitle={`${paymentGroups.length} pending groups`}>
          <SearchInput value={search} onChange={setSearch} placeholder="Search pending bills" />
          <select className={inputClass} value={areaFilter} onChange={(event) => setAreaFilter(event.target.value)}>
            <option value="all">All areas</option>
            {areas.map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
          </select>
          <select className={inputClass} value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}>
            <option value="all">All status</option>
            <option value="Pending">Pending</option>
            <option value="Partial">Partial</option>
          </select>
          <Button
            icon={Trash2}
            variant="danger"
            disabled={!selectedBills.length}
            onClick={() => {
              if (!confirmDelete(`Delete ${selectedBills.length} selected pending bill(s)?`)) return
              run(async () => {
                for (const id of selectedBills) await window.nexus.billing.delete(id)
                setSelectedBills([])
                return 'Selected pending bills deleted'
              })
            }}
          >
            Delete
          </Button>
        </ModuleHeader>
        <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
          <h3 className="mb-3 text-sm font-bold uppercase text-slate-500">Record Payment</h3>
          <form className="grid grid-cols-1 items-end gap-4 md:grid-cols-2 xl:grid-cols-12" onSubmit={(event) => {
          event.preventDefault()
          run(async () => {
            for (const bill of paymentTargets) {
              const balance = bill.totalAmount - bill.paidAmount
              const amount = form.amount > 0 ? Math.min(form.amount, balance) : balance
              await window.nexus.payments.record({
                billId: bill.id,
                amount,
                paymentDate: form.paymentDate,
                method: form.method,
                notes: form.notes,
                expectedPaymentDate: form.expectedPaymentDate || undefined
              })
            }
            setForm({ ...form, amount: 0, notes: '' })
            setSelectedBills([])
            return paymentTargets.length > 1 ? 'Bulk payment recorded' : 'Payment recorded'
          })
        }}>
          <Field label="Bill" className="min-w-0 xl:col-span-4">
            <select className={clsx(inputClass, 'w-full min-w-0')} value={form.billId} onChange={(event) => {
              setSelectedBills([])
              setForm({ ...form, billId: Number(event.target.value) })
            }}>
              {unpaid.map((bill) => <option key={bill.id} value={bill.id}>{bill.billNumber} - {bill.storeName}</option>)}
            </select>
          </Field>
          <Field label="Amount" className="min-w-0 xl:col-span-2">
            <input className={clsx(inputClass, 'w-full min-w-0')} type="number" min="0" step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: Number(event.target.value) })} placeholder="0 = full" />
          </Field>
          <Field label="Date" className="min-w-0 xl:col-span-2">
            <input className={clsx(inputClass, 'w-full min-w-0')} type="date" value={form.paymentDate} onChange={(event) => setForm({ ...form, paymentDate: event.target.value })} />
          </Field>
          <Field label="Method" className="min-w-0 xl:col-span-2">
            <input className={clsx(inputClass, 'w-full min-w-0')} value={form.method} onChange={(event) => setForm({ ...form, method: event.target.value })} />
          </Field>
          <Field label="Next Expected Date" className="min-w-0 xl:col-span-2">
            <input className={clsx(inputClass, 'w-full min-w-0')} type="date" value={form.expectedPaymentDate} onChange={(event) => setForm({ ...form, expectedPaymentDate: event.target.value })} />
          </Field>
          <Field label="Notes" className="min-w-0 xl:col-span-10">
            <input className={clsx(inputClass, 'w-full min-w-0')} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
          </Field>
          <Button icon={IndianRupee} type="submit" className="w-full xl:col-span-2" disabled={!paymentTargets.length}>Save Payment</Button>
        </form>
          <div className="mt-3 text-sm text-slate-600">
            {bulkTargets.length
              ? `${bulkTargets.length} selected bills. 0 amount records full balance: ${money(paymentTargetTotal)}. Any amount above 0 is applied to each selected bill up to its balance.`
              : selected
                ? `Selected balance: ${money(selected.totalAmount - selected.paidAmount)}`
                : 'Select a pending bill to record payment.'}
          </div>
        </div>
        <h3 className="my-4 text-sm font-bold uppercase text-slate-500">Pending Bills</h3>
        <div className="overflow-hidden rounded-md border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                <th className="w-10 p-3">
                  <input
                    type="checkbox"
                    checked={paymentGroups.length > 0 && filtered.every((bill) => selectedBills.includes(bill.id))}
                    onChange={(event) => setSelectedBills(event.target.checked ? filtered.map((bill) => bill.id) : [])}
                  />
                </th>
                <th className="p-3">Type</th>
                <th className="p-3">Bill</th>
                <th className="p-3">Area</th>
                <th className="p-3">Stores</th>
                <th className="p-3">Balance</th>
                <th className="p-3">Expected</th>
                <th className="p-3">Status</th>
                <th className="p-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paymentGroups.map((group) => {
                const balance = group.bills.reduce((sum, bill) => sum + bill.totalAmount - bill.paidAmount, 0)
                const statusSet = new Set(group.bills.map((bill) => bill.status))
                const allSelected = group.bills.every((bill) => selectedBills.includes(bill.id))
                return (
                <tr key={group.batchId}>
                  <td className="p-3">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={(event) =>
                        setSelectedBills((current) =>
                          event.target.checked
                            ? Array.from(new Set([...current, ...group.bills.map((bill) => bill.id)]))
                            : current.filter((id) => !group.bills.some((bill) => bill.id === id))
                        )
                      }
                    />
                  </td>
                  <td className="p-3 font-semibold">{group.type}</td>
                  <td className="p-3 font-semibold">{group.type === 'Legion' ? `Legion #${group.batchId}` : group.bills[0].billNumber}</td>
                  <td className="p-3">{group.areaName}</td>
                  <td className="p-3">{group.bills.length}</td>
                  <td className="p-3 font-bold text-cranberry">{money(balance)}</td>
                  <td className="p-3">{group.bills.map((bill) => bill.expectedPaymentDate).filter(Boolean)[0] || '-'}</td>
                  <td className="p-3">{statusSet.size === 1 ? group.bills[0].status : 'Mixed'}</td>
                  <td className="p-3">
                    <div className="flex gap-2">
                      <Button icon={Eye} variant="secondary" onClick={() => setSelectedPaymentGroup(group)}>View</Button>
                      <Button icon={IndianRupee} variant="secondary" onClick={() => setSelectedBills(group.bills.map((bill) => bill.id))}>Select</Button>
                    </div>
                  </td>
                </tr>
              )})}
            </tbody>
          </table>
        </div>
        {!paymentGroups.length ? <div className="mt-4"><Empty text="No pending bills match the filters." /></div> : null}
      </Card>
      {selectedPaymentGroup ? (
        <Modal title={`${selectedPaymentGroup.type} Payment Details`} onClose={() => setSelectedPaymentGroup(null)}>
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button icon={IndianRupee} onClick={() => {
                setSelectedBills(selectedPaymentGroup.bills.map((bill) => bill.id))
                setSelectedPaymentGroup(null)
              }}>
                Select All Stores
              </Button>
            </div>
            <div className="overflow-hidden rounded-md border border-slate-200">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-slate-500">
                  <tr>
                    <th className="w-10 p-3">Pay</th>
                    <th className="p-3">Bill</th>
                    <th className="p-3">Store</th>
                    <th className="p-3">Balance</th>
                    <th className="p-3">Expected</th>
                    <th className="p-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedPaymentGroup.bills.map((bill) => (
                    <tr key={bill.id}>
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={selectedBills.includes(bill.id)}
                          onChange={(event) =>
                            setSelectedBills((current) =>
                              event.target.checked ? [...current, bill.id] : current.filter((id) => id !== bill.id)
                            )
                          }
                        />
                      </td>
                      <td className="p-3 font-semibold">{bill.billNumber}</td>
                      <td className="p-3">{bill.storeName}</td>
                      <td className="p-3 font-bold text-cranberry">{money(bill.totalAmount - bill.paidAmount)}</td>
                      <td className="p-3">{bill.expectedPaymentDate || '-'}</td>
                      <td className="p-3">
                        <div className="flex gap-2">
                          <Button icon={Eye} variant="secondary" onClick={() => openSalesTarget({ batchId: bill.batchId ?? undefined, billId: bill.id })}>View Bill</Button>
                          <Button icon={Edit3} variant="secondary" onClick={() => openBalanceAdjustment(bill)}>Balance</Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Modal>
      ) : null}
      {balanceAdjustBill ? (
        <Modal title={`Adjust Balance - ${balanceAdjustBill.billNumber}`} onClose={() => setBalanceAdjustBill(null)}>
          <form className="space-y-4" onSubmit={(event) => {
            event.preventDefault()
            const nextBalance = Math.max(0, Number(balanceAdjustForm.balance) || 0)
            run(async () => {
              await window.nexus.payments.adjustBalance({
                billId: balanceAdjustBill.id,
                balance: nextBalance,
                notes: balanceAdjustForm.notes
              })
              setBalanceAdjustBill(null)
              setSelectedPaymentGroup(null)
              setSelectedBills((current) => current.filter((id) => id !== balanceAdjustBill.id))
              return 'Bill balance adjusted'
            })
          }}>
            <div className="grid gap-3 rounded-md border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 md:grid-cols-2">
              <div>
                <div className="text-xs uppercase text-slate-500">Store</div>
                <div className="font-semibold text-slate-900">{balanceAdjustBill.storeName}</div>
              </div>
              <div>
                <div className="text-xs uppercase text-slate-500">Current Balance</div>
                <div className="font-bold text-cranberry">{money(balanceAdjustBill.totalAmount - balanceAdjustBill.paidAmount)}</div>
              </div>
              <div>
                <div className="text-xs uppercase text-slate-500">Paid</div>
                <div className="font-semibold">{money(balanceAdjustBill.paidAmount)}</div>
              </div>
              <div>
                <div className="text-xs uppercase text-slate-500">Bill Total After Save</div>
                <div className="font-semibold">{money(balanceAdjustBill.paidAmount + Math.max(0, Number(balanceAdjustForm.balance) || 0))}</div>
              </div>
            </div>
            <Field label="New Balance">
              <input
                className={inputClass}
                type="number"
                min="0"
                step="0.01"
                value={balanceAdjustForm.balance}
                onChange={(event) => setBalanceAdjustForm({ ...balanceAdjustForm, balance: Number(event.target.value) })}
              />
            </Field>
            <Field label="Reason">
              <input
                className={inputClass}
                value={balanceAdjustForm.notes}
                onChange={(event) => setBalanceAdjustForm({ ...balanceAdjustForm, notes: event.target.value })}
                placeholder="Returned products"
              />
            </Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setBalanceAdjustBill(null)}>Cancel</Button>
              <Button type="submit" icon={Save}>Save Balance</Button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  )
}

function Sales({
  areas,
  defaultTemplate,
  showPendingPrintList,
  run,
  focus,
  clearFocus
}: {
  areas: Area[]
  defaultTemplate: PrintTemplate
  showPendingPrintList: boolean
  run: (action: () => Promise<string | void>) => Promise<void>
  focus: SalesFocus | null
  clearFocus: () => void
}) {
  const [startDate, setStartDate] = useState(today())
  const [endDate, setEndDate] = useState(today())
  const [summary, setSummary] = useState<SalesGroupSummary | null>(null)
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [search, setSearch] = useState('')
  const [ledgerView, setLedgerView] = useState<'sales' | 'purchases'>('sales')
  const [areaFilter, setAreaFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<'all' | SalesGroupStatus>('all')
  const [typeFilter, setTypeFilter] = useState<'all' | BillMode>('all')
  const [selectedSales, setSelectedSales] = useState<number[]>([])
  const [selectedPurchases, setSelectedPurchases] = useState<number[]>([])
  const [selectedGroup, setSelectedGroup] = useState<SalesGroupDetails | null>(null)
  const [selectedBill, setSelectedBill] = useState<BillDetails | null>(null)
  const [selectedPurchase, setSelectedPurchase] = useState<PurchaseDetails | null>(null)
  const [printBusy, setPrintBusy] = useState(false)
  const printBusyRef = useRef(false)

  const loadSales = async () => {
    const next = (await window.nexus.billing.salesGroups(startDate, endDate)) as SalesGroupSummary
    setSummary(next)
  }

  const loadPurchases = async () => {
    const next = (await window.nexus.inventory.purchases(startDate, endDate)) as Purchase[]
    setPurchases(next)
  }

  const loadLedger = async () => {
    await Promise.all([loadSales(), loadPurchases()])
  }

  useEffect(() => {
    loadLedger().catch(() => undefined)
  }, [])

  useEffect(() => {
    if (!focus) return
    ;(async () => {
      let group: SalesGroupDetails | null = null
      if (focus.batchId) {
        group = (await window.nexus.billing.salesGroup(focus.batchId)) as SalesGroupDetails
        setSelectedGroup(group)
      }
      if (focus.billId) {
        const bill = group?.bills.find((entry) => entry.id === focus.billId) ?? ((await window.nexus.billing.get(focus.billId)) as BillDetails)
        setSelectedBill(bill)
        if (!group && bill.batchId) {
          setSelectedGroup((await window.nexus.billing.salesGroup(bill.batchId)) as SalesGroupDetails)
        }
      }
      clearFocus()
    })().catch(() => clearFocus())
  }, [focus])

  const openGroup = async (batchId: number) => {
    const group = (await window.nexus.billing.salesGroup(batchId)) as SalesGroupDetails
    setSelectedGroup(group)
    setSelectedBill(null)
  }

  const guardedPrint = (action: () => Promise<string>) => {
    if (printBusyRef.current) return
    printBusyRef.current = true
    setPrintBusy(true)
    void run(async () => {
      try {
        return await action()
      } finally {
        printBusyRef.current = false
        setPrintBusy(false)
      }
    })
  }

  const printGroup = (group: SalesGroup) =>
    guardedPrint(async () => {
      await window.nexus.print.batch({
        batchId: group.batchId,
        template: defaultTemplate,
        silent: false,
        includePendingPayments: showPendingPrintList
      })
      return 'Print preview opened'
    })

  const printBill = (billId: number) =>
    guardedPrint(async () => {
      await window.nexus.print.bill({ billId, template: defaultTemplate, silent: false })
      return 'Print preview opened'
    })

  const purchasePrintHtml = (details: PurchaseDetails[]): string => `
    <div class="muted" style="margin-bottom:10px;">${details.length} purchase bill${details.length === 1 ? '' : 's'}</div>
    ${details.map((purchase) => `
      <section class="analysis-card">
        <h3>${escapeReportHtml(purchase.invoiceNumber || `Purchase #${purchase.id}`)}</h3>
        <p>
          Date: ${escapeReportHtml(purchase.purchaseDate)}
          ${purchase.supplierName ? ` | Supplier: ${escapeReportHtml(purchase.supplierName)}` : ''}
          ${purchase.supplierPhone ? ` | Phone: ${escapeReportHtml(purchase.supplierPhone)}` : ''}
          ${purchase.supplierGst ? ` | GST/Tax: ${escapeReportHtml(purchase.supplierGst)}` : ''}
        </p>
        ${purchase.supplierAddress ? `<p>Address: ${escapeReportHtml(purchase.supplierAddress)}</p>` : ''}
        <table>
          <thead><tr><th>Sr.</th><th>SKU</th><th>Product</th><th>Type</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
          <tbody>
            ${purchase.items.map((item, index) => `
              <tr>
                <td>${index + 1}</td>
                <td>${escapeReportHtml(item.sku)}${item.itemCode ? ` / ${escapeReportHtml(item.itemCode)}` : ''}</td>
                <td>${escapeReportHtml(item.name)}</td>
                <td>${escapeReportHtml(item.productType || '-')}</td>
                <td>${escapeReportHtml(`${item.quantity.toFixed(2)} ${item.unit}`)}</td>
                <td>${escapeReportHtml(money(item.unitPrice))}</td>
                <td>${escapeReportHtml(money(item.lineTotal))}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        <div class="metric" style="margin-top:8px;"><div>Total</div><div>${escapeReportHtml(money(purchase.totalAmount))}</div></div>
      </section>
    `).join('')}
  `

  const printPurchases = (purchaseIds?: number[]) =>
    guardedPrint(async () => {
      const ids = purchaseIds ?? (selectedPurchases.length ? selectedPurchases : purchaseRows.map((purchase) => purchase.id))
      const details = (await Promise.all(ids.map((id) => window.nexus.inventory.purchase(id)))) as PurchaseDetails[]
      await window.nexus.reports.print({
        title: 'Purchase Bills',
        html: reportPrintContent('Purchase Bills', `${startDate} to ${endDate}`, purchasePrintHtml(details))
      })
      return 'Purchase print preview opened'
    })

  const printSelectedPurchases = () => printPurchases()

  const regenerateGroup = (group: SalesGroup) =>
    run(async () => {
      const regenerated = (await window.nexus.billing.regenerateGroup(group.batchId)) as SalesGroupDetails
      setSelectedGroup((current) => current?.batchId === group.batchId ? regenerated : current)
      setSelectedBill((current) => {
        if (!current) return current
        return regenerated.bills.find((bill) => bill.id === current.id) ?? current
      })
      await loadLedger()
      return `${group.type} regenerated with current rates`
    })

  const regenerateBill = (billId: number) =>
    run(async () => {
      const regenerated = (await window.nexus.billing.regenerate(billId)) as BillDetails
      setSelectedBill((current) => current?.id === billId ? regenerated : current)
      if (regenerated.batchId) {
        const group = (await window.nexus.billing.salesGroup(regenerated.batchId, { logRead: false })) as SalesGroupDetails
        setSelectedGroup((current) => current?.batchId === regenerated.batchId ? group : current)
      }
      await loadLedger()
      return 'Bill regenerated with current rates'
    })

  const rows = (summary?.groups ?? []).filter((group) => {
    const matchesSearch = [group.billNumbers, group.areaName, group.status, group.type, group.batchId].some((value) =>
      normalize(value).includes(normalize(search))
    )
    const matchesArea = areaFilter === 'all' || group.areaName === areas.find((area) => area.id === Number(areaFilter))?.name
    const matchesStatus = statusFilter === 'all' || group.status === statusFilter
    const matchesType = typeFilter === 'all' || group.type === typeFilter
    return matchesSearch && matchesArea && matchesStatus && matchesType
  })
  const amountTotal = rows.reduce((sum, row) => sum + row.totalAmount, 0)
  const profitTotal = rows.reduce((sum, row) => sum + row.profitAmount, 0)
  const quantityTotal = rows.reduce((sum, row) => sum + row.quantityTotal, 0)
  const billTotal = rows.reduce((sum, row) => sum + row.billCount, 0)
  const purchaseRows = purchases.filter((purchase) =>
    [
      purchase.supplierName,
      purchase.supplierPhone,
      purchase.supplierGst,
      purchase.supplierAddress,
      purchase.invoiceNumber,
      purchase.purchaseDate,
      purchase.totalAmount
    ].some((value) => normalize(value).includes(normalize(search)))
  )
  const purchaseTotal = purchaseRows.reduce((sum, purchase) => sum + purchase.totalAmount, 0)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (selectedBill) setSelectedBill(null)
      else setSelectedGroup(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedBill])

  return (
    <div className="space-y-4 p-6">
      <div className="grid grid-cols-4 gap-4">
        <Metric title="Sales Amount" value={money(amountTotal)} icon={IndianRupee} />
        <Metric title="Gross Revenue" value={money(profitTotal)} icon={BarChart3} />
        <Metric title="Purchase Amount" value={money(purchaseTotal)} icon={PackagePlus} />
        <Metric title="Bills" value={`${billTotal} / ${purchaseRows.length}`} icon={ReceiptText} />
      </div>
      <Card>
        <ModuleHeader
          title={ledgerView === 'sales' ? 'Sales' : 'Purchases'}
          subtitle={ledgerView === 'sales' ? `${rows.length} sales groups` : `${purchaseRows.length} purchase bills`}
          left={(
            <div className="flex h-10 rounded-md border border-slate-200 bg-white p-1">
              <button type="button" onClick={() => setLedgerView('sales')} className={clsx('h-8 rounded px-3 text-sm font-bold', ledgerView === 'sales' ? 'bg-moss text-white' : 'text-slate-600')}>Sales</button>
              <button type="button" onClick={() => setLedgerView('purchases')} className={clsx('h-8 rounded px-3 text-sm font-bold', ledgerView === 'purchases' ? 'bg-moss text-white' : 'text-slate-600')}>Purchases</button>
            </div>
          )}
        >
          <SearchInput value={search} onChange={setSearch} placeholder={ledgerView === 'sales' ? 'Search sales' : 'Search purchases'} />
          <input className={inputClass} type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
          <input className={inputClass} type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
          {ledgerView === 'sales' ? <select className={inputClass} value={areaFilter} onChange={(event) => setAreaFilter(event.target.value)}>
            <option value="all">All areas</option>
            {areas.map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
          </select> : null}
          {ledgerView === 'sales' ? <select className={inputClass} value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}>
            <option value="all">All status</option>
            <option value="Paid">Paid</option>
            <option value="Pending">Pending</option>
            <option value="Partial">Partial</option>
          </select> : null}
          {ledgerView === 'sales' ? <select className={inputClass} value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as typeof typeFilter)}>
            <option value="all">All types</option>
            <option value="Single">Single</option>
            <option value="Legion">Legion</option>
          </select> : null}
          <Button variant="secondary" onClick={loadLedger}>Apply</Button>
          {ledgerView === 'sales' ? <Button
            icon={Trash2}
            variant="danger"
            disabled={!selectedSales.length}
            onClick={() => {
              if (!confirmDelete(`Delete ${selectedSales.length} selected sales record(s)?`)) return
              run(async () => {
                for (const id of selectedSales) await window.nexus.billing.deleteGroup(id)
                setSelectedSales([])
                await loadLedger()
                return 'Selected sales deleted'
              })
            }}
          >
            Delete
          </Button> : (
            <>
              <Button
                icon={Printer}
                variant="secondary"
                disabled={printBusy || !purchaseRows.length}
                onClick={printSelectedPurchases}
              >
                {printBusy ? 'Opening...' : selectedPurchases.length ? 'Print Selected' : 'Print All'}
              </Button>
              <Button
                icon={Trash2}
                variant="danger"
                disabled={!selectedPurchases.length}
                onClick={() => {
                  if (!confirmDelete(`Delete ${selectedPurchases.length} selected purchase bill(s)? Stock from these purchases will be reversed.`)) return
                  run(async () => {
                    for (const id of selectedPurchases) await window.nexus.inventory.deletePurchase(id)
                    setSelectedPurchases([])
                    await loadLedger()
                    return 'Selected purchases deleted'
                  })
                }}
              >
                Delete
              </Button>
            </>
          )}
        </ModuleHeader>
        {ledgerView === 'sales' ? <div className="overflow-hidden rounded-md border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                <th className="w-10 p-3">
                  <input
                    type="checkbox"
                    checked={rows.length > 0 && rows.every((group) => selectedSales.includes(group.batchId))}
                    onChange={(event) => setSelectedSales(event.target.checked ? rows.map((group) => group.batchId) : [])}
                  />
                </th>
                <th className="p-3">Type</th>
                <th className="p-3">Date</th>
                <th className="p-3">Bill</th>
                <th className="p-3">Area</th>
                <th className="p-3">Bills</th>
                <th className="p-3">Qty</th>
                <th className="p-3">Amount</th>
                <th className="p-3">Gross Revenue</th>
                <th className="p-3">Pending</th>
                <th className="p-3">Status</th>
                <th className="p-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((group) => (
                <tr key={group.batchId}>
                  <td className="p-3">
                    <input
                      type="checkbox"
                      checked={selectedSales.includes(group.batchId)}
                      onChange={(event) =>
                        setSelectedSales((current) =>
                          event.target.checked ? [...current, group.batchId] : current.filter((id) => id !== group.batchId)
                        )
                      }
                    />
                  </td>
                  <td className="p-3 font-semibold">{group.type}</td>
                  <td className="p-3">{group.billDate}</td>
                  <td className="max-w-[220px] truncate p-3 font-semibold" title={group.billNumbers}>
                    {group.type === 'Legion' ? `Legion #${group.batchId}` : group.billNumbers}
                  </td>
                  <td className="p-3">{group.areaName}</td>
                  <td className="p-3">{group.billCount}</td>
                  <td className="p-3 font-bold">{group.quantityTotal.toFixed(2)}</td>
                  <td className="p-3 font-bold">{money(group.totalAmount)}</td>
                  <td className="p-3 font-bold text-moss">{money(group.profitAmount)}</td>
                  <td className="p-3 font-bold text-cranberry">{money(group.pendingAmount)}</td>
                  <td className="p-3">{group.status}</td>
                  <td className="p-3">
                    <div className="flex gap-2">
                      <Button icon={Eye} variant="secondary" onClick={() => openGroup(group.batchId)}>View</Button>
                      <Button icon={RefreshCw} variant="secondary" onClick={() => regenerateGroup(group)}>Regenerate</Button>
                      <Button icon={Printer} variant="secondary" disabled={printBusy} onClick={() => printGroup(group)}>
                        {printBusy ? 'Opening...' : 'Print'}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div> : (
          <div className="overflow-hidden rounded-md border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-500">
                <tr>
                  <th className="w-10 p-3">
                    <input
                      type="checkbox"
                      checked={purchaseRows.length > 0 && purchaseRows.every((purchase) => selectedPurchases.includes(purchase.id))}
                      onChange={(event) => setSelectedPurchases(event.target.checked ? purchaseRows.map((purchase) => purchase.id) : [])}
                    />
                  </th>
                  <th className="p-3">Date</th>
                  <th className="p-3">Purchase Bill</th>
                  <th className="p-3">Supplier</th>
                  <th className="p-3">Phone</th>
                  <th className="p-3">GST / Tax</th>
                  <th className="p-3">Amount</th>
                  <th className="p-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchaseRows.map((purchase) => (
                  <tr key={purchase.id}>
                    <td className="p-3">
                      <input
                        type="checkbox"
                        checked={selectedPurchases.includes(purchase.id)}
                        onChange={(event) =>
                          setSelectedPurchases((current) =>
                            event.target.checked ? [...current, purchase.id] : current.filter((id) => id !== purchase.id)
                          )
                        }
                      />
                    </td>
                    <td className="p-3">{purchase.purchaseDate}</td>
                    <td className="p-3 font-semibold">{purchase.invoiceNumber || `Purchase #${purchase.id}`}</td>
                    <td className="p-3">{purchase.supplierName || '-'}</td>
                    <td className="p-3">{purchase.supplierPhone || '-'}</td>
                    <td className="p-3">{purchase.supplierGst || '-'}</td>
                    <td className="p-3 font-bold">{money(purchase.totalAmount)}</td>
                    <td className="p-3">
                      <div className="flex gap-2">
                        <Button icon={Eye} variant="secondary" onClick={() => run(async () => {
                          setSelectedPurchase((await window.nexus.inventory.purchase(purchase.id)) as PurchaseDetails)
                        })}>View</Button>
                        <Button icon={Printer} variant="secondary" disabled={printBusy} onClick={() => printPurchases([purchase.id])}>
                          {printBusy ? 'Opening...' : 'Print'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {ledgerView === 'sales' && !rows.length ? <div className="mt-4"><Empty text="No sales match the selected filters." /></div> : null}
        {ledgerView === 'purchases' && !purchaseRows.length ? <div className="mt-4"><Empty text="No purchases match the selected filters." /></div> : null}
      </Card>

      {selectedPurchase ? (
        <Modal title={selectedPurchase.invoiceNumber || `Purchase #${selectedPurchase.id}`} onClose={() => setSelectedPurchase(null)}>
          <div className="space-y-4">
            <div className="grid gap-3 text-sm md:grid-cols-5">
              <div className="rounded-md bg-slate-50 p-3">
                <div className="text-slate-500">Supplier</div>
                <div className="font-bold">{selectedPurchase.supplierName || '-'}</div>
              </div>
              <div className="rounded-md bg-slate-50 p-3">
                <div className="text-slate-500">Phone</div>
                <div className="font-bold">{selectedPurchase.supplierPhone || '-'}</div>
              </div>
              <div className="rounded-md bg-slate-50 p-3">
                <div className="text-slate-500">GST / Tax</div>
                <div className="font-bold">{selectedPurchase.supplierGst || '-'}</div>
              </div>
              <div className="rounded-md bg-slate-50 p-3">
                <div className="text-slate-500">Date</div>
                <div className="font-bold">{selectedPurchase.purchaseDate}</div>
              </div>
              <div className="rounded-md bg-slate-50 p-3">
                <div className="text-slate-500">Total</div>
                <div className="font-bold text-moss">{money(selectedPurchase.totalAmount)}</div>
              </div>
            </div>
            {selectedPurchase.supplierAddress || selectedPurchase.notes ? (
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-sm">
                {selectedPurchase.supplierAddress ? <div><span className="font-bold">Address:</span> {selectedPurchase.supplierAddress}</div> : null}
                {selectedPurchase.notes ? <div><span className="font-bold">Notes:</span> {selectedPurchase.notes}</div> : null}
              </div>
            ) : null}
            <div className="overflow-hidden rounded-md border border-slate-200">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-slate-500">
                  <tr>
                    <th className="p-3">SKU</th>
                    <th className="p-3">Product</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Qty</th>
                    <th className="p-3">Rate</th>
                    <th className="p-3">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedPurchase.items.map((item) => (
                    <tr key={item.id}>
                      <td className="p-3 font-semibold">{item.sku}{item.itemCode ? ` / ${item.itemCode}` : ''}</td>
                      <td className="p-3">{item.name}</td>
                      <td className="p-3">{item.productType || '-'}</td>
                      <td className="p-3">{item.quantity.toFixed(2)} {item.unit}</td>
                      <td className="p-3">{money(item.unitPrice)}</td>
                      <td className="p-3 font-bold">{money(item.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Modal>
      ) : null}

      {selectedGroup ? (
        <Modal
          title={selectedBill ? `Bill ${selectedBill.billNumber}` : `${selectedGroup.type} Sale Details`}
          onClose={() => {
            setSelectedGroup(null)
            setSelectedBill(null)
          }}
        >
          {selectedBill ? (
            <BillDetailsPanel
              bill={selectedBill}
              onBack={() => setSelectedBill(null)}
              onPrint={() => printBill(selectedBill.id)}
              onRegenerate={() => regenerateBill(selectedBill.id)}
            />
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-5 gap-3 text-sm">
                <div className="rounded-md bg-slate-50 p-3">
                  <div className="text-slate-500">Area</div>
                  <div className="font-bold">{selectedGroup.areaName}</div>
                </div>
                <div className="rounded-md bg-slate-50 p-3">
                  <div className="text-slate-500">Bills</div>
                  <div className="font-bold">{selectedGroup.billCount}</div>
                </div>
                <div className="rounded-md bg-slate-50 p-3">
                  <div className="text-slate-500">Amount</div>
                  <div className="font-bold">{money(selectedGroup.totalAmount)}</div>
                </div>
                <div className="rounded-md bg-slate-50 p-3">
                  <div className="text-slate-500">Gross Revenue</div>
                  <div className="font-bold text-moss">{money(selectedGroup.profitAmount)}</div>
                </div>
                <div className="rounded-md bg-slate-50 p-3">
                  <div className="text-slate-500">Pending</div>
                  <div className="font-bold text-cranberry">{money(selectedGroup.pendingAmount)}</div>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button icon={RefreshCw} variant="secondary" onClick={() => regenerateGroup(selectedGroup)}>
                  Regenerate All
                </Button>
                <Button icon={Printer} variant="secondary" disabled={printBusy} onClick={() => printGroup(selectedGroup)}>
                  {printBusy ? 'Opening...' : 'Print All'}
                </Button>
              </div>
              <div className="overflow-hidden rounded-md border border-slate-200">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-slate-500">
                    <tr>
                      <th className="p-3">Bill</th>
                      <th className="p-3">Store</th>
                      <th className="p-3">Amount</th>
                      <th className="p-3">Pending</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedGroup.bills.map((bill) => (
                      <tr key={bill.id}>
                        <td className="p-3 font-semibold">{bill.billNumber}</td>
                        <td className="p-3">{bill.storeName}</td>
                        <td className="p-3 font-bold">{money(bill.totalAmount)}</td>
                        <td className="p-3 font-bold text-cranberry">{money(bill.totalAmount - bill.paidAmount)}</td>
                        <td className="p-3">{bill.status}</td>
                        <td className="p-3">
                          <div className="flex gap-2">
                            <Button icon={Eye} variant="secondary" onClick={() => setSelectedBill(bill)}>View</Button>
                            <Button icon={RefreshCw} variant="secondary" onClick={() => regenerateBill(bill.id)}>Regenerate</Button>
                            <Button icon={Printer} variant="secondary" disabled={printBusy} onClick={() => printBill(bill.id)}>
                              {printBusy ? 'Opening...' : 'Print'}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Modal>
      ) : null}
    </div>
  )
}

function BillDetailsPanel({
  bill,
  onBack,
  onPrint,
  onRegenerate
}: {
  bill: BillDetails
  onBack?: () => void
  onPrint: () => void
  onRegenerate: () => void
}) {
  return (
    <div className="space-y-4">
      <div className="flex justify-between gap-3">
        <div>
          <div className="text-sm text-slate-500">{bill.storeName} - {bill.areaName}</div>
          <div className="mt-1 text-sm font-semibold">Date: {bill.billDate}</div>
        </div>
        <div className="flex gap-2">
          {onBack ? <Button variant="secondary" onClick={onBack}>Back</Button> : null}
          <Button icon={RefreshCw} variant="secondary" onClick={onRegenerate}>Regenerate</Button>
          <Button icon={Printer} variant="secondary" onClick={onPrint}>Print Bill</Button>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-3 text-sm">
        <div className="rounded-md bg-slate-50 p-3">
          <div className="text-slate-500">Subtotal</div>
          <div className="font-bold">{money(bill.subtotal)}</div>
        </div>
        <div className="rounded-md bg-slate-50 p-3">
          <div className="text-slate-500">Tax</div>
          <div className="font-bold">{money(bill.taxAmount)}</div>
        </div>
        <div className="rounded-md bg-slate-50 p-3">
          <div className="text-slate-500">Total</div>
          <div className="font-bold">{money(bill.totalAmount)}</div>
        </div>
        <div className="rounded-md bg-slate-50 p-3">
          <div className="text-slate-500">Pending</div>
          <div className="font-bold text-cranberry">{money(bill.totalAmount - bill.paidAmount)}</div>
        </div>
      </div>
      <div className="overflow-hidden rounded-md border border-slate-200">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500">
            <tr>
              <th className="p-3">Item</th>
              <th className="p-3">SKU</th>
              <th className="p-3">Qty</th>
              <th className="p-3">Unit</th>
              <th className="p-3">Rate</th>
              <th className="p-3">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {bill.items.map((item) => (
              <tr key={item.id}>
                <td className="p-3 font-semibold">{item.name}</td>
                <td className="p-3">{item.sku}</td>
                <td className="p-3">{item.quantity.toFixed(2)}</td>
                <td className="p-3">{item.unit}</td>
                <td className="p-3">{money(item.unitPrice)}</td>
                <td className="p-3 font-bold">{money(item.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

type ReportKind = 'sales' | 'areas' | 'stores' | 'products' | 'pending' | 'individual' | 'inventory'
type IndividualReportType = 'store' | 'product' | 'area'

interface ReportTableRow {
  id: string
  label: string
  cells: Array<string | number>
  amount: number
  quantity: number
  pending?: number
  profit?: number
}

interface ReportInsightSection {
  title: string
  subtitle: string
  rows: ReportTableRow[]
  metric: 'amount' | 'quantity' | 'pending' | 'profit'
}

const reportKinds: Array<{ value: ReportKind; label: string; description: string }> = [
  { value: 'sales', label: 'Sales Summary', description: 'Batch and single bill totals' },
  { value: 'areas', label: 'Area Analysis', description: 'Area-wise sales, pending, gross revenue' },
  { value: 'stores', label: 'Store Analysis', description: 'Recipient performance and dues' },
  { value: 'products', label: 'Product Analysis', description: 'Item sales and movement' },
  { value: 'pending', label: 'Pending Payments', description: 'Unpaid and partial bills' },
  { value: 'individual', label: 'Individual Analysis', description: 'One store, product, or area report' },
  { value: 'inventory', label: 'Inventory Stock', description: 'Current stock and value' }
]

const reportColumns: Record<ReportKind, string[]> = {
  sales: ['Date', 'Type', 'Area', 'Bills', 'Amount', 'Paid', 'Pending', 'Gross Revenue'],
  areas: ['Area', 'Stores', 'Bills', 'Qty', 'Sales', 'Pending', 'Gross Revenue'],
  stores: ['Recipient', 'Area', 'Bills', 'Qty', 'Sales', 'Pending', 'Gross Revenue'],
  products: ['Product', 'SKU', 'Type', 'Qty', 'Sales', 'Gross Revenue', 'Stores'],
  pending: ['Bill', 'Recipient', 'Area', 'Date', 'Expected', 'Amount', 'Paid', 'Pending'],
  individual: ['Date', 'Bill', 'Recipient', 'Area', 'Item / Scope', 'Qty', 'Amount', 'Pending', 'Gross Revenue'],
  inventory: ['Product', 'SKU', 'Type', 'Unit', 'Stock', 'Sale Price', 'Buying Price', 'Stock Value']
}

const reportKindLabel = (kind: ReportKind): string => reportKinds.find((entry) => entry.value === kind)?.label ?? 'Report'

const escapeReportHtml = (value: string | number): string =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')

function reportPrintContent(title: string, subtitle: string, content: string): string {
  return `
    <div class="print-head">
      <div><h1>${escapeReportHtml(title)}</h1><div class="muted">${escapeReportHtml(subtitle)}</div></div>
      <div class="muted">Stent - Billing for Distributors Reports</div>
    </div>
    ${content}
  `
}

function Reports({
  areas,
  stores,
  inventory,
  run
}: {
  areas: Area[]
  stores: Store[]
  inventory: InventoryItem[]
  run: (action: () => Promise<string | void>) => Promise<void>
}) {
  const [kind, setKind] = useState<ReportKind>('sales')
  const [individualType, setIndividualType] = useState<IndividualReportType>('store')
  const [individualId, setIndividualId] = useState(0)
  const [individualScopeKey, setIndividualScopeKey] = useState('')
  const [individualScopeSearch, setIndividualScopeSearch] = useState('')
  const [individualSearch, setIndividualSearch] = useState('')
  const [individualScopeOpen, setIndividualScopeOpen] = useState(false)
  const [individualTargetOpen, setIndividualTargetOpen] = useState(false)
  const [startDate, setStartDate] = useState(() => {
    const date = new Date()
    date.setDate(1)
    return localDate(date)
  })
  const [endDate, setEndDate] = useState(today())
  const [search, setSearch] = useState('')
  const [showAllReportRows, setShowAllReportRows] = useState(false)
  const [groups, setGroups] = useState<SalesGroup[]>([])
  const [billDetails, setBillDetails] = useState<BillDetails[]>([])
  const [loadingReports, setLoadingReports] = useState(false)
  const printRef = useRef<HTMLDivElement>(null)

  const loadReportData = async () => {
    setLoadingReports(true)
    try {
      const next = (await window.nexus.billing.salesGroups(startDate, endDate)) as SalesGroupSummary
      const details = (await Promise.all(next.groups.map((group) => window.nexus.billing.salesGroup(group.batchId, { logRead: false })))) as SalesGroupDetails[]
      setGroups(next.groups)
      setBillDetails(details.flatMap((detail) => detail.bills))
    } finally {
      setLoadingReports(false)
    }
  }

  useEffect(() => {
    loadReportData().catch(() => undefined)
  }, [startDate, endDate])

  const itemLookup = useMemo(() => new Map(inventory.map((item) => [item.id, item])), [inventory])
  const storeLookup = useMemo(() => new Map(stores.map((store) => [store.id, store])), [stores])
  const productTypes = useMemo(() => Array.from(new Set(inventory.map((item) => item.productType || 'Uncategorized'))).sort(), [inventory])
  const individualScopeOptions = useMemo(() => {
    if (individualType === 'product') return productTypes.map((type) => ({ key: type, label: type }))
    return areas.map((area) => ({ key: String(area.id), label: area.name }))
  }, [individualType, productTypes, areas])
  const individualOptions = useMemo(() => {
    if (individualType === 'store') {
      return stores
        .filter((store) => !individualScopeKey || String(store.areaId) === individualScopeKey)
        .map((store) => ({ id: store.id, label: `${store.name} - ${store.areaName}` }))
    }
    if (individualType === 'product') {
      return inventory
        .filter((item) => !individualScopeKey || (item.productType || 'Uncategorized') === individualScopeKey)
        .map((item) => ({ id: item.id, label: `${item.name} - ${item.sku}` }))
    }
    return areas
      .filter((area) => !individualScopeKey || String(area.id) === individualScopeKey)
      .map((area) => ({ id: area.id, label: area.name }))
  }, [individualType, stores, inventory, areas, individualScopeKey])

  useEffect(() => {
    setIndividualId(0)
    setIndividualScopeKey('')
    setIndividualScopeSearch('')
    setIndividualSearch('')
    setIndividualScopeOpen(false)
    setIndividualTargetOpen(false)
  }, [individualType])

  const rows = useMemo<ReportTableRow[]>(() => {
    if (kind === 'inventory') {
      return inventory.map((item) => ({
        id: `inventory-${item.id}`,
        label: item.name,
        cells: [
          item.name,
          item.sku,
          item.productType || '-',
          item.unit,
          item.quantity.toFixed(2),
          money(item.salePrice),
          money(item.purchasePrice),
          money(item.quantity * item.purchasePrice)
        ],
        amount: item.quantity * item.purchasePrice,
        quantity: item.quantity,
        pending: 0,
        profit: 0
      }))
    }

    if (kind === 'sales') {
      return groups.map((group) => ({
        id: `sales-${group.batchId}`,
        label: `${group.areaName} - ${group.type} - ${group.billDate}`,
        cells: [
          group.billDate,
          group.type,
          group.areaName,
          group.billCount,
          money(group.totalAmount),
          money(group.paidAmount),
          money(group.pendingAmount),
          money(group.profitAmount)
        ],
        amount: group.totalAmount,
        quantity: group.quantityTotal,
        pending: group.pendingAmount,
        profit: group.profitAmount
      }))
    }

    if (kind === 'pending') {
      return billDetails
        .filter((bill) => bill.totalAmount - bill.paidAmount > 0)
        .map((bill) => ({
          id: `pending-${bill.id}`,
          label: bill.storeName,
          cells: [
            bill.billNumber,
            bill.storeName,
            bill.areaName,
            bill.billDate,
            bill.expectedPaymentDate || '-',
            money(bill.totalAmount),
            money(bill.paidAmount),
            money(bill.totalAmount - bill.paidAmount)
        ],
        amount: bill.totalAmount - bill.paidAmount,
        quantity: bill.items.reduce((sum, item) => sum + item.quantity, 0),
        pending: bill.totalAmount - bill.paidAmount,
        profit: bill.items.reduce((sum, item) => sum + item.lineTotal - (item.stockQuantity * (itemLookup.get(item.itemId)?.purchasePrice ?? 0)), 0)
      }))
    }

    if (kind === 'individual') {
      if (!individualId) return []
      if (individualType === 'product') {
        return billDetails.flatMap((bill) =>
          bill.items
            .filter((item) => item.itemId === individualId)
            .map((item) => {
              const profit = item.lineTotal - (item.stockQuantity * (itemLookup.get(item.itemId)?.purchasePrice ?? 0))
              return {
                id: `individual-product-${bill.id}-${item.id}`,
                label: bill.storeName,
                cells: [
                  bill.billDate,
                  bill.billNumber,
                  bill.storeName,
                  bill.areaName,
                  item.name,
                  item.quantity.toFixed(2),
                  money(item.lineTotal),
                  money(bill.totalAmount - bill.paidAmount),
                  money(profit)
                ],
                amount: item.lineTotal,
                quantity: item.quantity,
                pending: bill.totalAmount - bill.paidAmount,
                profit
              }
            })
        )
      }

      const selectedAreaName = areas.find((area) => area.id === individualId)?.name
      return billDetails
        .filter((bill) => individualType === 'store'
          ? bill.storeId === individualId
          : storeLookup.get(bill.storeId)?.areaId === individualId || bill.areaName === selectedAreaName
        )
        .map((bill) => {
          const quantity = bill.items.reduce((sum, item) => sum + item.quantity, 0)
          const profit = bill.items.reduce((sum, item) => sum + item.lineTotal - (item.stockQuantity * (itemLookup.get(item.itemId)?.purchasePrice ?? 0)), 0)
          return {
            id: `individual-${bill.id}`,
            label: individualType === 'area' ? bill.storeName : bill.billNumber,
            cells: [
              bill.billDate,
              bill.billNumber,
              bill.storeName,
              bill.areaName,
              individualType === 'store' ? `${bill.items.length} items` : bill.storeName,
              quantity.toFixed(2),
              money(bill.totalAmount),
              money(bill.totalAmount - bill.paidAmount),
              money(profit)
            ],
            amount: bill.totalAmount,
            quantity,
            pending: bill.totalAmount - bill.paidAmount,
            profit
          }
        })
    }

    if (kind === 'areas') {
      const map = new Map<string, { stores: Set<number>; bills: number; qty: number; sales: number; pending: number; profit: number }>()
      for (const bill of billDetails) {
        const current = map.get(bill.areaName) ?? { stores: new Set<number>(), bills: 0, qty: 0, sales: 0, pending: 0, profit: 0 }
        current.stores.add(bill.storeId)
        current.bills += 1
        current.sales += bill.totalAmount
        current.pending += bill.totalAmount - bill.paidAmount
        for (const item of bill.items) {
          current.qty += item.quantity
          current.profit += item.lineTotal - (item.stockQuantity * (itemLookup.get(item.itemId)?.purchasePrice ?? 0))
        }
        map.set(bill.areaName, current)
      }
      return Array.from(map.entries()).map(([area, row]) => ({
        id: `area-${area}`,
        label: area,
        cells: [area, row.stores.size, row.bills, row.qty.toFixed(2), money(row.sales), money(row.pending), money(row.profit)],
        amount: row.sales,
        quantity: row.qty,
        pending: row.pending,
        profit: row.profit
      }))
    }

    if (kind === 'stores') {
      const map = new Map<number, { name: string; area: string; bills: number; qty: number; sales: number; pending: number; profit: number }>()
      for (const bill of billDetails) {
        const current = map.get(bill.storeId) ?? { name: bill.storeName, area: bill.areaName, bills: 0, qty: 0, sales: 0, pending: 0, profit: 0 }
        current.bills += 1
        current.sales += bill.totalAmount
        current.pending += bill.totalAmount - bill.paidAmount
        for (const item of bill.items) {
          current.qty += item.quantity
          current.profit += item.lineTotal - (item.stockQuantity * (itemLookup.get(item.itemId)?.purchasePrice ?? 0))
        }
        map.set(bill.storeId, current)
      }
      return Array.from(map.entries()).map(([id, row]) => ({
        id: `store-${id}`,
        label: row.name,
        cells: [row.name, row.area, row.bills, row.qty.toFixed(2), money(row.sales), money(row.pending), money(row.profit)],
        amount: row.sales,
        quantity: row.qty,
        pending: row.pending,
        profit: row.profit
      }))
    }

    const map = new Map<number, { name: string; sku: string; type: string; qty: number; sales: number; profit: number; stores: Set<number>; bills: Set<number> }>()
    for (const bill of billDetails) {
      for (const item of bill.items) {
        const inventoryItem = itemLookup.get(item.itemId)
        const current = map.get(item.itemId) ?? {
          name: item.name,
          sku: item.sku,
          type: item.productType || '-',
          qty: 0,
          sales: 0,
          profit: 0,
          stores: new Set<number>(),
          bills: new Set<number>()
        }
        current.qty += item.quantity
        current.sales += item.lineTotal
        current.profit += item.lineTotal - (item.stockQuantity * (inventoryItem?.purchasePrice ?? 0))
        current.stores.add(bill.storeId)
        current.bills.add(bill.id)
        map.set(item.itemId, current)
      }
    }
    return Array.from(map.entries()).map(([id, row]) => ({
      id: `product-${id}`,
      label: row.name,
      cells: [row.name, row.sku, row.type, row.qty.toFixed(2), money(row.sales), money(row.profit), row.stores.size],
      amount: row.sales,
      quantity: row.qty,
      pending: 0,
      profit: row.profit
    }))
  }, [kind, groups, billDetails, inventory, itemLookup, individualId, individualType, areas, storeLookup])

  const filteredRows = rows
    .filter((row) => row.cells.some((cell) => normalize(cell).includes(normalize(search))))
    .sort((a, b) => b.amount - a.amount)
  const visibleReportRows = showAllReportRows ? filteredRows : filteredRows.slice(0, 5)
  const reportAmount = filteredRows.reduce((sum, row) => sum + row.amount, 0)
  const reportQuantity = filteredRows.reduce((sum, row) => sum + row.quantity, 0)
  const pendingTotal = filteredRows.reduce((sum, row) => sum + Math.max(0, row.pending ?? 0), 0)
  const profitTotal = filteredRows.reduce((sum, row) => sum + (row.profit ?? 0), 0)
  const individualLabel = kind === 'individual'
    ? individualOptions.find((option) => option.id === individualId)?.label || `Select ${individualType}`
    : ''
  const filteredIndividualScopeOptions = individualScopeSearch.trim()
    ? individualScopeOptions.filter((option) => normalize(option.label).includes(normalize(individualScopeSearch))).slice(0, 8)
    : []
  const filteredIndividualOptions = individualSearch.trim()
    ? individualOptions.filter((option) => normalize(option.label).includes(normalize(individualSearch))).slice(0, 8)
    : []
  const periodLabel = kind === 'inventory' ? `Current stock as of ${today()}` : `${startDate} to ${endDate}`
  const chartRows = filteredRows.slice(0, 8).map((row) => ({ name: row.label.slice(0, 18), amount: row.amount }))
  const insightSections = useMemo<ReportInsightSection[]>(() => {
    const positiveAmount = filteredRows.filter((row) => row.amount > 0)
    const byAmount = [...positiveAmount].sort((a, b) => b.amount - a.amount)
    const byLowAmount = [...positiveAmount].sort((a, b) => a.amount - b.amount)
    const byProfit = filteredRows.filter((row) => (row.profit ?? 0) > 0).sort((a, b) => (b.profit ?? 0) - (a.profit ?? 0))
    const byPending = filteredRows.filter((row) => (row.pending ?? 0) > 0).sort((a, b) => (b.pending ?? 0) - (a.pending ?? 0))
    const byQuantity = filteredRows.filter((row) => row.quantity > 0).sort((a, b) => b.quantity - a.quantity)
    const sections: ReportInsightSection[] = [
      { title: 'Highest Values', subtitle: 'Top sales or value contributors', rows: byAmount.slice(0, 5), metric: 'amount' },
      { title: 'Lowest Values', subtitle: 'Lowest non-zero contributors', rows: byLowAmount.slice(0, 5), metric: 'amount' },
      { title: 'Highest Quantity', subtitle: 'Largest movement by quantity', rows: byQuantity.slice(0, 5), metric: 'quantity' },
      { title: 'Highest Gross Revenue', subtitle: 'Best gross revenue contributors', rows: byProfit.slice(0, 5), metric: 'profit' },
      { title: 'Pending Focus', subtitle: 'Largest remaining collections', rows: byPending.slice(0, 5), metric: 'pending' }
    ]
    return sections.filter((section) => section.rows.length)
  }, [filteredRows])

  const focusedItemSections = useMemo<ReportInsightSection[]>(() => {
    if (kind !== 'individual' || !individualId) return []
    const selectedBills = billDetails.filter((bill) => {
      const selectedAreaName = areas.find((area) => area.id === individualId)?.name
      if (individualType === 'store') return bill.storeId === individualId
      if (individualType === 'area') return storeLookup.get(bill.storeId)?.areaId === individualId || bill.areaName === selectedAreaName
      return bill.items.some((item) => item.itemId === individualId)
    })

    if (individualType === 'product') {
      const storesMap = new Map<number, ReportTableRow>()
      const areasMap = new Map<string, ReportTableRow>()
      for (const bill of selectedBills) {
        const matchingItems = bill.items.filter((item) => item.itemId === individualId)
        const amountValue = matchingItems.reduce((sum, item) => sum + item.lineTotal, 0)
        const quantityValue = matchingItems.reduce((sum, item) => sum + item.quantity, 0)
        const profitValue = matchingItems.reduce((sum, item) => sum + item.lineTotal - (item.stockQuantity * (itemLookup.get(item.itemId)?.purchasePrice ?? 0)), 0)
        const storeRow = storesMap.get(bill.storeId) ?? { id: `focus-store-${bill.storeId}`, label: bill.storeName, cells: [], amount: 0, quantity: 0, pending: 0, profit: 0 }
        storeRow.amount += amountValue
        storeRow.quantity += quantityValue
        storeRow.profit = (storeRow.profit ?? 0) + profitValue
        storesMap.set(bill.storeId, storeRow)
        const areaRow = areasMap.get(bill.areaName) ?? { id: `focus-area-${bill.areaName}`, label: bill.areaName, cells: [], amount: 0, quantity: 0, pending: 0, profit: 0 }
        areaRow.amount += amountValue
        areaRow.quantity += quantityValue
        areaRow.profit = (areaRow.profit ?? 0) + profitValue
        areasMap.set(bill.areaName, areaRow)
      }
      const sections: ReportInsightSection[] = [
        { title: 'Top Buying Stores', subtitle: 'Who bought this product most', rows: Array.from(storesMap.values()).sort((a, b) => b.amount - a.amount).slice(0, 5), metric: 'amount' },
        { title: 'Area Demand Mix', subtitle: 'Where this product moved', rows: Array.from(areasMap.values()).sort((a, b) => b.amount - a.amount).slice(0, 5), metric: 'amount' }
      ]
      return sections.filter((section) => section.rows.length)
    }

    const itemMap = new Map<number, ReportTableRow>()
    for (const bill of selectedBills) {
      for (const item of bill.items) {
        const profitValue = item.lineTotal - (item.stockQuantity * (itemLookup.get(item.itemId)?.purchasePrice ?? 0))
        const row = itemMap.get(item.itemId) ?? { id: `focus-item-${item.itemId}`, label: item.name, cells: [], amount: 0, quantity: 0, pending: 0, profit: 0 }
        row.amount += item.lineTotal
        row.quantity += item.quantity
        row.profit = (row.profit ?? 0) + profitValue
        itemMap.set(item.itemId, row)
      }
    }
    const itemRows = Array.from(itemMap.values())
    const sections: ReportInsightSection[] = [
      { title: 'Highest Selling Items', subtitle: 'Products this selection buys most', rows: [...itemRows].sort((a, b) => b.amount - a.amount).slice(0, 5), metric: 'amount' },
      { title: 'Lowest Selling Items', subtitle: 'Products with lowest non-zero movement', rows: itemRows.filter((row) => row.amount > 0).sort((a, b) => a.amount - b.amount).slice(0, 5), metric: 'amount' }
    ]
    return sections.filter((section) => section.rows.length)
  }, [kind, individualId, individualType, billDetails, areas, storeLookup, itemLookup])

  const setPreset = (preset: 'today' | 'week' | 'month' | 'year') => {
    const now = new Date()
    const start = new Date(now)
    if (preset === 'today') {
      setStartDate(localDate(now))
      setEndDate(localDate(now))
      return
    }
    if (preset === 'week') {
      const day = start.getDay() || 7
      start.setDate(start.getDate() - day + 1)
    } else if (preset === 'month') {
      start.setDate(1)
    } else {
      start.setMonth(0, 1)
    }
    setStartDate(localDate(start))
    setEndDate(localDate(now))
  }

  const printCurrentReport = () =>
    run(async () => {
      const title = kind === 'individual' ? `${individualLabel} Report` : reportKindLabel(kind)
      await window.nexus.reports.print({
        title,
        html: reportPrintContent(title, periodLabel, printRef.current?.innerHTML ?? '')
      })
      return 'Report print preview opened'
    })

  return (
    <div className="space-y-4 p-6">
      <Card className="rounded-t-none border-t-0">
        <ModuleHeader title="Reports" subtitle="Printable analysis center">
          <Button icon={Printer} disabled={kind === 'individual' && !individualId} onClick={printCurrentReport}>Print Report</Button>
          <Button icon={Save} variant="secondary" disabled={loadingReports} onClick={() => run(async () => {
            await loadReportData()
            return 'Report refreshed'
          })}>
            Refresh
          </Button>
        </ModuleHeader>
        <div className="grid gap-4">
          <div className="grid grid-cols-7 gap-3">
            <Field label="Report" className="col-span-2">
              <select className={inputClass} value={kind} onChange={(event) => setKind(event.target.value as ReportKind)}>
                {reportKinds.map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}
              </select>
            </Field>
            <Field label="From">
              <input className={inputClass} type="date" value={startDate} disabled={kind === 'inventory'} onChange={(event) => setStartDate(event.target.value)} />
            </Field>
            <Field label="To">
              <input className={inputClass} type="date" value={endDate} disabled={kind === 'inventory'} onChange={(event) => setEndDate(event.target.value)} />
            </Field>
            <Field label="Search" className="col-span-2">
              <SearchInput value={search} onChange={setSearch} placeholder="Search report" />
            </Field>
            <Field label="Quick Range">
              <select className={inputClass} disabled={kind === 'inventory'} defaultValue="" onChange={(event) => {
                if (event.target.value) setPreset(event.target.value as 'today' | 'week' | 'month' | 'year')
                event.currentTarget.value = ''
              }}>
                <option value="">Choose</option>
                <option value="today">Today</option>
                <option value="week">This Week</option>
                <option value="month">This Month</option>
                <option value="year">This Year</option>
              </select>
            </Field>
          </div>
          {kind === 'individual' ? (
            <div className="grid grid-cols-5 gap-3 rounded-md border border-slate-200 bg-slate-50 p-3">
              <Field label="Analysis Type">
                <select className={inputClass} value={individualType} onChange={(event) => setIndividualType(event.target.value as IndividualReportType)}>
                  <option value="store">Single Store</option>
                  <option value="product">Single Product</option>
                  <option value="area">Specific Area</option>
                </select>
              </Field>
              <Field label={individualType === 'product' ? 'Product Type' : 'Area'} className="col-span-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    className={clsx(inputClass, 'w-full pl-9')}
                    value={individualScopeSearch}
                    onBlur={() => window.setTimeout(() => setIndividualScopeOpen(false), 120)}
                    onFocus={() => setIndividualScopeOpen(Boolean(individualScopeSearch.trim()))}
                    onChange={(event) => {
                      setIndividualScopeSearch(event.target.value)
                      setIndividualScopeKey('')
                      setIndividualSearch('')
                      setIndividualId(0)
                      setIndividualScopeOpen(Boolean(event.target.value.trim()))
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && filteredIndividualScopeOptions.length === 1) {
                        event.preventDefault()
                        const option = filteredIndividualScopeOptions[0]
                        setIndividualScopeKey(option.key)
                        setIndividualScopeSearch(option.label)
                        setIndividualScopeOpen(false)
                        setIndividualSearch('')
                        setIndividualId(individualType === 'area' ? Number(option.key) : 0)
                      }
                    }}
                    placeholder={`Search ${individualType === 'product' ? 'type' : 'area'}`}
                  />
                  {individualScopeOpen && filteredIndividualScopeOptions.length ? (
                    <div className="absolute left-0 top-[calc(100%+6px)] z-40 max-h-56 w-full overflow-y-auto rounded-md border border-slate-200 bg-white p-2 shadow-soft">
                      {filteredIndividualScopeOptions.map((option) => (
                        <button
                          key={option.key}
                          type="button"
                          className="block w-full rounded px-3 py-2 text-left text-sm font-semibold hover:bg-slate-50"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setIndividualScopeKey(option.key)
                            setIndividualScopeSearch(option.label)
                            setIndividualScopeOpen(false)
                            setIndividualSearch('')
                            setIndividualId(individualType === 'area' ? Number(option.key) : 0)
                          }}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </Field>
              <Field label={individualType === 'product' ? 'Product' : individualType === 'store' ? 'Store' : 'Selected Area'} className="col-span-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    className={clsx(inputClass, 'w-full pl-9')}
                    value={individualSearch}
                    disabled={individualType === 'area' || !individualScopeKey}
                    onBlur={() => window.setTimeout(() => setIndividualTargetOpen(false), 120)}
                    onFocus={() => setIndividualTargetOpen(Boolean(individualSearch.trim()))}
                    onChange={(event) => {
                      setIndividualSearch(event.target.value)
                      setIndividualId(0)
                      setIndividualTargetOpen(Boolean(event.target.value.trim()))
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && filteredIndividualOptions.length === 1) {
                        event.preventDefault()
                        setIndividualId(filteredIndividualOptions[0].id)
                        setIndividualSearch(filteredIndividualOptions[0].label)
                        setIndividualTargetOpen(false)
                      }
                    }}
                    placeholder={individualType === 'area' ? 'Area selected above' : individualScopeKey ? `Search ${individualType}` : `Choose ${individualType === 'product' ? 'type' : 'area'} first`}
                  />
                  {individualTargetOpen && filteredIndividualOptions.length ? (
                    <div className="absolute left-0 top-[calc(100%+6px)] z-40 max-h-56 w-full overflow-y-auto rounded-md border border-slate-200 bg-white p-2 shadow-soft">
                      {filteredIndividualOptions.map((option) => (
                        <button
                          key={option.id}
                          type="button"
                          className="block w-full rounded px-3 py-2 text-left text-sm font-semibold hover:bg-slate-50"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setIndividualId(option.id)
                            setIndividualSearch(option.label)
                            setIndividualTargetOpen(false)
                          }}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </Field>
            </div>
          ) : null}
          <div className="grid grid-cols-4 gap-4">
            <Metric title="Rows" value={String(filteredRows.length)} icon={ReceiptText} />
            <Metric title={kind === 'inventory' ? 'Stock Value' : 'Amount'} value={money(reportAmount)} icon={IndianRupee} />
            <Metric title="Quantity" value={reportQuantity.toFixed(2)} icon={Boxes} />
            <Metric title={kind === 'products' || kind === 'individual' || kind === 'areas' || kind === 'stores' ? 'Gross Revenue' : 'Pending'} value={money(kind === 'products' || kind === 'individual' || kind === 'areas' || kind === 'stores' ? profitTotal : pendingTotal)} icon={CalendarClock} />
          </div>
          <label className="flex w-fit items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600">
            <input
              className="h-4 w-4 accent-emerald-500"
              type="checkbox"
              checked={showAllReportRows}
              onChange={(event) => setShowAllReportRows(event.target.checked)}
            />
            Show all rows in detailed table
          </label>
        </div>
      </Card>

      <div ref={printRef} className="grid gap-4">
        <Card>
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold">{kind === 'individual' ? `${individualLabel} Report` : reportKindLabel(kind)}</h2>
              <p className="text-sm font-semibold text-slate-500">{periodLabel}</p>
              <p className="mt-1 text-sm text-slate-500">
                {reportKinds.find((entry) => entry.value === kind)?.description}
                {!showAllReportRows && filteredRows.length > 5 ? ` Showing top 5 of ${filteredRows.length} rows.` : ''}
              </p>
            </div>
            <div className="text-right text-sm font-semibold text-slate-500">
              <div>Rows: {filteredRows.length}</div>
              <div>Total: {money(reportAmount)}</div>
            </div>
          </div>
          <div className="metrics grid grid-cols-4 gap-3">
            <div className="metric rounded-md border border-slate-200 bg-slate-50 p-3"><div className="text-xs font-bold uppercase text-slate-500">Rows</div><div className="mt-1 text-lg font-bold">{filteredRows.length}</div></div>
            <div className="metric rounded-md border border-slate-200 bg-slate-50 p-3"><div className="text-xs font-bold uppercase text-slate-500">Amount</div><div className="mt-1 text-lg font-bold">{money(reportAmount)}</div></div>
            <div className="metric rounded-md border border-slate-200 bg-slate-50 p-3"><div className="text-xs font-bold uppercase text-slate-500">Quantity</div><div className="mt-1 text-lg font-bold">{reportQuantity.toFixed(2)}</div></div>
            <div className="metric rounded-md border border-slate-200 bg-slate-50 p-3"><div className="text-xs font-bold uppercase text-slate-500">{kind === 'inventory' ? 'Stock Value' : 'Gross Revenue'}</div><div className="mt-1 text-lg font-bold">{money(kind === 'inventory' ? reportAmount : profitTotal)}</div></div>
          </div>
        </Card>

        {chartRows.length ? (
          <Card className="report-chart">
            <h3 className="mb-3 text-base font-bold">Top Values</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartRows}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip formatter={(value) => money(Number(value))} />
                  <Bar dataKey="amount" fill="#3f6f64" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        ) : null}

        {[...focusedItemSections, ...insightSections].length ? (
          <div className="analysis-grid grid gap-4 xl:grid-cols-2">
            {[...focusedItemSections, ...insightSections].map((section) => {
              const maxValue = Math.max(...section.rows.map((row) => section.metric === 'amount' ? row.amount : section.metric === 'quantity' ? row.quantity : section.metric === 'pending' ? row.pending ?? 0 : row.profit ?? 0), 1)
              return (
                <Card key={`${section.title}-${section.metric}`} className="analysis-card">
                  <div className="mb-3">
                    <h3 className="text-base font-bold">{section.title}</h3>
                    <p className="text-sm font-semibold text-slate-500">{section.subtitle}</p>
                  </div>
                  <div className="grid gap-2">
                    {section.rows.map((row, index) => {
                      const value = section.metric === 'amount' ? row.amount : section.metric === 'quantity' ? row.quantity : section.metric === 'pending' ? row.pending ?? 0 : row.profit ?? 0
                      const width = Math.max(5, (value / maxValue) * 100)
                      return (
                        <div key={`${section.title}-${row.id}`} className="bar-row rounded-md border border-slate-200 bg-slate-50 p-2">
                          <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                            <span className="font-bold text-ink">{index + 1}. {row.label}</span>
                            <span className="font-semibold text-slate-600">{section.metric === 'quantity' ? value.toFixed(2) : money(value)}</span>
                          </div>
                          <div className="bar-track h-2 overflow-hidden rounded-full bg-slate-200">
                            <div className="bar-fill h-full rounded-full bg-moss" style={{ width: `${width}%` }} />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </Card>
              )
            })}
          </div>
        ) : null}

        <Card className="overflow-hidden p-0">
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  {reportColumns[kind].map((column) => <th key={column} className="p-3">{column}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleReportRows.map((row) => (
                  <tr key={row.id}>
                    {row.cells.map((cell, index) => <td key={`${row.id}-${index}`} className="p-3 font-semibold">{cell}</td>)}
                  </tr>
                ))}
                {!filteredRows.length ? (
                  <tr><td className="p-6 text-center font-semibold text-slate-500" colSpan={reportColumns[kind].length}>{loadingReports ? 'Loading report...' : 'No rows found for this report.'}</td></tr>
                ) : null}
                {!showAllReportRows && filteredRows.length > visibleReportRows.length ? (
                  <tr>
                    <td className="p-4 text-center text-sm font-bold text-slate-500" colSpan={reportColumns[kind].length}>
                      {filteredRows.length - visibleReportRows.length} more rows hidden. Check Show all rows to include them.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  )
}

function actionBadgeClass(action: ActivityAction): string {
  if (action === 'delete') return 'border-cranberry/20 bg-cranberry/10 text-cranberry'
  if (action === 'create') return 'border-emerald-500/20 bg-emerald-500/10 text-emerald-600'
  if (action === 'update' || action === 'settings') return 'border-blue-500/20 bg-blue-500/10 text-blue-600'
  if (action === 'print' || action === 'export' || action === 'backup') return 'border-amber-500/20 bg-amber-500/10 text-amber-600'
  return 'border-slate-200 bg-slate-100 text-slate-600'
}

function formatActivityTime(value: string): string {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return value
  return date.toLocaleString()
}

function HistoryView() {
  const [logs, setLogs] = useState<ActivityLog[]>([])
  const [loadingHistory, setLoadingHistory] = useState(true)
  const [search, setSearch] = useState('')
  const [action, setAction] = useState<ActivityAction | 'all'>('all')
  const [entityType, setEntityType] = useState('all')
  const [startDate, setStartDate] = useState(today())
  const [endDate, setEndDate] = useState(today())

  const loadHistory = async () => {
    setLoadingHistory(true)
    try {
      const rows = (await window.nexus.history.list({
        action,
        entityType,
        search,
        startDate,
        endDate,
        limit: 500
      })) as ActivityLog[]
      setLogs(rows)
    } finally {
      setLoadingHistory(false)
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadHistory()
    }, 180)
    return () => window.clearTimeout(timer)
  }, [action, entityType, search, startDate, endDate])

  const entityTypes = useMemo(
    () => ['all', ...Array.from(new Set(logs.map((log) => log.entityType))).sort((a, b) => a.localeCompare(b))],
    [logs]
  )
  const deletes = logs.filter((log) => log.action === 'delete').length
  const writes = logs.filter((log) => ['create', 'update', 'delete', 'settings'].includes(log.action)).length
  const reads = logs.filter((log) => log.action === 'read').length

  return (
    <div className="min-h-[calc(100vh-56px)] p-6">
      <Card>
        <ModuleHeader title="History" subtitle={`${logs.length} activity records`}>
          <SearchInput value={search} onChange={setSearch} placeholder="Search activity" />
          <select className={inputClass} value={action} onChange={(event) => setAction(event.target.value as ActivityAction | 'all')}>
            {activityActions.map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}
          </select>
          <select className={inputClass} value={entityType} onChange={(event) => setEntityType(event.target.value)}>
            {entityTypes.map((type) => <option key={type} value={type}>{type === 'all' ? 'All records' : type}</option>)}
          </select>
          <input className={inputClass} type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
          <input className={inputClass} type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
          <Button icon={Search} variant="secondary" onClick={loadHistory}>Apply</Button>
        </ModuleHeader>

        <div className="grid gap-3 md:grid-cols-4">
          <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs font-bold uppercase text-slate-500">Total Activity</div>
            <div className="mt-1 text-2xl font-black">{logs.length}</div>
          </div>
          <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs font-bold uppercase text-slate-500">Creates / Updates</div>
            <div className="mt-1 text-2xl font-black text-moss">{writes}</div>
          </div>
          <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs font-bold uppercase text-slate-500">Deleted</div>
            <div className="mt-1 text-2xl font-black text-cranberry">{deletes}</div>
          </div>
          <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs font-bold uppercase text-slate-500">Viewed</div>
            <div className="mt-1 text-2xl font-black">{reads}</div>
          </div>
        </div>

        <div className="mt-4 overflow-hidden rounded-md border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="p-3">Time</th>
                <th className="p-3">Action</th>
                <th className="p-3">Record</th>
                <th className="p-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((log) => (
                <tr key={log.id} className="transition hover:bg-slate-50">
                  <td className="whitespace-nowrap p-3 font-semibold text-slate-600">{formatActivityTime(log.createdAt)}</td>
                  <td className="p-3">
                    <span className={clsx('inline-flex rounded-full border px-2.5 py-1 text-xs font-bold capitalize', actionBadgeClass(log.action))}>
                      {log.action}
                    </span>
                  </td>
                  <td className="p-3">
                    <div className="font-bold text-ink">{log.entityLabel}</div>
                    <div className="text-xs font-semibold text-slate-500">{log.entityType}{log.entityId ? ` #${log.entityId}` : ''}</div>
                  </td>
                  <td className="p-3 text-slate-600">{log.details || '-'}</td>
                </tr>
              ))}
              {!logs.length ? (
                <tr>
                  <td className="p-8 text-center font-semibold text-slate-500" colSpan={4}>
                    {loadingHistory ? 'Loading history...' : 'No activity found for these filters.'}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

function SettingsView({
  paths,
  business,
  units,
  invoiceSettings,
  theme,
  onThemeChange,
  defaultTemplate,
  onDefaultTemplateChange,
  showPendingPrintList,
  onShowPendingPrintListChange,
  skipStartupIntro,
  onSkipStartupIntroChange,
  licenseStatus,
  onDeactivateLicense,
  run
}: {
  paths: AppPaths | null
  business: Business
  units: Unit[]
  invoiceSettings: InvoiceSettings
  theme: ThemeMode
  onThemeChange: (theme: ThemeMode) => void
  defaultTemplate: PrintTemplate
  onDefaultTemplateChange: (template: PrintTemplate) => void
  showPendingPrintList: boolean
  onShowPendingPrintListChange: (enabled: boolean) => void
  skipStartupIntro: boolean
  onSkipStartupIntroChange: (enabled: boolean) => void
  licenseStatus: LicenseStatus | null
  onDeactivateLicense: () => Promise<void>
  run: (action: () => Promise<string | void>) => Promise<void>
}) {
  const [unitName, setUnitName] = useState('')
  const [businessForm, setBusinessForm] = useState({
    name: business.name,
    gstNumber: business.gstNumber ?? '',
    taxId: business.taxId ?? '',
    address: business.address ?? '',
    phone: business.phone ?? '',
    logoPath: business.logoPath ?? ''
  })
  const [invoiceForm, setInvoiceForm] = useState<InvoiceSettings>(invoiceSettings)
  const licenseExpiry = licenseStatus?.licenseExpiresAt ?? licenseStatus?.expiresAt
  const nextCheckAt = licenseStatus?.expiresAt

  return (
    <div className="grid grid-cols-2 gap-4 p-6">
      <Card>
        <h2 className="mb-4 text-base font-bold">Business</h2>
        <form className="grid gap-3" onSubmit={(event) => {
          event.preventDefault()
          run(async () => {
            await window.nexus.business.save(businessForm)
            return 'Business updated'
          })
        }}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Business Name">
              <input className={inputClass} value={businessForm.name} onChange={(event) => setBusinessForm({ ...businessForm, name: event.target.value })} />
            </Field>
            <Field label="Phone">
              <input className={inputClass} value={businessForm.phone} onChange={(event) => setBusinessForm({ ...businessForm, phone: event.target.value })} />
            </Field>
            <Field label="GST Number">
              <input className={inputClass} value={businessForm.gstNumber} onChange={(event) => setBusinessForm({ ...businessForm, gstNumber: event.target.value })} />
            </Field>
            <Field label="Tax ID">
              <input className={inputClass} value={businessForm.taxId} onChange={(event) => setBusinessForm({ ...businessForm, taxId: event.target.value })} />
            </Field>
          </div>
          <Field label="Address">
            <textarea className={clsx(inputClass, 'h-20 py-2')} value={businessForm.address} onChange={(event) => setBusinessForm({ ...businessForm, address: event.target.value })} />
          </Field>
          <div className="flex items-end gap-2">
            <Field label="Logo" className="flex-1">
              <input className={inputClass} value={businessForm.logoPath} onChange={(event) => setBusinessForm({ ...businessForm, logoPath: event.target.value })} />
            </Field>
            <Button type="button" icon={FolderOpen} variant="secondary" onClick={async () => {
              const logoPath = (await window.nexus.business.chooseLogo()) as string | null
              if (logoPath) setBusinessForm({ ...businessForm, logoPath })
            }}>Choose</Button>
          </div>
          <Button icon={Save} type="submit" className="w-fit">Save Business</Button>
        </form>
      </Card>
      <Card>
        <h2 className="mb-4 text-base font-bold">Appearance</h2>
        <div className="grid gap-3">
          <Field label="Theme">
            <label className="relative flex h-10 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold text-ink">
              <SlidersHorizontal className="h-4 w-4 text-slate-500" />
              <select
                className="h-8 flex-1 border-0 bg-transparent px-0 text-sm font-semibold outline-none focus:ring-0"
                value={theme}
                onChange={(event) => onThemeChange(event.target.value as ThemeMode)}
              >
                {themeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
          </Field>
          <Field label="Default Template">
            <select className={inputClass} value={defaultTemplate} onChange={(event) => onDefaultTemplateChange(event.target.value as PrintTemplate)}>
              <option value="a4">A4 Standard</option>
              <option value="a4-concise">A4 Concise</option>
            </select>
          </Field>
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
            <div className="mb-2 font-bold text-ink">Billing Shortcuts</div>
            <div className="grid gap-1 font-semibold">
              <div><span className="rounded bg-white px-2 py-0.5 font-bold text-ink">/</span> Focus store search</div>
              <div><span className="rounded bg-white px-2 py-0.5 font-bold text-ink">Ctrl + N</span> Add item to latest bill/store</div>
              <div><span className="rounded bg-white px-2 py-0.5 font-bold text-ink">Enter</span> Select the matching product and jump to quantity</div>
              <div><span className="rounded bg-white px-2 py-0.5 font-bold text-ink">Enter in Qty</span> Add next item and focus product search</div>
            </div>
          </div>
          <label className="flex items-center justify-between gap-4 rounded-md border border-slate-200 bg-white p-3 text-sm font-semibold text-ink">
            <span>
              <span className="block">Pending bills in amount summary</span>
              <span className="text-xs text-slate-500">Show remaining area payments directly below the store list when printing batches.</span>
            </span>
            <input
              className="h-4 w-4 accent-emerald-500"
              type="checkbox"
              checked={showPendingPrintList}
              onChange={(event) => onShowPendingPrintListChange(event.target.checked)}
            />
          </label>
          <label className="flex items-center justify-between gap-4 rounded-md border border-slate-200 bg-white p-3 text-sm font-semibold text-ink">
            <span>
              <span className="block">Skip startup animation</span>
              <span className="text-xs text-slate-500">Open the app directly without playing the intro video.</span>
            </span>
            <input
              className="h-4 w-4 accent-emerald-500"
              type="checkbox"
              checked={skipStartupIntro}
              onChange={(event) => onSkipStartupIntroChange(event.target.checked)}
            />
          </label>
        </div>
      </Card>
      <Card>
        <h2 className="mb-4 text-base font-bold">Units</h2>
        <form className="flex gap-2" onSubmit={(event) => {
          event.preventDefault()
          run(async () => {
            await window.nexus.settings.createUnit(unitName)
            setUnitName('')
            return 'Unit added'
          })
        }}>
          <input className={clsx(inputClass, 'flex-1')} value={unitName} onChange={(event) => setUnitName(event.target.value)} placeholder="bag, box, litre" />
          <Button icon={Plus} type="submit" />
        </form>
        <div className="mt-3 flex flex-wrap gap-2">
          {units.map((unit) => <span key={unit.id} className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-700">{unit.name}</span>)}
        </div>
      </Card>
      <Card>
        <div className="mb-4 flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-cranberry" />
          <h2 className="text-base font-bold">License</h2>
        </div>
        <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
          <div className="text-xs font-semibold uppercase text-slate-500">License time left</div>
          <div className="mt-1 text-xl font-black text-ink">{licenseTimeLeft(licenseExpiry)}</div>
          {licenseExpiry ? (
            <div className="mt-1 text-xs font-semibold text-slate-500">
              Until {new Date(licenseExpiry).toLocaleString()}
            </div>
          ) : null}
          {nextCheckAt ? (
            <div className="mt-4 rounded-md border border-slate-200 bg-white p-3">
              <div className="text-xs font-semibold uppercase text-slate-500">Next check</div>
              <div className="mt-1 text-sm font-bold text-ink">{licenseTimeLeft(nextCheckAt)}</div>
              <div className="mt-1 text-xs font-semibold text-slate-500">
                {new Date(nextCheckAt).toLocaleString()} - keep internet on at this time.
              </div>
            </div>
          ) : null}
        </div>
        <Button icon={Trash2} variant="danger" type="button" className="mt-4 w-full" onClick={onDeactivateLicense}>
          Deactivate Account
        </Button>
      </Card>
      <Card className="col-span-2">
        <h2 className="mb-4 text-base font-bold">Invoice Format</h2>
        <form className="grid gap-4" onSubmit={(event) => {
          event.preventDefault()
          run(async () => {
            await window.nexus.settings.saveInvoice(invoiceForm)
            return 'Invoice settings saved'
          })
        }}>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Place of Supply">
              <input className={inputClass} value={invoiceForm.placeOfSupply} onChange={(event) => setInvoiceForm({ ...invoiceForm, placeOfSupply: event.target.value })} />
            </Field>
            <Field label="Reverse Charge">
              <input className={inputClass} value={invoiceForm.reverseCharge} onChange={(event) => setInvoiceForm({ ...invoiceForm, reverseCharge: event.target.value })} />
            </Field>
            <Field label="CGST %">
              <input className={inputClass} type="number" min="0" step="0.01" value={invoiceForm.cgstRate} onChange={(event) => setInvoiceForm({ ...invoiceForm, cgstRate: Number(event.target.value) })} />
            </Field>
            <Field label="SGST %">
              <input className={inputClass} type="number" min="0" step="0.01" value={invoiceForm.sgstRate} onChange={(event) => setInvoiceForm({ ...invoiceForm, sgstRate: Number(event.target.value) })} />
            </Field>
            <Field label="QR Code">
              <div className="flex gap-2">
                <input className={clsx(inputClass, 'min-w-0 flex-1')} value={invoiceForm.qrCodePath ?? ''} onChange={(event) => setInvoiceForm({ ...invoiceForm, qrCodePath: event.target.value || null })} />
                <Button type="button" icon={FolderOpen} variant="secondary" onClick={async () => {
                  const qrCodePath = (await window.nexus.settings.chooseQr()) as string | null
                  if (qrCodePath) setInvoiceForm({ ...invoiceForm, qrCodePath })
                }}>Choose</Button>
              </div>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Account Number">
              <input className={inputClass} value={invoiceForm.accountNumber} onChange={(event) => setInvoiceForm({ ...invoiceForm, accountNumber: event.target.value })} />
            </Field>
            <Field label="Bank">
              <input className={inputClass} value={invoiceForm.bankName} onChange={(event) => setInvoiceForm({ ...invoiceForm, bankName: event.target.value })} />
            </Field>
            <Field label="IFSC">
              <input className={inputClass} value={invoiceForm.ifsc} onChange={(event) => setInvoiceForm({ ...invoiceForm, ifsc: event.target.value })} />
            </Field>
            <Field label="Branch">
              <input className={inputClass} value={invoiceForm.branch} onChange={(event) => setInvoiceForm({ ...invoiceForm, branch: event.target.value })} />
            </Field>
            <Field label="Account Name" className="col-span-2">
              <input className={inputClass} value={invoiceForm.accountName} onChange={(event) => setInvoiceForm({ ...invoiceForm, accountName: event.target.value })} />
            </Field>
          </div>
          <Field label="Terms and Conditions">
            <textarea className={clsx(inputClass, 'h-32 py-2')} value={invoiceForm.terms} onChange={(event) => setInvoiceForm({ ...invoiceForm, terms: event.target.value })} />
          </Field>
          <Button icon={Save} type="submit" className="w-fit">Save Invoice Settings</Button>
        </form>
      </Card>
      <Card className="col-span-2">
        <h2 className="mb-4 text-base font-bold">Local Files</h2>
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div>
            <div className="font-semibold">Database</div>
            <div className="break-all text-slate-500">{paths?.databasePath}</div>
          </div>
          <div>
            <div className="font-semibold">Backups</div>
            <div className="break-all text-slate-500">{paths?.backupFolder}</div>
          </div>
          <div>
            <div className="font-semibold">Exports</div>
            <div className="break-all text-slate-500">{paths?.exportFolder}</div>
          </div>
        </div>
        <div className="mt-4 flex gap-2">
          <Button icon={FolderOpen} variant="secondary" onClick={() => run(() => window.nexus.settings.setDatabaseFolder().then((path) => `Database copied there. Restart ${appDisplayName} to use: ${path}`))}>
            Database Folder
          </Button>
          <Button icon={FolderOpen} variant="secondary" onClick={() => run(() => window.nexus.settings.setBackupFolder().then((path) => `Backup folder set: ${path}`))}>
            Backup Folder
          </Button>
          <Button icon={FolderOpen} variant="secondary" onClick={() => run(() => window.nexus.settings.setExportFolder().then((path) => `Export folder set: ${path}`))}>
            Export Folder
          </Button>
          <Button icon={DatabaseBackup} onClick={() => run(() => window.nexus.settings.backupNow().then((path) => `Backup saved: ${path}`))}>
            Backup Now
          </Button>
        </div>
      </Card>
    </div>
  )
}
