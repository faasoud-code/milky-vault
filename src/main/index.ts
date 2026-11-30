// The app's starting point (the Node side). Opens the window and connects it to the vault.
import { app, BrowserWindow, dialog, shell } from 'electron'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { EMBEDDING_MODEL, VAULT_DIR } from './config'
import { maybeTakeScreenshot } from './devScreenshot'
import { registerIpc } from './ipc'
import { handleVaultProtocol, registerVaultScheme } from './protocol'
import { openIndexDb } from './search/db'
import { LocalEmbedder } from './search/embedder'
import { SearchIndex } from './search/SearchIndex'
import { setupAi } from './ai/setup'
import { setupInvestments } from './investments/setup'
import { setupLook } from './look'
import { setupStudy } from './study/setup'
import { chooseKeychain } from './secrets'
import { DemoVault } from './vault/demo'
import { commitAll } from './vault/git'
import { FileVault, type VaultSource } from './vault/service'
import { watchVault } from './vault/watcher'
import { IPC } from '@shared/api'

const isDemo = process.argv.includes('--demo') || process.env.MILKY_DEMO === '1'

// Keep the app's data (settings, usage, look, search index) in a folder called "milky-vault"
// (Linux: ~/.config/milky-vault, Windows: %APPDATA%\milky-vault), both when started from the code
// and from the installed app (named "Milky Vault"), so switching between them keeps everything.
app.setPath('userData', join(app.getPath('appData'), 'milky-vault'))

let mainWindow: BrowserWindow | null = null

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'Milky Vault',
    backgroundColor: '#02030a', // no white flash while loading
    icon: join(__dirname, '../../resources/icon.png'),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  mainWindow.setMenu(null)
  mainWindow.once('ready-to-show', () => mainWindow?.show())

  // Links to websites open in the browser, never inside the app.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWindow.webContents.on('will-navigate', (event) => event.preventDefault())

  // Handy keys: Ctrl+R reloads, Ctrl+Shift+I opens developer tools.
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || !input.control) return
    const key = input.key.toLowerCase()
    if (key === 'r' && !input.shift) {
      mainWindow?.webContents.reload()
      event.preventDefault()
    } else if (key === 'i' && input.shift) {
      mainWindow?.webContents.toggleDevTools()
      event.preventDefault()
    }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL) // `npm run dev`
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
  maybeTakeScreenshot(mainWindow)
  mainWindow.on('closed', () => (mainWindow = null))
}

/** Edits made outside the app (Obsidian, an editor) are saved to Git after things go quiet. */
const AUTO_COMMIT_DELAY_MS = 2 * 60_000
let pendingCommit: NodeJS.Timeout | undefined

function startWatching(vaultDir: string): void {
  watchVault(vaultDir, () => {
    mainWindow?.webContents.send(IPC.vaultChanged)
    clearTimeout(pendingCommit)
    pendingCommit = setTimeout(() => {
      pendingCommit = undefined
      commitAll(vaultDir, 'Save edited notes').catch((e) => console.warn('[git]', e.message))
    }, AUTO_COMMIT_DELAY_MS)
  })

  // Closing the app saves any edits that were still waiting to be committed.
  app.on('before-quit', (event) => {
    if (!pendingCommit) return
    clearTimeout(pendingCommit)
    pendingCommit = undefined
    event.preventDefault()
    commitAll(vaultDir, 'Save edited notes')
      .catch((e) => console.warn('[git]', e.message))
      .finally(() => app.quit())
  })
}

registerVaultScheme() // must happen before the app is ready
chooseKeychain() // use GNOME Keyring for API keys, also on desktops like i3

// Typing `vault` while the app is open brings the existing window to the front.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  app.whenReady().then(start).catch((err: Error) => {
    // Never hang invisibly: say what went wrong, then close.
    console.error('[startup]', err)
    const more = app.isPackaged
      ? 'If this keeps happening, please send this message to whoever gave you the app.'
      : 'Run "vault --fg" in a terminal to see more details.'
    dialog.showErrorBox('Milky Vault could not start', `${err.message}\n\n${more}`)
    app.exit(1)
  })

  app.on('window-all-closed', () => app.quit())
}

/** Connects the vault, the search index and the AI, then opens the window. */
async function start(): Promise<void> {
  let source: VaultSource
  if (isDemo) {
    source = new DemoVault()
  } else {
    const vault = new FileVault(VAULT_DIR)
    await vault.init()
    source = vault
    startWatching(VAULT_DIR)
  }
  handleVaultProtocol(source.writableDir)

  // Search index: ~/.config/milky-vault/index.db (demo mode keeps it in memory only).
  // MILKY_DATA_DIR lets test runs keep their own index, away from your real one.
  const userData = app.getPath('userData')
  const dataDir = process.env.MILKY_DATA_DIR || userData
  mkdirSync(dataDir, { recursive: true }) // SQLite can't create a database inside a missing folder
  const search = new SearchIndex(
    openIndexDb(isDemo ? ':memory:' : join(dataDir, 'index.db')),
    (id) => source.readRaw(id),
    new LocalEmbedder(EMBEDDING_MODEL, join(userData, 'models')),
    (status) => mainWindow?.webContents.send(IPC.searchStatus, status)
  )
  const ai = setupAi({ dataDir, source, search, demo: isDemo, window: () => mainWindow })
  registerIpc(source, search, ai)
  setupStudy({ ai: ai.service, db: ai.db, source })
  setupInvestments(source)
  setupLook(dataDir)
  createWindow()
}
