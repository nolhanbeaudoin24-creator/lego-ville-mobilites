"use strict";

/* =========================================================
   LEGO VILLE MOBILITÉS
   APP.JS — Script compatible avec index.html et style.css
   Données chargées depuis data.json
   ========================================================= */

const ID_ALIAS = {
  subWrap: "busSubcategories",
  catInfo: "flexNotice",
  catLines: "categoryLines",
  lineStep: "selectedLineArea",
  scheduleDetail: "selectedSchedule",
  scheduleCalendar: "selectedCalendar",
  planHome: "lineSchematic",
  planMove: "lineSchematicMove"
};

function $(id) {
  return document.getElementById(id) ||
    document.getElementById(ID_ALIAS[id]) ||
    null;
}

const state = {
  data: {},
  page: "home",
  category: "",
  subcategory: "",
  selectedLine: null,
  scheduleMode: "route",
  selectedRoute: null,
  favorites: [],
  from: "",
  to: "",
  departureTime: "08:00",
  selectedDate: new Date().toISOString().slice(0, 10)
};

const STORAGE_KEY = "legoVilleMobilitesData_v1";
const FAVORITES_KEY = "legoVilleFavoriteLines_v1";

/* OUTILS */

function escapeHTML(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function list(key) {
  return Array.isArray(state.data[key]) ? state.data[key] : [];
}

function lines() {
  return list("lines");
}

function stops() {
  return list("stops");
}

function routes() {
  return list("routes");
}

function schedules() {
  return list("schedules");
}

function lineById(id) {
  return lines().find(line => line.id === id);
}

function stopById(id) {
  return stops().find(stop => stop.id === id);
}

function routeById(id) {
  return routes().find(route => route.id === id);
}

function lineRoutes(lineId) {
  return routes().filter(route => route.lineId === lineId);
}

function lineColor(line) {
  return line && line.color ? line.color : "#174b91";
}

function lineType(line) {
  return String(line && line.type || "").toLowerCase();
}

function isMetro(line) {
  return lineType(line).includes("métro") ||
    lineType(line).includes("metro");
}

function isTram(line) {
  return lineType(line).includes("tram");
}

function isFlex(line) {
  return String(line && line.subtype || "").toLowerCase().includes("flex") ||
    String(line && line.number || "").toUpperCase().startsWith("F");
}

function categoryOf(line) {
  if (!line) return "";
  if (isMetro(line)) return "metro";
  if (isTram(line)) return "tram";
  if (isFlex(line)) return "flex";
  return "bus";
}

function lineBadge(line) {
  if (!line) return "";
  return `
    <span class="line-badge"
      style="background:${escapeHTML(lineColor(line))}">
      ${escapeHTML(line.number || line.name || "?")}
    </span>`;
}

function empty(message) {
  return `<div class="empty">${escapeHTML(message)}</div>`;
}

function showFeedback(id, message) {
  const element = $(id);
  if (!element) return;

  element.textContent = message;
  element.style.display = "block";
}

function hideFeedback(id) {
  const element = $(id);
  if (element) element.style.display = "none";
}

/* CHARGEMENT DES DONNÉES */

async function loadData() {
  try {
    const response = await fetch("data.json", {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error("Impossible de charger data.json");
    }

    const json = await response.json();

    if (!json || !Array.isArray(json.lines)) {
      throw new Error("Structure data.json invalide");
    }

    state.data = json;

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(json));
    } catch (storageError) {
      console.warn("Stockage local indisponible", storageError);
    }

    return true;
  } catch (error) {
    console.error("Chargement réseau impossible :", error);

    try {
      const saved = localStorage.getItem(STORAGE_KEY);

      if (saved) {
        const json = JSON.parse(saved);

        if (json && Array.isArray(json.lines)) {
          state.data = json;
          return true;
        }
      }
    } catch (storageError) {
      console.warn("Données locales illisibles", storageError);
    }

    state.data = {
      lines: [],
      stops: [],
      routes: [],
      schedules: [],
      traffic: [],
      news: []
    };

    return false;
  }
}

/* FAVORIS */

function loadFavorites() {
  try {
    const saved = localStorage.getItem(FAVORITES_KEY);
    state.favorites = saved ? JSON.parse(saved) : [];
    if (!Array.isArray(state.favorites)) state.favorites = [];
  } catch {
    state.favorites = [];
  }
}

function saveFavorites() {
  try {
    localStorage.setItem(
      FAVORITES_KEY,
      JSON.stringify(state.favorites)
    );
  } catch (error) {
    console.warn("Impossible de sauvegarder les favoris", error);
  }
}

function isFavorite(lineId) {
  return state.favorites.includes(lineId);
}

function toggleFavorite(lineId) {
  if (isFavorite(lineId)) {
    state.favorites = state.favorites.filter(id => id !== lineId);
  } else {
    state.favorites.push(lineId);
  }

  saveFavorites();
  renderLines();
  renderFavorites();
}

/* NAVIGATION */

function showPage(page) {
  state.page = page;

  document.querySelectorAll(".page").forEach(element => {
    element.classList.toggle(
      "active",
      element.dataset.page === page ||
      element.id === page
    );
  });

  document.querySelectorAll(".nav-button, .mobile-nav-button").forEach(button => {
    const target = button.dataset.page || button.dataset.target;
    button.classList.toggle("active", target === page);
  });

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

function goTo(page) {
  showPage(page);
}

/* CARTES DES LIGNES */

function lineCard(line) {
  const favorite = isFavorite(line.id);

  return `
    <article class="line-card">
      <div class="line-top">
        ${lineBadge(line)}

        <div class="line-heading">
          <h3>${escapeHTML(line.name || line.number)}</h3>
          <p>
            ${escapeHTML(line.start || "")}
            →
            ${escapeHTML(line.end || "")}
          </p>
        </div>

        <button class="favorite ${favorite ? "on" : ""}"
          data-favorite="${escapeHTML(line.id)}"
          aria-label="Ajouter aux favoris">
          ${favorite ? "★" : "☆"}
        </button>
      </div>

      <p class="description">
        ${escapeHTML(line.description || "")}
      </p>

      <div class="branches">
        ${lineRoutes(line.id).map(route => `
          <div class="branch">
            ${escapeHTML(route.name || route.direction || "Parcours")}
          </div>
        `).join("")}
      </div>

      <button class="secondary"
        data-line-details="${escapeHTML(line.id)}">
        Voir la ligne
      </button>

      <button class="primary"
        data-line-schedules="${escapeHTML(line.id)}">
        Horaires
      </button>
    </article>
  `;
}

function renderLines() {
  const container = $("categoryLines") || $("linesList");
  if (!container) return;

  const filtered = state.category
    ? lines().filter(line => categoryOf(line) === state.category)
    : lines();

  container.innerHTML = filtered.length
    ? filtered.map(lineCard).join("")
    : empty("Aucune ligne dans cette catégorie.");
}

function renderFavorites() {
  const container = $("favoritesList") || $("favoriteLines");
  if (!container) return;

  const favoriteLines = lines().filter(line =>
    state.favorites.includes(line.id)
  );

  container.innerHTML = favoriteLines.length
    ? favoriteLines.map(lineCard).join("")
    : empty("Tu n'as pas encore ajouté de ligne en favori.");
}

/* CATÉGORIES */

function selectCategory(category) {
  state.category = category;
  state.subcategory = "";
  state.selectedLine = null;

  document.querySelectorAll("[data-category], [data-cat]").forEach(button => {
    const value =
      button.getAttribute("data-category") ||
      button.getAttribute("data-cat");

    button.classList.toggle("active", value === category);
  });

  renderLines();
  renderTransportCategories();
}

function selectSubcategory(subcategory) {
  state.subcategory = subcategory;

  document.querySelectorAll("[data-subcategory], [data-sub]").forEach(button => {
    const value =
      button.getAttribute("data-subcategory") ||
      button.getAttribute("data-sub");

    button.classList.toggle("active", value === subcategory);
  });

  renderLines();
}

function renderTransportCategories() {
  const subWrap = $("busSubcategories");
  const flexNotice = $("flexNotice");

  if (subWrap) {
    subWrap.innerHTML = "";

    if (state.category === "bus") {
      subWrap.innerHTML = `
        <button class="subcategory-button"
          data-subcategory="regular">
          Bus classique
        </button>

        <button class="subcategory-button"
          data-subcategory="flex">
          Bus Flex
        </button>
      `;
    }
  }

  if (flexNotice) {
    flexNotice.hidden = state.category !== "flex";
  }
}

/* SCHÉMA DE LIGNE */

function renderLineSchematic(lineId, targetId) {
  const container = $(targetId);
  if (!container) return;

  const line = lineById(lineId);
  const routeList = lineRoutes(lineId);

  if (!line || !routeList.length) {
    container.innerHTML = empty("Aucun schéma disponible.");
    return;
  }

  const route = routeList[0];
  const routeStops = Array.isArray(route.stops) ? route.stops : [];

  container.innerHTML = `
    <div class="schematic" style="--line-color:${escapeHTML(lineColor(line))}">
      <h3>${escapeHTML(line.name || line.number)}</h3>

      <div class="schematic-stops">
        ${routeStops.map(stopId => {
          const stop = stopById(stopId);

          return `
            <button class="schematic-stop"
              data-stop="${escapeHTML(stopId)}">
              ${escapeHTML(stop ? stop.name : stopId)}
            </button>
          `;
        }).join("")}
      </div>
    </div>
  `;
}

/* HORAIRES */

function selectLineForSchedules(lineId) {
  state.selectedLine = lineId;
  state.selectedRoute = null;

  renderScheduleSelection();
  renderScheduleDetail();
}

function renderScheduleSelection() {
  const container = $("selectedLineArea");
  if (!container) return;

  container.innerHTML = `
    <div class="line-picker">
      ${lines().map(line => `
        <button class="line-choice ${
          state.selectedLine === line.id ? "active" : ""
        }"
          data-schedule-line="${escapeHTML(line.id)}">
          ${lineBadge(line)}
          ${escapeHTML(line.name || line.number)}
        </button>
      `).join("")}
    </div>
  `;
}

function getScheduleConfigs(lineId) {
  return schedules().filter(schedule =>
    schedule.lineId === lineId
  );
}

function getScheduleForRoute(routeId) {
  return schedules().filter(schedule =>
    schedule.routeId === routeId
  );
}

function timeToMinutes(time) {
  const parts = String(time || "00:00").split(":");
  return Number(parts[0]) * 60 + Number(parts[1]);
}

function minutesToTime(minutes) {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;

  return String(h).padStart(2, "0") + ":" +
    String(m).padStart(2, "0");
}

function generateDepartures(config) {
  if (!config) return [];

  const start = timeToMinutes(config.startTime || config.start || "04:00");
  const end = timeToMinutes(config.endTime || config.end || "23:30");
  const interval = Math.max(1, Number(config.interval || 10));

  const result = [];

  for (let time = start; time <= end; time += interval) {
    result.push(minutesToTime(time));
  }

  return result;
}

function renderScheduleDetail() {
  const container = $("selectedSchedule");
  if (!container) return;

  const line = lineById(state.selectedLine);

  if (!line) {
    container.innerHTML = empty("Sélectionne une ligne pour voir ses horaires.");
    return;
  }

  const routeList = lineRoutes(line.id);

  container.innerHTML = `
    <div class="network-card">
      <h3>${lineBadge(line)} ${escapeHTML(line.name || line.number)}</h3>

      <div class="sched-bar">
        <label for="scheduleRoute">Parcours</label>
        <select id="scheduleRoute">
          ${routeList.map(route => `
            <option value="${escapeHTML(route.id)}">
              ${escapeHTML(route.name || route.direction || "Parcours")}
            </option>
          `).join("")}
        </select>
      </div>

      <div id="scheduleTimes"></div>
    </div>
  `;

  const routeSelect = $("scheduleRoute");

  if (routeSelect) {
    routeSelect.addEventListener("change", () => {
      state.selectedRoute = routeSelect.value;
      renderScheduleTimes();
    });

    if (routeList.length) {
      state.selectedRoute = routeList[0].id;
    }
  }

  renderScheduleTimes();
}

function renderScheduleTimes() {
  const container = $("scheduleTimes");
  if (!container) return;

  const route = routeById(state.selectedRoute);

  if (!route) {
    container.innerHTML = empty("Aucun parcours sélectionné.");
    return;
  }

  const configs = getScheduleForRoute(route.id);

  if (!configs.length) {
    container.innerHTML = empty("Les horaires de cette ligne ne sont pas encore configurés.");
    return;
  }

  container.innerHTML = configs.map(config => {
    const departures = generateDepartures(config);

    return `
      <section class="section">
        <h4>${escapeHTML(config.day || config.days || "Horaires")}</h4>

        <div class="tl" style="--lc:${escapeHTML(lineColor(lineById(route.lineId)))}">
          ${departures.map(time => `
            <div class="tl-item">
              <span>${escapeHTML(route.name || route.direction || "Départ")}</span>
              <span class="tl-time">${escapeHTML(time)}</span>
            </div>
          `).join("")}
        </div>
      </section>
    `;
  }).join("");
}

/* INFOS TRAFIC */

function renderTraffic(targetId) {
  const container = $(targetId);
  if (!container) return;

  const traffic = list("traffic");

  container.innerHTML = traffic.length
    ? traffic.map(item => `
      <article class="entry">
        <span class="tag red">Info trafic</span>
        <h3>${escapeHTML(item.title || item.name || "Information")}</h3>
        <p>${escapeHTML(item.message || item.description || "")}</p>
      </article>
    `).join("")
    : empty("Aucune perturbation annoncée.");
}

/* NOUVEAUTÉS */

function renderNews() {
  const container = $("newsList") || $("newsHome");
  if (!container) return;

  const news = list("news");

  container.innerHTML = news.length
    ? news.map(item => `
      <article class="entry">
        <span class="tag green">Nouveauté</span>
        <h3>${escapeHTML(item.title || item.name || "Information")}</h3>
        <p>${escapeHTML(item.message || item.description || "")}</p>
      </article>
    `).join("")
    : empty("Aucune nouveauté pour le moment.");
}

/* ARRÊTS */

function stopCard(stop) {
  return `
    <article class="stop-entry">
      <h3>${escapeHTML(stop.name)}</h3>
      <p>${escapeHTML(stop.description || "")}</p>
    </article>
  `;
}

function renderStops() {
  const container = $("stopsList");
  if (!container) return;

  container.innerHTML = stops().length
    ? stops().map(stopCard).join("")
    : empty("Aucun arrêt disponible.");
}

/* RECHERCHE D'ITINÉRAIRE */

function renderJourneyOptions() {
  const from = $("journeyFrom");
  const to = $("journeyTo");

  if (!from || !to) return;

  const options = stops().map(stop => `
    <option value="${escapeHTML(stop.id)}">
      ${escapeHTML(stop.name)}
    </option>
  `).join("");

  from.innerHTML = `<option value="">Départ</option>${options}`;
  to.innerHTML = `<option value="">Arrivée</option>${options}`;
}

function findJourney() {
  const from = $("journeyFrom");
  const to = $("journeyTo");
  const result = $("journeyResult");

  if (!from || !to || !result) return;

  if (!from.value || !to.value) {
    result.innerHTML = empty("Choisis un arrêt de départ et un arrêt d'arrivée.");
    return;
  }

  if (from.value === to.value) {
    result.innerHTML = empty("Tu es déjà à l'arrêt d'arrivée.");
    return;
  }

  const possibleRoutes = routes().filter(route => {
    const routeStops = Array.isArray(route.stops) ? route.stops : [];
    return routeStops.includes(from.value) &&
      routeStops.includes(to.value);
  });

  if (!possibleRoutes.length) {
    result.innerHTML = empty("Aucun trajet direct trouvé entre ces arrêts.");
    return;
  }

  result.innerHTML = possibleRoutes.map(route => {
    const line = lineById(route.lineId);

    return `
      <article class="network-card">
        <h3>${line ? lineBadge(line) : ""} ${escapeHTML(route.name || route.direction || "Trajet")}</h3>
        <p>${escapeHTML(stopById(from.value)?.name || "")} → ${escapeHTML(stopById(to.value)?.name || "")}</p>
        <p>Trajet direct trouvé sur le réseau.</p>
      </article>
    `;
  }).join("");
}

/* PLAN DU RÉSEAU */

function renderNetworkMap(targetId) {
  const container = $(targetId);
  if (!container) return;

  if (!stops().length) {
    container.innerHTML = empty("Le plan du réseau sera affiché ici.");
    return;
  }

  const width = 900;
  const height = 500;

  const stopNodes = stops().map(stop => {
    const x = Number(stop.mapX || 50);
    const y = Number(stop.mapY || 50);

    return `
      <g>
        <circle cx="${x}" cy="${y}" r="8" fill="#fff" stroke="#174b91" stroke-width="4"/>
        <text x="${x + 12}" y="${y - 10}" font-size="13" fill="#142b49">
          ${escapeHTML(stop.name)}
        </text>
      </g>
    `;
  }).join("");

  container.innerHTML = `
    <div class="network-map">
      <svg viewBox="0 0 ${width} ${height}" role="img"
        aria-label="Plan du réseau de LEGO Ville">
        ${stopNodes}
      </svg>
    </div>
  `;
}

/* ACTIONS ET ÉVÉNEMENTS */

function bindEvents() {
  document.addEventListener("click", event => {
    const target = event.target.closest("button, a");
    if (!target) return;

    if (target.dataset.favorite) {
      toggleFavorite(target.dataset.favorite);
      return;
    }

    if (target.dataset.lineDetails) {
      state.selectedLine = target.dataset.lineDetails;
      renderLineSchematic(state.selectedLine, "lineSchematic");
      showPage("lines");
      return;
    }

    if (target.dataset.lineSchedules) {
      selectLineForSchedules(target.dataset.lineSchedules);
      showPage("move");
      return;
    }

    if (target.dataset.scheduleLine) {
      selectLineForSchedules(target.dataset.scheduleLine);
      return;
    }

    if (target.dataset.category || target.dataset.cat) {
      selectCategory(
        target.dataset.category || target.dataset.cat
      );
      return;
    }

    if (target.dataset.subcategory || target.dataset.sub) {
      selectSubcategory(
        target.dataset.subcategory || target.dataset.sub
      );
      return;
    }

    if (target.dataset.action) {
      switch (target.dataset.action) {
        case "go-home":
          showPage("home");
          break;

        case "go-lines":
          showPage("lines");
          break;

        case "go-stops":
          showPage("stops");
          break;

        case "go-itinerary":
          showPage("journey");
          break;

        case "go-traffic":
          showPage("traffic");
          break;

        case "go-news":
          showPage("news");
          break;

        case "go-move":
          showPage("move");
          break;

        case "go-schedules":
        case "open-schedules":
          showPage("move");
          break;
      }
    }
  });

  const journeyForm = $("journeyForm");

  if (journeyForm) {
    journeyForm.addEventListener("submit", event => {
      event.preventDefault();
      findJourney();
    });
  }

  const searchButton = $("moveSearchButton");

  if (searchButton) {
    searchButton.addEventListener("click", findJourney);
  }

  const year = $("year");

  if (year) {
    year.textContent = new Date().getFullYear();
  }
}

/* RAFRAÎCHISSEMENT */

function render() {
  renderLines();
  renderFavorites();
  renderStops();
  renderJourneyOptions();
  renderNews();
  renderTraffic("trafficHome");
  renderTraffic("trafficMove");
  renderNetworkMap("mapHome");
  renderNetworkMap("mapMove");
  renderTransportCategories();

  if (state.selectedLine) {
    renderScheduleSelection();
    renderScheduleDetail();
    renderLineSchematic(state.selectedLine, "lineSchematic");
  }
}

/* INITIALISATION */

async function init() {
  loadFavorites();
  bindEvents();

  const loaded = await loadData();

  if (!loaded) {
    console.warn("LEGO Ville Mobilités : données réseau indisponibles.");
  }

  render();

  window.setInterval(async () => {
    await loadData();

    renderLines();
    renderFavorites();
    renderNews();
    renderTraffic("trafficHome");
    renderTraffic("trafficMove");
  }, 30000);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
