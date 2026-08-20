/**
 * BoraSearch desktop cabin renderer.
 * Design reminder: this UI never embeds remote pages. Electron renders each real browser page in a
 * separate, sandboxed WebContentsView placed precisely inside the viewport-frame.
 */
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const appState = { activeId: null, tabs: [], blocked: 1842, liquidSpeed: 1 };
const presets = {
  cyber: ["#6df5ff", "109,245,255", "#7672ff", "#e848cf"],
  emerald: ["#79f5c6", "121,245,198", "#55c1a0", "#d1e848"],
  solar: ["#ffda7d", "255,218,125", "#eb9d62", "#ff7fbe"],
  obsidian: ["#d5dee9", "213,222,233", "#8895a7", "#a488bf"],
};

function isHome(url = "") {
  return url.startsWith("file:") && url.includes("newtab.html");
}

function addressLabel(url = "") {
  if (isHome(url)) return "BoraSearch ana sayfa";
  try {
    const parsed = new URL(url);
    return parsed.hostname || url;
  } catch {
    return url;
  }
}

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
    const dot = document.createElement("i");
    dot.className = "tab-dot";
    const title = document.createElement("span");
    title.className = "tab-title";
    title.textContent = tab.isLoading ? `◌ ${tab.title}` : tab.title;
    const close = document.createElement("span");
    close.className = "tab-close";
    close.textContent = "×";
    close.setAttribute("role", "button");
    close.setAttribute("aria-label", `${tab.title} sekmesini kapat`);
    close.addEventListener("click", (event) => {
      event.stopPropagation();
      window.browser.closeTab(tab.id);
    });
    button.append(dot, title, close);
    button.addEventListener("click", () => window.browser.activateTab(tab.id));
    container.append(button);
  }
  const active = state.tabs.find((tab) => tab.id === state.activeId);
  if (active) {
    $("#address").value = isHome(active.url) ? "" : active.url;
    $("#pageLabel").textContent = active.title || addressLabel(active.url);
    $("#loadingState").textContent = active.isLoading ? "Yükleniyor…" : "Hazır";
    $("#loadingState").classList.toggle("is-loading", Boolean(active.isLoading));
  }
  $("#tabCounter").textContent = String(state.tabs.length).padStart(2, "0");
  $("#focusText").textContent = `${state.tabs.length} kaynak bağlı`;
}

function toggleDrawer(id) {
  $$(".drawer").forEach((drawer) => {
    if (drawer.id !== id) drawer.classList.remove("show");
  });
  $(`#${id}`).classList.toggle("show");
}

function closeCabinOverlays() {
  $$(".drawer").forEach((drawer) => drawer.classList.remove("show"));
  $("#commandPalette").classList.remove("show");
}

function updateClock() {
  const now = new Date();
  $("#clock").textContent = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(now);
  $("#date").textContent = new Intl.DateTimeFormat("tr-TR", { weekday: "long", day: "numeric", month: "long" }).format(now);
}

function setupCanvas() {
  const canvas = $("#liquid");
  const context = canvas.getContext("2d");
  const pointer = { x: 0.5, y: 0.35 };
  let frame = 0;
  window.addEventListener("pointermove", (event) => {
    pointer.x = event.clientX / window.innerWidth;
    pointer.y = event.clientY / window.innerHeight;
  }, { passive: true });
  function draw() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    context.clearRect(0, 0, width, height);
    context.globalCompositeOperation = "lighter";
    const time = frame * 0.004 * appState.liquidSpeed;
    const cyan = getComputedStyle(document.documentElement).getPropertyValue("--cyan-rgb").trim();
    const orbs = [
      { x: width * (0.16 + Math.sin(time) * 0.08), y: height * (0.19 + Math.cos(time * 0.9) * 0.06), radius: Math.max(width, height) * 0.31, color: "100,93,255" },
      { x: width * (0.83 + Math.cos(time * 0.7) * 0.08), y: height * (0.29 + Math.sin(time * 1.1) * 0.08), radius: Math.max(width, height) * 0.25, color: cyan },
      { x: width * (0.56 + (pointer.x - 0.5) * 0.1), y: height * (0.82 + (pointer.y - 0.5) * 0.1), radius: Math.max(width, height) * 0.22, color: "232,72,207" },
    ];
    for (const orb of orbs) {
      const gradient = context.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, orb.radius);
      gradient.addColorStop(0, `rgba(${orb.color},.15)`);
      gradient.addColorStop(0.48, `rgba(${orb.color},.045)`);
      gradient.addColorStop(1, `rgba(${orb.color},0)`);
      context.fillStyle = gradient;
      context.beginPath();
      context.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
      context.fill();
    }
    context.globalCompositeOperation = "source-over";
    frame += 1;
    requestAnimationFrame(draw);
  }
  draw();
}

$("#addressForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const value = $("#address").value.trim();
  if (value) window.browser.navigate(value);
});
$("#newTab").addEventListener("click", () => window.browser.createTab("borasearch://newtab"));
$("#back").addEventListener("click", () => window.browser.back());
$("#forward").addEventListener("click", () => window.browser.forward());
$("#reload").addEventListener("click", () => window.browser.reload());
$("#home").addEventListener("click", () => window.browser.home());
$("#voice").addEventListener("click", () => {
  const button = $("#voice");
  button.classList.add("listening");
  toast("Sesli arama dinlemede", "Mikrofon simülatörü sorguyu metne dönüştürüyor.");
  setTimeout(() => {
    button.classList.remove("listening");
    $("#address").value = "privacy-first browser architecture";
    window.browser.navigate($("#address").value);
  }, 1600);
});
$("#notesButton").addEventListener("click", () => toggleDrawer("noteDrawer"));
$("#customize").addEventListener("click", () => toggleDrawer("customizeDrawer"));
$("#newWorkspace").addEventListener("click", () => toast("Yeni çalışma alanı", "Gruplama yüzeyi bu prototipte hazırlandı."));
$("#collections").addEventListener("click", () => toast("Koleksiyonlar yakında", "Bir sonraki iterasyonda yer imi kalıcılığı eklenebilir."));
$("#privacy").addEventListener("click", () => toast("BoraShield aktif", `${appState.blocked.toLocaleString("tr-TR")} sinyal bu oturumda kesildi.`));
$("#shieldSettings").addEventListener("click", () => toast("BoraShield telemetrisi", "Script ve çerez politikaları ana süreçte genişletilmeye hazır."));
$("#quickAdd").addEventListener("click", () => toast("Kısayol düzenleyicisi", "Hızlı başlat alanına bağlantı ekleme bir sonraki adımdır."));
$("#addQuick").addEventListener("click", () => toast("Yeni kısayol", "Kısayol ekleme yüzeyi hazırlanıyor."));
$$(".quick-grid button[data-url]").forEach((button) => button.addEventListener("click", () => window.browser.createTab(button.dataset.url)));
$$("[data-close]").forEach((button) => button.addEventListener("click", () => $(`#${button.dataset.close}`).classList.remove("show")));

const note = $("#note");
note.value = localStorage.getItem("borasearch-desktop-note") || "• Kaynakları akademik sekmede doğrula\n• Sinyal özetini kaydet";
note.addEventListener("input", () => localStorage.setItem("borasearch-desktop-note", note.value));
$$("[data-insert]").forEach((button) => button.addEventListener("click", () => {
  note.value += `\n${button.dataset.insert}`;
  note.dispatchEvent(new Event("input"));
  note.focus();
}));
$("#clearNote").addEventListener("click", () => { note.value = ""; note.dispatchEvent(new Event("input")); toast("Not temizlendi"); });

$("#blurRange").addEventListener("input", (event) => {
  document.documentElement.style.setProperty("--glass-blur", `${event.target.value}px`);
  $("#blurValue").textContent = `${event.target.value}px`;
});
$("#speedRange").addEventListener("input", (event) => {
  appState.liquidSpeed = Number(event.target.value);
  $("#speedValue").textContent = `${appState.liquidSpeed.toFixed(1)}×`;
});
$$("#presets button").forEach((button) => button.addEventListener("click", () => {
  const [cyan, rgb, indigo, magenta] = presets[button.dataset.preset];
  const root = document.documentElement.style;
  root.setProperty("--cyan", cyan);
  root.setProperty("--cyan-rgb", rgb);
  root.setProperty("--indigo", indigo);
  root.setProperty("--magenta", magenta);
  $$("#presets button").forEach((item) => item.classList.toggle("active", item === button));
  toast(`${button.textContent.trim()} seçildi`);
}));

function openCommandPalette() {
  closeCabinOverlays();
  $("#commandPalette").classList.add("show");
  setTimeout(() => $("#commandInput").focus(), 0);
}
$("#command").addEventListener("click", openCommandPalette);
$("#commandPalette").addEventListener("click", (event) => { if (event.target === $("#commandPalette")) $("#commandPalette").classList.remove("show"); });
$$("[data-command]").forEach((button) => button.addEventListener("click", () => {
  $("#commandPalette").classList.remove("show");
  const command = button.dataset.command;
  if (command === "new") window.browser.createTab("borasearch://newtab");
  if (command === "notes") $("#noteDrawer").classList.add("show");
  if (command === "privacy") $("#privacy").click();
  if (command === "reload") window.browser.reload();
}));

window.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); openCommandPalette(); }
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "l") { event.preventDefault(); $("#address").focus(); $("#address").select(); }
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "t") { event.preventDefault(); window.browser.createTab("borasearch://newtab"); }
  if (event.key === "Escape") closeCabinOverlays();
});

window.browser.onState(renderTabs);
window.browser.getState().then(renderTabs);
updateClock();
setInterval(updateClock, 1000);
setInterval(() => { appState.blocked += 1; $("#blocked").textContent = appState.blocked.toLocaleString("tr-TR"); }, 3800);
setupCanvas();
