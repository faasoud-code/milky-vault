// Lets the window show images stored in the vault (e.g. uploaded photos) through
// addresses like vault://file/files/photo.png. Only files inside the vault can be reached.
import { net, protocol } from 'electron'
import { isAbsolute, join, normalize, relative } from 'node:path'
import { pathToFileURL } from 'node:url'

export const VAULT_SCHEME = 'vault'

/** Must run before the app is ready. */
export function registerVaultScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: VAULT_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
  ])
}

export function handleVaultProtocol(vaultDir: string | null): void {
  protocol.handle(VAULT_SCHEME, (request) => {
    const url = new URL(request.url)
    if (!vaultDir || url.hostname !== 'file') return new Response('Not found', { status: 404 })
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '')
    const full = normalize(join(vaultDir, rel))
    const inside = relative(vaultDir, full)
    if (!inside || inside.startsWith('..') || isAbsolute(inside)) return new Response('Forbidden', { status: 403 })
    return net.fetch(pathToFileURL(full).toString())
  })
}
