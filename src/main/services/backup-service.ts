import { copyFileSync, mkdirSync } from 'node:fs'
import { basename, join } from 'node:path'
import type { DatabaseContext } from '../db/database'

const stamp = (): string => new Date().toISOString().replace(/[:.]/g, '-')

export class BackupService {
  constructor(private readonly context: DatabaseContext) {}

  backupDatabase(label = 'manual'): string {
    mkdirSync(this.context.paths.backupFolder, { recursive: true })
    const fileName = `${basename(this.context.paths.databasePath, '.db')}-${label}-${stamp()}.db`
    const backupPath = join(this.context.paths.backupFolder, fileName)
    copyFileSync(this.context.paths.databasePath, backupPath)
    return backupPath
  }
}
