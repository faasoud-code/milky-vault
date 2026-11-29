// The safe bridge: gives the window exactly the functions in VaultApi, nothing more.
import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type VaultApi } from '@shared/api'

const api: VaultApi = {
  getSnapshot: () => ipcRenderer.invoke(IPC.getSnapshot),
  readNote: (id) => ipcRenderer.invoke(IPC.readNote, id),
  openNoteFile: (id) => ipcRenderer.invoke(IPC.openNoteFile, id),
  showNoteInFolder: (id) => ipcRenderer.invoke(IPC.showNoteInFolder, id),
  openExternal: (url) => ipcRenderer.invoke(IPC.openExternal, url)
}

contextBridge.exposeInMainWorld('vault', api)
