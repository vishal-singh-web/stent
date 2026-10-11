"use strict";
const electron = require("electron");
const api = {
  app: {
    info: () => electron.ipcRenderer.invoke("app:info")
  },
  license: {
    status: () => electron.ipcRenderer.invoke("license:status"),
    activate: (licenseKey) => electron.ipcRenderer.invoke("license:activate", licenseKey),
    deactivate: () => electron.ipcRenderer.invoke("license:deactivate")
  },
  business: {
    get: () => electron.ipcRenderer.invoke("business:get"),
    save: (input) => electron.ipcRenderer.invoke("business:save", input),
    chooseLogo: () => electron.ipcRenderer.invoke("business:choose-logo")
  },
  areas: {
    list: () => electron.ipcRenderer.invoke("areas:list"),
    create: (name) => electron.ipcRenderer.invoke("areas:create", name),
    update: (id, name) => electron.ipcRenderer.invoke("areas:update", id, name),
    delete: (id) => electron.ipcRenderer.invoke("areas:delete", id),
    report: (id, range) => electron.ipcRenderer.invoke("areas:report", id, range)
  },
  stores: {
    list: () => electron.ipcRenderer.invoke("stores:list"),
    create: (input) => electron.ipcRenderer.invoke("stores:create", input),
    update: (id, input) => electron.ipcRenderer.invoke("stores:update", id, input),
    delete: (id) => electron.ipcRenderer.invoke("stores:delete", id),
    report: (id, range) => electron.ipcRenderer.invoke("stores:report", id, range)
  },
  inventory: {
    list: () => electron.ipcRenderer.invoke("inventory:list"),
    create: (input) => electron.ipcRenderer.invoke("inventory:create", input),
    update: (id, input) => electron.ipcRenderer.invoke("inventory:update", id, input),
    delete: (id) => electron.ipcRenderer.invoke("inventory:delete", id),
    moveType: (typeName, direction) => electron.ipcRenderer.invoke("inventory:move-type", typeName, direction),
    moveItem: (id, direction) => electron.ipcRenderer.invoke("inventory:move-item", id, direction),
    adjustStock: (itemId, quantity, reason) => electron.ipcRenderer.invoke("inventory:adjust-stock", itemId, quantity, reason),
    createPurchase: (input) => electron.ipcRenderer.invoke("inventory:create-purchase", input),
    purchases: (startDate, endDate) => electron.ipcRenderer.invoke("inventory:purchases", startDate, endDate),
    purchase: (purchaseId) => electron.ipcRenderer.invoke("inventory:purchase", purchaseId),
    deletePurchase: (purchaseId) => electron.ipcRenderer.invoke("inventory:delete-purchase", purchaseId),
    report: (id, range) => electron.ipcRenderer.invoke("inventory:report", id, range)
  },
  billing: {
    create: (input) => electron.ipcRenderer.invoke("billing:create", input),
    list: () => electron.ipcRenderer.invoke("billing:list"),
    get: (billId) => electron.ipcRenderer.invoke("billing:get", billId),
    delete: (billId) => electron.ipcRenderer.invoke("billing:delete", billId),
    deleteGroup: (batchId) => electron.ipcRenderer.invoke("billing:delete-group", batchId),
    regenerate: (billId) => electron.ipcRenderer.invoke("billing:regenerate", billId),
    regenerateGroup: (batchId) => electron.ipcRenderer.invoke("billing:regenerate-group", batchId),
    drafts: () => electron.ipcRenderer.invoke("billing:drafts"),
    saveDraft: (input) => electron.ipcRenderer.invoke("billing:save-draft", input),
    deleteDraft: (id) => electron.ipcRenderer.invoke("billing:delete-draft", id),
    sales: (startDate, endDate) => electron.ipcRenderer.invoke("billing:sales", startDate, endDate),
    salesGroups: (startDate, endDate) => electron.ipcRenderer.invoke("billing:sales-groups", startDate, endDate),
    salesGroup: (batchId, options) => electron.ipcRenderer.invoke("billing:sales-group", batchId, options)
  },
  payments: {
    record: (input) => electron.ipcRenderer.invoke("payments:record", input),
    adjustBalance: (input) => electron.ipcRenderer.invoke("payments:adjust-balance", input)
  },
  dashboard: {
    get: () => electron.ipcRenderer.invoke("dashboard:get"),
    storesAnalysis: (range) => electron.ipcRenderer.invoke("dashboard:stores-analysis", range),
    productsAnalysis: (range) => electron.ipcRenderer.invoke("dashboard:products-analysis", range)
  },
  history: {
    list: (filter) => electron.ipcRenderer.invoke("history:list", filter)
  },
  updates: {
    check: () => electron.ipcRenderer.invoke("updates:check"),
    openLatest: (releaseUrl) => electron.ipcRenderer.invoke("updates:open-latest", releaseUrl)
  },
  reports: {
    export: (input) => electron.ipcRenderer.invoke("reports:export", input),
    chooseFolder: () => electron.ipcRenderer.invoke("reports:choose-folder"),
    print: (input) => electron.ipcRenderer.invoke("reports:print", input)
  },
  print: {
    bill: (input) => electron.ipcRenderer.invoke("print:bill", input),
    batch: (input) => electron.ipcRenderer.invoke("print:batch", input),
    printers: () => electron.ipcRenderer.invoke("print:printers")
  },
  settings: {
    paths: () => electron.ipcRenderer.invoke("settings:paths"),
    setDatabaseFolder: () => electron.ipcRenderer.invoke("settings:set-database-folder"),
    setBackupFolder: () => electron.ipcRenderer.invoke("settings:set-backup-folder"),
    setExportFolder: () => electron.ipcRenderer.invoke("settings:set-export-folder"),
    backupNow: () => electron.ipcRenderer.invoke("settings:backup-now"),
    units: () => electron.ipcRenderer.invoke("settings:units"),
    createUnit: (name) => electron.ipcRenderer.invoke("settings:create-unit", name),
    invoice: () => electron.ipcRenderer.invoke("settings:invoice"),
    saveInvoice: (input) => electron.ipcRenderer.invoke("settings:save-invoice", input),
    preferences: () => electron.ipcRenderer.invoke("settings:preferences"),
    savePreferences: (input) => electron.ipcRenderer.invoke("settings:save-preferences", input),
    chooseQr: () => electron.ipcRenderer.invoke("settings:choose-qr")
  }
};
electron.contextBridge.exposeInMainWorld("nexus", api);
