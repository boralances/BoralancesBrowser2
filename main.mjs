/**
 * BoralancesBrowser main process.
 * A self-contained tab controller: renderer UI stays isolated while every web tab is a dedicated,
 * sandboxed Chromium WebContentsView with explicit lifecycle cleanup.
 */
import { app, BrowserWindow, WebContentsView, dialog, ipcMain, session, shell } from "electron";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promises as fs } from "node:fs";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HOME_URL = pathToFileURL(path.join(__dirname, "renderer", "newtab.html")).href;
const SEARCH_URL = pathToFileURL(path.join(__dirname, "renderer", "search.html")).href;
const CABIN = { top: 146, left: 230, right: 254, bottom: 18, minWidth: 360, minHeight: 240 };
const NETWORK_BLOCKLIST = [
  "*://*.doubleclick.net/*", "*://*.googlesyndication.com/*", "*://*.googleadservices.com/*",
  "*://*.adservice.google.com/*", "*://*.adnxs.com/*", "*://*.taboola.com/*", "*://*.outbrain.com/*",
  "*://*.scorecardresearch.com/*", "*://*.moatads.com/*", "*://*.criteo.com/*", "*://*.criteo.net/*",
  "*://*.adsrvr.org/*", "*://*.quantserve.com/*", "*://*.hotjar.com/*", "*://*.mixpanel.com/*",
];

let windowRef;
let activeId;
let tabSequence = 0;
let blocklistEnabled = false;
let broadcastTimer;
let drawerOpen = false;
const tabs = new Map();
const closedTabs = [];
const protection = { blocked: 0, ready: false, mode: "Ağ filtresi ve izleyici koruması", lastDomain: "—" };
const DEFAULT_SETTINGS = { themeVersion: 3, glassBlur: 28, liquidSpeed: 0.65, clockMode: "local", preset: "mac", searchProvider: "boralances" };
let vault = { version: 1, note: "", collections: [], settings: { ...DEFAULT_SETTINGS }, updatedAt: 0 };
let vaultReady;

function tabSummary(tab) {
  return { id: tab.id, title: tab.title, url: tab.url, isLoading: tab.isLoading, pinned: tab.pinned };
}

function send(channel, payload) {
  if (windowRef && !windowRef.isDestroyed()) windowRef.webContents.send(channel, payload);
}

function serializeTabs() {
  return { activeId, tabs: [...tabs.values()].map(tabSummary) };
}

function queueTabBroadcast() {
  clearTimeout(broadcastTimer);
  broadcastTimer = setTimeout(() => send("browser:state", serializeTabs()), 40);
}

function broadcastProtection() {
  send("browser:protection", { ...protection });
}

function safeTitle(value) {
  return String(value || "BoralancesBrowser").trim().slice(0, 90) || "BoralancesBrowser";
}

function buildSearchUrl(query) {
  if (vault.settings?.searchProvider === "google") return `https://www.google.com/search?q=${encodeURIComponent(String(query || "").trim())}`;
  const target = new URL(SEARCH_URL);
  target.searchParams.set("q", String(query || "").trim());
  return target.href;
}

function normalizeLocation(input) {
  const value = String(input || "").trim();
  if (!value || value === "boralances://newtab" || value === HOME_URL) return HOME_URL;
  if (value.startsWith("boralances://search")) {
    try { return buildSearchUrl(new URL(value).searchParams.get("q")); } catch { return buildSearchUrl(""); }
  }
  if (value.startsWith(SEARCH_URL)) return value;
  if (/^https?:\/\//i.test(value)) return value;
  if (/^(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/i.test(value)) return `http://${value}`;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(value)) return `https://${value}`;
  return buildSearchUrl(value);
}

function decodeEntities(value = "") {
  return String(value)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/<[^>]+>/g, "").trim();
}

function xmlValue(source, tag) {
  const match = source.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return match ? decodeEntities(match[1]) : "";
}

function parseRssItems(xml) {
  return [...String(xml).matchAll(/<item>([\s\S]*?)<\/item>/gi)].map((match) => ({
    title: xmlValue(match[1], "title"), url: xmlValue(match[1], "link"), description: xmlValue(match[1], "description"),
  })).filter((item) => /^https?:\/\//i.test(item.url) && item.title).slice(0, 10);
}

async function searchTheWeb(query, page = 0) {
  const value = String(query || "").trim().slice(0, 220);
  const safePage = Math.max(0, Math.min(Number(page) || 0, 20));
  if (!value) return { items: [], page: safePage, hasMore: false };
  const endpoint = `https://www.bing.com/search?format=rss&first=${safePage * 10 + 1}&q=${encodeURIComponent(value)}`;
  try {
    const response = await fetch(endpoint, { headers: { "User-Agent": "BoralancesBrowser/0.1" } });
    if (!response.ok) throw new Error(`Search source returned ${response.status}`);
    const items = parseRssItems(await response.text());
    return { items, page: safePage, hasMore: items.length === 10, source: "fallback" };
  } catch {
    return { items: [], page: safePage, hasMore: false, source: "fallback" };
  }
}

function parseEnv(contents) {
  for (const line of String(contents || "").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!match || !match[2]) continue;
    process.env[match[1]] ||= match[2].replace(/^['"]|['"]$/g, "");
  }
}
async function loadLocalEnvironment() {
  try { parseEnv(await fs.readFile(path.join(__dirname, ".env"), "utf8")); } catch { /* .env is optional */ }
}
function stripMarkup(value = "") { return String(value).replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim(); }
async function searchWithTavily(query, page = 0) {
  const key = process.env.TAVILY_API_KEY;
  if (!key) return null;
  const value = String(query || "").trim().slice(0, 220);
  if (!value) return { items: [], page: 0, hasMore: false, source: "tavily" };
  try {
    const response = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: key, query: value, search_depth: "basic", max_results: 10, include_answer: false, include_images: false, include_raw_content: false, topic: "general" }),
    });
    if (!response.ok) return null;
    const payload = await response.json();
    const items = (payload?.results || []).map((item) => ({ title: stripMarkup(item.title), url: String(item.url || ""), description: stripMarkup(item.content || item.raw_content || "") })).filter((item) => /^https?:\/\//i.test(item.url) && item.title).slice(0, 10);
    return { items, page: Number(page) || 0, hasMore: false, source: "tavily" };
  } catch { return null; }
}
async function searchBoralances(query, page = 0) {
  const tavily = await searchWithTavily(query, page);
  return tavily?.items?.length ? tavily : searchTheWeb(query, page);
}

function vaultPath() { return path.join(app.getPath("userData"), "boralances-vault.json"); }
function vaultPayload() { return { note: vault.note, collections: vault.collections, settings: vault.settings, updatedAt: vault.updatedAt }; }
function cleanText(value, length) { return String(value || "").trim().slice(0, length); }
async function ensureVault() {
  if (vaultReady) return vaultReady;
  vaultReady = (async () => {
    try {
      const parsed = JSON.parse(await fs.readFile(vaultPath(), "utf8"));
      vault = {
        version: 1,
        note: String(parsed?.note || "").slice(0, 100000),
        collections: Array.isArray(parsed?.collections) ? parsed.collections.filter((item) => /^https?:\/\//i.test(item?.url)).slice(0, 100) : [],
        settings: parsed?.settings?.themeVersion === 3 ? { ...DEFAULT_SETTINGS, ...parsed.settings } : { ...DEFAULT_SETTINGS },
        updatedAt: Number(parsed?.updatedAt || 0),
      };
    } catch {
      vault = { version: 1, note: "", collections: [], settings: { ...DEFAULT_SETTINGS }, updatedAt: Date.now() };
    }
    return vault;
  })();
  return vaultReady;
}
async function saveVault() {
  await ensureVault();
  vault.updatedAt = Date.now();
  const target = vaultPath(); const temporary = `${target}.tmp`;
  await fs.writeFile(temporary, JSON.stringify(vault, null, 2), "utf8");
  try {
    await fs.rename(temporary, target);
  } catch {
    await fs.writeFile(target, JSON.stringify(vault, null, 2), "utf8");
    await fs.unlink(temporary).catch(() => undefined);
  }
  return vaultPayload();
}

function isPermittedNavigation(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "file:") return url === HOME_URL || url.startsWith(SEARCH_URL);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function recordBlocked(url) {
  protection.blocked += 1;
  try { protection.lastDomain = new URL(url).hostname; } catch { protection.lastDomain = "bilinmeyen kaynak"; }
  clearTimeout(broadcastTimer);
  broadcastTimer = setTimeout(broadcastProtection, 150);
}

function setupNetworkProtection() {
  if (blocklistEnabled) return;
  blocklistEnabled = true;
  session.defaultSession.webRequest.onBeforeRequest({ urls: NETWORK_BLOCKLIST }, (details, callback) => {
    recordBlocked(details.url);
    callback({ cancel: true });
  });
  protection.ready = true;
  broadcastProtection();
}

function layoutActiveTab() {
  if (!windowRef || windowRef.isDestroyed()) return;
  for (const tab of tabs.values()) tab.view.setVisible(tab.id === activeId);
  const tab = tabs.get(activeId);
  if (!tab) return;
  const [width, height] = windowRef.getContentSize();
  const rightInset = CABIN.right + (drawerOpen ? 344 : 0);
  tab.view.setBounds({
    x: CABIN.left,
    y: CABIN.top,
    width: Math.max(CABIN.minWidth, width - CABIN.left - rightInset),
    height: Math.max(CABIN.minHeight, height - CABIN.top - CABIN.bottom),
  });
}

function activateTab(id) {
  if (!tabs.has(id)) return false;
  activeId = id;
  layoutActiveTab();
  queueTabBroadcast();
  return true;
}

function attachTabEvents(tab) {
  const webContents = tab.view.webContents;
  const handlers = {
    title: (_event, title) => { tab.title = safeTitle(title); queueTabBroadcast(); },
    loading: () => { tab.isLoading = true; queueTabBroadcast(); },
    loaded: () => { tab.isLoading = false; tab.url = webContents.getURL(); queueTabBroadcast(); },
    navigate: (_event, url) => { tab.url = url; queueTabBroadcast(); },
    failed: (_event, code, _description, url) => {
      if (code === -3) return;
      tab.isLoading = false;
      tab.title = "Yükleme hatası";
      tab.url = url || tab.url;
      queueTabBroadcast();
    },
    willNavigate: (event, url) => {
      if (isPermittedNavigation(url)) return;
      event.preventDefault();
      shell.openExternal(url).catch(() => undefined);
    },
  };
  webContents.on("page-title-updated", handlers.title);
  webContents.on("did-start-loading", handlers.loading);
  webContents.on("did-stop-loading", handlers.loaded);
  webContents.on("did-navigate", handlers.navigate);
  webContents.on("did-navigate-in-page", handlers.navigate);
  webContents.on("did-fail-load", handlers.failed);
  webContents.on("will-navigate", handlers.willNavigate);
  webContents.setWindowOpenHandler(({ url }) => {
    if (isPermittedNavigation(url)) createTab(url, { title: "Yeni sekme" });
    else shell.openExternal(url).catch(() => undefined);
    return { action: "deny" };
  });
  tab.cleanup = () => {
    webContents.removeListener("page-title-updated", handlers.title);
    webContents.removeListener("did-start-loading", handlers.loading);
    webContents.removeListener("did-stop-loading", handlers.loaded);
    webContents.removeListener("did-navigate", handlers.navigate);
    webContents.removeListener("did-navigate-in-page", handlers.navigate);
    webContents.removeListener("did-fail-load", handlers.failed);
    webContents.removeListener("will-navigate", handlers.willNavigate);
  };
}

function createTab(location = HOME_URL, options = {}) {
  if (!windowRef || windowRef.isDestroyed()) return null;
  const id = `tab-${++tabSequence}`;
  const view = new WebContentsView({
    webPreferences: { preload: path.join(__dirname, "tab-preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true },
  });
  const tab = { id, view, title: options.title || "BoralancesSearch", url: normalizeLocation(location), isLoading: true, pinned: Boolean(options.pinned), cleanup: null };
  tabs.set(id, tab);
  windowRef.contentView.addChildView(view);
  attachTabEvents(tab);
  view.webContents.loadURL(tab.url).catch(() => {
    tab.isLoading = false;
    queueTabBroadcast();
  });
  activateTab(id);
  return id;
}

function rememberClosedTab(tab) {
  if (tab.pinned) return;
  closedTabs.unshift({ title: tab.title, url: tab.url, pinned: false });
  closedTabs.splice(8);
}

function disposeTab(id, shouldRemember = true) {
  const tab = tabs.get(id);
  if (!tab) return false;
  if (shouldRemember) rememberClosedTab(tab);
  tabs.delete(id);
  tab.cleanup?.();
  let webContents;
  try { webContents = tab.view?.webContents; } catch { webContents = undefined; }
  try {
    const owner = windowRef;
    if (owner && !owner.isDestroyed() && webContents && !webContents.isDestroyed()) owner.contentView.removeChildView(tab.view);
  } catch {
    // The parent window can already be disposing its contentView on Windows. It owns the final cleanup.
  }
  try {
    if (webContents && !webContents.isDestroyed()) webContents.close();
  } catch {
    // Closing an already-disposed Chromium surface is safe to ignore.
  }
  return true;
}

function closeTab(id) {
  if (!tabs.has(id)) return false;
  if (tabs.size === 1) {
    const only = tabs.get(id);
    if (!only?.view?.webContents || only.view.webContents.isDestroyed()) return false;
    only.view.webContents.loadURL(HOME_URL).catch(() => undefined);
    only.title = "BoralancesSearch";
    only.url = HOME_URL;
    only.isLoading = true;
    queueTabBroadcast();
    return true;
  }
  const ids = [...tabs.keys()];
  const index = ids.indexOf(id);
  const nextId = ids[index + 1] || ids[index - 1];
  const wasActive = activeId === id;
  disposeTab(id);
  if (wasActive) activateTab(nextId);
  else queueTabBroadcast();
  return true;
}

function reopenClosedTab() {
  const last = closedTabs.shift();
  return last ? createTab(last.url, last) : null;
}

function reorderTabs(order) {
  if (!Array.isArray(order) || order.length !== tabs.size) return false;
  const ordered = order.map((id) => tabs.get(id));
  if (ordered.some((tab) => !tab)) return false;
  tabs.clear();
  ordered.forEach((tab) => tabs.set(tab.id, tab));
  queueTabBroadcast();
  return true;
}

function withActiveTab(action) {
  const tab = tabs.get(activeId);
  if (!tab || tab.view.webContents.isDestroyed()) return false;
  action(tab.view.webContents, tab);
  return true;
}

function goBack() {
  return withActiveTab((webContents) => {
    const history = webContents.navigationHistory;
    if (history?.canGoBack()) history.goBack();
  });
}

function goForward() {
  return withActiveTab((webContents) => {
    const history = webContents.navigationHistory;
    if (history?.canGoForward()) history.goForward();
  });
}

function createWindow() {
  windowRef = new BrowserWindow({
    width: 1500, height: 960, minWidth: 940, minHeight: 650, backgroundColor: "#070912", titleBarStyle: "hiddenInset", show: false,
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  windowRef.loadFile(path.join(__dirname, "renderer", "index.html"));
  windowRef.once("ready-to-show", () => windowRef.show());
  windowRef.on("resize", layoutActiveTab);
  windowRef.on("closed", () => {
    for (const tab of tabs.values()) tab.cleanup?.();
    tabs.clear();
    activeId = undefined;
    windowRef = undefined;
  });
  createTab(HOME_URL, { title: "BoralancesSearch" });
}

ipcMain.handle("browser:get-state", () => serializeTabs());
ipcMain.handle("browser:set-drawer", (_event, open) => { drawerOpen = Boolean(open); layoutActiveTab(); return drawerOpen; });
ipcMain.handle("browser:search-web", (event, query, page) => {
  if (!event.sender.getURL().startsWith(SEARCH_URL)) return [];
  return searchBoralances(query, page);
});
ipcMain.handle("browser:get-vault", async () => { await ensureVault(); return vaultPayload(); });
ipcMain.handle("browser:save-settings", async (_event, settings) => {
  await ensureVault();
  const candidate = settings || {};
  vault.settings = {
    themeVersion: 3,
    glassBlur: Math.max(10, Math.min(48, Number(candidate.glassBlur) || DEFAULT_SETTINGS.glassBlur)),
    liquidSpeed: Math.max(0.4, Math.min(1.8, Number(candidate.liquidSpeed) || DEFAULT_SETTINGS.liquidSpeed)),
    clockMode: candidate.clockMode === "utc" ? "utc" : "local",
    preset: ["mac", "sequoia", "sunset", "graphite"].includes(candidate.preset) ? candidate.preset : DEFAULT_SETTINGS.preset,
    searchProvider: candidate.searchProvider === "google" ? "google" : "boralances",
  };
  return saveVault();
});
ipcMain.handle("browser:save-note", async (_event, note) => { await ensureVault(); vault.note = String(note || "").slice(0, 100000); return saveVault(); });
ipcMain.handle("browser:save-collection", async (_event, item) => {
  await ensureVault();
  const url = String(item?.url || "");
  if (!/^https?:\/\//i.test(url)) return vaultPayload();
  if (vault.collections.some((entry) => entry.url === url)) return vaultPayload();
  vault.collections.unshift({ id: `${Date.now()}-${Math.random().toString(16).slice(2)}`, title: cleanText(item?.title, 120) || "Boralances sayfası", url, savedAt: Date.now() });
  vault.collections.splice(100);
  return saveVault();
});
ipcMain.handle("browser:remove-collection", async (_event, id) => { await ensureVault(); vault.collections = vault.collections.filter((item) => item.id !== id); return saveVault(); });
ipcMain.handle("browser:clear-collections", async () => { await ensureVault(); vault.collections = []; return saveVault(); });
ipcMain.handle("browser:get-protection", () => ({ ...protection }));
ipcMain.handle("browser:create-tab", (_event, location) => createTab(location));
ipcMain.handle("browser:activate-tab", (_event, id) => activateTab(id));
ipcMain.handle("browser:close-tab", (_event, id) => closeTab(id));
ipcMain.handle("browser:reopen-tab", () => reopenClosedTab());
ipcMain.handle("browser:reorder-tabs", (_event, order) => reorderTabs(order));
ipcMain.handle("browser:toggle-pin", (_event, id) => {
  const tab = tabs.get(id);
  if (!tab) return false;
  tab.pinned = !tab.pinned;
  queueTabBroadcast();
  return tab.pinned;
});
ipcMain.handle("browser:navigate", (_event, input) => withActiveTab((webContents) => webContents.loadURL(normalizeLocation(input)).catch(() => undefined)));
ipcMain.handle("browser:home", () => withActiveTab((webContents) => webContents.loadURL(HOME_URL).catch(() => undefined)));
ipcMain.handle("browser:back", () => goBack());
ipcMain.handle("browser:forward", () => goForward());
ipcMain.handle("browser:reload", () => withActiveTab((webContents) => webContents.reload()));
ipcMain.handle("browser:stop", () => withActiveTab((webContents) => webContents.stop()));
ipcMain.handle("browser:open-external", (_event, url) => shell.openExternal(String(url)));
ipcMain.handle("browser:pick-audio", async () => {
  const result = await dialog.showOpenDialog(windowRef, { title: "Ses dosyası seç", properties: ["openFile"], filters: [{ name: "Ses dosyaları", extensions: ["mp3", "m4a", "aac", "ogg", "wav", "flac"] }] });
  return result.canceled || !result.filePaths[0] ? null : pathToFileURL(result.filePaths[0]).href;
});

app.whenReady().then(async () => {
  await loadLocalEnvironment();
  app.setName("BoralancesBrowser");
  setupNetworkProtection();
  createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
