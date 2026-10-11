import { BrowserWindow } from 'electron'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Bill, BillDetails, PrintBatchInput, PrintBillInput, PrintTemplate, ReportPrintInput } from '../../shared/types'
import type { NexusService } from './nexus-service'
import { renderBatchPrintHtml, renderBillHtml } from './template-service'

async function writePrintHtml(html: string): Promise<{ filePath: string; cleanup: () => Promise<void> }> {
  const folder = await mkdtemp(join(tmpdir(), 'stent-print-'))
  const filePath = join(folder, 'preview.html')
  await writeFile(filePath, html, 'utf8')
  return {
    filePath,
    cleanup: () => rm(folder, { recursive: true, force: true })
  }
}

const pruneInactivePrintLayoutScript = `
  (() => {
    const twoUp = document.body.classList.contains('two-up');
    const inactiveSelector = twoUp ? '.normal-bills' : '.two-up-bills';
    document.querySelectorAll(inactiveSelector).forEach((element) => element.remove());
  })();
`

async function withHiddenWindow<T>(
  html: string,
  template: PrintTemplate,
  run: (window: BrowserWindow) => Promise<T>
): Promise<T> {
  const printWindow = new BrowserWindow({
    width: 900,
    height: 1200,
    show: false,
    webPreferences: {
      sandbox: true
    }
  })
  const temp = await writePrintHtml(html)
  try {
    await printWindow.loadFile(temp.filePath)
    await printWindow.webContents.executeJavaScript(
      `new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))`
    )
    await printWindow.webContents.executeJavaScript(pruneInactivePrintLayoutScript)
    return await run(printWindow)
  } finally {
    printWindow.close()
    await temp.cleanup()
  }
}

async function openPreviewWindow(html: string, template: PrintTemplate): Promise<void> {
  const previewWindow = new BrowserWindow({
    width: 1120,
    height: 900,
    minWidth: 900,
    minHeight: 700,
    title: 'Stent - Billing for Distributors Print Preview',
    backgroundColor: '#eef2f7',
    show: false,
    webPreferences: {
      sandbox: true
    }
  })

  previewWindow.setMenuBarVisibility(false)
  const temp = await writePrintHtml(toPreviewHtml(html, template))
  let cleanedUp = false
  const cleanup = async () => {
    if (cleanedUp) return
    cleanedUp = true
    await temp.cleanup().catch(() => undefined)
  }
  const closed = new Promise<void>((resolve) => {
    previewWindow.once('closed', () => {
      cleanup().finally(resolve)
    })
  })

  try {
    await previewWindow.loadFile(temp.filePath)
    previewWindow.show()
    await closed
  } catch (error) {
    if (!previewWindow.isDestroyed()) previewWindow.close()
    await cleanup()
    throw error
  }
}

function toPreviewHtml(html: string, template: PrintTemplate): string {
  const previewScale = '0.78'
  const hasTwoUpLayout = html.includes('class="two-up-bills"')
  const previewStyles = `
    <style>
      @media screen {
        body {
          background: #eef2f7 !important;
          padding: 76px 24px 32px !important;
        }
        .preview-toolbar {
          position: fixed;
          z-index: 9999;
          top: 0;
          left: 0;
          right: 0;
          height: 56px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 0 18px;
          color: #111827;
          background: #ffffff;
          border-bottom: 1px solid #cbd5e1;
          box-shadow: 0 8px 28px rgba(15, 23, 42, 0.12);
          font: 13px Arial, sans-serif;
        }
        .preview-actions {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .preview-toggle {
          display: ${!hasTwoUpLayout ? 'none' : 'inline-flex'};
          align-items: center;
          gap: 6px;
          color: #334155;
          font-weight: 700;
          white-space: nowrap;
        }
        .preview-toggle input {
          width: 15px;
          height: 15px;
        }
        .preview-button {
          height: 34px;
          border: 1px solid #cbd5e1;
          border-radius: 6px;
          padding: 0 12px;
          background: #fff;
          color: #111827;
          cursor: pointer;
          font-weight: 700;
        }
        .preview-button.primary {
          background: #3f6f64;
          border-color: #3f6f64;
          color: #fff;
        }
        .preview-button:disabled {
          cursor: not-allowed;
          opacity: 0.65;
        }
        .page {
          margin: 0 auto 24px !important;
          background: #fff;
          box-shadow: 0 18px 55px rgba(15, 23, 42, 0.18);
          transform: scale(${previewScale});
          transform-origin: top center;
        }
        .page + .page {
          margin-top: -40px !important;
        }
        body.two-up .page + .page {
          margin-top: 0 !important;
        }
        body.two-up .two-up-bills {
          margin: 0 !important;
          box-shadow: none !important;
          transform: none !important;
        }
        body.two-up .two-up-sheet {
          margin: 0 auto 24px !important;
          box-shadow: 0 18px 55px rgba(15, 23, 42, 0.18);
          transform: scale(${previewScale});
          transform-origin: top center;
        }
      }
      @media print {
        .preview-toolbar { display: none !important; }
        body { padding: 0 !important; background: #fff !important; }
        body:not(.two-up) .normal-bills { display: block !important; }
        body:not(.two-up) .two-up-bills { display: none !important; }
        body.two-up .normal-bills { display: none !important; }
        body.two-up .two-up-bills { display: block !important; }
        [data-stent-print-hidden="true"] { display: none !important; }
        [data-stent-print-hidden="false"] { display: block !important; }
        .page { margin: 0 !important; box-shadow: none !important; transform: none !important; }
        .two-up-bills { margin: 0 !important; box-shadow: none !important; transform: none !important; }
        .two-up-sheet { margin: 0 !important; box-shadow: none !important; transform: none !important; }
      }
    </style>
    <script>
      let stentPrintBusy = false;
      let stentPrintFallback = null;
      let stentPrintRestoreQueue = [];
      function stentPrintButton() {
        return document.querySelector('[data-print-button]');
      }
      function stentSetPrintButton(printing) {
        const button = stentPrintButton();
        if (!button) return;
        button.disabled = printing;
        button.textContent = printing ? 'Printing...' : 'Print';
      }
      function stentRestorePrintLayout() {
        while (stentPrintRestoreQueue.length) {
          const record = stentPrintRestoreQueue.pop();
          if (!record || !record.parent || !record.element) continue;
          if (record.nextSibling && record.nextSibling.parentNode === record.parent) {
            record.parent.insertBefore(record.element, record.nextSibling);
          } else {
            record.parent.appendChild(record.element);
          }
        }
        document.querySelectorAll('[data-stent-print-hidden]').forEach((element) => {
          element.removeAttribute('data-stent-print-hidden');
        });
      }
      function stentPreparePrintLayout() {
        stentRestorePrintLayout();
        const twoUp = document.body.classList.contains('two-up');
        const activeSelector = twoUp ? '.two-up-bills' : '.normal-bills';
        const inactiveSelector = twoUp ? '.normal-bills' : '.two-up-bills';
        document.querySelectorAll(activeSelector).forEach((element) => {
          element.setAttribute('data-stent-print-hidden', 'false');
        });
        document.querySelectorAll(inactiveSelector).forEach((element) => {
          element.setAttribute('data-stent-print-hidden', 'true');
          const parent = element.parentNode;
          if (!parent) return;
          stentPrintRestoreQueue.push({ element, parent, nextSibling: element.nextSibling });
          parent.removeChild(element);
        });
      }
      function stentReleasePrintLayout() {
        stentRestorePrintLayout();
        stentPrintBusy = false;
        if (stentPrintFallback) {
          window.clearTimeout(stentPrintFallback);
          stentPrintFallback = null;
        }
        stentSetPrintButton(false);
      }
      function stentPrintOnce() {
        if (stentPrintBusy) return;
        stentPrintBusy = true;
        stentPreparePrintLayout();
        stentSetPrintButton(true);
        window.print();
        stentPrintFallback = window.setTimeout(stentReleasePrintLayout, 60000);
      }
      window.addEventListener('beforeprint', () => {
        if (!stentPrintRestoreQueue.length) stentPreparePrintLayout();
      });
      window.addEventListener('afterprint', stentReleasePrintLayout);
    </script>
  `
  const toolbar = `
    <div class="preview-toolbar">
      <div>
        <strong>Stent - Billing for Distributors Print Preview</strong>
        <span style="color:#64748b; margin-left:10px;">Check the paper layout, then print.</span>
      </div>
      <div class="preview-actions">
        <label class="preview-toggle">
          <input type="checkbox" ${template === 'a4-concise' ? 'checked' : ''} onchange="document.body.classList.toggle('two-up', this.checked)" />
          2 bills/page
        </label>
        <button class="preview-button" onclick="window.close()">Close</button>
        <button class="preview-button primary" data-print-button onclick="stentPrintOnce()">Print</button>
      </div>
    </div>
  `

  return html.replace('</head>', `${previewStyles}</head>`).replace(/<body([^>]*)>/, `<body$1>${toolbar}`)
}

function pageSize(_template: PrintTemplate): 'A4' {
  return 'A4'
}

function printWindow(
  window: BrowserWindow,
  template: PrintTemplate,
  silent: boolean,
  printerName?: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    window.webContents.print(
      {
        silent,
        printBackground: true,
        deviceName: printerName,
        pageSize: pageSize(template)
      },
      (success, failureReason) => {
        if (success) resolve()
        else reject(new Error(failureReason || 'Print failed'))
      }
    )
  })
}

export class PrintService {
  private readonly activePrints = new Set<string>()

  constructor(private readonly nexus: NexusService) {}

  private async withPrintLock(key: string, action: () => Promise<void>): Promise<void> {
    if (this.activePrints.has(key)) return
    this.activePrints.add(key)
    try {
      await action()
    } finally {
      this.activePrints.delete(key)
    }
  }

  async printReport(input: ReportPrintInput): Promise<void> {
    const html = `
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>${input.title}</title>
          <style>
            @page { size: A4; margin: 10mm; }
            * { box-sizing: border-box; }
            body {
              margin: 0;
              background: #fff;
              color: #111;
              font-family: Arial, sans-serif;
              font-size: 11px;
            }
            .report-shell {
              width: 210mm;
              min-height: 297mm;
              padding: 10mm;
              background: #fff;
            }
            .print-head {
              display: flex;
              justify-content: space-between;
              gap: 16px;
              border-bottom: 2px solid #222;
              padding-bottom: 8px;
              margin-bottom: 10px;
            }
            h1 { margin: 0; font-size: 20px; }
            .muted { color: #555; font-weight: 700; }
            .metrics { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 10px; }
            .metric { border: 1px solid #777; padding: 7px; }
            .metric div:first-child { color: #555; font-size: 10px; font-weight: 700; text-transform: uppercase; }
            .metric div:last-child { margin-top: 3px; font-size: 14px; font-weight: 800; }
            table { width: 100%; border-collapse: collapse; table-layout: fixed; }
            th, td { border: 1px solid #777; padding: 5px; vertical-align: top; word-break: break-word; }
            th { background: #f2f2f2; text-align: left; }
            tr { break-inside: avoid; page-break-inside: avoid; }
            .analysis-grid {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 8px;
              margin: 10px 0;
            }
            .analysis-card {
              border: 1px solid #777;
              padding: 8px;
              break-inside: avoid;
              page-break-inside: avoid;
            }
            .analysis-card h3 { margin: 0 0 3px; font-size: 13px; }
            .analysis-card p { margin: 0 0 8px; color: #555; font-weight: 700; }
            .bar-row {
              border: 1px solid #aaa;
              padding: 6px;
              margin-bottom: 5px;
            }
            .bar-row > div:first-child {
              display: flex;
              justify-content: space-between;
              gap: 8px;
              margin-bottom: 4px;
              font-weight: 700;
            }
            .bar-track {
              height: 7px;
              overflow: hidden;
              border-radius: 999px;
              background: #e5e7eb;
            }
            .bar-fill {
              height: 100%;
              border-radius: 999px;
              background: #3f6f64;
            }
            .screen-only { display: none !important; }
            @media print {
              .report-shell { width: auto; min-height: auto; padding: 0; }
            }
          </style>
        </head>
        <body><main class="report-shell">${input.html}</main></body>
      </html>
    `
    await openPreviewWindow(html, 'a4')
  }

  private pendingBillsForAreas(areaNames: string[], excludedBillIds: Set<number>): Bill[] {
    const wantedAreas = new Set(areaNames.filter(Boolean))
    if (!wantedAreas.size) return []
    return this.nexus
      .listBills()
      .filter((bill) =>
        !excludedBillIds.has(bill.id) &&
        wantedAreas.has(bill.areaName) &&
        bill.totalAmount - bill.paidAmount > 0 &&
        (bill.status === 'Pending' || bill.status === 'Partial')
      )
      .sort((a, b) =>
        a.areaName.localeCompare(b.areaName) ||
        a.storeName.localeCompare(b.storeName) ||
        (a.expectedPaymentDate ?? '').localeCompare(b.expectedPaymentDate ?? '') ||
        a.billNumber.localeCompare(b.billNumber)
      )
  }

  async printBill(input: PrintBillInput): Promise<void> {
    await this.withPrintLock(`bill:${input.billId}:${input.template}:${input.silent}:${input.printerName ?? ''}`, async () => {
      const business = this.nexus.getBusiness()
      const settings = this.nexus.getInvoiceSettings()
      const bill = this.nexus.getBillDetails(input.billId)
      const html = renderBillHtml(business, settings, bill, input.template)
      if (!input.silent) {
        await openPreviewWindow(html, input.template)
        return
      }
      await withHiddenWindow(html, input.template, (window) =>
        printWindow(window, input.template, input.silent, input.printerName)
      )
    })
  }

  async printBatch(input: PrintBatchInput): Promise<void> {
    const key = [
      'batch',
      input.batchId,
      input.template,
      input.silent,
      input.printerName ?? ''
    ].join(':')
    await this.withPrintLock(key, async () => {
      const business = this.nexus.getBusiness()
      const settings = this.nexus.getInvoiceSettings()
      const bills = Array.from(
        this.nexus
          .listBillsForBatch(input.batchId)
          .reduce((map, bill) => {
            const key = bill.batchType === 'Legion' ? bill.storeId : bill.id
            if (!map.has(key)) map.set(key, bill)
            return map
          }, new Map<number, BillDetails>())
          .values()
      )
      const storedOptions = this.nexus.getBatchPrintOptions(input.batchId)
      const currentBillIds = new Set(bills.map((bill) => bill.id))
      const html = renderBatchPrintHtml(business, settings, bills, input.template, {
        includeAmountSummary: input.includeAmountSummary ?? storedOptions.includeAmountSummary,
        includeProductSummary: input.includeProductSummary ?? storedOptions.includeProductSummary,
        includePendingPayments: input.includePendingPayments,
        pendingPayments: input.includePendingPayments ? this.pendingBillsForAreas(bills.map((bill) => bill.areaName), currentBillIds) : []
      })
      if (!input.silent) {
        await openPreviewWindow(html, input.template)
        return
      }
      await withHiddenWindow(html, input.template, (window) =>
        printWindow(window, input.template, input.silent, input.printerName)
      )
    })
  }

}
