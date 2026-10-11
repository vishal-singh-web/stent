import { app } from 'electron'
import { machineIdSync } from 'node-machine-id'
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { hostname } from 'node:os'
import { join } from 'node:path'
import { createPublicKey, verify } from 'node:crypto'
import type { LicenseActivationResult, LicenseStatus } from '../../shared/types'

const KEYGEN_ACCOUNT_ID = 'a78caac4-8a71-44ac-aeef-e65619869a75'
const KEYGEN_PUBLIC_KEY_HEX = 'a7fd220b4ea021af99874feb76fa3b3a0ed7bfdb9b9ad57ff6a8ee7602c52d2c'
const KEYGEN_API_BASE = 'https://api.keygen.sh/v1/accounts'
const APP_DISPLAY_NAME = 'Stent - Billing for Distributors'
const MACHINE_FILE_TTL_SECONDS = 60 * 60 * 24 * 90
const MACHINE_FILE_ALGORITHM = 'base64+ed25519'

interface KeygenResource {
  id: string
  type: string
  attributes?: Record<string, unknown>
  relationships?: Record<string, unknown>
}

interface KeygenResponse {
  data?: KeygenResource | KeygenResource[]
  included?: KeygenResource[]
  meta?: Record<string, unknown>
  errors?: Array<{ title?: string; detail?: string; code?: string }>
}

interface CertificatePayload {
  enc: string
  sig: string
  alg: string
}

interface DecodedMachineFile {
  data?: KeygenResource
  included?: KeygenResource[]
  meta?: Record<string, unknown>
}

export class LicenseService {
  private readonly licenseFolder = join(app.getPath('userData'), 'license')
  private readonly machineFilePath = join(this.licenseFolder, 'stent-machine.lic')
  private readonly licenseKeyPath = join(this.licenseFolder, 'stent-license.key')

  getHardwareId(): string {
    return machineIdSync(false)
  }

  async getStatus(): Promise<LicenseStatus> {
    const hardwareId = this.getHardwareId()

    if (!this.isConfigured()) {
      return {
        activated: false,
        configured: false,
        hardwareId,
        reason: 'Keygen account ID and public key are not configured.'
      }
    }

    const local = this.verifyLocalMachineFile(hardwareId)
    if (local.ok) {
      return {
        activated: true,
        configured: true,
        hardwareId,
        licenseId: local.licenseId,
        machineId: local.machineId,
        expiresAt: local.expiresAt,
        licenseExpiresAt: local.licenseExpiresAt,
        issuedAt: local.issuedAt
      }
    }

    return {
      activated: false,
      configured: true,
      hardwareId,
      reason: local.reason ?? 'Activation required.'
    }
  }

  async requireActivated(): Promise<void> {
    const status = await this.getStatus()
    if (!status.activated) throw new Error(status.reason || `${APP_DISPLAY_NAME} is not activated.`)
  }

  async activate(licenseKey: string): Promise<LicenseActivationResult> {
    const key = licenseKey.trim()
    if (!key) throw new Error('Enter a license key.')
    if (!this.isConfigured()) {
      throw new Error('Keygen is not configured. Add your account ID and Ed25519 public key in license-service.ts.')
    }

    const hardwareId = this.getHardwareId()
    const license = await this.validateLicenseKey(key)
    const machine = await this.activateMachine(key, license.id, hardwareId)
    const certificate = await this.checkoutMachineFile(key, machine.id || hardwareId)

    mkdirSync(this.licenseFolder, { recursive: true })
    writeFileSync(this.machineFilePath, certificate, 'utf8')
    writeFileSync(this.licenseKeyPath, key, 'utf8')

    const status = await this.getStatus()
    if (!status.activated) {
      throw new Error(status.reason || 'The license file was saved but could not be verified.')
    }

    return {
      status,
      message: `${APP_DISPLAY_NAME} activated successfully.`
    }
  }

  async deactivate(): Promise<LicenseStatus> {
    const status = await this.getStatus()
    const licenseKey = this.readStoredLicenseKey()
    if (status.machineId && licenseKey) {
      try {
        await this.keygenRequest(`/machines/${encodeURIComponent(status.machineId)}`, {
          method: 'DELETE',
          token: licenseKey,
          authScheme: 'License'
        })
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        if (!/not found|404/i.test(message)) throw err
      }
    }
    if (existsSync(this.machineFilePath)) unlinkSync(this.machineFilePath)
    if (existsSync(this.licenseKeyPath)) unlinkSync(this.licenseKeyPath)
    return {
      activated: false,
      configured: this.isConfigured(),
      hardwareId: this.getHardwareId(),
      reason: 'Account deactivated.'
    }
  }

  private isConfigured(): boolean {
    return (
      Boolean(KEYGEN_ACCOUNT_ID) &&
      Boolean(KEYGEN_PUBLIC_KEY_HEX) &&
      !KEYGEN_ACCOUNT_ID.startsWith('REPLACE_WITH_') &&
      !KEYGEN_PUBLIC_KEY_HEX.startsWith('REPLACE_WITH_')
    )
  }

  private verifyLocalMachineFile(hardwareId: string): {
    ok: boolean
    reason?: string
    licenseId?: string
    machineId?: string
    expiresAt?: string
    licenseExpiresAt?: string
    issuedAt?: string
  } {
    if (!existsSync(this.machineFilePath)) return { ok: false, reason: 'No local license file found.' }

    try {
      const certificate = readFileSync(this.machineFilePath, 'utf8')
      const type = certificate.includes('BEGIN MACHINE FILE') ? 'machine' : 'license'
      const payload = this.parseCertificate(certificate, type)
      if (payload.alg !== MACHINE_FILE_ALGORITHM) {
        return { ok: false, reason: `Unsupported license file algorithm: ${payload.alg}.` }
      }

      const isSigned = this.verifyEd25519Signature(`${type}/${payload.enc}`, payload.sig)
      if (!isSigned) return { ok: false, reason: 'License file signature is invalid.' }

      const decoded = JSON.parse(Buffer.from(payload.enc, 'base64').toString('utf8')) as DecodedMachineFile
      const fingerprint = String(decoded.data?.attributes?.fingerprint ?? '')
      if (type === 'machine' && fingerprint !== hardwareId) {
        return { ok: false, reason: 'This license file belongs to another computer.' }
      }

      const expiresAt = this.extractExpiry(decoded)
      if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) {
        return { ok: false, reason: 'The offline license file expired. Connect to the internet and activate again.' }
      }

      const license = decoded.included?.find((entry) => entry.type === 'licenses')
      const suspended = Boolean(license?.attributes?.suspended)
      if (suspended) return { ok: false, reason: 'This license is suspended.' }

      const licenseExpiry = this.stringOrUndefined(license?.attributes?.expiry)
      if (licenseExpiry && new Date(licenseExpiry).getTime() <= Date.now()) {
        return { ok: false, reason: 'This license has expired.' }
      }

      return {
        ok: true,
        machineId: decoded.data?.id,
        licenseId: license?.id,
        expiresAt,
        licenseExpiresAt: licenseExpiry,
        issuedAt: this.stringOrUndefined(decoded.meta?.issued)
      }
    } catch {
      return { ok: false, reason: 'Local license file is damaged or unreadable.' }
    }
  }

  private parseCertificate(certificate: string, type: 'machine' | 'license'): CertificatePayload {
    const label = type === 'machine' ? 'MACHINE FILE' : 'LICENSE FILE'
    const body = certificate
      .replace(`-----BEGIN ${label}-----`, '')
      .replace(`-----END ${label}-----`, '')
      .replace(/\s/g, '')
    return JSON.parse(Buffer.from(body, 'base64').toString('utf8')) as CertificatePayload
  }

  private verifyEd25519Signature(message: string, signatureBase64: string): boolean {
    const raw = Buffer.from(KEYGEN_PUBLIC_KEY_HEX, 'hex')
    const spkiPrefix = Buffer.from('302a300506032b6570032100', 'hex')
    const publicKey = createPublicKey({
      key: Buffer.concat([spkiPrefix, raw]),
      format: 'der',
      type: 'spki'
    })
    return verify(null, Buffer.from(message), publicKey, Buffer.from(signatureBase64, 'base64'))
  }

  private async validateLicenseKey(licenseKey: string): Promise<KeygenResource> {
    const response = await this.keygenRequest('/licenses/actions/validate-key', {
      method: 'POST',
      body: {
        meta: {
          key: licenseKey
        }
      }
    })

    if (!response.meta?.valid && !this.isActivationReady(response.meta ?? {})) {
      throw new Error(String(response.meta?.detail ?? 'License key is not valid for this computer.'))
    }
    const license = Array.isArray(response.data) ? response.data[0] : response.data
    if (!license?.id) throw new Error('Keygen did not return a license ID.')
    return license
  }

  private async activateMachine(licenseKey: string, licenseId: string, hardwareId: string): Promise<KeygenResource> {
    const body = {
      data: {
        type: 'machines',
        attributes: {
          fingerprint: hardwareId,
          name: hostname(),
          platform: process.platform
        },
        relationships: {
          license: {
            data: { type: 'licenses', id: licenseId }
          }
        }
      }
    }

    try {
      const response = await this.keygenRequest('/machines', {
        method: 'POST',
        token: licenseKey,
        authScheme: 'License',
        body
      })
      const machine = Array.isArray(response.data) ? response.data[0] : response.data
      if (!machine?.id) throw new Error('Keygen did not return a machine ID.')
      return machine
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      if (!/fingerprint|already|taken|exists|limit/i.test(message)) throw err
      const existing = await this.keygenRequest(`/machines?fingerprint=${encodeURIComponent(hardwareId)}`, {
        method: 'GET',
        token: licenseKey,
        authScheme: 'License'
      })
      const machines = Array.isArray(existing.data) ? existing.data : existing.data ? [existing.data] : []
      const machine = machines[0]
      if (!machine?.id) throw new Error('This license is already activated on another computer, or its machine limit has been reached.')
      return machine
    }
  }

  private async checkoutMachineFile(licenseKey: string, machineId: string): Promise<string> {
    const query = new URLSearchParams({
      ttl: String(MACHINE_FILE_TTL_SECONDS),
      algorithm: MACHINE_FILE_ALGORITHM,
      include: 'license'
    })
    const response = await this.keygenRequest(`/machines/${encodeURIComponent(machineId)}/actions/check-out?${query.toString()}`, {
      method: 'POST',
      token: licenseKey,
      authScheme: 'License'
    })

    const machineFile = Array.isArray(response.data) ? response.data[0] : response.data
    const certificate = machineFile?.attributes?.certificate
    if (typeof certificate !== 'string' || !certificate.includes('BEGIN MACHINE FILE')) {
      throw new Error('Keygen did not return a signed machine file.')
    }
    return certificate
  }

  private readStoredLicenseKey(): string | null {
    try {
      if (!existsSync(this.licenseKeyPath)) return null
      return readFileSync(this.licenseKeyPath, 'utf8').trim() || null
    } catch {
      return null
    }
  }

  private async keygenRequest(path: string, options: { method: 'GET' | 'POST' | 'DELETE'; token?: string; authScheme?: 'Bearer' | 'License'; body?: unknown }): Promise<KeygenResponse> {
    const authScheme = options.authScheme ?? 'Bearer'
    const response = await fetch(`${KEYGEN_API_BASE}/${KEYGEN_ACCOUNT_ID}${path}`, {
      method: options.method,
      headers: {
        Accept: 'application/vnd.api+json',
        'Content-Type': 'application/vnd.api+json',
        ...(options.token ? { Authorization: `${authScheme} ${options.token}` } : {})
      },
      body: options.body ? JSON.stringify(options.body) : undefined
    })

    const payload = (await response.json().catch(() => ({}))) as KeygenResponse
    if (!response.ok || payload.errors?.length) {
      const detail = payload.errors?.map((error) => error.detail || error.title || error.code).filter(Boolean).join(' ')
      if (/must be authenticated|unauthenticated|authentication/i.test(detail || '')) {
        throw new Error(
          'Keygen rejected license-key authentication. In Keygen, make sure the policy/license is not protected and the license can create/read/check-out machines. Do not embed an admin or product token in the app.'
        )
      }
      throw new Error(detail || `Keygen request failed with status ${response.status}.`)
    }
    return payload
  }

  private extractExpiry(decoded: DecodedMachineFile): string | undefined {
    return (
      this.stringOrUndefined(decoded.meta?.expiry) ??
      this.stringOrUndefined(decoded.data?.attributes?.expiry) ??
      this.stringOrUndefined(decoded.data?.attributes?.ttl)
    )
  }

  private stringOrUndefined(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim() ? value : undefined
  }

  private isActivationReady(meta: Record<string, unknown>): boolean {
    const code = String(meta.code ?? '').toUpperCase()
    const detail = String(meta.detail ?? '')
    return code === 'NO_MACHINE' || /exactly 1 associated machine|no associated machine/i.test(detail)
  }
}
