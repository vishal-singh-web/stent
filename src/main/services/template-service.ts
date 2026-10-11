import { readFileSync } from 'node:fs'
import { extname } from 'node:path'
import type { Bill, BillDetails, Business, InvoiceSettings, PrintTemplate } from '../../shared/types'

const amount = (value: number): string =>
  new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)

const roundedAmount = (value: number): string =>
  new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(value || 0))

const imageSrc = (path: string | null | undefined): string | null => {
  if (!path) return null
  try {
    const extension = extname(path).toLowerCase()
    const mimeType =
      extension === '.jpg' || extension === '.jpeg'
        ? 'image/jpeg'
        : extension === '.svg'
          ? 'image/svg+xml'
          : extension === '.webp'
            ? 'image/webp'
            : 'image/png'
    return `data:${mimeType};base64,${readFileSync(path).toString('base64')}`
  } catch {
    return null
  }
}

const escapeHtml = (value: string | null | undefined): string =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')

function formatMixedQuantity(stockQuantity: number, stockUnit: string, secondaryUnit: string | null, conversionQuantity: number): string {
  if (!secondaryUnit || conversionQuantity <= 0) return `${amount(stockQuantity)} ${stockUnit}`
  const whole = Math.floor(stockQuantity)
  const secondary = Math.round((stockQuantity - whole) * conversionQuantity * 100) / 100
  if (whole <= 0 && secondary > 0) return `${amount(secondary)} ${secondaryUnit}`
  if (secondary <= 0) return `${amount(whole)} ${stockUnit}`
  return `${amount(whole)} ${stockUnit} ${amount(secondary)} ${secondaryUnit}`
}

const compactQuantity = (value: number): string => Number.isInteger(value) ? String(value) : amount(value).replace(/\.00$/, '')

const hasReplacement = (bill: BillDetails): boolean =>
  Number(bill.replacementQuantity || 0) > 0

const replacementQuantity = (bill: BillDetails): string => {
  const quantity = Number(bill.replacementQuantity || 0)
  const unit = (bill.replacementUnit || '').trim()
  return `${compactQuantity(quantity)}${unit ? ` ${unit}` : ''}`.trim()
}

function taxSplit(settings: InvoiceSettings, bill: BillDetails): { cgstRate: number; sgstRate: number; taxRate: number; cgstAmount: number; sgstAmount: number } {
  const billTaxRate = bill.subtotal > 0 ? (bill.taxAmount / bill.subtotal) * 100 : 0
  const configuredCgst = Number(settings.cgstRate || 0)
  const configuredSgst = Number(settings.sgstRate || 0)
  const configuredTotal = configuredCgst + configuredSgst
  const cgstRate = configuredTotal > 0 ? configuredCgst : billTaxRate / 2
  const sgstRate = configuredTotal > 0 ? configuredSgst : billTaxRate / 2
  return {
    cgstRate,
    sgstRate,
    taxRate: cgstRate + sgstRate,
    cgstAmount: (bill.subtotal * cgstRate) / 100,
    sgstAmount: (bill.subtotal * sgstRate) / 100
  }
}

const templateCss = (template: PrintTemplate): string => {
  const width = '210mm'
  const minHeight = '297mm'
  const pageSize = 'A4'
  const fontSize = '12px'

  return `
    @page { size: ${pageSize}; margin: 0; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: #fff;
      color: #111;
      font-family: Arial, sans-serif;
      font-size: ${fontSize};
    }
    .page {
      width: ${width};
      min-height: ${minHeight};
      padding: 10mm;
    }
    .bill-page {
      break-before: page;
      page-break-before: always;
    }
    .invoice {
      min-height: calc(${minHeight} - 20mm);
      border: 1.5px solid #555;
    }
    .row { display: grid; }
    .topbar {
      grid-template-columns: 1fr 1fr 1fr;
      border-bottom: 1.5px solid #555;
      align-items: center;
      min-height: 24px;
      padding: 0 6px;
      font-size: 12px;
    }
    .center { text-align: center; }
    .right { text-align: right; }
    .bold { font-weight: 700; }
    .title { font-size: 18px; font-weight: 700; }
    .company {
      position: relative;
      min-height: 104px;
      border-bottom: 1.5px solid #555;
      padding: 10px 14px;
      text-align: center;
    }
    .company-line { margin-top: 8px; font-size: 12px; }
    .logo {
      position: absolute;
      left: 10px;
      top: 10px;
      width: 86px;
      height: 86px;
      object-fit: contain;
      border: 1px solid #777;
      padding: 3px;
    }
    .invoice-meta {
      grid-template-columns: 1fr;
      border-bottom: 1.5px solid #555;
      padding: 8px 10px;
      gap: 6px;
      line-height: 1.45;
    }
    .meta-grid {
      display: grid;
      grid-template-columns: 170px 1fr;
      gap: 4px 8px;
    }
    .bill-to {
      border-bottom: 1.5px solid #555;
      padding: 10px;
      min-height: 78px;
      line-height: 1.55;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
    }
    thead { display: table-header-group; }
    tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    th, td {
      border: 1.5px solid #666;
      padding: 5px;
      vertical-align: top;
      word-break: break-word;
    }
    th { font-weight: 700; text-align: center; }
    .items td { height: 28px; }
    .continued-note {
      padding: 9px 10px;
      border-left: 1.5px solid #555;
      border-right: 1.5px solid #555;
      border-bottom: 1.5px solid #555;
      text-align: right;
      font-weight: 700;
    }
    .num { text-align: right; }
    .totals-line {
      display: grid;
      grid-template-columns: 1fr 190px;
      border-left: 1.5px solid #555;
      border-right: 1.5px solid #555;
      border-bottom: 1.5px solid #555;
    }
    .totals-line > div { padding: 6px 8px; }
    .totals-line > div:last-child { border-left: 1.5px solid #555; text-align: right; }
    .summary {
      border-bottom: 1.5px solid #555;
      padding: 8px;
      line-height: 1.55;
    }
    .footer-grid {
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      min-height: 120px;
    }
    .footer-grid > section {
      border-right: 1.5px solid #555;
      padding: 8px;
    }
    .footer-grid > section:last-child { border-right: none; }
    .terms { white-space: pre-line; line-height: 1.45; }
    .qr {
      width: 110px;
      height: 110px;
      object-fit: contain;
      display: block;
      margin: 2px auto 6px;
    }
    .account { line-height: 1.35; font-size: 12px; }
    .signature {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      text-align: right;
      min-height: 100%;
      font-weight: 700;
    }
    .created { text-align: center; color: #555; margin-top: 6px; }
    .page-break { break-before: page; page-break-before: always; }
    .single-bill { break-before: auto; page-break-before: auto; }
    .two-up-bills { display: none; }
    body.two-up .normal-bills { display: none; }
    body.two-up .two-up-bills {
      display: block;
      background: #fff;
    }
    @media print {
      body:not(.two-up) .normal-bills { display: block !important; }
      body:not(.two-up) .two-up-bills { display: none !important; }
      body.two-up .normal-bills { display: none !important; }
      body.two-up .two-up-bills { display: block !important; }
    }
    .two-up-sheet {
      width: ${width};
      min-height: ${minHeight};
      padding: 6mm;
      display: flex;
      flex-direction: column;
      background: #fff;
      break-after: page;
      page-break-after: always;
    }
    .two-up-sheet:last-child {
      break-after: auto;
      page-break-after: auto;
    }
    .two-up-bill-wrapper {
      min-height: 48%;
      break-inside: avoid;
      page-break-inside: avoid;
      padding-bottom: 3mm;
      margin-bottom: 3mm;
      border-bottom: 1px dashed #777;
    }
    .two-up-bill-wrapper:nth-child(2n) {
      break-after: auto;
      page-break-after: auto;
      border-bottom: none;
      margin-bottom: 0;
    }
    .two-up-bill-wrapper:last-child {
      border-bottom: none;
      margin-bottom: 0;
    }
    .two-up-invoice {
      min-height: 100%;
      display: flex;
      flex-direction: column;
      overflow: visible;
      font-size: 10px;
    }
    .two-up-invoice .topbar {
      min-height: 19px;
      font-size: 10px;
      padding: 0 5px;
    }
    .two-up-invoice .company {
      min-height: 42px;
      padding: 4px 8px;
    }
    .two-up-invoice .title { font-size: 14px; }
    .two-up-invoice .company-line {
      margin-top: 2px;
      font-size: 9px;
    }
    .two-up-invoice .logo {
      width: 34px;
      height: 34px;
      top: 4px;
      left: 6px;
      padding: 2px;
    }
    .two-up-invoice .invoice-meta {
      grid-template-columns: 1fr;
      padding: 4px 7px;
      gap: 3px;
      font-size: 9px;
      line-height: 1.18;
    }
    .two-up-invoice .meta-grid {
      grid-template-columns: 96px 1fr;
      gap: 2px 5px;
    }
    .two-up-invoice .bill-to {
      padding: 4px 7px;
      min-height: 0;
      font-size: 9px;
      line-height: 1.2;
    }
    .two-up-table {
      flex: 1;
      overflow: visible;
    }
    .two-up-table th,
    .two-up-table td {
      padding: 2px 3px;
      font-size: 9px;
      border-width: 1px;
    }
    .two-up-table .items td { height: 18px; }
    .two-up-invoice .totals-line {
      grid-template-columns: 1fr 128px;
      font-size: 9px;
      border-width: 1px;
    }
    .two-up-invoice .totals-line > div { padding: 3px 5px; }
    .two-up-invoice .summary {
      padding: 4px 6px;
      font-size: 8.5px;
      line-height: 1.18;
    }
    .two-up-invoice .footer-grid {
      min-height: 72px;
      grid-template-columns: 1.2fr 1fr 1fr;
      font-size: 8.5px;
    }
    .two-up-invoice .footer-grid > section { padding: 4px 6px; }
    .two-up-invoice .terms {
      line-height: 1.18;
      white-space: pre-line;
    }
    .two-up-invoice .qr {
      width: 44px;
      height: 44px;
      float: right;
      margin: 0 0 1px 4px;
    }
    .two-up-invoice .account {
      font-size: 8.5px;
      line-height: 1.16;
    }
    .two-up-invoice .signature {
      font-size: 9px;
    }
    .concise-invoice {
      min-height: calc(${minHeight} - 20mm);
      border: 1.5px solid #555;
      padding: 0;
    }
    .concise-head {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      gap: 12px;
      align-items: center;
      border-bottom: 1.5px solid #555;
      padding: 7px 9px;
    }
    .concise-business { text-align: center; line-height: 1.4; font-size: 14px; }
    .concise-business .title { font-size: 21px; }
    .concise-head .logo {
      position: static;
      width: 62px;
      height: 62px;
    }
    .concise-meta {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 6px;
      border-bottom: 1.5px solid #555;
      padding: 7px 9px;
      font-size: 12.5px;
    }
    .concise-store {
      border-bottom: 1.5px solid #555;
      padding: 7px 9px;
      font-size: 15px;
    }
    .concise-recipient-name {
      font-size: 1.18em;
      font-weight: 800;
    }
    .concise-table th,
    .concise-table td {
      border: 1.5px solid #666;
      padding: 5px;
      vertical-align: top;
    }
    .concise-sr { width: 42px; }
    .concise-qty { width: 82px; }
    .concise-unit { width: 62px; }
    .concise-price { width: 105px; }
    .concise-tax { width: 68px; }
    .concise-amount { width: 115px; }
    .concise-item-cell { min-width: 0; }
    .concise-type {
      font-weight: 700;
      text-transform: uppercase;
      margin-bottom: 2px;
    }
    .concise-item-cell .concise-code-line {
      padding: 0;
      gap: 3px 14px;
    }
    .concise-category {
      border-bottom: 1.5px solid #555;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .concise-category-title {
      display: flex;
      justify-content: space-between;
      gap: 10px;
      border-bottom: 1px solid #777;
      padding: 6px 9px;
      font-weight: 700;
      text-transform: uppercase;
    }
    .concise-code-line {
      display: grid;
      gap: 4px;
      padding: 7px 9px;
      line-height: 1.45;
      font-size: 14.5px;
      font-weight: 700;
    }
    .concise-code { font-weight: 800; }
    .concise-item-type {
      display: block;
      font-weight: 800;
      text-transform: uppercase;
    }
    .concise-item-code {
      display: block;
      font-size: 1.12em;
      font-weight: 800;
    }
    .concise-item-codes {
      display: flex;
      flex-wrap: wrap;
      gap: 3px 12px;
      font-size: 1.12em;
      font-weight: 800;
    }
    .concise-line-amount, .concise-amount-text { font-weight: 800; }
    .concise-token { white-space: nowrap; }
    .concise-total {
      display: grid;
      grid-template-columns: 1fr 150px 150px;
      border-top: 1px solid #777;
      font-size: 13.5px;
      font-weight: 700;
    }
    .concise-total > div { padding: 6px 9px; }
    .concise-total > div + div { border-left: 1px solid #777; text-align: right; }
    .concise-grand {
      display: grid;
      grid-template-columns: 1fr 170px;
      border-bottom: 1.5px solid #555;
      font-size: 15.5px;
      font-weight: 700;
    }
    .concise-grand > div { padding: 8px 9px; }
    .concise-grand > div:last-child { border-left: 1.5px solid #555; text-align: right; }
    .concise-foot {
      display: grid;
      grid-template-columns: 1.4fr 1fr 1fr;
      min-height: 96px;
    }
    .concise-foot > section {
      border-right: 1.5px solid #555;
      padding: 7px 9px;
      font-size: 12.5px;
      line-height: 1.38;
    }
    .concise-foot > section:last-child { border-right: none; }
    .two-up-concise-invoice {
      min-height: 100%;
      display: flex;
      flex-direction: column;
      overflow: visible;
      font-size: 11px;
    }
    .two-up-concise-invoice .concise-head {
      grid-template-columns: 42px 1fr auto;
      gap: 6px;
      padding: 3px 6px;
    }
    .two-up-concise-invoice .concise-head .logo {
      width: 34px;
      height: 34px;
      padding: 2px;
    }
    .two-up-concise-invoice .concise-business {
      line-height: 1.2;
      font-size: 12px;
    }
    .two-up-concise-invoice .concise-business .title { font-size: 17px; }
    .two-up-concise-invoice .concise-meta {
      grid-template-columns: repeat(4, 1fr);
      gap: 3px;
      padding: 3px 6px;
      font-size: 10px;
    }
    .two-up-concise-invoice .concise-store {
      padding: 3px 6px;
      font-size: 12.5px;
    }
    .two-up-concise-invoice .concise-recipient-name {
      font-size: 1.22em;
    }
    .two-up-concise-invoice .concise-category-title {
      padding: 3px 6px;
      gap: 6px;
      font-size: 11.5px;
    }
    .two-up-concise-invoice .concise-code-line {
      padding: 4px 6px;
      gap: 3px;
      font-size: 10.5px;
      line-height: 1.2;
    }
    .two-up-concise-invoice .concise-product-row {
      grid-template-columns: 36px 44px 34px 62px 46px 1fr;
      gap: 3px;
      padding-bottom: 2px;
    }
    .two-up-concise-invoice .concise-table th,
    .two-up-concise-invoice .concise-table td {
      padding: 2px 3px;
      font-size: 10.5px;
      border-width: 1px;
    }
    .two-up-concise-invoice .concise-sr { width: 26px; }
    .two-up-concise-invoice .concise-qty { width: 42px; }
    .two-up-concise-invoice .concise-unit { width: 32px; }
    .two-up-concise-invoice .concise-price { width: 56px; }
    .two-up-concise-invoice .concise-tax { width: 38px; }
    .two-up-concise-invoice .concise-amount { width: 64px; }
    .two-up-concise-invoice .concise-type {
      margin-bottom: 1px;
      font-size: 8.5px;
    }
    .two-up-concise-invoice .concise-item-cell .concise-code-line {
      padding: 0;
      gap: 2px 7px;
      font-size: 9px;
      line-height: 1.18;
    }
    .two-up-concise-invoice .concise-item-codes {
      gap: 2px 8px;
      font-size: 1.15em;
    }
    .two-up-concise-invoice .concise-total {
      grid-template-columns: 1fr 72px 84px;
      font-size: 8.5px;
    }
    .two-up-concise-invoice .concise-total > div { padding: 3px 6px; }
    .two-up-concise-invoice .concise-grand {
      grid-template-columns: 1fr 92px;
      grid-template-columns: 1fr 106px;
      font-size: 14px;
      margin-top: auto;
    }
    .two-up-concise-invoice .concise-grand > div { padding: 4px 6px; }
    .two-up-concise-invoice .concise-foot {
      grid-template-columns: 1.2fr 1fr 1fr;
      min-height: 78px;
      margin-top: 0;
    }
    .two-up-concise-invoice .concise-foot > section {
      padding: 4px 6px;
      font-size: 10.5px;
      line-height: 1.22;
    }
    .two-up-concise-invoice .qr {
      width: 68px;
      height: 68px;
      float: right;
      margin: 0 0 1px 4px;
    }
    ${template === 'a4-concise' ? `
    body.two-up .two-up-sheet {
      height: 297mm;
      min-height: 297mm;
      padding: 6mm;
      gap: 2mm;
    }
    body.two-up .two-up-bill-wrapper {
      display: flex;
      flex: 0 0 calc((297mm - 12mm - 2mm) / 2);
      height: calc((297mm - 12mm - 2mm) / 2);
      min-height: calc((297mm - 12mm - 2mm) / 2);
      padding-bottom: 0;
      margin-bottom: 0;
    }
    body.two-up .two-up-bill-wrapper > .two-up-concise-invoice {
      width: 100%;
    }
    body.two-up .two-up-bill-wrapper:nth-child(2n) {
      border-bottom: none;
    }
    ` : ''}
  `
}

function htmlDocument(title: string, template: PrintTemplate, body: string): string {
  const bodyClass = template === 'a4-concise' ? ' class="two-up"' : ''
  return `
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(title)}</title>
        <style>${templateCss(template)}</style>
      </head>
      <body${bodyClass}>${body}</body>
    </html>
  `
}

function renderBillPage(
  business: Business | null,
  settings: InvoiceSettings,
  bill: BillDetails,
  template: PrintTemplate,
  className = 'page'
): string {
  const logo = imageSrc(business?.logoPath)
  const qr = imageSrc(settings.qrCodePath)
  const tax = taxSplit(settings, bill)
  const balance = bill.totalAmount - bill.paidAmount
  const totalQuantity = bill.items.reduce((sum, item) => sum + item.quantity, 0)
  const allUnits = new Set(bill.items.map((item) => item.unit))
  const grandQuantity = `${compactQuantity(totalQuantity)}${allUnits.size === 1 ? ` ${Array.from(allUnits)[0]}` : ''}`
  const firstPageLimit = 18
  const continuationLimit = 28
  const chunks: BillDetails['items'][] = []
  let cursor = 0
  while (cursor < bill.items.length) {
    const limit = cursor === 0 ? firstPageLimit : continuationLimit
    chunks.push(bill.items.slice(cursor, cursor + limit))
    cursor += limit
  }
  if (!chunks.length) chunks.push([])

  const renderItems = (items: BillDetails['items'], offset: number, includeReplacement = false) => `
    <table>
      <thead>
        <tr>
          <th style="width: 42px">Sr.</th>
          <th>Item</th>
          <th style="width: 85px">Qty</th>
          <th style="width: 60px">Unit</th>
          <th style="width: 105px">List Price</th>
          <th style="width: 68px">CGST</th>
          <th style="width: 68px">SGST</th>
          <th style="width: 115px">Amount</th>
        </tr>
      </thead>
      <tbody class="items">
        ${items
          .map(
            (item, index) => `
              <tr>
                <td class="center">${offset + index + 1}</td>
                <td>${escapeHtml(item.name)}</td>
                <td class="num">${item.quantity.toFixed(2)}</td>
                <td class="center">${escapeHtml(item.unit)}</td>
                <td class="num">${amount(item.unitPrice)}</td>
                <td class="num">${tax.cgstRate.toFixed(2)}%</td>
                <td class="num">${tax.sgstRate.toFixed(2)}%</td>
                <td class="num">${amount(item.lineTotal)}</td>
              </tr>
            `
          )
          .join('')}
        ${includeReplacement && hasReplacement(bill) ? `
          <tr>
            <td class="center">${offset + items.length + 1}</td>
            <td>Replacement</td>
            <td class="num">${escapeHtml(replacementQuantity(bill))}</td>
            <td class="center"></td>
            <td class="num"></td>
            <td class="num"></td>
            <td class="num"></td>
            <td class="num"></td>
          </tr>
        ` : ''}
      </tbody>
    </table>
  `

  let offset = 0
  return chunks
    .map((items, pageIndex) => {
      const isFinalPage = pageIndex === chunks.length - 1
      const currentOffset = offset
      const pageClassName = pageIndex > 0 ? `${className.replace('single-bill', '').trim()} page-break` : className
      offset += items.length
      return `
        <main class="${pageClassName}">
          <section class="invoice">
            <div class="row topbar">
              <div>Page No. ${pageIndex + 1} of ${chunks.length}</div>
              <div class="center bold">TAX INVOICE</div>
              <div class="right">Original Copy</div>
            </div>
            <div class="company">
              ${logo ? `<img class="logo" src="${logo}" alt="Logo" />` : ''}
              <div class="title">${escapeHtml(business?.name || 'Company Name')}</div>
              <div class="company-line">${escapeHtml(business?.address || 'Add Address')}</div>
              <div class="company-line">
                ${business?.phone ? `Mobile: ${escapeHtml(business.phone)}` : ''}
                ${business?.gstNumber || business?.taxId ? ` | GSTIN: ${escapeHtml(business.gstNumber || business.taxId || '')}` : ''}
              </div>
            </div>
            <div class="row invoice-meta">
              <div class="meta-grid">
                <div class="bold">Invoice</div><div>: ${escapeHtml(bill.billNumber)}</div>
                <div class="bold">Date</div><div>: ${escapeHtml(bill.billDate)}</div>
                <div class="bold">Status</div><div>: ${escapeHtml(bill.status)}</div>
                <div class="bold">Area</div><div>: ${escapeHtml(bill.areaName)}</div>
              </div>
            </div>
            <div class="bill-to">
              <div class="bold">Recipient Details</div>
              <div>
                <span class="bold">Recipient</span>: ${escapeHtml(bill.storeName)}
                ${bill.storePhone ? ` | <span class="bold">Phone</span>: ${escapeHtml(bill.storePhone)}` : ''}
                ${bill.storeAddress ? ` | <span class="bold">Address</span>: ${escapeHtml(bill.storeAddress)}` : ''}
              </div>
            </div>
            ${renderItems(items, currentOffset, isFinalPage)}
            ${isFinalPage ? `
              <div class="totals-line"><div class="center bold">Grand Total | Qty Total: ${escapeHtml(grandQuantity)}</div><div>${amount(bill.totalAmount)}</div></div>
              <div class="summary">
                <div class="bold">Rs. ${amount(bill.totalAmount)} Only</div>
                <div><span class="bold">Invoice Balance:</span> ${amount(balance)}</div>
                <div>CGST @ ${tax.cgstRate.toFixed(2)}% = ${amount(tax.cgstAmount)}, SGST @ ${tax.sgstRate.toFixed(2)}% = ${amount(tax.sgstAmount)} | Total Tax = ${amount(bill.taxAmount)} | Total Sale = ${amount(bill.subtotal)}</div>
              </div>
              <div class="footer-grid">
                <section>
                  <div class="bold">Terms and Conditions</div>
                  <div class="terms">${escapeHtml(settings.terms)}</div>
                </section>
                <section class="account">
                  ${qr ? `<img class="qr" src="${qr}" alt="QR Code" />` : ''}
                  <div><span class="bold">Account Number:</span> ${escapeHtml(settings.accountNumber)}</div>
                  <div><span class="bold">Bank:</span> ${escapeHtml(settings.bankName)}</div>
                  <div><span class="bold">IFSC:</span> ${escapeHtml(settings.ifsc)}</div>
                  <div><span class="bold">Branch:</span> ${escapeHtml(settings.branch)}</div>
                  <div><span class="bold">Name:</span> ${escapeHtml(settings.accountName)}</div>
                </section>
                <section>
                  <div class="signature">
                    <div></div>
                    <div>${bill.status === 'Paid' ? 'Signature' : 'Signature if payment is delayed'}</div>
                  </div>
                </section>
              </div>
            ` : '<div class="continued-note">Continued on next page</div>'}
          </section>
          ${isFinalPage ? '<div class="created">Invoice Created by Stent - Billing for Distributors</div>' : ''}
        </main>
      `
    })
    .join('')
}

function renderConciseBillContent(
  business: Business | null,
  settings: InvoiceSettings,
  bill: BillDetails,
  invoiceClassName = 'concise-invoice'
): string {
  const logo = imageSrc(business?.logoPath)
  const qr = imageSrc(settings.qrCodePath)
  const tax = taxSplit(settings, bill)
  const taxMultiplier = 1 + tax.taxRate / 100
  const groupedItems = new Map<string, BillDetails['items']>()
  for (const item of bill.items) {
    const type = item.productType || 'Items'
    groupedItems.set(type, [...(groupedItems.get(type) ?? []), item])
  }
  const categoryRows = Array.from(groupedItems.entries())
    .map(([type, items]) => ({
      type,
      items
    }))
  const itemRows = categoryRows.map((group) => {
    const units = new Set(group.items.map((item) => item.unit))
    const unitPrices = new Set(group.items.map((item) => item.unitPrice))
    return {
      type: group.type,
      codes: group.items.map((item) => `${item.itemCode || item.sku}-${compactQuantity(item.quantity)}`),
      quantity: group.items.reduce((sum, item) => sum + item.quantity, 0),
      unit: units.size === 1 ? Array.from(units)[0] : 'Mixed',
      unitPrice: unitPrices.size === 1 ? amount(Array.from(unitPrices)[0]) : 'Mixed',
      amount: group.items.reduce((sum, item) => sum + item.lineTotal, 0) * taxMultiplier
    }
  })
  const totalQuantity = bill.items.reduce((sum, item) => sum + item.quantity, 0)
  const allUnits = new Set(bill.items.map((item) => item.unit))
  const grandQuantity = `${compactQuantity(totalQuantity)}${allUnits.size === 1 ? ` ${Array.from(allUnits)[0]}` : ''}`
  const visibleGrandTotal = itemRows.reduce((sum, row) => sum + Math.round(row.amount || 0), 0)

  return `
      <section class="${invoiceClassName}">
        <div class="concise-head">
          <div>${logo ? `<img class="logo" src="${logo}" alt="Logo" />` : ''}</div>
          <div class="concise-business">
            <div class="title">${escapeHtml(business?.name || 'Company Name')}</div>
            <div>${escapeHtml(business?.address || '')}</div>
            <div>
              ${business?.phone ? `Mobile: ${escapeHtml(business.phone)}` : ''}
              ${business?.gstNumber || business?.taxId ? ` | GSTIN: ${escapeHtml(business.gstNumber || business.taxId || '')}` : ''}
            </div>
          </div>
          <div class="right bold">TAX INVOICE</div>
        </div>
        <div class="concise-meta">
          <div><span class="bold">Invoice:</span> ${escapeHtml(bill.billNumber)}</div>
          <div><span class="bold">Date:</span> ${escapeHtml(bill.billDate)}</div>
          <div><span class="bold">Status:</span> ${escapeHtml(bill.status)}</div>
          <div><span class="bold">Area:</span> ${escapeHtml(bill.areaName)}</div>
        </div>
        <div class="concise-store">
          <div>
            <span class="bold">Recipient:</span> <span class="concise-recipient-name">${escapeHtml(bill.storeName)}</span>
            ${bill.storePhone ? ` | <span class="bold">Phone:</span> ${escapeHtml(bill.storePhone)}` : ''}
            ${bill.storeAddress ? ` | <span class="bold">Address:</span> ${escapeHtml(bill.storeAddress)}` : ''}
          </div>
        </div>
        <table class="concise-table">
          <thead>
            <tr>
              <th class="concise-sr">Sr.</th>
              <th>Item</th>
              <th class="concise-qty">Qty</th>
              <th class="concise-unit">Unit</th>
              <th class="concise-price">List Price</th>
              <th class="concise-tax">CGST</th>
              <th class="concise-tax">SGST</th>
              <th class="concise-amount">Amount</th>
            </tr>
          </thead>
          <tbody class="items">
            ${itemRows
              .map(
                (row, index) => `
                  <tr>
                    <td class="center">${index + 1}</td>
                    <td>
                      <span class="concise-item-type">${escapeHtml(row.type)}</span>
                      <span class="concise-item-codes">${row.codes.map((code) => `<span>${escapeHtml(code)}</span>`).join('')}</span>
                    </td>
                    <td class="num">${escapeHtml(compactQuantity(row.quantity))}</td>
                    <td class="center">${escapeHtml(row.unit)}</td>
                    <td class="num">${escapeHtml(row.unitPrice)}</td>
                    <td class="num">${tax.cgstRate.toFixed(2)}%</td>
                    <td class="num">${tax.sgstRate.toFixed(2)}%</td>
                    <td class="num concise-line-amount">Rs. ${roundedAmount(row.amount)}</td>
                  </tr>
                `
              )
              .join('')}
            ${hasReplacement(bill) ? `
              <tr>
                <td class="center">${itemRows.length + 1}</td>
                <td>Replacement</td>
                <td class="num">${escapeHtml(replacementQuantity(bill))}</td>
                <td class="center"></td>
                <td class="num"></td>
                <td class="num"></td>
                <td class="num"></td>
                <td class="num"></td>
              </tr>
            ` : ''}
          </tbody>
        </table>
        <div class="concise-grand">
          <div>Grand Total | Qty Total: ${escapeHtml(grandQuantity)}</div>
          <div class="concise-amount-text">Rs. ${roundedAmount(visibleGrandTotal)}</div>
        </div>
        <div class="concise-foot">
          <section>
            <div class="bold">Terms</div>
            <div class="terms">${escapeHtml(settings.terms)}</div>
          </section>
          <section>
            ${qr ? `<img class="qr" src="${qr}" alt="QR Code" />` : ''}
            <div><span class="bold">A/c:</span> ${escapeHtml(settings.accountNumber)}</div>
            <div><span class="bold">Bank:</span> ${escapeHtml(settings.bankName)}</div>
            <div><span class="bold">IFSC:</span> ${escapeHtml(settings.ifsc)}</div>
          </section>
          <section>
            <div class="signature">
              <div></div>
              <div>${bill.status === 'Paid' ? 'Signature' : 'Signature if payment is delayed'}</div>
            </div>
          </section>
        </div>
      </section>
  `
}

function renderConciseBillPage(
  business: Business | null,
  settings: InvoiceSettings,
  bill: BillDetails,
  className = 'page'
): string {
  return `
    <main class="${className}">
      ${renderConciseBillContent(business, settings, bill)}
      <div class="created">Invoice Created by Stent - Billing for Distributors</div>
    </main>
  `
}

function renderCompactBillCard(
  business: Business | null,
  settings: InvoiceSettings,
  bill: BillDetails
): string {
  const logo = imageSrc(business?.logoPath)
  const qr = imageSrc(settings.qrCodePath)
  const tax = taxSplit(settings, bill)
  const balance = bill.totalAmount - bill.paidAmount
  const totalQuantity = bill.items.reduce((sum, item) => sum + item.quantity, 0)
  const allUnits = new Set(bill.items.map((item) => item.unit))
  const grandQuantity = `${compactQuantity(totalQuantity)}${allUnits.size === 1 ? ` ${Array.from(allUnits)[0]}` : ''}`

  return `
    <section class="invoice two-up-invoice">
      <div class="row topbar">
        <div>Page No. 1 of 1</div>
        <div class="center bold">TAX INVOICE</div>
        <div class="right">Original Copy</div>
      </div>
      <div class="company">
        ${logo ? `<img class="logo" src="${logo}" alt="Logo" />` : ''}
        <div class="title">${escapeHtml(business?.name || 'Company Name')}</div>
        <div class="company-line">
          ${escapeHtml(business?.address || '')}
          ${business?.phone ? ` | Mobile: ${escapeHtml(business.phone)}` : ''}
          ${business?.gstNumber || business?.taxId ? ` | GSTIN: ${escapeHtml(business.gstNumber || business.taxId || '')}` : ''}
        </div>
      </div>
      <div class="row invoice-meta">
        <div class="meta-grid">
          <div class="bold">Invoice</div><div>: ${escapeHtml(bill.billNumber)}</div>
          <div class="bold">Date</div><div>: ${escapeHtml(bill.billDate)}</div>
          <div class="bold">Status</div><div>: ${escapeHtml(bill.status)}</div>
          <div class="bold">Area</div><div>: ${escapeHtml(bill.areaName)}</div>
        </div>
      </div>
      <div class="bill-to">
        <div class="bold">Recipient Details</div>
        <div>
          <span class="bold">Recipient</span>: ${escapeHtml(bill.storeName)}
          ${bill.storePhone ? ` | <span class="bold">Phone</span>: ${escapeHtml(bill.storePhone)}` : ''}
          ${bill.storeAddress ? ` | <span class="bold">Address</span>: ${escapeHtml(bill.storeAddress)}` : ''}
        </div>
      </div>
      <div class="two-up-table">
        <table>
          <thead>
            <tr>
              <th style="width: 28px">Sr.</th>
              <th>Item</th>
              <th style="width: 52px">Qty</th>
              <th style="width: 40px">Unit</th>
              <th style="width: 68px">List Price</th>
              <th style="width: 44px">CGST</th>
              <th style="width: 44px">SGST</th>
              <th style="width: 76px">Amount</th>
            </tr>
          </thead>
          <tbody class="items">
            ${bill.items
              .map(
                (item, index) => `
                  <tr>
                    <td class="center">${index + 1}</td>
                    <td>${escapeHtml(item.name)}</td>
                    <td class="num">${item.quantity.toFixed(2)}</td>
                    <td class="center">${escapeHtml(item.unit)}</td>
                    <td class="num">${amount(item.unitPrice)}</td>
                    <td class="num">${tax.cgstRate.toFixed(2)}%</td>
                    <td class="num">${tax.sgstRate.toFixed(2)}%</td>
                    <td class="num">${amount(item.lineTotal)}</td>
                  </tr>
                `
              )
              .join('')}
            ${hasReplacement(bill) ? `
              <tr>
                <td class="center">${bill.items.length + 1}</td>
                <td>Replacement</td>
                <td class="num">${escapeHtml(replacementQuantity(bill))}</td>
                <td class="center"></td>
                <td class="num"></td>
                <td class="num"></td>
                <td class="num"></td>
                <td class="num"></td>
              </tr>
            ` : ''}
          </tbody>
        </table>
      </div>
      <div class="totals-line"><div class="center bold">Grand Total | Qty Total: ${escapeHtml(grandQuantity)}</div><div>${amount(bill.totalAmount)}</div></div>
      <div class="summary">
        <div class="bold">Rs. ${amount(bill.totalAmount)} Only</div>
        <div><span class="bold">Invoice Balance:</span> ${amount(balance)}</div>
        <div>CGST @ ${tax.cgstRate.toFixed(2)}% = ${amount(tax.cgstAmount)}, SGST @ ${tax.sgstRate.toFixed(2)}% = ${amount(tax.sgstAmount)} | Tax = ${amount(bill.taxAmount)}</div>
      </div>
      <div class="footer-grid">
        <section>
          <div class="bold">Terms and Conditions</div>
          <div class="terms">${escapeHtml(settings.terms)}</div>
        </section>
        <section class="account">
          ${qr ? `<img class="qr" src="${qr}" alt="QR Code" />` : ''}
          <div><span class="bold">Account Number:</span> ${escapeHtml(settings.accountNumber)}</div>
          <div><span class="bold">Bank:</span> ${escapeHtml(settings.bankName)}</div>
          <div><span class="bold">IFSC:</span> ${escapeHtml(settings.ifsc)}</div>
          <div><span class="bold">Branch:</span> ${escapeHtml(settings.branch)}</div>
          <div><span class="bold">Name:</span> ${escapeHtml(settings.accountName)}</div>
        </section>
        <section>
          <div class="signature">
            <div></div>
            <div>${bill.status === 'Paid' ? 'Signature' : 'Signature if payment is delayed'}</div>
          </div>
        </section>
      </div>
    </section>
  `
}

function renderConciseBillCard(
  business: Business | null,
  settings: InvoiceSettings,
  bill: BillDetails
): string {
  return renderConciseBillContent(business, settings, bill, 'concise-invoice two-up-concise-invoice')
}

function renderTwoUpBillSheets(
  business: Business | null,
  settings: InvoiceSettings,
  bills: BillDetails[],
  template: PrintTemplate
): string {
  const wrappers = bills.map((bill) => {
      const card = template === 'a4-concise'
        ? renderConciseBillCard(business, settings, bill)
        : renderCompactBillCard(business, settings, bill)
      return `<main class="two-up-bill-wrapper">${card}</main>`
    })
  const sheets: string[] = []
  for (let index = 0; index < wrappers.length; index += 2) {
    sheets.push(`<section class="two-up-sheet">${wrappers.slice(index, index + 2).join('')}</section>`)
  }
  return sheets
    .join('')
}

export function renderBillHtml(
  business: Business | null,
  settings: InvoiceSettings,
  bill: BillDetails,
  template: PrintTemplate
): string {
  const normalBillPage = template === 'a4-concise'
    ? renderConciseBillPage(business, settings, bill, 'page bill-page single-bill')
    : renderBillPage(business, settings, bill, template, 'page bill-page single-bill')
  const twoUpBillPage = renderTwoUpBillSheets(business, settings, [bill], template)
  return htmlDocument(
    bill.billNumber,
    template,
    `<div class="normal-bills">${normalBillPage}</div><div class="two-up-bills">${twoUpBillPage}</div>`
  )
}

function renderPendingPaymentsRows(pendingPayments: Bill[]): string {
  if (!pendingPayments.length) return ''
  const totalPending = pendingPayments.reduce((sum, bill) => sum + Math.max(0, bill.totalAmount - bill.paidAmount), 0)

  return `
    <tr>
      <td class="bold" colspan="5">Pending Bills</td>
    </tr>
    ${pendingPayments
      .map(
        (bill, index) => `
          <tr>
            <td class="center">${index + 1}</td>
            <td>${escapeHtml(bill.billNumber)}</td>
            <td>${escapeHtml(bill.storeName)}${bill.expectedPaymentDate ? `, ${escapeHtml(bill.expectedPaymentDate)}` : ''}</td>
            <td class="num">${roundedAmount(bill.totalAmount - bill.paidAmount)}</td>
            <td></td>
          </tr>
        `
      )
      .join('')}
    <tr>
      <td class="bold right" colspan="2">Pending Bills Total</td>
      <td class="num bold">${roundedAmount(totalPending)}</td>
      <td colspan="2"></td>
    </tr>`
}

function renderBatchSummaryPages(
  business: Business | null,
  bills: BillDetails[],
  options: { includeAmountSummary?: boolean; includeProductSummary?: boolean; includePendingPayments?: boolean; pendingPayments?: Bill[] } = {}
): string {
  const includeAmountSummary = options.includeAmountSummary ?? true
  const includeProductSummary = options.includeProductSummary ?? true
  const total = bills.reduce((sum, bill) => sum + bill.totalAmount, 0)
  const summaryDate = bills[0]?.billDate ?? ''
  const summaryArea = Array.from(new Set(bills.map((bill) => bill.areaName).filter(Boolean))).join(', ')
  const productRows = new Map<
    number,
    {
      sku: string
      itemCode: string | null
      name: string
      productType: string | null
      stockUnit: string
      secondaryUnit: string | null
      conversionQuantity: number
      sortOrder: number
      productTypeSortOrder: number
      stockQuantity: number
      total: number
    }
  >()

  for (const bill of bills) {
    for (const item of bill.items) {
      const current = productRows.get(item.itemId) ?? {
        sku: item.sku,
        itemCode: item.itemCode,
        name: item.name,
        productType: item.productType,
        stockUnit: item.stockUnit,
        secondaryUnit: item.secondaryUnit,
        conversionQuantity: item.conversionQuantity,
        sortOrder: item.sortOrder,
        productTypeSortOrder: item.productTypeSortOrder,
        stockQuantity: 0,
        total: 0
      }
      current.stockQuantity += item.stockQuantity
      current.total += item.lineTotal
      productRows.set(item.itemId, current)
    }
  }
  const replacementRows = Array.from(
    bills.reduce((map, bill) => {
      if (!hasReplacement(bill)) return map
      const unit = bill.replacementUnit || ''
      const key = unit
      const current = map.get(key) ?? { unit, quantity: 0 }
      current.quantity += Number(bill.replacementQuantity || 0)
      map.set(key, current)
      return map
    }, new Map<string, { unit: string; quantity: number }>())
      .values()
  )

  const amountSummary = includeAmountSummary ? `
    <main class="page summary-page">
      <section class="invoice">
        <div class="row topbar">
          <div>Page No. 1 of 1</div>
          <div class="center bold">AMOUNT SUMMARY</div>
          <div class="right">${escapeHtml(business?.name || 'Stent')}</div>
        </div>
        <div class="row invoice-meta">
          <div><span class="bold">Date:</span> ${escapeHtml(summaryDate)} | <span class="bold">Area:</span> ${escapeHtml(summaryArea)}</div>
        </div>
        <table>
          <thead><tr><th style="width: 50px">Sr.</th><th>Bill</th><th>Recipient</th><th>Amount</th><th>Status</th></tr></thead>
          <tbody>
            ${bills
              .map(
                (bill, index) => `
                  <tr>
                    <td class="center">${index + 1}</td>
                    <td>${escapeHtml(bill.billNumber)}</td>
                    <td>${escapeHtml(bill.storeName)}</td>
                    <td class="num">${roundedAmount(bill.totalAmount)}</td>
                    <td></td>
                  </tr>
                `
              )
              .join('')}
            ${options.includePendingPayments ? renderPendingPaymentsRows(options.pendingPayments ?? []) : ''}
          </tbody>
        </table>
        <div class="totals-line"><div class="center bold">Batch Total</div><div>${roundedAmount(total)}</div></div>
      </section>
    </main>` : ''
  const productSummary = includeProductSummary ? `
    <main class="page page-break summary-page">
      <section class="invoice">
        <div class="row topbar">
          <div>Page No. 1 of 1</div>
          <div class="center bold">PRODUCT SUMMARY</div>
          <div class="right">${escapeHtml(business?.name || 'Stent')}</div>
        </div>
        <div class="row invoice-meta">
          <div><span class="bold">Date:</span> ${escapeHtml(summaryDate)} | <span class="bold">Area:</span> ${escapeHtml(summaryArea)}</div>
        </div>
        <table>
          <thead><tr><th style="width: 50px">Sr.</th><th style="width: 90px">Code</th><th>Product Type</th><th>Product</th><th>Qty</th><th>Total</th></tr></thead>
          <tbody>
            ${Array.from(productRows.values())
              .sort((a, b) => a.productTypeSortOrder - b.productTypeSortOrder || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
              .map(
                (item, index) => `
                  <tr>
                    <td class="center">${index + 1}</td>
                    <td>${escapeHtml(item.itemCode || '')}</td>
                    <td>${escapeHtml(item.productType || 'Uncategorized')}</td>
                    <td>${escapeHtml(item.name)}</td>
                    <td class="num">${escapeHtml(formatMixedQuantity(item.stockQuantity, item.stockUnit, item.secondaryUnit, item.conversionQuantity))}</td>
                    <td class="num">${item.total.toFixed(2)}</td>
                  </tr>
                `
              )
              .join('')}
            ${replacementRows
              .map(
                (row, index) => `
                  <tr>
                    <td class="center">${productRows.size + index + 1}</td>
                    <td></td>
                    <td></td>
                    <td>Replacement</td>
                    <td class="num">${escapeHtml(`${compactQuantity(row.quantity)}${row.unit ? ` ${row.unit}` : ''}`)}</td>
                    <td class="num"></td>
                  </tr>
                `
              )
              .join('')}
          </tbody>
        </table>
      </section>
    </main>` : ''
  return `${amountSummary}${productSummary}`
}

export function renderBatchPrintHtml(
  business: Business | null,
  settings: InvoiceSettings,
  bills: BillDetails[],
  template: PrintTemplate,
  options: { includeAmountSummary?: boolean; includeProductSummary?: boolean; includePendingPayments?: boolean; pendingPayments?: Bill[] } = {}
): string {
  const normalBillPages = bills
    .map((bill) => template === 'a4-concise'
      ? renderConciseBillPage(business, settings, bill, 'page bill-page')
      : renderBillPage(business, settings, bill, template, 'page bill-page'))
    .join('')
  const twoUpBillPages = renderTwoUpBillSheets(business, settings, bills, template)
  return htmlDocument(
    'Batch Print',
    template,
    `${renderBatchSummaryPages(business, bills, options)}<div class="normal-bills">${normalBillPages}</div><div class="two-up-bills">${twoUpBillPages}</div>`
  )
}
