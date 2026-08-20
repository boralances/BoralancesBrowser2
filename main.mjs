/**
 * BoraSearch desktop main process.
 * Design reminder: the renderer is a dark liquid-glass control cabin; every browsing tab is a real,
 * sandboxed Chromium WebContentsView positioned inside that cabin.
 */
import { app, BrowserWindow, WebContentsView, ipcMain, shell } from "electron";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HOME_URL = pathToFileURL(path.join(__dirname, "renderer", "newtab.html")).href;
const MIN_BROWSER_WIDTH = 360;
const CABIN = { top: 146, left: 230, right: 254, bottom: 18 };

let windowRef;
let activeId;
let tabSequence = 0;
const tabs = new Map();

function safeTitle(value) {
  return String(value || "Yeni sekme").trim().slice(0, 80) || "Yeni sekme";
}

function normalizeLocation(input) {
  const value = String(input || "").trim();
  if (!value || value === "borasearch://newtab") return HOME_URL;
  if (value === HOME_URL) return HOME_URL;
  if (/^https?:\/\//i.test(value)) return value;
  if (/^(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/i.test(value)) return `http://${value}`;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(value)) return `https://${value}`;
  return `https://duckduckgo.com/?q=${encodeURIComponent(value)}`;
}

function isPermittedNavigation(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "file:") return url === HOME_URL;
    return ["https:", "http:"].includes(parsed.protocol);
  } catch {
    return false;
  }
}

function serializeTabs() {
  return {
    activeId,
    tabs: [...tabs.values()].map(({ id, title, url, isLoading }) => ({ id, title, url, isLoading })),
  };
}

function sendState() {
  if (!windowRef || windowRef.isDestroyed()) return;
  windowRef.webContents.send("browser:state", serializeTabs());
}

function layoutActiveTab() {
  if (!windowRef || windowRef.isDestroyed()) return;
  const activeTab = tabs.get(activeId);
  for (const tab of tabs.values()) tab.view.setVisible(tab.id === activeId);
  if (!activeTab) return;
  const [width, height] = windowRef.getContentSize();
  activeTab.view.setBounds({
    x: CABIN.left,
    y: CABIN.top,
    width: Math.max(MIN_BROWSER_WIDTH, width - CABIN.left - CABIN.right),
    height: Math.max(240, height - CABIN.top - CABIN.bottom),
  });
}

function activateTab(id) {
  if (!tabs.has(id)) return;
  activeId = id;
  layoutActiveTab();
  sendState();
}

function disposeTab(id) {
  const tab = tabs.get(id);
  if (!tab) return;
  windowRef?.contentView.removeChildView(tab.view);
  tab.view.webContents.close();
  tabs.delete(id);
}

function createTab(location = HOME_URL, options = {}) {
  const id = `tab-${++tabSequence}`;
  const view = new WebContentsView({
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });
  const tab = { id, view, title: options.title || "BoraSearch", url: location, isLoading: true };
  tabs.set(id, tab);
  windowRef.contentView.addChildView(view);

  view.webContents.setWindowOpenHandler(({ url }) => {
    if (isPermittedNavigation(url)) createTab(url, { title: "Yeni sekme" });
    else shell.openExternal(url).catch(() => undefined);
    return { action: "deny" };
  });

  view.webContents.on("will-navigate", (event, url) => {
    if (!isPermittedNavigation(url)) {
      event.preventDefault();
      shell.openExternal(url).catch(() => undefined);
    }
  });
  view.webContents.on("page-title-updated", (_event, title) => {
    tab.title = safeTitle(title);
    sendState();
  });
  view.webContents.on("did-start-loading", () => {
    tab.isLoading = true;
    sendState();
  });
  view.webContents.on("did-stop-loading", () => {
    tab.isLoading = false;
    tab.url = view.webContents.getURL();
    sendState();
  });
  view.webContents.on("did-navigate", (_event, url) => {
    tab.url = url;
    sendState();
  });
  view.webContents.on("did-navigate-in-page", (_event, url) => {
    tab.url = url;
    sendState();
  });
  view.webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedURL) => {
    if (errorCode === -3) return;
    tab.title = "Yükleme hatası";
    tab.url = validatedURL || tab.url;
    tab.isLoading = false;
    sendState();
  });

  view.webContents.loadURL(normalizeLocation(location)).catch(() => undefined);
  activateTab(id);
  return id;
}

function closeTab(id) {
  if (!tabs.has(id)) return;
  const wasActive = activeId === id;
  const remainingIds = [...tabs.keys()].filter((tabId) => tabId !== id);
  disposeTab(id);
  if (!remainingIds.length) createTab(HOME_URL);
  else if (wasActive) activateTab(remainingIds.at(-1));
  else sendState();
}

function withActiveTab(action) {
  const tab = tabs.get(activeId);
  if (!tab) return false;
  action(tab.view.webContents);
  return true;
}

function createWindow() {
  windowRef = new BrowserWindow({
    width: 1500,
    height: 960,
    minWidth: 940,
    minHeight: 650,
    backgroundColor: "#070912",
    titleBarStyle: "hiddenInset",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.mjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  windowRef.loadFile(path.join(__dirname, "renderer", "index.html"));
  windowRef.once("ready-to-show", () => windowRef.show());
  windowRef.on("resize", layoutActiveTab);
  windowRef.on("closed", () => {
    for (const id of [...tabs.keys()]) disposeTab(id);
    windowRef = undefined;
    activeId = undefined;
  });
  createTab(HOME_URL);
}

ipcMain.handle("browser:get-state", () => serializeTabs());
ipcMain.handle("browser:create-tab", (_event, location) => createTab(normalizeLocation(location)));
ipcMain.handle("browser:activate-tab", (_event, id) => activateTab(id));
ipcMain.handle("browser:close-tab", (_event, id) => closeTab(id));
ipcMain.handle("browser:navigate", (_event, input) => withActiveTab((webContents) => webContents.loadURL(normalizeLocation(input))));
ipcMain.handle("browser:home", () => withActiveTab((webContents) => webContents.loadURL(HOME_URL)));
ipcMain.handle("browser:back", () => withActiveTab((webContents) => webContents.canGoBack() && webContents.goBack()));
ipcMain.handle("browser:forward", () => withActiveTab((webContents) => webContents.canGoForward() && webContents.goForward()));
ipcMain.handle("browser:reload", () => withActiveTab((webContents) => webContents.reload()));
ipcMain.handle("browser:stop", () => withActiveTab((webContents) => webContents.stop()));
ipcMain.handle("browser:open-external", (_event, url) => shell.openExternal(String(url)));

app.whenReady().then(() => {
  app.setName("BoraSearch");
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
