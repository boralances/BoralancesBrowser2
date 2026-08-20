/** Secure, CommonJS preload bridge. Electron's sandboxed Windows preload loader requires this format. */
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("browser", {
  getState: () => ipcRenderer.invoke("browser:get-state"),
  setDrawer: (open) => ipcRenderer.invoke("browser:set-drawer", Boolean(open)),
  createTab: (location) => ipcRenderer.invoke("browser:create-tab", location),
  activateTab: (id) => ipcRenderer.invoke("browser:activate-tab", id),
  closeTab: (id) => ipcRenderer.invoke("browser:close-tab", id),
  reopenTab: () => ipcRenderer.invoke("browser:reopen-tab"),
  reorderTabs: (order) => ipcRenderer.invoke("browser:reorder-tabs", order),
  togglePin: (id) => ipcRenderer.invoke("browser:toggle-pin", id),
  navigate: (input) => ipcRenderer.invoke("browser:navigate", input),
  home: () => ipcRenderer.invoke("browser:home"),
  back: () => ipcRenderer.invoke("browser:back"),
  forward: () => ipcRenderer.invoke("browser:forward"),
  reload: () => ipcRenderer.invoke("browser:reload"),
  stop: () => ipcRenderer.invoke("browser:stop"),
  openExternal: (url) => ipcRenderer.invoke("browser:open-external", url),
  getProtection: () => ipcRenderer.invoke("browser:get-protection"),
  getVault: () => ipcRenderer.invoke("browser:get-vault"),
  saveSettings: (settings) => ipcRenderer.invoke("browser:save-settings", settings),
  saveNote: (note) => ipcRenderer.invoke("browser:save-note", note),
  saveCollection: (item) => ipcRenderer.invoke("browser:save-collection", item),
  removeCollection: (id) => ipcRenderer.invoke("browser:remove-collection", id),
  clearCollections: () => ipcRenderer.invoke("browser:clear-collections"),
  pickAudio: () => ipcRenderer.invoke("browser:pick-audio"),
  onState: (listener) => {
    const callback = (_event, state) => listener(state);
    ipcRenderer.on("browser:state", callback);
    return () => ipcRenderer.removeListener("browser:state", callback);
  },
  onProtection: (listener) => {
    const callback = (_event, state) => listener(state);
    ipcRenderer.on("browser:protection", callback);
    return () => ipcRenderer.removeListener("browser:protection", callback);
  },
});
