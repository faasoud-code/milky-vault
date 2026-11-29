// Stores your API keys encrypted with your operating system's keychain (GNOME Keyring on Linux).
// The encrypted files live in ~/.config/milky-vault/secrets/ - never in the vault, never in Git.
// The window can only ask "is a key saved?" and see its last 4 characters; it never gets the key.
import { app, safeStorage } from 'electron'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export type SecretName = 'anthropic-api-key' | 'anthropic-admin-key'

/** Must run before the app is ready: tells Electron to use GNOME Keyring even on desktops like i3. */
export function chooseKeychain(): void {
  if (process.platform === 'linux' && !app.commandLine.hasSwitch('password-store')) {
    app.commandLine.appendSwitch('password-store', 'gnome-libsecret')
  }
}

export class SecretStore {
  private cache = new Map<SecretName, string | null>()

  constructor(private dir: string) {}

  private file(name: SecretName): string {
    return join(this.dir, `${name}.bin`)
  }

  /** True when the keychain can protect secrets. We never fall back to storing keys unprotected. */
  async available(): Promise<boolean> {
    try {
      if (!(await safeStorage.isAsyncEncryptionAvailable())) return false
      return safeStorage.getSelectedStorageBackend() !== 'basic_text'
    } catch {
      return false
    }
  }

  async set(name: SecretName, value: string): Promise<void> {
    if (!(await this.available())) {
      throw new Error('No secure keychain found (GNOME Keyring / KWallet), so the key was not saved.')
    }
    const encrypted = await safeStorage.encryptStringAsync(value)
    await mkdir(this.dir, { recursive: true, mode: 0o700 })
    await writeFile(this.file(name), encrypted, { mode: 0o600 })
    this.cache.set(name, value)
  }

  async get(name: SecretName): Promise<string | null> {
    if (this.cache.has(name)) return this.cache.get(name)!
    let value: string | null = null
    try {
      const encrypted = await readFile(this.file(name))
      const { result } = await safeStorage.decryptStringAsync(encrypted)
      value = result || null
    } catch {
      value = null // no key saved, or the keychain is locked
    }
    this.cache.set(name, value)
    return value
  }

  async remove(name: SecretName): Promise<void> {
    await rm(this.file(name), { force: true })
    this.cache.set(name, null)
  }

  /** "…a1b2" for showing which key is saved, or null. */
  async hint(name: SecretName): Promise<string | null> {
    const v = await this.get(name)
    return v ? `…${v.slice(-4)}` : null
  }
}
