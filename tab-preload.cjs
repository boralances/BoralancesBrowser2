/** Minimal bridge for BoralancesSearch pages opened inside isolated browser tabs. */
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("boralancesSearch", {
  query: (query, page = 0) => ipcRenderer.invoke("browser:search-web", String(query || ""), Number(page) || 0),
});
