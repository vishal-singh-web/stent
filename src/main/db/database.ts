import Database from 'better-sqlite3'
import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { schema } from './schema'
import type { AppPaths } from '../../shared/types'

export interface DatabaseContext {
  db: Database.Database
  paths: AppPaths
}

export function initializeDatabase(): DatabaseContext {
  const userData = app.getPath('userData')
  const documents = app.getPath('documents')
  const configuredDatabasePath = getConfiguredDatabasePath()
  const backupFolder = join(documents, 'Stent Backups')
  const exportFolder = join(documents, 'Stent Exports')

  mkdirSync(userData, { recursive: true })
  mkdirSync(backupFolder, { recursive: true })
  mkdirSync(exportFolder, { recursive: true })

  const databasePath = configuredDatabasePath || join(userData, 'stent.db')
  mkdirSync(dirname(databasePath), { recursive: true })
  const db = new Database(databasePath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  db.exec(schema)
  copyBusinessFromLegacyDatabase(db)
  addColumnIfMissing(db, 'items', 'item_code', 'TEXT')
  addColumnIfMissing(db, 'items', 'hsn_sac', 'TEXT')
  addColumnIfMissing(db, 'items', 'product_type', 'TEXT')
  addColumnIfMissing(db, 'items', 'secondary_unit', 'TEXT')
  addColumnIfMissing(db, 'items', 'conversion_quantity', 'REAL NOT NULL DEFAULT 0')
  addColumnIfMissing(db, 'items', 'purchase_price', 'REAL NOT NULL DEFAULT 0')
  addColumnIfMissing(db, 'items', 'secondary_sale_price', 'REAL NOT NULL DEFAULT 0')
  addColumnIfMissing(db, 'items', 'sort_order', 'INTEGER NOT NULL DEFAULT 0')
  db.exec('CREATE INDEX IF NOT EXISTS idx_items_product_type_sort_order ON items(product_type, sort_order)')
  addColumnIfMissing(db, 'bill_items', 'stock_quantity', 'REAL NOT NULL DEFAULT 0')
  addColumnIfMissing(db, 'bill_items', 'billed_unit', 'TEXT')
  addColumnIfMissing(db, 'bill_batches', 'include_amount_summary', 'INTEGER NOT NULL DEFAULT 1')
  addColumnIfMissing(db, 'bill_batches', 'include_product_summary', 'INTEGER NOT NULL DEFAULT 1')
  db.prepare("UPDATE bill_batches SET include_amount_summary = 0, include_product_summary = 0 WHERE type = 'Single'").run()
  addColumnIfMissing(db, 'bills', 'replacement_name', 'TEXT')
  addColumnIfMissing(db, 'bills', 'replacement_quantity', 'REAL NOT NULL DEFAULT 0')
  addColumnIfMissing(db, 'bills', 'replacement_unit', 'TEXT')
  backfillBillItemUnits(db)
  migrateItemsUnitConstraint(db)
  repairItemForeignKeys(db)
  seedDefaultUnits(db)
  seedProductOrdering(db)

  const setting = db.prepare('SELECT value FROM app_settings WHERE key = ?').get('backup_folder') as
    | { value: string }
    | undefined
  const exportSetting = db.prepare('SELECT value FROM app_settings WHERE key = ?').get('export_folder') as
    | { value: string }
    | undefined

  const paths: AppPaths = {
    databasePath,
    backupFolder: setting?.value || backupFolder,
    exportFolder: exportSetting?.value || exportFolder
  }
  mkdirSync(paths.backupFolder, { recursive: true })
  mkdirSync(paths.exportFolder, { recursive: true })

  return { db, paths }
}

const storageConfigPath = (): string => join(app.getPath('userData'), 'stent-storage.json')

function getConfiguredDatabasePath(): string | null {
  try {
    const config = JSON.parse(readFileSync(storageConfigPath(), 'utf8')) as { databasePath?: string }
    return config.databasePath || null
  } catch {
    return null
  }
}

export function setConfiguredDatabasePath(databasePath: string): void {
  writeFileSync(storageConfigPath(), JSON.stringify({ databasePath }, null, 2), 'utf8')
}

function copyBusinessFromLegacyDatabase(db: Database.Database): void {
  const current = db.prepare('SELECT id FROM businesses WHERE id = 1').get()
  if (current) return

  const legacyPath = join(app.getPath('appData'), 'NexusBill', 'nexusbill.db')
  if (!existsSync(legacyPath)) return

  let legacy: Database.Database | null = null
  try {
    legacy = new Database(legacyPath, { readonly: true, fileMustExist: true })
    const business = legacy.prepare('SELECT * FROM businesses WHERE id = 1').get() as
      | {
          id: number
          name: string
          gst_number: string | null
          tax_id: string | null
          address: string | null
          phone: string | null
          logo_path: string | null
          created_at: string
        }
      | undefined
    if (!business) return
    db.prepare(
      `INSERT INTO businesses (
        id, name, gst_number, tax_id, address, phone, logo_path, created_at
      ) VALUES (
        @id, @name, @gst_number, @tax_id, @address, @phone, @logo_path, @created_at
      )`
    ).run(business)
  } catch {
    // If the legacy database is missing or locked, Stent starts clean.
  } finally {
    legacy?.close()
  }
}

function migrateItemsUnitConstraint(db: Database.Database): void {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'items'")
    .get() as { sql: string } | undefined

  if (!row?.sql.includes("CHECK(unit IN ('kg', 'pc'))")) return

  db.pragma('foreign_keys = OFF')
  db.pragma('legacy_alter_table = ON')
  try {
    db.transaction(() => {
      db.exec(`
        ALTER TABLE items RENAME TO items_old;
        CREATE TABLE items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          sku TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          item_code TEXT,
          product_type TEXT,
          unit TEXT NOT NULL,
          secondary_unit TEXT,
          conversion_quantity REAL NOT NULL DEFAULT 0,
          hsn_sac TEXT,
          sale_price REAL NOT NULL DEFAULT 0,
          purchase_price REAL NOT NULL DEFAULT 0,
          secondary_sale_price REAL NOT NULL DEFAULT 0,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        );
        INSERT INTO items (
          id, sku, name, item_code, product_type, unit, secondary_unit, conversion_quantity, hsn_sac,
          sale_price, purchase_price, secondary_sale_price, sort_order, created_at
        )
        SELECT
          id, sku, name, item_code, product_type, unit, secondary_unit, conversion_quantity, hsn_sac,
          sale_price, purchase_price, secondary_sale_price, 0, created_at
        FROM items_old;
        DROP TABLE items_old;
      `)
    })()
  } finally {
    db.pragma('legacy_alter_table = OFF')
    db.pragma('foreign_keys = ON')
  }
}

function addColumnIfMissing(db: Database.Database, table: string, column: string, definition: string): void {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>
  if (columns.some((entry) => entry.name === column)) return
  db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`).run()
}

function backfillBillItemUnits(db: Database.Database): void {
  db.prepare('UPDATE bill_items SET stock_quantity = quantity WHERE stock_quantity = 0').run()
  db.prepare(
    `UPDATE bill_items
     SET billed_unit = (
       SELECT items.unit FROM items WHERE items.id = bill_items.item_id
     )
     WHERE billed_unit IS NULL`
  ).run()
}

function repairItemForeignKeys(db: Database.Database): void {
  const brokenTables = ['stock', 'stock_movements', 'bill_items'].filter((table) =>
    tableReferences(db, table, 'items_old')
  )
  if (!brokenTables.length) return

  db.pragma('foreign_keys = OFF')
  try {
    db.transaction(() => {
      if (brokenTables.includes('stock')) {
        db.exec(`
          CREATE TABLE stock_repaired (
            item_id INTEGER PRIMARY KEY,
            quantity REAL NOT NULL DEFAULT 0,
            FOREIGN KEY(item_id) REFERENCES items(id) ON DELETE CASCADE
          );
          INSERT INTO stock_repaired (item_id, quantity)
          SELECT item_id, quantity FROM stock;
          DROP TABLE stock;
          ALTER TABLE stock_repaired RENAME TO stock;
        `)
      }

      if (brokenTables.includes('stock_movements')) {
        db.exec(`
          CREATE TABLE stock_movements_repaired (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            item_id INTEGER NOT NULL,
            type TEXT NOT NULL CHECK(type IN ('IN', 'OUT', 'ADJUSTMENT')),
            quantity REAL NOT NULL,
            reason TEXT,
            reference_type TEXT,
            reference_id INTEGER,
            created_at TEXT NOT NULL,
            FOREIGN KEY(item_id) REFERENCES items(id)
          );
          INSERT INTO stock_movements_repaired (
            id, item_id, type, quantity, reason, reference_type, reference_id, created_at
          )
          SELECT id, item_id, type, quantity, reason, reference_type, reference_id, created_at
          FROM stock_movements;
          DROP TABLE stock_movements;
          ALTER TABLE stock_movements_repaired RENAME TO stock_movements;
        `)
      }

      if (brokenTables.includes('bill_items')) {
        db.exec(`
          CREATE TABLE bill_items_repaired (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            bill_id INTEGER NOT NULL,
            item_id INTEGER NOT NULL,
            quantity REAL NOT NULL,
            stock_quantity REAL NOT NULL DEFAULT 0,
            billed_unit TEXT,
            unit_price REAL NOT NULL,
            line_total REAL NOT NULL,
            FOREIGN KEY(bill_id) REFERENCES bills(id) ON DELETE CASCADE,
            FOREIGN KEY(item_id) REFERENCES items(id)
          );
          INSERT INTO bill_items_repaired (
            id, bill_id, item_id, quantity, stock_quantity, billed_unit, unit_price, line_total
          )
          SELECT id, bill_id, item_id, quantity, stock_quantity, billed_unit, unit_price, line_total
          FROM bill_items;
          DROP TABLE bill_items;
          ALTER TABLE bill_items_repaired RENAME TO bill_items;
        `)
      }
    })()
  } finally {
    db.pragma('foreign_keys = ON')
  }
}

function tableReferences(db: Database.Database, table: string, referencedTable: string): boolean {
  const references = db.prepare(`PRAGMA foreign_key_list(${table})`).all() as Array<{ table: string }>
  return references.some((reference) => reference.table === referencedTable)
}

function seedDefaultUnits(db: Database.Database): void {
  const createdAt = new Date().toISOString()
  db.prepare('INSERT OR IGNORE INTO units (name, created_at) VALUES (?, ?)').run('pc', createdAt)
  db.prepare('INSERT OR IGNORE INTO units (name, created_at) VALUES (?, ?)').run('kg', createdAt)
}

function seedProductOrdering(db: Database.Database): void {
  const types = db
    .prepare(
      `SELECT COALESCE(NULLIF(TRIM(product_type), ''), 'Uncategorized') AS type_name
       FROM items
       GROUP BY type_name
       ORDER BY type_name`
    )
    .all() as Array<{ type_name: string }>
  const maxType = db.prepare('SELECT COALESCE(MAX(sort_order), -1) AS value FROM product_type_orders').get() as { value: number }
  let nextTypeOrder = Number(maxType.value) + 1
  const insertType = db.prepare('INSERT OR IGNORE INTO product_type_orders (type_name, sort_order) VALUES (?, ?)')
  for (const type of types) {
    insertType.run(type.type_name, nextTypeOrder)
    nextTypeOrder += 1
  }

  const typeRows = db
    .prepare(
      `SELECT COALESCE(NULLIF(TRIM(product_type), ''), 'Uncategorized') AS type_name
       FROM items
       GROUP BY type_name`
    )
    .all() as Array<{ type_name: string }>
  const selectItems = db.prepare(
    `SELECT id
     FROM items
     WHERE COALESCE(NULLIF(TRIM(product_type), ''), 'Uncategorized') = ?
     ORDER BY sort_order, name, id`
  )
  const updateItem = db.prepare('UPDATE items SET sort_order = ? WHERE id = ?')
  for (const type of typeRows) {
    const items = selectItems.all(type.type_name) as Array<{ id: number }>
    items.forEach((item, index) => updateItem.run(index, item.id))
  }
}
