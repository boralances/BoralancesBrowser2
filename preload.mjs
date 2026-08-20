/** Secure, narrow bridge between BoraSearch's visual cabin and Electron's real tab controller. */
import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("browser", {
  getState: () => ipcRenderer.invoke("browser:get-state"),
  createTab: (location) => ipcRenderer.invoke("browser:create-tab", location),
  activateTab: (id) => ipcRenderer.invoke("browser:activate-tab", id),
  closeTab: (id) => ipcRenderer.invoke("browser:close-tab", id),
  navigate: (input) => ipcRenderer.invoke("browser:navigate", input),
  home: () => ipcRenderer.invoke("browser:home"),
  back: () => ipcRenderer.invoke("browser:back"),
  forward: () => ipcRenderer.invoke("browser:forward"),
  reload: () => ipcRenderer.invoke("browser:reload"),
  stop: () => ipcRenderer.invoke("browser:stop"),
  openExternal: (url) => ipcRenderer.invoke("browser:open-external", url),
  onState: (listener) => {
    const callback = (_event, state) => listener(state);
    ipcRenderer.on("browser:state", callback);
    return () => ipcRenderer.removeListener("browser:state", callback);
  },
});
