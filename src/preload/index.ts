// The safe bridge: gives the window exactly the functions in VaultApi, nothing more.
import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { IPC, type VaultApi } from '@shared/api'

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
  onVaultChanged: (callback) => {
    const listener = () => callback()
    ipcRenderer.on(IPC.vaultChanged, listener)
    return () => ipcRenderer.removeListener(IPC.vaultChanged, listener)
  }
}

contextBridge.exposeInMainWorld('vault', api)
