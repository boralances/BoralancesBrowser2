/**
 * BoraSearch Liquid Glass X renderer. Remote webpages remain in separate sandboxed WebContentsViews;
 * this layer owns only controls, lightweight data widgets, and local audio playback.
 */
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const appState = { activeId: null, tabs: [], blocked: 0, liquidSpeed: 1, protectionMode: "Başlatılıyor" };
const presets = {
  cyber: ["#6df5ff", "109,245,255", "#7672ff", "#e848cf"],
  emerald: ["#79f5c6", "121,245,198", "#55c1a0", "#d1e848"],
  solar: ["#ffda7d", "255,218,125", "#eb9d62", "#ff7fbe"],
  obsidian: ["#d5dee9", "213,222,233", "#8895a7", "#a488bf"],
};

function isHome(url = "") { return url.startsWith("file:") && url.includes("newtab.html"); }
function toast(title, body = "İşlem BoraSearch içinde uygulandı.") {
  $("#toastTitle").textContent = title;
  $("#toastBody").textContent = body;
  $("#toast").classList.add("show");
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => $("#toast").classList.remove("show"), 2900);
}

function renderTabs(state) {
  appState.activeId = state.activeId;
  appState.tabs = state.tabs;
  const container = $("#tabs");
  container.replaceChildren();
  for (const tab of state.tabs) {
    const button = document.createElement("button");
    button.className = `tab ${tab.id === state.activeId ? "active" : ""}`;
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", String(tab.id === state.activeId));
    const dot = document.createElement("i"); dot.className = "tab-dot";
    const title = document.createElement("span"); title.className = "tab-title"; title.textContent = tab.isLoading ? `◌ ${tab.title}` : tab.title;
    const close = document.createElement("span"); close.className = "tab-close"; close.textContent = "×"; close.setAttribute("role", "button"); close.setAttribute("aria-label", `${tab.title} sekmesini kapat`);
    close.addEventListener("click", (event) => { event.stopPropagation(); window.browser.closeTab(tab.id); });
    button.append(dot, title, close);
    button.addEventListener("click", () => window.browser.activateTab(tab.id));
    container.append(button);
  }
  const active = state.tabs.find((tab) => tab.id === state.activeId);
  if (active) {
    $("#address").value = isHome(active.url) ? "" : active.url;
    $("#pageLabel").textContent = active.title || "BoraSearch";
    $("#loadingState").textContent = active.isLoading ? "Yükleniyor…" : "Hazır";
    $("#loadingState").classList.toggle("is-loading", Boolean(active.isLoading));
  }
  $("#tabCounter").textContent = String(state.tabs.length).padStart(2, "0");
  $("#focusText").textContent = `${state.tabs.length} kaynak bağlı`;
}

function renderProtection(state) {
  appState.blocked = state.blocked || 0;
  appState.protectionMode = state.mode || "Bilinmiyor";
  $("#blocked").textContent = appState.blocked.toLocaleString("tr-TR");
  $("#protectionMode").textContent = appState.protectionMode;
  $("#privacy").classList.toggle("is-ready", Boolean(state.ready));
}

function toggleDrawer(id) {
  $$(".drawer").forEach((drawer) => { if (drawer.id !== id) drawer.classList.remove("show"); });
  $(`#${id}`).classList.toggle("show");
}
function closeCabinOverlays() { $$(".drawer").forEach((drawer) => drawer.classList.remove("show")); $("#commandPalette").classList.remove("show"); }
function updateClock() {
  const now = new Date();
  $("#clock").textContent = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(now);
  $("#date").textContent = new Intl.DateTimeFormat("tr-TR", { weekday: "long", day: "numeric", month: "long" }).format(now);
}

function weatherCopy(code) {
  const descriptions = { 0:["☼","Açık"],1:["◔","Çoğunlukla açık"],2:["◒","Parçalı bulutlu"],3:["☁","Kapalı"],45:["≋","Sisli"],48:["≋","Kırağı sisi"],51:["˙","Hafif çiseleme"],61:["☂","Hafif yağmur"],63:["☂","Yağmurlu"],65:["☂","Kuvvetli yağmur"],71:["❄","Hafif kar"],80:["☂","Sağanak"],95:["ϟ","Gök gürültülü"] };
  return descriptions[code] || ["◌", "Değişken hava"];
}
async function loadWeather() {
  $("#weatherSummary").textContent = "Güncelleniyor";
  try {
    const response = await fetch("https://api.open-meteo.com/v1/forecast?latitude=41.0082&longitude=28.9784&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&timezone=auto");
    if (!response.ok) throw new Error("Weather response was not successful");
    const current = (await response.json()).current;
    const [icon, label] = weatherCopy(current.weather_code);
    $("#weatherIcon").textContent = icon;
    $("#weatherTemp").textContent = `${Math.round(current.temperature_2m)}°`;
    $("#weatherSummary").textContent = label;
    $("#weatherMeta").textContent = `İstanbul · hissedilen ${Math.round(current.apparent_temperature)}° · rüzgâr ${Math.round(current.wind_speed_10m)} km/s`;
  } catch {
    $("#weatherSummary").textContent = "Hava verisine ulaşılamadı";
    $("#weatherMeta").textContent = "Bağlantı sağlandığında otomatik yenilenir";
  }
}

function formatDuration(value) {
  if (!Number.isFinite(value) || value < 0) return "0:00";
  return `${Math.floor(value / 60)}:${Math.floor(value % 60).toString().padStart(2, "0")}`;
}
function setupAudioPlayer() {
  const audio = new Audio();
  audio.volume = Number($("#audioVolume").value);
  const playButton = $("#audioPlay"); const progress = $("#audioProgress"); const time = $("#audioTime");
  const sync = () => { const duration = audio.duration || 0; progress.value = duration ? String((audio.currentTime / duration) * 100) : "0"; time.textContent = `${formatDuration(audio.currentTime)} / ${formatDuration(duration)}`; playButton.textContent = audio.paused ? "▶" : "Ⅱ"; };
  $("#audioPick").addEventListener("click", async () => {
    const source = await window.browser.pickAudio();
    if (!source) return;
    audio.src = source;
    $("#audioTitle").textContent = decodeURIComponent(source.split("/").at(-1) || "Yerel parça");
    $("#audioSubtitle").textContent = "Yerel dosya · hazır";
    try { await audio.play(); } catch { toast("Parça hazır", "Oynat düğmesine basarak sesi başlatabilirsin."); }
    sync();
  });
  playButton.addEventListener("click", async () => { if (!audio.src) { toast("Önce bir ses dosyası seç", "Audio player yerel MP3, WAV, M4A, AAC, OGG ve FLAC dosyalarını oynatır."); return; } if (audio.paused) await audio.play(); else audio.pause(); sync(); });
  $("#audioBack").addEventListener("click", () => { audio.currentTime = 0; sync(); });
  $("#audioMute").addEventListener("click", () => { audio.muted = !audio.muted; $("#audioMute").textContent = audio.muted ? "×" : "⌁"; });
  progress.addEventListener("input", () => { if (audio.duration) audio.currentTime = (Number(progress.value) / 100) * audio.duration; });
  $("#audioVolume").addEventListener("input", (event) => { audio.volume = Number(event.target.value); audio.muted = false; $("#audioMute").textContent = "⌁"; });
  ["timeupdate", "loadedmetadata", "play", "pause", "ended"].forEach((event) => audio.addEventListener(event, sync));
}

function setupCanvas() {
  const canvas = $("#liquid"); const context = canvas.getContext("2d"); const pointer = { x: 0.5, y: 0.35 }; let frame = 0;
  window.addEventListener("pointermove", (event) => { pointer.x = event.clientX / window.innerWidth; pointer.y = event.clientY / window.innerHeight; }, { passive: true });
  function draw() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2); const width = window.innerWidth; const height = window.innerHeight;
    if (canvas.width !== width * dpr || canvas.height !== height * dpr) { canvas.width = width * dpr; canvas.height = height * dpr; context.setTransform(dpr, 0, 0, dpr, 0, 0); }
    context.clearRect(0, 0, width, height); context.globalCompositeOperation = "lighter";
    const now = frame * 0.004 * appState.liquidSpeed; const cyan = getComputedStyle(document.documentElement).getPropertyValue("--cyan-rgb").trim();
    const orbs = [{x:width*(.16+Math.sin(now)*.08),y:height*(.19+Math.cos(now*.9)*.06),radius:Math.max(width,height)*.31,color:"100,93,255"},{x:width*(.83+Math.cos(now*.7)*.08),y:height*(.29+Math.sin(now*1.1)*.08),radius:Math.max(width,height)*.25,color:cyan},{x:width*(.56+(pointer.x-.5)*.1),y:height*(.82+(pointer.y-.5)*.1),radius:Math.max(width,height)*.22,color:"232,72,207"}];
    for (const orb of orbs) { const gradient = context.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, orb.radius); gradient.addColorStop(0,`rgba(${orb.color},.15)`); gradient.addColorStop(.48,`rgba(${orb.color},.045)`); gradient.addColorStop(1,`rgba(${orb.color},0)`); context.fillStyle=gradient; context.beginPath(); context.arc(orb.x,orb.y,orb.radius,0,Math.PI*2); context.fill(); }
    context.globalCompositeOperation = "source-over"; frame += 1; requestAnimationFrame(draw);
  }
  draw();
}

$("#addressForm").addEventListener("submit", (event) => { event.preventDefault(); const value = $("#address").value.trim(); if (value) window.browser.navigate(value); });
$("#newTab").addEventListener("click", () => window.browser.createTab("borasearch://newtab"));
$("#back").addEventListener("click", () => window.browser.back());
$("#forward").addEventListener("click", () => window.browser.forward());
$("#reload").addEventListener("click", () => window.browser.reload());
$("#home").addEventListener("click", () => window.browser.home());
$("#voice").addEventListener("click", () => { const button = $("#voice"); button.classList.add("listening"); toast("Sesli arama dinlemede", "Mikrofon simülatörü sorguyu metne dönüştürüyor."); setTimeout(() => { button.classList.remove("listening"); $("#address").value = "privacy-first browser architecture"; window.browser.navigate($("#address").value); }, 1600); });
$("#notesButton").addEventListener("click", () => toggleDrawer("noteDrawer"));
$("#customize").addEventListener("click", () => toggleDrawer("customizeDrawer"));
$("#newWorkspace").addEventListener("click", () => toast("Yeni çalışma alanı", "Gruplama yüzeyi bu prototipte hazırlandı."));
$("#collections").addEventListener("click", () => toast("Koleksiyonlar yakında", "Bir sonraki iterasyonda yer imi kalıcılığı eklenebilir."));
$("#privacy").addEventListener("click", () => toast("BoraShield aktif", `${appState.blocked.toLocaleString("tr-TR")} istek engellendi · ${appState.protectionMode}.`));
$("#shieldSettings").addEventListener("click", () => toast("BoraShield telemetrisi", `${appState.protectionMode}. Engellenen istekler gerçek oturum trafiğinden sayılır.`));
$("#refreshWeather").addEventListener("click", loadWeather);
$("#quickAdd").addEventListener("click", () => toast("Kısayol düzenleyicisi", "Hızlı başlat alanına bağlantı ekleme bir sonraki adımdır."));
$("#addQuick").addEventListener("click", () => toast("Yeni kısayol", "Kısayol ekleme yüzeyi hazırlanıyor."));
$$(".quick-grid button[data-url]").forEach((button) => button.addEventListener("click", () => window.browser.createTab(button.dataset.url)));
$$("[data-close]").forEach((button) => button.addEventListener("click", () => $(`#${button.dataset.close}`).classList.remove("show")));

const note = $("#note");
note.value = localStorage.getItem("borasearch-desktop-note") || "• Kaynakları akademik sekmede doğrula\n• Sinyal özetini kaydet";
note.addEventListener("input", () => localStorage.setItem("borasearch-desktop-note", note.value));
$$("[data-insert]").forEach((button) => button.addEventListener("click", () => { note.value += `\n${button.dataset.insert}`; note.dispatchEvent(new Event("input")); note.focus(); }));
$("#clearNote").addEventListener("click", () => { note.value = ""; note.dispatchEvent(new Event("input")); toast("Not temizlendi"); });

$("#blurRange").addEventListener("input", (event) => { document.documentElement.style.setProperty("--glass-blur", `${event.target.value}px`); $("#blurValue").textContent = `${event.target.value}px`; });
$("#speedRange").addEventListener("input", (event) => { appState.liquidSpeed = Number(event.target.value); $("#speedValue").textContent = `${appState.liquidSpeed.toFixed(1)}×`; });
$$("#presets button").forEach((button) => button.addEventListener("click", () => { const [cyan,rgb,indigo,magenta] = presets[button.dataset.preset]; const root=document.documentElement.style; root.setProperty("--cyan",cyan); root.setProperty("--cyan-rgb",rgb); root.setProperty("--indigo",indigo); root.setProperty("--magenta",magenta); $$("#presets button").forEach((item) => item.classList.toggle("active", item === button)); toast(`${button.textContent.trim()} seçildi`); }));

function openCommandPalette() { closeCabinOverlays(); $("#commandPalette").classList.add("show"); setTimeout(() => $("#commandInput").focus(), 0); }
$("#command").addEventListener("click", openCommandPalette);
$("#commandPalette").addEventListener("click", (event) => { if (event.target === $("#commandPalette")) $("#commandPalette").classList.remove("show"); });
$$("[data-command]").forEach((button) => button.addEventListener("click", () => { $("#commandPalette").classList.remove("show"); const command = button.dataset.command; if (command === "new") window.browser.createTab("borasearch://newtab"); if (command === "notes") $("#noteDrawer").classList.add("show"); if (command === "privacy") $("#privacy").click(); if (command === "reload") window.browser.reload(); }));
window.addEventListener("keydown", (event) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); openCommandPalette(); } if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "l") { event.preventDefault(); $("#address").focus(); $("#address").select(); } if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "t") { event.preventDefault(); window.browser.createTab("borasearch://newtab"); } if (event.key === "Escape") closeCabinOverlays(); });

window.browser.onState(renderTabs);
window.browser.onProtection(renderProtection);
window.browser.getState().then(renderTabs);
window.browser.getProtection().then(renderProtection);
updateClock(); setInterval(updateClock, 1000);
loadWeather(); setInterval(loadWeather, 15 * 60 * 1000);
setupAudioPlayer(); setupCanvas();
