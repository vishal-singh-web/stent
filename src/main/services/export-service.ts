import { BrowserWindow } from 'electron'
import ExcelJS from 'exceljs'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { ReportExportInput, ReportExportResult } from '../../shared/types'
import type { DatabaseContext } from '../db/database'
import type { NexusService } from './nexus-service'

const stamp = (): string => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')

export class ExportService {
  constructor(
    private readonly context: DatabaseContext,
    private readonly nexus: NexusService
  ) {}

  async exportReport(input: ReportExportInput): Promise<ReportExportResult> {
    const folder = input.folderPath || this.context.paths.exportFolder
    mkdirSync(folder, { recursive: true })
    const extension = input.format === 'pdf' ? 'pdf' : 'xlsx'
    const filePath = join(folder, `stent-${input.kind}-${stamp()}.${extension}`)

    if (input.format === 'pdf') {
      await this.exportPdf(input, filePath)
    } else {
      await this.exportExcel(input, filePath)
    }

    return { filePath }
  }

  private async exportExcel(input: ReportExportInput, filePath: string): Promise<void> {
    const workbook = new ExcelJS.Workbook()
    workbook.creator = 'Stent - Billing for Distributors'
    workbook.created = new Date()
    const sheet = workbook.addWorksheet(this.title(input.kind))
    const rows = this.rows(input.kind)

    if (!rows.length) {
      sheet.addRow(['No records'])
    } else {
      sheet.addRow(Object.keys(rows[0]))
      rows.forEach((row) => sheet.addRow(Object.values(row)))
      sheet.getRow(1).font = { bold: true }
      sheet.columns.forEach((column) => {
        column.width = 18
      })
    }

    await workbook.xlsx.writeFile(filePath)
  }

  private async exportPdf(input: ReportExportInput, filePath: string): Promise<void> {
    const rows = this.rows(input.kind)
    const headers = rows[0] ? Object.keys(rows[0]) : ['No records']
    const html = `
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <style>
            body { font-family: Arial, sans-serif; color: #1f2933; margin: 32px; }
            h1 { font-size: 22px; margin-bottom: 16px; }
            table { border-collapse: collapse; width: 100%; font-size: 11px; }
            th, td { border: 1px solid #d1d5db; padding: 7px; text-align: left; }
            th { background: #f3f4f6; }
          </style>
        </head>
        <body>
          <h1>${this.title(input.kind)}</h1>
          <table>
            <thead><tr>${headers.map((header) => `<th>${header}</th>`).join('')}</tr></thead>
            <tbody>
              ${
                rows.length
                  ? rows
                      .map(
                        (row) =>
                          `<tr>${headers.map((header) => `<td>${String(row[header] ?? '')}</td>`).join('')}</tr>`
                      )
                      .join('')
                  : '<tr><td>No records</td></tr>'
              }
            </tbody>
          </table>
        </body>
      </html>
    `

    const window = new BrowserWindow({ show: false, webPreferences: { offscreen: true, sandbox: true } })
    try {
      await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
      const pdf = await window.webContents.printToPDF({ printBackground: true, pageSize: 'A4' })
      await import('node:fs/promises').then((fs) => fs.writeFile(filePath, pdf))
    } finally {
      window.close()
    }
  }

  private rows(kind: ReportExportInput['kind']): Array<Record<string, string | number | null>> {
    if (kind === 'inventory') {
      return this.nexus.listInventory().map((item) => ({
        SKU: item.sku,
        Code: item.itemCode || '',
        Name: item.name,
        Type: item.productType || '',
        Unit: item.unit,
        Price: item.salePrice,
        'Buying Price': item.purchasePrice,
        Stock: item.quantity
      }))
    }

    if (kind === 'pending-payments') {
      return this.nexus
        .listBills()
        .filter((bill) => bill.status !== 'Paid')
        .map((bill) => ({
          Bill: bill.billNumber,
          Date: bill.billDate,
          Area: bill.areaName,
          Store: bill.storeName,
          Total: bill.totalAmount,
          Paid: bill.paidAmount,
          Balance: bill.totalAmount - bill.paidAmount,
          Status: bill.status,
          Expected: bill.expectedPaymentDate
        }))
    }

    return this.nexus.listBills().map((bill) => ({
      Bill: bill.billNumber,
      Date: bill.billDate,
      Area: bill.areaName,
      Store: bill.storeName,
      Total: bill.totalAmount,
      Paid: bill.paidAmount,
      Status: bill.status
    }))
  }

  private title(kind: ReportExportInput['kind']): string {
    if (kind === 'inventory') return 'Inventory Stock Report'
    if (kind === 'pending-payments') return 'Pending Collections Report'
    return 'Sales Report'
  }
}
