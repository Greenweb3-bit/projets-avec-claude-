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
        <div class="entry-actions"><button data-id="${entry.id}" class="delete-btn">🗑️ Supprimer</button></div>
      `;
      historyList.appendChild(li);
    });

    historyList.querySelectorAll(".delete-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        entries = entries.filter((en) => en.id !== btn.dataset.id);
        saveEntries(entries);
        renderHistory();
        showToast("Entrée supprimée");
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

  // ---------- Service worker (mode hors-ligne) ----------
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    });
  }

  // ---------- Init ----------
  renderHistory();
  renderStats();
})();
