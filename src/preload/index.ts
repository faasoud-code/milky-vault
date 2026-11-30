// The safe bridge: gives the window exactly the functions in VaultApi, nothing more.
import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { IPC, type VaultApi } from '@shared/api'

/** Subscribes to an event from the Node side; returns a function that unsubscribes. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function listen<A extends any[]>(channel: string, callback: (...args: A) => void): () => void {
  const listener = (_e: Electron.IpcRendererEvent, ...args: unknown[]) => callback(...(args as A))
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api: VaultApi = {
  getSnapshot: () => ipcRenderer.invoke(IPC.getSnapshot),
  readNote: (id) => ipcRenderer.invoke(IPC.readNote, id),
  openNoteFile: (id) => ipcRenderer.invoke(IPC.openNoteFile, id),
  showNoteInFolder: (id) => ipcRenderer.invoke(IPC.showNoteInFolder, id),
  openVaultFile: (path) => ipcRenderer.invoke(IPC.openVaultFile, path),
  pickFiles: () => ipcRenderer.invoke(IPC.pickFiles),
  inspectFiles: (paths) => ipcRenderer.invoke(IPC.inspectFiles, paths),
  pathForFile: (file) => webUtils.getPathForFile(file),
  importFiles: (items) => ipcRenderer.invoke(IPC.importFiles, items),
  createNote: (input) => ipcRenderer.invoke(IPC.createNote, input),
  openExternal: (url) => ipcRenderer.invoke(IPC.openExternal, url),
  search: (query) => ipcRenderer.invoke(IPC.search, query),
  searchStatus: () => ipcRenderer.invoke(IPC.searchStatus),
  onSearchStatus: (callback) => {
    const listener = (_e: Electron.IpcRendererEvent, status: Parameters<typeof callback>[0]) => callback(status)
    ipcRenderer.on(IPC.searchStatus, listener)
    return () => ipcRenderer.removeListener(IPC.searchStatus, listener)
  },
  moveNote: (id, subject) => ipcRenderer.invoke(IPC.moveNote, id, subject),
  aiStatus: () => ipcRenderer.invoke(IPC.aiStatus),
  aiRecheck: () => ipcRenderer.invoke(IPC.aiRecheck),
  onAiStatus: (callback) => listen(IPC.aiStatus, callback),
  aiTagNote: (id) => ipcRenderer.invoke(IPC.aiTagNote, id),
  onAiTagged: (callback) => listen(IPC.aiTagged, callback),
  chatAsk: (requestId, question, history) => ipcRenderer.invoke(IPC.chatAsk, requestId, question, history),
  chatCancel: (requestId) => ipcRenderer.invoke(IPC.chatCancel, requestId),
  onChatEvent: (callback) => listen(IPC.chatEvent, callback),
  usageSummary: (source) => ipcRenderer.invoke(IPC.usageSummary, source),
  onUsageChanged: (callback) => listen(IPC.usageChanged, callback),
  getSettings: () => ipcRenderer.invoke(IPC.getSettings),
  updateSettings: (changes) => ipcRenderer.invoke(IPC.updateSettings, changes),
  onBudgetWarning: (callback) => listen(IPC.aiBudget, callback),
  aiEstimate: (tier, chars, outputTokens) => ipcRenderer.invoke(IPC.aiEstimate, tier, chars, outputTokens),
  setApiKey: (key) => ipcRenderer.invoke(IPC.setApiKey, key),
  setAdminKey: (key) => ipcRenderer.invoke(IPC.setAdminKey, key),
  removeKey: (which) => ipcRenderer.invoke(IPC.removeKey, which),
  useApiUntilReset: () => ipcRenderer.invoke(IPC.useApiUntilReset),
  studyPrepare: (scope, kind, count) => ipcRenderer.invoke(IPC.studyPrepare, scope, kind, count),
  studyDecks: () => ipcRenderer.invoke(IPC.studyDecks),
  studyDeck: (id) => ipcRenderer.invoke(IPC.studyDeck, id),
  studyMakeCards: (requestId, scope, count) => ipcRenderer.invoke(IPC.studyMakeCards, requestId, scope, count),
  studyQuiz: (requestId, scope, count) => ipcRenderer.invoke(IPC.studyQuiz, requestId, scope, count),
  studyCancel: (requestId) => ipcRenderer.invoke(IPC.studyCancel, requestId),
  studyReview: (key, knewIt) => ipcRenderer.invoke(IPC.studyReview, key, knewIt),
  holdingsGet: () => ipcRenderer.invoke(IPC.holdingsGet),
  holdingsSave: (holdings) => ipcRenderer.invoke(IPC.holdingsSave, holdings),
  stockNoteCreate: (ticker, name) => ipcRenderer.invoke(IPC.stockNoteCreate, ticker, name),
  lookGet: () => ipcRenderer.invoke(IPC.lookGet),
  lookSave: (look) => ipcRenderer.invoke(IPC.lookSave, look),
  onVaultChanged: (callback) => {
    const listener = () => callback()
    ipcRenderer.on(IPC.vaultChanged, listener)
    return () => ipcRenderer.removeListener(IPC.vaultChanged, listener)
  }
}

contextBridge.exposeInMainWorld('vault', api)
