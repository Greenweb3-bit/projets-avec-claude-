(function () {
  "use strict";

  const STORAGE_KEY = "aeropoop_entries_v1";

  // ---------- Stockage ----------
  function loadEntries() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      console.warn("Impossible de lire les données locales", e);
      return [];
    }
  }

  function saveEntries(entries) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  }

  let entries = loadEntries();

  // ---------- Synchronisation cloud ----------
  const SYNC_CODE_KEY = "aerocaca_sync_code";

  function generateSyncCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sans caractères ambigus
    let code = "";
    for (let i = 0; i < 8; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  }

  let syncCode = localStorage.getItem(SYNC_CODE_KEY);
  if (!syncCode) {
    syncCode = generateSyncCode();
    localStorage.setItem(SYNC_CODE_KEY, syncCode);
  }

  const syncStatusDot = document.getElementById("sync-status-dot");
  const syncStatusText = document.getElementById("sync-status-text");
  const syncCodeDisplay = document.getElementById("sync-code-display");

  const SYNC_MESSAGES = {
    syncing: "⏳ Synchronisation...",
    synced: "✅ Synchronisé avec le cloud",
    offline: "📴 Pas de connexion au cloud — tes données restent en local",
    error: "⚠️ Synchronisation impossible pour le moment",
  };

  function setSyncStatus(status) {
    if (syncStatusDot) syncStatusDot.className = "sync-status-dot " + status;
    if (syncStatusText) syncStatusText.textContent = SYNC_MESSAGES[status] || "";
  }

  function mergeEntries(a, b) {
    const map = new Map();
    [...a, ...b].forEach((e) => map.set(e.id, e));
    return Array.from(map.values());
  }

  async function pullFromCloud(code) {
    try {
      const res = await fetch(`/api/sync?code=${encodeURIComponent(code)}`);
      if (!res.ok) return null;
      const data = await res.json();
      return Array.isArray(data.entries) ? data.entries : null;
    } catch (e) {
      return null;
    }
  }

  async function pushToCloud(list) {
    try {
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: syncCode, entries: list }),
      });
      setSyncStatus(res.ok ? "synced" : "error");
    } catch (e) {
      setSyncStatus("offline");
    }
  }

  async function initSync() {
    if (syncCodeDisplay) syncCodeDisplay.textContent = syncCode;
    setSyncStatus("syncing");
    const cloudEntries = await pullFromCloud(syncCode);
    if (cloudEntries === null) {
      setSyncStatus("offline");
      return;
    }
    if (cloudEntries.length > 0) {
      entries = mergeEntries(entries, cloudEntries);
      saveEntries(entries);
      renderHistory();
      renderStats();
    }
    await pushToCloud(entries);
  }

  async function switchSyncCode(newCode) {
    syncCode = newCode;
    localStorage.setItem(SYNC_CODE_KEY, syncCode);
    if (syncCodeDisplay) syncCodeDisplay.textContent = syncCode;
    setSyncStatus("syncing");
    const cloudEntries = await pullFromCloud(syncCode);
    entries = cloudEntries || [];
    saveEntries(entries);
    renderHistory();
    renderStats();
    setSyncStatus(cloudEntries === null ? "offline" : "synced");
    showToast(cloudEntries === null ? "Impossible de joindre le cloud" : "Historique restauré 🔄");
  }

  // ---------- Navigation par onglets ----------
  const tabButtons = document.querySelectorAll(".tab-btn");
  const tabPanels = document.querySelectorAll(".tab-panel");

  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      tabButtons.forEach((b) => b.classList.remove("active"));
      tabPanels.forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById("tab-" + btn.dataset.tab).classList.add("active");
      if (btn.dataset.tab === "historique") renderHistory();
      if (btn.dataset.tab === "stats") renderStats();
      if (btn.dataset.tab === "carte") renderAirportList();
    });
  });

  // ---------- Formulaire d'ajout : autocomplete aéroport ----------
  const searchInput = document.getElementById("airport-search");
  const codeInput = document.getElementById("airport-code");
  const resultsList = document.getElementById("airport-results");
  const selectedBox = document.getElementById("selected-airport");
  const dateInput = document.getElementById("date");

  dateInput.value = new Date().toISOString().slice(0, 10);

  function normalize(str) {
    return str
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "");
  }

  function searchAirports(query) {
    const q = normalize(query.trim());
    if (!q) return [];
    return AIRPORTS.filter((a) => {
      return (
        normalize(a.code).includes(q) ||
        normalize(a.name).includes(q) ||
        normalize(a.city).includes(q) ||
        normalize(a.country).includes(q)
      );
    }).slice(0, 25);
  }

  function renderAutocomplete(list) {
    resultsList.innerHTML = "";
    if (list.length === 0) {
      resultsList.hidden = true;
      return;
    }
    list.forEach((a) => {
      const li = document.createElement("li");
      li.innerHTML = `<span class="ac-main">${a.code} — ${a.city}</span><span class="ac-sub">${a.name}, ${a.country}</span>`;
      li.addEventListener("click", () => selectAirport(a));
      resultsList.appendChild(li);
    });
    resultsList.hidden = false;
  }

  function selectAirport(airport) {
    codeInput.value = airport.code;
    searchInput.value = "";
    resultsList.hidden = true;
    selectedBox.hidden = false;
    selectedBox.innerHTML = `<span>✅ <strong>${airport.code}</strong> — ${airport.city}, ${airport.country}</span><button type="button" id="clear-airport">changer</button>`;
    document.getElementById("clear-airport").addEventListener("click", () => {
      codeInput.value = "";
      selectedBox.hidden = true;
      searchInput.focus();
    });
  }

  searchInput.addEventListener("input", () => {
    codeInput.value = "";
    renderAutocomplete(searchAirports(searchInput.value));
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".autocomplete-wrap")) {
      resultsList.hidden = true;
    }
  });

  // ---------- Notation ----------
  const ratingPicker = document.getElementById("rating-picker");
  const ratingValue = document.getElementById("rating-value");

  ratingPicker.addEventListener("click", (e) => {
    const btn = e.target.closest(".rating-btn");
    if (!btn) return;
    document.querySelectorAll(".rating-btn").forEach((b) => b.classList.remove("selected"));
    btn.classList.add("selected");
    ratingValue.value = btn.dataset.value;
  });

  // ---------- Soumission du formulaire ----------
  const form = document.getElementById("form-ajout");

  form.addEventListener("submit", (e) => {
    e.preventDefault();

    if (!codeInput.value) {
      showToast("Sélectionne un aéroport dans la liste 🔍");
      return;
    }
    if (!ratingValue.value || ratingValue.value === "0") {
      showToast("Choisis une note 💩");
      return;
    }

    const entry = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      airportCode: codeInput.value,
      rating: parseInt(ratingValue.value, 10),
      date: dateInput.value,
      comment: document.getElementById("comment").value.trim(),
      createdAt: new Date().toISOString(),
    };

    entries.unshift(entry);
    saveEntries(entries);
    pushToCloud(entries);

    form.reset();
    dateInput.value = new Date().toISOString().slice(0, 10);
    selectedBox.hidden = true;
    document.querySelectorAll(".rating-btn").forEach((b) => b.classList.remove("selected"));
    ratingValue.value = "0";

    const airport = AIRPORTS_BY_CODE[entry.airportCode];
    showToast(`💩 Enregistré à ${airport ? airport.city : entry.airportCode} !`);
  });

  // ---------- Toast ----------
  let toastTimer;
  function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 2600);
  }

  // ---------- Historique ----------
  const historyList = document.getElementById("history-list");
  const historyEmpty = document.getElementById("history-empty");
  const historyFilter = document.getElementById("history-filter");

  const STARS = { 1: "💩", 2: "💩💩", 3: "💩💩💩", 4: "💩💩💩💩", 5: "💩💩💩💩💩" };

  function renderHistory() {
    const filterQ = normalize(historyFilter.value || "");
    const sorted = [...entries].sort((a, b) => (a.date < b.date ? 1 : -1));

    const filtered = sorted.filter((entry) => {
      if (!filterQ) return true;
      const airport = AIRPORTS_BY_CODE[entry.airportCode];
      const haystack = airport
        ? normalize(`${airport.code} ${airport.name} ${airport.city} ${airport.country}`)
        : normalize(entry.airportCode);
      return haystack.includes(filterQ);
    });

    historyList.innerHTML = "";
    historyEmpty.hidden = entries.length !== 0;

    if (entries.length === 0) return;

    if (filtered.length === 0) {
      const li = document.createElement("li");
      li.className = "empty-state";
      li.textContent = "Aucun résultat pour ce filtre.";
      historyList.appendChild(li);
      return;
    }

    filtered.forEach((entry) => {
      const airport = AIRPORTS_BY_CODE[entry.airportCode];
      const li = document.createElement("li");
      li.className = "entry-card";
      const dateStr = formatDate(entry.date);
      li.innerHTML = `
        <div class="entry-top">
          <div>
            <div class="entry-airport">${airport ? airport.code + " — " + airport.city : entry.airportCode}</div>
            <div class="entry-sub">${airport ? airport.name + ", " + airport.country : ""}</div>
          </div>
          <div class="entry-rating">${STARS[entry.rating] || ""}</div>
        </div>
        <div class="entry-date">📅 ${dateStr}</div>
        ${entry.comment ? `<div class="entry-comment">${escapeHTML(entry.comment)}</div>` : ""}
        <div class="entry-actions">
          <button data-id="${entry.id}" class="share-btn">📤 Partager</button>
          <button data-id="${entry.id}" class="delete-btn">🗑️ Supprimer</button>
        </div>
      `;
      historyList.appendChild(li);
    });

    historyList.querySelectorAll(".delete-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        entries = entries.filter((en) => en.id !== btn.dataset.id);
        saveEntries(entries);
        pushToCloud(entries);
        renderHistory();
        showToast("Entrée supprimée");
      });
    });

    historyList.querySelectorAll(".share-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const entry = entries.find((en) => en.id === btn.dataset.id);
        if (entry) shareEntry(entry);
      });
    });
  }

  function formatDate(isoDate) {
    const d = new Date(isoDate + "T00:00:00");
    return d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  }

  function escapeHTML(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  historyFilter.addEventListener("input", renderHistory);

  // ---------- Statistiques ----------
  const RANKS = [
    { min: 0, label: "Débutant du PQ 🧻" },
    { min: 5, label: "Explorateur de sanitaires 🚻" },
    { min: 15, label: "Globe-trotteur intestinal 🌍" },
    { min: 30, label: "As du transit aérien ✈️💩" },
    { min: 50, label: "Légende des toilettes du monde 👑" },
    { min: 100, label: "Empereur du caca planétaire 🌐💩👑" },
  ];

  function renderStats() {
    const total = entries.length;
    const airportCodes = new Set(entries.map((e) => e.airportCode));
    const countries = new Set();
    const continents = new Set();

    airportCodes.forEach((code) => {
      const a = AIRPORTS_BY_CODE[code];
      if (a) {
        countries.add(a.country);
        continents.add(a.continent);
      }
    });

    document.getElementById("stat-total").textContent = total;
    document.getElementById("stat-airports").textContent = airportCodes.size;
    document.getElementById("stat-countries").textContent = countries.size;
    document.getElementById("stat-continents").textContent = continents.size;

    let rank = RANKS[0].label;
    for (const r of RANKS) {
      if (total >= r.min) rank = r.label;
    }
    document.getElementById("rank-badge").textContent = rank;

    const counts = {};
    entries.forEach((e) => {
      counts[e.airportCode] = (counts[e.airportCode] || 0) + 1;
    });
    const top = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);

    const topList = document.getElementById("top-airports");
    topList.innerHTML = "";
    top.forEach(([code, count]) => {
      const a = AIRPORTS_BY_CODE[code];
      const li = document.createElement("li");
      li.textContent = `${a ? a.code + " — " + a.city : code} : ${count} dépôt${count > 1 ? "s" : ""}`;
      topList.appendChild(li);
    });

    document.getElementById("stats-empty").hidden = total !== 0;
  }

  // ---------- Liste complète des aéroports ----------
  const airportFullList = document.getElementById("airport-full-list");
  const airportFilter = document.getElementById("airport-filter");

  function renderAirportList() {
    const q = normalize(airportFilter.value || "");
    const counts = {};
    entries.forEach((e) => {
      counts[e.airportCode] = (counts[e.airportCode] || 0) + 1;
    });

    const list = AIRPORTS.filter((a) => {
      if (!q) return true;
      return normalize(`${a.code} ${a.name} ${a.city} ${a.country}`).includes(q);
    }).slice(0, 100);

    airportFullList.innerHTML = "";
    list.forEach((a) => {
      const li = document.createElement("li");
      li.className = "airport-row";
      const count = counts[a.code] || 0;
      li.innerHTML = `
        <div>
          <div class="ac-main">${a.code} — ${a.city}</div>
          <div class="ac-sub">${a.name}, ${a.country}</div>
        </div>
        ${count > 0 ? `<span class="badge-count">${count} 💩</span>` : ""}
      `;
      airportFullList.appendChild(li);
    });
  }

  airportFilter.addEventListener("input", renderAirportList);

  // ---------- Partage réseaux sociaux ----------
  const shareCanvas = document.getElementById("share-canvas");
  const shareModal = document.getElementById("share-modal");
  const shareModalPreview = document.getElementById("share-modal-preview");
  const shareModalClose = document.getElementById("share-modal-close");
  const shareModalDownload = document.getElementById("share-modal-download");
  const shareModalFacebook = document.getElementById("share-modal-facebook");
  let currentShareUrl = null;
  let currentShareText = "";

  function wrapText(ctx, text, maxWidth) {
    const words = text.split(/\s+/);
    const lines = [];
    let line = "";
    words.forEach((word) => {
      const test = line ? line + " " + word : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    });
    if (line) lines.push(line);
    return lines;
  }

  function drawCardShell(ctx, w, h) {
    ctx.fillStyle = "#FFF8EF";
    ctx.fillRect(0, 0, w, h);

    const headerH = 300;
    const grad = ctx.createLinearGradient(0, 0, w, headerH);
    grad.addColorStop(0, "#9B5B22");
    grad.addColorStop(1, "#5A3212");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, headerH);

    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    ctx.font = "bold 76px sans-serif";
    ctx.fillText("AéroCaCa 💩", w / 2, 150);
    ctx.font = "38px sans-serif";
    ctx.globalAlpha = 0.9;
    ctx.fillText("Un aéroport, un caca, un souvenir", w / 2, 210);
    ctx.globalAlpha = 1;

    return headerH;
  }

  function drawFooter(ctx, w, h) {
    ctx.fillStyle = "#8A7862";
    ctx.textAlign = "center";
    ctx.font = "28px sans-serif";
    ctx.fillText("aerocaca — l'appli qui garde le compte ✈️💩", w / 2, h - 50);
  }

  function generateEntryCard(entry, airport) {
    const w = shareCanvas.width;
    const h = shareCanvas.height;
    const ctx = shareCanvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    let y = drawCardShell(ctx, w, h);

    y += 120;
    ctx.fillStyle = "#2B1E14";
    ctx.textAlign = "center";
    ctx.font = "bold 110px sans-serif";
    ctx.fillText(airport ? airport.code : entry.airportCode, w / 2, y);

    y += 65;
    ctx.font = "44px sans-serif";
    ctx.fillStyle = "#5A3212";
    ctx.fillText(airport ? `${airport.city}, ${airport.country}` : "", w / 2, y);

    y += 100;
    ctx.font = "90px sans-serif";
    ctx.fillText(STARS[entry.rating] || "", w / 2, y);

    y += 65;
    ctx.font = "34px sans-serif";
    ctx.fillStyle = "#8A7862";
    ctx.fillText(formatDate(entry.date), w / 2, y);

    if (entry.comment) {
      y += 65;
      ctx.fillStyle = "#EAF8FF";
      const boxTop = y;
      const lines = wrapText(ctx, entry.comment, w - 200);
      const boxH = 60 + lines.length * 48;
      roundRect(ctx, 100, boxTop, w - 200, boxH, 20);
      ctx.fill();
      ctx.fillStyle = "#2B1E14";
      ctx.font = "36px sans-serif";
      let ly = boxTop + 54;
      lines.forEach((line) => {
        ctx.fillText(line, w / 2, ly);
        ly += 48;
      });
    }

    drawFooter(ctx, w, h);
  }

  function generateStatsCard(rankLabel, total, airportCount, countryCount, continentCount, topEntry) {
    const w = shareCanvas.width;
    const h = shareCanvas.height;
    const ctx = shareCanvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    let y = drawCardShell(ctx, w, h);

    y += 90;
    ctx.fillStyle = "#2B1E14";
    ctx.textAlign = "center";
    ctx.font = "bold 54px sans-serif";
    wrapText(ctx, rankLabel, w - 160).forEach((line) => {
      ctx.fillText(line, w / 2, y);
      y += 64;
    });

    y += 30;
    const stats = [
      [String(total), "cacas au total"],
      [String(airportCount), "aéroports conquis"],
      [String(countryCount), "pays visités"],
      [String(continentCount) + " / 7", "continents"],
    ];
    const cols = 2;
    const cellW = (w - 200) / cols;
    const cellH = 180;
    stats.forEach(([num, label], i) => {
      const cx = 100 + cellW * (i % cols) + cellW / 2;
      const cy = y + Math.floor(i / cols) * cellH;
      ctx.fillStyle = "#FFFFFF";
      roundRect(ctx, cx - cellW / 2 + 15, cy, cellW - 30, cellH - 24, 20);
      ctx.fill();
      ctx.fillStyle = "#5A3212";
      ctx.font = "bold 72px sans-serif";
      ctx.fillText(num, cx, cy + 90);
      ctx.fillStyle = "#8A7862";
      ctx.font = "30px sans-serif";
      ctx.fillText(label, cx, cy + 140);
    });

    if (topEntry) {
      y += cellH * 2 + 50;
      ctx.fillStyle = "#8A7862";
      ctx.font = "32px sans-serif";
      ctx.fillText(`Aéroport favori : ${topEntry}`, w / 2, y);
    }

    drawFooter(ctx, w, h);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  async function shareGeneratedCard(text, filename) {
    shareCanvas.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], filename, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: "AéroCaCa", text });
          return;
        } catch (e) {
          // annulé ou échoué : on retombe sur la modale
        }
      }
      openShareModal(blob, text);
    }, "image/png", 0.95);
  }

  function openShareModal(blob, text) {
    if (currentShareUrl) URL.revokeObjectURL(currentShareUrl);
    currentShareUrl = URL.createObjectURL(blob);
    currentShareText = text;
    shareModalPreview.src = currentShareUrl;
    shareModal.hidden = false;
  }

  function closeShareModal() {
    shareModal.hidden = true;
  }

  shareModalClose.addEventListener("click", closeShareModal);
  shareModal.addEventListener("click", (e) => {
    if (e.target === shareModal) closeShareModal();
  });

  shareModalDownload.addEventListener("click", () => {
    if (!currentShareUrl) return;
    const a = document.createElement("a");
    a.href = currentShareUrl;
    a.download = "aerocaca.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
  });

  shareModalFacebook.addEventListener("click", () => {
    const url = "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(location.href) + "&quote=" + encodeURIComponent(currentShareText);
    window.open(url, "_blank", "noopener,noreferrer");
  });

  function shareEntry(entry) {
    const airport = AIRPORTS_BY_CODE[entry.airportCode];
    generateEntryCard(entry, airport);
    const text = `💩 J'ai fait caca à ${airport ? airport.city + " (" + airport.code + ")" : entry.airportCode} ! Note : ${STARS[entry.rating] || ""} — via AéroCaCa`;
    shareGeneratedCard(text, `aerocaca-${entry.airportCode}.png`);
  }

  document.getElementById("share-stats-btn").addEventListener("click", () => {
    const total = entries.length;
    const airportCodes = new Set(entries.map((e) => e.airportCode));
    const countries = new Set();
    const continents = new Set();
    airportCodes.forEach((code) => {
      const a = AIRPORTS_BY_CODE[code];
      if (a) {
        countries.add(a.country);
        continents.add(a.continent);
      }
    });

    if (total === 0) {
      showToast("Ajoute au moins un dépôt avant de partager 💩");
      return;
    }

    let rank = RANKS[0].label;
    for (const r of RANKS) if (total >= r.min) rank = r.label;

    const counts = {};
    entries.forEach((e) => { counts[e.airportCode] = (counts[e.airportCode] || 0) + 1; });
    const topCode = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    const topAirport = topCode ? AIRPORTS_BY_CODE[topCode[0]] : null;
    const topLabel = topAirport ? `${topAirport.code} — ${topAirport.city}` : null;

    generateStatsCard(rank, total, airportCodes.size, countries.size, continents.size, topLabel);
    const text = `🏆 Mon rang AéroCaCa : ${rank} — ${total} dépôts dans ${airportCodes.size} aéroports et ${countries.size} pays !`;
    shareGeneratedCard(text, "aerocaca-stats.png");
  });

  // ---------- Modale de synchronisation ----------
  const syncOpenBtn = document.getElementById("sync-open-btn");
  const syncModal = document.getElementById("sync-modal");
  const syncModalClose = document.getElementById("sync-modal-close");
  const syncCopyBtn = document.getElementById("sync-copy-btn");
  const syncRestoreInput = document.getElementById("sync-restore-input");
  const syncRestoreBtn = document.getElementById("sync-restore-btn");

  syncOpenBtn.addEventListener("click", () => {
    syncModal.hidden = false;
  });
  syncModalClose.addEventListener("click", () => {
    syncModal.hidden = true;
  });
  syncModal.addEventListener("click", (e) => {
    if (e.target === syncModal) syncModal.hidden = true;
  });

  syncCopyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(syncCode);
      showToast("Code copié 📋");
    } catch (e) {
      showToast("Copie impossible, note le code à la main");
    }
  });

  syncRestoreBtn.addEventListener("click", () => {
    const value = syncRestoreInput.value.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,32}$/.test(value)) {
      showToast("Code invalide (4 à 32 lettres/chiffres)");
      return;
    }
    syncRestoreInput.value = "";
    switchSyncCode(value);
  });

  // ---------- Service worker (mode hors-ligne) ----------
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    });
  }

  // ---------- Init ----------
  renderHistory();
  renderStats();
  initSync();
})();
