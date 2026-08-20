/** BoralancesBrowser renderer: a one-time, error-contained UI controller for browser tabs and utilities. */
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const STORAGE = {
  quick: "boralances-browser-quick-v2",
  workspaces: "boralances-browser-workspaces-v2",
};
const defaults = [
  { label: "GitHub", url: "https://github.com", mark: "G", tone: "purple" },
  { label: "Notion", url: "https://www.notion.so", mark: "N", tone: "light" },
  { label: "MDN", url: "https://developer.mozilla.org", mark: "M", tone: "dark" },
];
const state = { activeId: null, tabs: [], blocked: 0, protectionMode: "Başlatılıyor", liquidSpeed: .65, timeZone: "local", vault: { note: "", collections: [], settings: { themeVersion: 3, glassBlur: 28, liquidSpeed: .65, clockMode: "local", preset: "mac", searchProvider: "boralances" }, updatedAt: 0 } };
const presets = {
  mac: ["#9AB5FF", "154,181,255", "#9EE8E5", "#FFB1CF"],
  sequoia: ["#91DBB6", "145,219,182", "#B9DF8C", "#83AFA5"],
  sunset: ["#FFC492", "255,196,146", "#FF9E9E", "#D8B9FF"],
  graphite: ["#D0D7E4", "208,215,228", "#A6B1C9", "#8992A8"],
};
let initialized = false;
let unsubscribeState = () => {};
let unsubscribeProtection = () => {};
let dragTabId = null;

function getStored(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function setStored(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
function isHome(url = "") { return url.startsWith("file:") && url.includes("newtab.html"); }
function activeTab() { return state.tabs.find((tab) => tab.id === state.activeId); }
function toast(title, body = "İşlem BoralancesBrowser içinde uygulandı.") {
  $("#toastTitle").textContent = title;
  $("#toastBody").textContent = body;
  $("#toast").classList.add("show");
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => $("#toast").classList.remove("show"), 3000);
}
function invoke(method, ...args) {
  if (!window.browser || typeof window.browser[method] !== "function") {
    toast("Tarayıcı köprüsü hazır değil", "Uygulamayı kapatıp npm run dev ile yeniden başlat.");
    return Promise.resolve(null);
  }
  return Promise.resolve(window.browser[method](...args)).catch((error) => {
    console.error(`BoralancesBrowser ${method} failed`, error);
    toast("İşlem tamamlanamadı", error?.message ? String(error.message).slice(0, 120) : "Lütfen tekrar dene; işlem kaydı korunuyor.");
    return null;
  });
}

function renderTabs(payload) {
  state.activeId = payload?.activeId || null;
  state.tabs = Array.isArray(payload?.tabs) ? payload.tabs : [];
  const host = $("#tabs");
  host.replaceChildren();
  for (const tab of state.tabs) {
    const button = document.createElement("button");
    button.className = `tab ${tab.id === state.activeId ? "active" : ""} ${tab.pinned ? "pinned" : ""}`;
    button.dataset.tabId = tab.id;
    button.draggable = !tab.pinned;
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", String(tab.id === state.activeId));
    button.title = `${tab.title}${tab.pinned ? " · sabitli" : ""}`;
    const dot = document.createElement("i"); dot.className = "tab-dot";
    const title = document.createElement("span"); title.className = "tab-title"; title.textContent = tab.isLoading ? `◌ ${tab.title}` : tab.title;
    const close = document.createElement("span"); close.className = "tab-close"; close.textContent = "×"; close.setAttribute("role", "button"); close.setAttribute("aria-label", `${tab.title} sekmesini kapat`);
    close.addEventListener("click", (event) => { event.stopPropagation(); void invoke("closeTab", tab.id); });
    button.append(dot, title, close);
    button.addEventListener("click", () => void invoke("activateTab", tab.id));
    button.addEventListener("dblclick", (event) => { event.preventDefault(); void invoke("togglePin", tab.id); });
    button.addEventListener("dragstart", () => { dragTabId = tab.id; button.classList.add("dragging"); });
    button.addEventListener("dragend", () => { dragTabId = null; button.classList.remove("dragging"); $$(".tab").forEach((item) => item.classList.remove("drag-over")); });
    button.addEventListener("dragover", (event) => { if (dragTabId && dragTabId !== tab.id) { event.preventDefault(); button.classList.add("drag-over"); } });
    button.addEventListener("dragleave", () => button.classList.remove("drag-over"));
    button.addEventListener("drop", (event) => {
      event.preventDefault(); button.classList.remove("drag-over");
      if (!dragTabId || dragTabId === tab.id) return;
      const ids = state.tabs.map((item) => item.id);
      const from = ids.indexOf(dragTabId); const to = ids.indexOf(tab.id);
      ids.splice(from, 1); ids.splice(to, 0, dragTabId);
      void invoke("reorderTabs", ids);
    });
    host.append(button);
  }
  const current = activeTab();
  if (current) {
    $("#address").value = isHome(current.url) ? "" : current.url;
    $("#pageLabel").textContent = current.title || "BoralancesSearch";
    $("#loadingState").textContent = current.isLoading ? "Yükleniyor…" : "Hazır";
    $("#loadingState").classList.toggle("is-loading", Boolean(current.isLoading));
  }
  $("#tabCounter").textContent = String(state.tabs.length).padStart(2, "0");
  $("#focusText").textContent = `${state.tabs.length} kaynak bağlı`;
}

function renderProtection(payload) {
  state.blocked = Number(payload?.blocked || 0);
  state.protectionMode = payload?.mode || "Bilinmiyor";
  $("#blocked").textContent = state.blocked.toLocaleString("tr-TR");
  $("#protectionMode").textContent = state.protectionMode;
  $("#protectionCount").textContent = state.blocked.toLocaleString("tr-TR");
  $("#protectionDetail").textContent = `${state.protectionMode}. Son filtrelenen kaynak: ${payload?.lastDomain || "—"}.`;
  $("#privacy").classList.toggle("is-ready", Boolean(payload?.ready));
}

function openDrawer(id) {
  $$(".drawer").forEach((drawer) => drawer.classList.toggle("show", drawer.id === id));
  $("#commandPalette").classList.remove("show");
  void invoke("setDrawer", true);
  if (id === "collectionsDrawer") void refreshVault().then(renderCollections);
}
function toggleDrawer(id) { $(`#${id}`).classList.contains("show") ? closeOverlays() : openDrawer(id); }
function closeOverlays() { $$(".drawer").forEach((drawer) => drawer.classList.remove("show")); $("#commandPalette").classList.remove("show"); void invoke("setDrawer", false); }

function updateClock() {
  const now = new Date(); const zone = state.timeZone === "utc" ? "UTC" : undefined;
  $("#clock").textContent = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: zone }).format(now);
  $("#date").textContent = `${state.timeZone === "utc" ? "UTC · " : "Yerel · "}${new Intl.DateTimeFormat("tr-TR", { weekday: "long", day: "numeric", month: "long", timeZone: zone }).format(now)}`;
}
function applySettings(settings, persist = false) {
  const next = { themeVersion: 3, glassBlur: 28, liquidSpeed: .65, clockMode: "local", preset: "mac", searchProvider: "boralances", ...(settings || {}) };
  next.glassBlur = Math.max(10, Math.min(48, Number(next.glassBlur) || 28));
  next.liquidSpeed = Math.max(.4, Math.min(1.8, Number(next.liquidSpeed) || .65));
  next.clockMode = next.clockMode === "utc" ? "utc" : "local";
  if (!presets[next.preset]) next.preset = "mac";
  next.searchProvider = next.searchProvider === "google" ? "google" : "boralances";
  state.vault.settings = next; state.liquidSpeed = next.liquidSpeed; state.timeZone = next.clockMode;
  const [cyan, rgb, indigo, magenta] = presets[next.preset]; const root = document.documentElement.style;
  root.setProperty("--glass-blur", `${next.glassBlur}px`); root.setProperty("--cyan", cyan); root.setProperty("--cyan-rgb", rgb); root.setProperty("--indigo", indigo); root.setProperty("--magenta", magenta);
  $("#blurRange").value = String(next.glassBlur); $("#blurValue").textContent = `${next.glassBlur}px`;
  $("#speedRange").value = String(next.liquidSpeed); $("#speedValue").textContent = `${next.liquidSpeed.toFixed(1)}×`;
  $$("#presets button").forEach((button) => button.classList.toggle("active", button.dataset.preset === next.preset));
  $("#searchProviderToggle").classList.toggle("google", next.searchProvider === "google");
  $("#searchProviderToggle span:last-child").textContent = next.searchProvider === "google" ? "Google" : "Atlas";
  updateClock();
  if (persist) void invoke("saveSettings", next).then(updateVault);
}
function weatherCopy(code) {
  const data = { 0:["☼","Açık"],1:["◔","Çoğunlukla açık"],2:["◒","Parçalı bulutlu"],3:["☁","Kapalı"],45:["≋","Sisli"],48:["≋","Kırağı sisi"],51:["˙","Hafif çiseleme"],61:["☂","Hafif yağmur"],63:["☂","Yağmurlu"],65:["☂","Kuvvetli yağmur"],71:["❄","Hafif kar"],80:["☂","Sağanak"],95:["ϟ","Gök gürültülü"] };
  return data[code] || ["◌", "Değişken hava"];
}
async function loadWeather() {
  $("#weatherSummary").textContent = "Güncelleniyor";
  try {
    const response = await fetch("https://api.open-meteo.com/v1/forecast?latitude=41.0082&longitude=28.9784&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&timezone=auto");
    if (!response.ok) throw new Error("Weather unavailable");
    const current = (await response.json()).current;
    const [icon, label] = weatherCopy(current.weather_code);
    $("#weatherIcon").textContent = icon; $("#weatherTemp").textContent = `${Math.round(current.temperature_2m)}°`;
    $("#weatherSummary").textContent = label;
    $("#weatherMeta").textContent = `İstanbul · hissedilen ${Math.round(current.apparent_temperature)}° · rüzgâr ${Math.round(current.wind_speed_10m)} km/s`;
  } catch {
    $("#weatherSummary").textContent = "Hava verisine ulaşılamadı";
    $("#weatherMeta").textContent = "Bağlantı sağlandığında otomatik yenilenir";
  }
}

function normalUrl(value) {
  try { return new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`).href; } catch { return null; }
}
function renderQuickLinks() {
  const host = $(".quick-grid"); host.replaceChildren();
  for (const link of [...defaults, ...getStored(STORAGE.quick, [])]) {
    const button = document.createElement("button"); button.dataset.url = link.url;
    button.innerHTML = `<i class="${link.tone || "dark"}">${link.mark || link.label.slice(0, 1)}</i><span>${link.label}</span>`;
    button.addEventListener("click", () => void invoke("createTab", link.url)); host.append(button);
  }
  const add = document.createElement("button"); add.id = "addQuick"; add.innerHTML = '<i class="empty">+</i><span>Ekle</span>';
  add.addEventListener("click", addQuickLink); host.append(add);
}
function addQuickLink() {
  const label = window.prompt("Kısayol adı"); if (!label?.trim()) return;
  const url = normalUrl(window.prompt("Web adresi (ör. example.com)") || "");
  if (!url) { toast("Geçerli adres gir", "Kısayol eklemek için geçerli bir web adresi gerekli."); return; }
  const links = getStored(STORAGE.quick, []); links.push({ label: label.trim().slice(0, 16), url, mark: label.trim().slice(0, 1).toUpperCase(), tone: "dark" });
  setStored(STORAGE.quick, links); renderQuickLinks(); toast("Kısayol eklendi", `${label.trim()} hızlı başlat alanına kaydedildi.`);
}

function renderWorkspaces() {
  const host = $("#workspaceList"); host.replaceChildren();
  for (const name of getStored(STORAGE.workspaces, [])) {
    const button = document.createElement("button"); button.className = "workspace";
    button.innerHTML = `<i>◇</i><span><b>${name}</b><small>Yeni araştırma yüzeyi</small></span><em>›</em>`;
    button.addEventListener("click", () => { void invoke("createTab", "boralances://newtab"); toast(`${name} açıldı`, "Yeni BoralancesSearch sekmesi hazır."); }); host.append(button);
  }
}
function addWorkspace() {
  const name = window.prompt("Çalışma alanı adı"); if (!name?.trim()) return;
  const items = getStored(STORAGE.workspaces, []); items.push(name.trim().slice(0, 24)); setStored(STORAGE.workspaces, items);
  renderWorkspaces(); void invoke("createTab", "boralances://newtab"); toast("Çalışma alanı eklendi", `${name.trim()} için yeni sekme açıldı.`);
}

function renderCollections() {
  const host = $("#collectionList"); host.replaceChildren(); const items = state.vault.collections || [];
  if (!items.length) { host.innerHTML = "<small>Henüz kayıtlı sayfa yok.</small>"; return; }
  items.forEach((item) => {
    const row = document.createElement("div"); row.className = "collection-row";
    const open = document.createElement("button"); open.innerHTML = `<b>${item.title}</b><small>${item.url}</small>`;
    const remove = document.createElement("button"); remove.textContent = "×"; remove.setAttribute("aria-label", "Kaydı sil");
    open.addEventListener("click", () => void invoke("createTab", item.url));
    remove.addEventListener("click", () => void invoke("removeCollection", item.id).then(updateVault));
    row.append(open, remove); host.append(row);
  });
}
function saveCurrentCollection() {
  const tab = activeTab();
  if (!tab || isHome(tab.url)) { toast("Kaydedilecek sayfa yok", "Önce bir sayfa veya BoralancesSearch sorgusu aç."); return; }
  if (state.vault.collections.some((item) => item.url === tab.url)) { toast("Zaten kaydedildi", tab.title); return; }
  void invoke("saveCollection", { title: tab.title, url: tab.url }).then((vault) => {
    updateVault(vault);
    openDrawer("collectionsDrawer");
    toast("Koleksiyona eklendi", tab.title);
  });
}

function setupNotes() {
  const note = $("#note");
  const status = $("#noteStatus");
  let saveTimer;
  const writeNote = async () => {
    status.textContent = "kaydediliyor";
    const vault = await invoke("saveNote", note.value);
    if (!vault) { status.textContent = "kaydedilemedi · ayarlar veya dosya iznini kontrol et"; return; }
    updateVault(vault);
    status.textContent = `kaydedildi · ${new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit" }).format(new Date())}`;
  };
  note.value = state.vault.note || "• Kaynakları doğrula\n• Sinyal özetini kaydet";
  status.textContent = "hazır";
  note.addEventListener("input", () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => void writeNote(), 350); });
  $$("[data-insert]").forEach((button) => button.addEventListener("click", () => { note.value += `\n${button.dataset.insert}`; note.dispatchEvent(new Event("input")); note.focus(); }));
  $("#clearNote").addEventListener("click", () => { if (!window.confirm("Not tamamen temizlensin mi?")) return; note.value = ""; void writeNote(); toast("Not temizlendi"); });
  $("#exportNote").addEventListener("click", () => {
    const blob = new Blob([note.value || ""], { type: "text/plain;charset=utf-8" });
    const href = URL.createObjectURL(blob); const link = document.createElement("a");
    link.href = href; link.download = `boralances-note-${new Date().toISOString().slice(0, 10)}.txt`; link.click();
    setTimeout(() => URL.revokeObjectURL(href), 500);
    toast("Not dışa aktarıldı", "Metin dosyası indirme klasörüne kaydedildi.");
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") void writeNote(); });
}

function updateVault(vault) {
  if (!vault) return;
  state.vault = { note: String(vault.note || ""), collections: Array.isArray(vault.collections) ? vault.collections : [], settings: vault.settings || state.vault.settings, updatedAt: Number(vault.updatedAt || 0) };
  applySettings(state.vault.settings);
  renderCollections();
}
async function refreshVault() {
  const vault = await invoke("getVault");
  updateVault(vault);
  return vault;
}

function formatDuration(value) { return !Number.isFinite(value) || value < 0 ? "0:00" : `${Math.floor(value / 60)}:${Math.floor(value % 60).toString().padStart(2, "0")}`; }
function setupAudio() {
  const audio = new Audio(); audio.volume = Number($("#audioVolume").value);
  const play = $("#audioPlay"); const progress = $("#audioProgress"); const time = $("#audioTime");
  const sync = () => { const duration = audio.duration || 0; progress.value = duration ? String((audio.currentTime / duration) * 100) : "0"; time.textContent = `${formatDuration(audio.currentTime)} / ${formatDuration(duration)}`; play.textContent = audio.paused ? "▶" : "Ⅱ"; };
  $("#audioPick").addEventListener("click", async () => { const source = await invoke("pickAudio"); if (!source) return; audio.src = source; $("#audioTitle").textContent = decodeURIComponent(source.split("/").at(-1) || "Yerel parça"); $("#audioSubtitle").textContent = "Yerel dosya · hazır"; try { await audio.play(); } catch { toast("Parça hazır", "Oynat düğmesine basarak sesi başlatabilirsin."); } sync(); });
  play.addEventListener("click", async () => { if (!audio.src) { toast("Önce bir ses dosyası seç", "Audio player yerel ses dosyalarını oynatır."); return; } try { if (audio.paused) await audio.play(); else audio.pause(); } catch { toast("Parça oynatılamadı", "Dosya biçimini veya erişimi kontrol et."); } sync(); });
  $("#audioBack").addEventListener("click", () => { audio.currentTime = 0; sync(); });
  $("#audioMute").addEventListener("click", () => { audio.muted = !audio.muted; $("#audioMute").textContent = audio.muted ? "×" : "⌁"; });
  progress.addEventListener("input", () => { if (audio.duration) audio.currentTime = (Number(progress.value) / 100) * audio.duration; });
  $("#audioVolume").addEventListener("input", (event) => { audio.volume = Number(event.target.value); audio.muted = false; $("#audioMute").textContent = "⌁"; });
  ["timeupdate", "loadedmetadata", "play", "pause", "ended", "error"].forEach((event) => audio.addEventListener(event, sync));
}

function startVoiceSearch() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) { const query = window.prompt("Mikrofon bu sistemde desteklenmiyor. Sorgunu yaz:"); if (query?.trim()) void invoke("navigate", query.trim()); return; }
  const recognition = new Recognition(); recognition.lang = "tr-TR"; recognition.interimResults = false;
  $("#voice").classList.add("listening");
  recognition.onresult = (event) => void invoke("navigate", event.results[0][0].transcript);
  recognition.onerror = () => toast("Sesli arama kullanılamadı", "Mikrofon iznini kontrol et veya sorguyu yaz.");
  recognition.onend = () => $("#voice").classList.remove("listening");
  try { recognition.start(); } catch { $("#voice").classList.remove("listening"); }
}

function setupCanvas() {
  const canvas = $("#liquid"); const context = canvas.getContext("2d"); const pointer = { x: 0.5, y: 0.35 }; let frame = 0;
  window.addEventListener("pointermove", (event) => { pointer.x = event.clientX / window.innerWidth; pointer.y = event.clientY / window.innerHeight; }, { passive: true });
  function draw() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2); const width = window.innerWidth; const height = window.innerHeight;
    if (canvas.width !== width * dpr || canvas.height !== height * dpr) { canvas.width = width * dpr; canvas.height = height * dpr; context.setTransform(dpr, 0, 0, dpr, 0, 0); }
    context.clearRect(0, 0, width, height); context.globalCompositeOperation = "lighter";
    const clock = frame * 0.004 * state.liquidSpeed; const cyan = getComputedStyle(document.documentElement).getPropertyValue("--cyan-rgb").trim();
    const orbs = [{ x: width * (.16 + Math.sin(clock) * .08), y: height * (.19 + Math.cos(clock * .9) * .06), radius: Math.max(width, height) * .31, color: "159,184,255" }, { x: width * (.83 + Math.cos(clock * .7) * .08), y: height * (.29 + Math.sin(clock * 1.1) * .08), radius: Math.max(width, height) * .25, color: cyan }, { x: width * (.56 + (pointer.x - .5) * .1), y: height * (.82 + (pointer.y - .5) * .1), radius: Math.max(width, height) * .22, color: "255,178,207" }];
    for (const orb of orbs) { const gradient = context.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, orb.radius); gradient.addColorStop(0, `rgba(${orb.color},.15)`); gradient.addColorStop(.48, `rgba(${orb.color},.045)`); gradient.addColorStop(1, `rgba(${orb.color},0)`); context.fillStyle = gradient; context.beginPath(); context.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2); context.fill(); }
    context.globalCompositeOperation = "source-over"; frame += 1; requestAnimationFrame(draw);
  }
  draw();
}

function runCommand(command) {
  $("#commandPalette").classList.remove("show");
  if (command === "new") void invoke("createTab", "boralances://newtab");
  if (command === "home") void invoke("home");
  if (command === "notes") openDrawer("noteDrawer");
  if (command === "collections") openDrawer("collectionsDrawer");
  if (command === "privacy") openDrawer("protectionDrawer");
  if (command === "reload") void invoke("reload");
}
function openCommandPalette() { closeOverlays(); $("#commandPalette").classList.add("show"); $("#commandInput").value = ""; $$("[data-command]").forEach((button) => { button.hidden = false; }); setTimeout(() => $("#commandInput").focus(), 0); }

function bindUI() {
  $("#addressForm").addEventListener("submit", (event) => { event.preventDefault(); const query = $("#address").value.trim(); if (query) void invoke("navigate", query); });
  $("#newTab").addEventListener("click", () => void invoke("createTab", "boralances://newtab"));
  $("#reopenTab").addEventListener("click", () => void invoke("reopenTab").then((result) => { if (!result) toast("Geri açılacak sekme yok"); }));
  $("#back").addEventListener("click", () => void invoke("back")); $("#forward").addEventListener("click", () => void invoke("forward")); $("#reload").addEventListener("click", () => void invoke("reload")); $("#home").addEventListener("click", () => void invoke("home")); $("#exploreButton").addEventListener("click", () => void invoke("home"));
  $("#voice").addEventListener("click", startVoiceSearch); $("#notesButton").addEventListener("click", () => toggleDrawer("noteDrawer")); $("#customize").addEventListener("click", () => toggleDrawer("customizeDrawer")); $("#newWorkspace").addEventListener("click", addWorkspace); $("#collections").addEventListener("click", () => openDrawer("collectionsDrawer")); $("#privacy").addEventListener("click", () => openDrawer("protectionDrawer")); $("#shieldSettings").addEventListener("click", () => openDrawer("protectionDrawer"));
  $("#searchProviderToggle").addEventListener("click", () => { const searchProvider = state.vault.settings.searchProvider === "google" ? "boralances" : "google"; applySettings({ ...state.vault.settings, searchProvider }, true); toast(searchProvider === "google" ? "Google modu açık" : "BoralancesSearch açık", searchProvider === "google" ? "Sonraki sorgu Google’da açılacak." : "Tavily sonuçları, hata halinde yerleşik sonuçlar kullanılacak."); });
  $("#refreshProtection").addEventListener("click", () => void invoke("getProtection").then(renderProtection)); $("#refreshWeather").addEventListener("click", () => void loadWeather());
  $("#clockToggle").addEventListener("click", () => { applySettings({ ...state.vault.settings, clockMode: state.timeZone === "local" ? "utc" : "local" }, true); toast("Saat dilimi değişti", state.timeZone === "utc" ? "UTC görünümü açık." : "Yerel saat görünümü açık."); });
  $$("[data-close]").forEach((button) => button.addEventListener("click", () => closeOverlays()));
  $("#saveCurrentCollection").addEventListener("click", saveCurrentCollection); $("#clearCollections").addEventListener("click", () => { if (window.confirm("Tüm kayıtlı sayfalar silinsin mi?")) void invoke("clearCollections").then((vault) => { updateVault(vault); toast("Koleksiyon temizlendi"); }); });
  let settingsTimer;
  $("#blurRange").addEventListener("input", (event) => { applySettings({ ...state.vault.settings, glassBlur: Number(event.target.value) }); clearTimeout(settingsTimer); settingsTimer = setTimeout(() => applySettings(state.vault.settings, true), 250); });
  $("#speedRange").addEventListener("input", (event) => { applySettings({ ...state.vault.settings, liquidSpeed: Number(event.target.value) }); clearTimeout(settingsTimer); settingsTimer = setTimeout(() => applySettings(state.vault.settings, true), 250); });
  $$("#presets button").forEach((button) => button.addEventListener("click", () => { applySettings({ ...state.vault.settings, preset: button.dataset.preset }, true); toast(`${button.textContent.trim()} seçildi`); }));
  $("#command").addEventListener("click", openCommandPalette); $("#commandPalette").addEventListener("click", (event) => { if (event.target === $("#commandPalette")) $("#commandPalette").classList.remove("show"); });
  $$("[data-command]").forEach((button) => button.addEventListener("click", () => runCommand(button.dataset.command)));
  $("#commandInput").addEventListener("input", (event) => { const needle = event.target.value.trim().toLocaleLowerCase("tr-TR"); $$("[data-command]").forEach((button) => { button.hidden = needle ? !button.textContent.toLocaleLowerCase("tr-TR").includes(needle) : false; }); });
  $("#commandInput").addEventListener("keydown", (event) => { if (event.key !== "Enter") return; const first = $$("[data-command]").find((button) => !button.hidden); if (first) first.click(); else if (event.target.value.trim()) { $("#commandPalette").classList.remove("show"); void invoke("navigate", event.target.value.trim()); } });
  window.addEventListener("keydown", (event) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); openCommandPalette(); } if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "l") { event.preventDefault(); $("#address").focus(); $("#address").select(); } if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "t") { event.preventDefault(); void invoke("createTab", "boralances://newtab"); } if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "w") { event.preventDefault(); if (state.activeId) void invoke("closeTab", state.activeId); } if (event.key === "Escape") closeOverlays(); });
}

async function init() {
  if (initialized) return;
  initialized = true;
  await refreshVault();
  bindUI(); setupNotes(); setupAudio(); renderQuickLinks(); renderWorkspaces(); renderCollections(); updateClock(); void loadWeather(); setupCanvas();
  setInterval(updateClock, 1000); setInterval(() => void loadWeather(), 15 * 60 * 1000);
  unsubscribeState = window.browser?.onState?.(renderTabs) || (() => {}); unsubscribeProtection = window.browser?.onProtection?.(renderProtection) || (() => {});
  void invoke("getState").then(renderTabs); void invoke("getProtection").then(renderProtection);
  window.addEventListener("beforeunload", () => { unsubscribeState(); unsubscribeProtection(); }, { once: true });
}
void init();
