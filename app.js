
"use strict";

/* =========================================================
   LEGO VILLE MOBILITÉS
   FICHIER 3 : app.js

   Fichiers associés :
   1. index.html
   2. style.css
   3. app.js
   4. data.json

   Les données du réseau sont chargées depuis data.json.
   ========================================================= */


/* =========================================================
   1. VARIABLES PRINCIPALES
   ========================================================= */

const $ = id => document.getElementById(id);

const FAV_KEY = "legoVilleFavoriteLines_v1";

let data = {
  version: 4,
  lines: [],
  stops: [],
  routes: [],
  schedules: [],
  scheduleConfigs: [],
  traffic: [],
  news: []
};

let favorites = loadFavorites();

let selectedCategory = "";
let selectedSubcategory = "all";
let selectedLine = null;
let selectedRoute = null;

let diagramRouteMode = "common";
let journeyMode = "route";

let applicationInitialized = false;


/* =========================================================
   2. OUTILS GÉNÉRAUX
   ========================================================= */

const list = value =>
  Array.isArray(value) ? value : [];

const lines = () => list(data.lines);
const stops = () => list(data.stops);
const routes = () => list(data.routes);
const schedules = () => list(data.schedules);
const configs = () => list(data.scheduleConfigs);
const traffic = () => list(data.traffic);
const news = () => list(data.news);

const norm = value =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const esc = value =>
  String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);

const lineNo = line =>
  line?.number || line?.name || "?";

const lineName = line =>
  line?.name || lineNo(line);

const lineColor = line =>
  line?.color || "#174b91";

const lineOfId = id =>
  lines().find(line => String(line.id) === String(id));

const stopOfId = id =>
  stops().find(stop => String(stop.id) === String(id));

const routeOfId = id =>
  routes().find(route => String(route.id) === String(id));

const stopName = id =>
  stopOfId(id)?.name || "Arrêt inconnu";

const lineRoutes = line =>
  routes().filter(route =>
    String(route.lineId) === String(line?.id)
  );

const routeStops = route =>
  list(route?.stopIds);

const routeLabel = route =>
  route?.direction || route?.name || "Itinéraire";

const unique = values =>
  [...new Set(values)];

function el(tag, className = "", content = "") {
  const node = document.createElement(tag);

  if (className) {
    node.className = className;
  }

  node.innerHTML = content;

  return node;
}

function notify(message, type = "info") {
  const area = $("notifications");

  if (!area) {
    console.log(message);
    return;
  }

  const item = el(
    "div",
    `notification notification-${type}`,
    esc(message)
  );

  area.appendChild(item);

  window.setTimeout(() => {
    item.remove();
  }, 4500);
}

function setFeedback(id, message, type = "info") {
  const area = $(id);

  if (!area) return;

  area.textContent = message;
  area.className = `feedback feedback-${type}`;
}

function scrollToElement(id) {
  $(id)?.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

function setHidden(id, hidden) {
  const element = $(id);

  if (element) {
    element.hidden = Boolean(hidden);
  }
}

function setText(id, value) {
  const element = $(id);

  if (element) {
    element.textContent = safeText(value);
  }
}

function safeText(value, fallback = "") {
  return value === null || value === undefined
    ? fallback
    : String(value);
}

function isValidArray(value) {
  return Array.isArray(value);
}

function normalizeData(json) {
  return {
    version: json.version || 1,
    lines: list(json.lines),
    stops: list(json.stops),
    routes: list(json.routes),
    schedules: list(json.schedules),
    scheduleConfigs: list(json.scheduleConfigs),
    traffic: list(json.traffic),
    news: list(json.news)
  };
}


/* =========================================================
   3. CHARGEMENT DU RÉSEAU
   ========================================================= */

async function loadNetworkData() {
  setFeedback(
    "feedback",
    "Chargement des données du réseau..."
  );

  try {
    const response = await fetch("./data.json", {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(`Erreur HTTP ${response.status}`);
    }

    const json = await response.json();

    if (
      !json ||
      !isValidArray(json.lines) ||
      !isValidArray(json.stops) ||
      !isValidArray(json.routes)
    ) {
      throw new Error(
        "La structure de data.json est incorrecte."
      );
    }

    data = normalizeData(json);

    validateNetwork();

    initializeApplication();

    setFeedback(
      "feedback",
      "Le réseau a été chargé avec succès.",
      "success"
    );

  } catch (error) {
    console.error(
      "Erreur de chargement du réseau :",
      error
    );

    setFeedback(
      "feedback",
      "Impossible de charger data.json. Vérifie le fichier et son format JSON.",
      "error"
    );

    notify(
      "Erreur lors du chargement des données.",
      "error"
    );
  }
}

function validateNetwork() {
  const lineIds = new Set(
    lines().map(line => String(line.id))
  );

  const stopIds = new Set(
    stops().map(stop => String(stop.id))
  );

  const invalidRoutes = routes().filter(route =>
    !lineIds.has(String(route.lineId)) ||
    routeStops(route).some(id =>
      !stopIds.has(String(id))
    )
  );

  if (invalidRoutes.length) {
    console.warn(
      "Itinéraires avec références inconnues :",
      invalidRoutes
    );
  }

  const duplicateLineIds = lines().filter(
    (line, index, array) =>
      array.findIndex(item =>
        String(item.id) === String(line.id)
      ) !== index
  );

  if (duplicateLineIds.length) {
    console.warn(
      "Identifiants de lignes en double :",
      duplicateLineIds
    );
  }

  const duplicateStopIds = stops().filter(
    (stop, index, array) =>
      array.findIndex(item =>
        String(item.id) === String(stop.id)
      ) !== index
  );

  if (duplicateStopIds.length) {
    console.warn(
      "Identifiants d'arrêts en double :",
      duplicateStopIds
    );
  }

  const invalidSchedules = schedules().filter(schedule =>
    !lineIds.has(String(schedule.lineId)) ||
    !routes().some(route =>
      String(route.id) === String(schedule.routeId) &&
      String(route.lineId) === String(schedule.lineId)
    )
  );

  if (invalidSchedules.length) {
    console.warn(
      "Horaires avec références inconnues :",
      invalidSchedules
    );
  }
}


/* =========================================================
   4. NAVIGATION
   ========================================================= */

function showPage(name) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.remove("active");
  });

  const page = $(`page-${name}`);

  if (page) {
    page.classList.add("active");
  } else {
    console.warn(`Page introuvable : page-${name}`);
  }

  document.querySelectorAll(
    ".nav-button, .mobile-nav-button"
  ).forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === name
    );
  });

  const hero = $("hero");

  if (hero) {
    hero.style.display =
      name === "home" ? "" : "none";
  }

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

function initializeNavigation() {
  $("brandLink")?.addEventListener("click", event => {
    event.preventDefault();
    showPage("home");
  });

  document.querySelectorAll("[data-page]").forEach(button => {
    button.addEventListener("click", () => {
      showPage(button.dataset.page);
    });
  });
}


/* =========================================================
   5. FAVORIS
   ========================================================= */

function loadFavorites() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(FAV_KEY) || "[]"
    );

    return Array.isArray(saved)
      ? saved.filter(id => typeof id === "string")
      : [];

  } catch (error) {
    console.warn(
      "Impossible de lire les favoris.",
      error
    );

    return [];
  }
}

function saveFavorites() {
  try {
    localStorage.setItem(
      FAV_KEY,
      JSON.stringify(favorites)
    );

  } catch (error) {
    console.warn(
      "Impossible d'enregistrer les favoris.",
      error
    );

    notify(
      "Impossible d'enregistrer les favoris.",
      "error"
    );
  }
}

function cleanFavorites() {
  favorites = unique(
    favorites.filter(id => Boolean(lineOfId(id)))
  );
}

function toggleFavorite(id) {
  if (!lineOfId(id)) return;

  if (favorites.includes(String(id))) {
    favorites = favorites.filter(
      item => item !== String(id)
    );

    notify("Ligne retirée des favoris.");

  } else {
    favorites.push(String(id));

    notify(
      "Ligne ajoutée aux favoris.",
      "success"
    );
  }

  saveFavorites();

  renderLines();
  renderFavorites();
  renderCategoryLines();
}

function lineCard(line) {
  const isFavorite = favorites.includes(
    String(line.id)
  );

  return `
    <article class="line-card">

      <div class="line-top line-card-top">

        <span
          class="line-badge"
          style="background:${esc(lineColor(line))}"
        >
          ${esc(lineNo(line))}
        </span>

        <button
          type="button"
          class="favorite favorite-button"
          data-favorite="${esc(line.id)}"
          aria-label="${
            isFavorite
              ? "Retirer des favoris"
              : "Ajouter aux favoris"
          }"
          aria-pressed="${isFavorite}"
        >
          ${isFavorite ? "★" : "☆"}
        </button>

      </div>

      <h3>${esc(lineName(line))}</h3>

      <p>${esc(line.type || "Transport")}</p>

      <p>
        ${esc(line.start || "Départ")}
        →
        ${esc(line.end || "Terminus")}
      </p>

      <button
        type="button"
        class="secondary secondary-button"
        data-open-line="${esc(line.id)}"
      >
        Consulter les horaires
      </button>

    </article>
  `;
}

function bindLineCards(area) {
  if (!area) return;

  area.querySelectorAll("[data-favorite]").forEach(button => {
    button.addEventListener("click", () => {
      toggleFavorite(button.dataset.favorite);
    });
  });

  area.querySelectorAll("[data-open-line]").forEach(button => {
    button.addEventListener("click", () => {
      const line = lineOfId(
        button.dataset.openLine
      );

      if (!line) return;

      showPage("move");
      selectLine(line);
      scrollToElement("selectedLineArea");
    });
  });
}

function renderLines() {
  const area = $("linesHome");

  if (!area) return;

  area.innerHTML = lines().length
    ? lines().map(lineCard).join("")
    : "<p>Aucune ligne disponible.</p>";

  bindLineCards(area);
}

function renderFavorites() {
  const area = $("favoritesContent");

  if (!area) return;

  const favoriteLines = lines().filter(line =>
    favorites.includes(String(line.id))
  );

  if (!favoriteLines.length) {
    area.innerHTML =
      "<p>Aucune ligne favorite pour le moment.</p>";

    return;
  }

  area.innerHTML = favoriteLines
    .map(lineCard)
    .join("");

  bindLineCards(area);
}


/* =========================================================
   6. ARRÊTS ET SÉLECTEURS
   ========================================================= */

function fillStops() {
  const fields = [
    $("departure"),
    $("arrival"),
    $("moveDeparture"),
    $("moveArrival")
  ].filter(Boolean);

  fields.forEach(field => {
    const previous = field.value;

    field.innerHTML = `
      <option value="">Choisir un arrêt</option>

      ${stops().map(stop => `
        <option value="${esc(stop.id)}">
          ${esc(stop.name)}
        </option>
      `).join("")}
    `;

    if (
      stops().some(stop =>
        String(stop.id) === String(previous)
      )
    ) {
      field.value = previous;
    }
  });
}


/* =========================================================
   7. CALENDRIER ET HORAIRES
   ========================================================= */

const CAL = {
  weekdays: "En semaine",
  saturday: "Samedi",
  sunday: "Dimanche et jours fériés"
};

function calOf(date = new Date()) {
  const day = date.getDay();

  if (day === 6) return "saturday";
  if (day === 0) return "sunday";

  return "weekdays";
}

function todayCal() {
  return calOf(new Date());
}

function toMin(time) {
  if (!time || !String(time).includes(":")) {
    return null;
  }

  const [hours, minutes] = String(time)
    .split(":")
    .map(Number);

  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(minutes) ||
    hours < 0 ||
    hours > 47 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }

  return hours * 60 + minutes;
}

function hm(minutes) {
  const value = (
    (minutes % 1440) + 1440
  ) % 1440;

  const hours = Math.floor(value / 60);
  const mins = value % 60;

  return (
    `${String(hours).padStart(2, "0")}:` +
    `${String(mins).padStart(2, "0")}`
  );
}

function generatedTrips(config, route) {
  if (config.enabled === false) {
    return [];
  }

  const start = toMin(config.start);
  const end = toMin(config.end);

  const frequency = Math.max(
    1,
    Number(config.frequency) || 10
  );

  const interval = Math.max(
    0,
    Number(config.stopInterval) || 0
  );

  if (
    start === null ||
    end === null ||
    end < start
  ) {
    return [];
  }

  const result = [];

  for (
    let time = start;
    time <= end;
    time += frequency
  ) {
    routeStops(route).forEach((stopId, index) => {
      const minutes = time + index * interval;

      result.push({
        lineId: config.lineId,
        routeId: config.routeId,
        stopId,
        time: hm(minutes),
        minutes,
        serviceType: config.serviceType
      });
    });
  }

  return result;
}

function tripsFor(
  line,
  route,
  calendar = todayCal()
) {
  const manual = schedules().filter(schedule =>
    String(schedule.lineId) === String(line.id) &&
    String(schedule.routeId) === String(route.id) &&
    norm(schedule.serviceType) === norm(calendar)
  );

  const generated = configs()
    .filter(config =>
      String(config.lineId) === String(line.id) &&
      String(config.routeId) === String(route.id) &&
      norm(config.serviceType) === norm(calendar) &&
      config.enabled !== false
    )
    .flatMap(config =>
      generatedTrips(config, route)
    );

  const combined = [...manual, ...generated];

  return combined
    .filter(trip => toMin(trip.time) !== null)
    .sort((a, b) =>
      toMin(a.time) - toMin(b.time)
    );
}

function renderSelectedSchedule() {
  const area = $("selectedSchedule");

  if (!area || !selectedLine) return;

  const calendarField = $("selectedCalendar");

  const calendar =
    calendarField?.value || todayCal();

  const routeList = lineRoutes(selectedLine);

  if (!routeList.length) {
    area.innerHTML =
      "<p>Aucun itinéraire disponible pour cette ligne.</p>";

    return;
  }

  area.innerHTML = routeList.map(route => {
    const trips = tripsFor(
      selectedLine,
      route,
      calendar
    );

    const stopsInRoute = routeStops(route);

    return `
      <section class="schedule-card">

        <h3>${esc(routeLabel(route))}</h3>

        ${route.name
          ? `<p>${esc(route.name)}</p>`
          : ""
        }

        ${
          trips.length
            ? `
              <div class="schedule-times">

                ${trips.map(trip => `
                  <span>${esc(trip.time)}</span>
                `).join("")}

              </div>
            `
            : `
              <p>
                Aucun horaire renseigné pour
                ${esc(CAL[calendar] || calendar)}.
              </p>
            `
        }

        <p class="schedule-route-stops">
          ${stopsInRoute.map(id =>
            esc(stopName(id))
          ).join(" → ")}
        </p>

      </section>
    `;
  }).join("");
}


/* =========================================================
   8. CATÉGORIES DE TRANSPORT
   ========================================================= */

function lineCategory(line) {
  const type = norm(line.type);

  if (type.includes("metro")) {
    return "metro";
  }

  if (type.includes("tram")) {
    return "tramway";
  }

  if (
    type.includes("bus") ||
    type.includes("flex")
  ) {
    return "bus";
  }

  return "other";
}

function linesForCategory(category) {
  return lines().filter(line => {
    if (lineCategory(line) !== category) {
      return false;
    }

    if (
      category !== "bus" ||
      selectedSubcategory === "all"
    ) {
      return true;
    }

    const subtype = norm(
      line.subcategory ||
      line.serviceType ||
      line.type ||
      ""
    );

    return subtype.includes(
      norm(selectedSubcategory)
    );
  });
}

function chooseCategory(category) {
  selectedCategory = category;
  selectedLine = null;
  selectedRoute = null;
  diagramRouteMode = "common";

  document.querySelectorAll("[data-category]").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.category === category
    );
  });

  setHidden(
    "busSubcategories",
    category !== "bus"
  );

  setHidden("categoryPrompt", true);
  setHidden("selectedLineArea", true);
  setHidden("flexNotice", true);

  const diagramSelect = $("diagramLine");

  if (diagramSelect) {
    diagramSelect.value = "";
  }

  renderCategoryLines();
  renderDiagramControls();
  renderDiagram();
}

function chooseSubcategory(subcategory) {
  selectedSubcategory = subcategory;

  document.querySelectorAll("[data-subcategory]").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.subcategory === subcategory
    );
  });

  setHidden(
    "flexNotice",
    subcategory !== "flex"
  );

  renderCategoryLines();
}

function renderCategoryLines() {
  const area = $("categoryLines");

  if (!area) return;

  if (!selectedCategory) {
    area.innerHTML =
      "<p>Choisis une catégorie de transport.</p>";

    return;
  }

  const available = linesForCategory(
    selectedCategory
  );

  if (!available.length) {
    area.innerHTML = `
      <p>
        Aucune ligne dans cette catégorie
        pour le moment.
      </p>
    `;

    return;
  }

  area.innerHTML = available.map(line => `
    <button
      type="button"
      class="line-choice category-line ${
        selectedLine?.id === line.id ? "active" : ""
      }"
      data-select-line="${esc(line.id)}"
      style="--line-color:${esc(lineColor(line))}"
    >

      <strong>${esc(lineNo(line))}</strong>

      <span>${esc(lineName(line))}</span>

    </button>
  `).join("");

  area.querySelectorAll("[data-select-line]").forEach(button => {
    button.addEventListener("click", () => {
      const line = lineOfId(
        button.dataset.selectLine
      );

      if (line) {
        selectLine(line);
      }
    });
  });
}


/* =========================================================
   9. SÉLECTION D'UNE LIGNE
   ========================================================= */

function selectLine(line) {
  if (!line) return;

  selectedLine = line;
  selectedRoute = null;
  diagramRouteMode = "common";

  setHidden("selectedLineArea", false);

  setText(
    "selectedLineTitle",
    `${lineNo(line)} — ${lineName(line)}`
  );

  const calendar = $("selectedCalendar");

  if (
    calendar &&
    !CAL[calendar.value]
  ) {
    calendar.value = todayCal();
  }

  document.querySelectorAll("[data-select-line]").forEach(button => {
    button.classList.toggle(
      "active",
      String(button.dataset.selectLine) === String(line.id)
    );
  });

  const diagramSelect = $("diagramLine");

  if (diagramSelect) {
    diagramSelect.value = line.id;
  }

  renderSelectedSchedule();
  renderSchematic();
  renderInterchanges();
  renderDiagramControls();
  renderDiagram();
  renderCategoryLines();
}


/* =========================================================
   10. SCHÉMA DE LIGNE
   ========================================================= */

function renderSchematic() {
  const area = $("lineSchematic");

  if (!area || !selectedLine) return;

  const routeList = lineRoutes(selectedLine);

  if (!routeList.length) {
    area.innerHTML =
      "<p>Aucun schéma disponible.</p>";

    return;
  }

  area.innerHTML = routeList.map(route => {
    const ids = routeStops(route);

    return `
      <section class="schematic-route">

        <h3>${esc(routeLabel(route))}</h3>

        <div class="schematic-stops">

          ${ids.map((id, index) => `
            <div class="schematic-stop">

              <span
                class="schematic-dot"
                style="background:${esc(lineColor(selectedLine))}"
              ></span>

              <span>${esc(stopName(id))}</span>

              ${
                index < ids.length - 1
                  ? '<span class="schematic-line"></span>'
                  : ""
              }

            </div>
          `).join("")}

        </div>

      </section>
    `;
  }).join("");
}


/* =========================================================
   11. CORRESPONDANCES
   ========================================================= */

function linesAtStop(stopId) {
  return lines().filter(line =>
    lineRoutes(line).some(route =>
      routeStops(route).some(id =>
        String(id) === String(stopId)
      )
    )
  );
}

function renderInterchanges() {
  const area = $("stopInterchanges");

  if (!area || !selectedLine) return;

  const stopIds = unique(
    lineRoutes(selectedLine).flatMap(route =>
      routeStops(route)
    )
  );

  const cards = stopIds.map(stopId => {
    const otherLines = linesAtStop(stopId)
      .filter(line =>
        String(line.id) !== String(selectedLine.id)
      );

    if (!otherLines.length) {
      return "";
    }

    return `
      <article class="interchange-card">

        <strong>${esc(stopName(stopId))}</strong>

        <p>
          Correspondance avec :
          ${otherLines.map(line =>
            esc(lineNo(line))
          ).join(", ")}
        </p>

      </article>
    `;
  }).join("");

  area.innerHTML = cards ||
    "<p>Aucune correspondance supplémentaire.</p>";
}


/* =========================================================
   12. DIAGRAMME INDÉPENDANT
   ========================================================= */

function getCommonStops(line) {
  const routeList = lineRoutes(line);

  if (!routeList.length) {
    return [];
  }

  if (routeList.length === 1) {
    return routeStops(routeList[0]);
  }

  const first = routeStops(routeList[0]);

  const otherSets = routeList
    .slice(1)
    .map(route =>
      new Set(routeStops(route).map(String))
    );

  return first.filter(id =>
    otherSets.every(set =>
      set.has(String(id))
    )
  );
}

function initializeDiagramLineSelect() {
  const select = $("diagramLine");

  if (!select) return;

  select.innerHTML = `
    <option value="">Choisir une ligne</option>

    ${lines().map(line => `
      <option value="${esc(line.id)}">
        ${esc(lineNo(line))} — ${esc(lineName(line))}
      </option>
    `).join("")}
  `;

  if (selectedLine) {
    select.value = selectedLine.id;
  }

  select.addEventListener("change", () => {
    const line = lineOfId(select.value);

    if (!line) {
      selectedLine = null;
      selectedRoute = null;
      renderDiagramControls();
      renderDiagram();
      return;
    }

    selectLine(line);
  });
}

function renderDiagramControls() {
  const controls = $("diagramControls");

  if (!controls) return;

  if (!selectedLine) {
    controls.innerHTML = "";
    return;
  }

  const routeList = lineRoutes(selectedLine);

  controls.innerHTML = `
    <button
      type="button"
      class="secondary diagram-controls-button ${
        diagramRouteMode === "common" ? "active" : ""
      }"
      data-diagram-mode="common"
    >
      Arrêts communs
    </button>

    ${routeList.map((route, index) => `
      <button
        type="button"
        class="secondary diagram-controls-button ${
          diagramRouteMode === route.id ? "active" : ""
        }"
        data-diagram-mode="${esc(route.id)}"
      >
        ${esc(routeLabel(route) || `Itinéraire ${index + 1}`)}
      </button>
    `).join("")}
  `;

  controls.querySelectorAll("[data-diagram-mode]").forEach(button => {
    button.addEventListener("click", () => {
      diagramRouteMode = button.dataset.diagramMode;

      renderDiagramControls();
      renderDiagram();
    });
  });
}

function renderDiagram() {
  const area = $("diagramStops");

  if (!area || !selectedLine) {
    if (area) {
      area.innerHTML =
        "<p>Choisis une ligne pour afficher son schéma.</p>";
    }

    return;
  }

  const routeList = lineRoutes(selectedLine);

  let stopIds = [];

  if (diagramRouteMode === "common") {
    stopIds = getCommonStops(selectedLine);
  } else {
    const route = routeList.find(item =>
      String(item.id) === String(diagramRouteMode)
    );

    if (route) {
      stopIds = routeStops(route);
    }
  }

  if (!stopIds.length) {
    area.innerHTML =
      "<p>Aucun arrêt à afficher pour cette sélection.</p>";

    return;
  }

  area.innerHTML = stopIds.map((id, index) => `
    <div class="diagram-stop">

      <span
        class="diagram-dot"
        style="background:${esc(lineColor(selectedLine))}"
      ></span>

      <span class="diagram-stop-name">
        ${esc(stopName(id))}
      </span>

      <span class="diagram-stop-number">
        ${index + 1}
      </span>

    </div>
  `).join("");

  area.style.setProperty(
    "--lc",
    lineColor(selectedLine)
  );
}

function initDiagram() {
  initializeDiagramLineSelect();
  renderDiagramControls();
}


/* =========================================================
   13. RECHERCHE D'ITINÉRAIRES
   ========================================================= */

function routeContains(route, stopId) {
  return routeStops(route).some(id =>
    String(id) === String(stopId)
  );
}

function directJourneys(departureId, arrivalId) {
  const results = [];

  lines().forEach(line => {
    lineRoutes(line).forEach(route => {
      const ids = routeStops(route).map(String);

      const start = ids.indexOf(String(departureId));
      const end = ids.indexOf(String(arrivalId));

      if (
        start !== -1 &&
        end !== -1 &&
        start < end
      ) {
        results.push({
          type: "direct",
          line,
          route,
          stops: ids.slice(start, end + 1)
        });
      }

      if (
        start !== -1 &&
        end !== -1 &&
        start > end
      ) {
        results.push({
          type: "direct",
          line,
          route,
          stops: ids.slice(end, start + 1).reverse()
        });
      }
    });
  });

  return results;
}

function transferJourneys(departureId, arrivalId) {
  const results = [];
  const seen = new Set();

  const departureRoutes = routes().filter(route =>
    routeContains(route, departureId)
  );

  const arrivalRoutes = routes().filter(route =>
    routeContains(route, arrivalId)
  );

  departureRoutes.forEach(firstRoute => {
    const firstIds = routeStops(firstRoute).map(String);

    const startIndex =
      firstIds.indexOf(String(departureId));

    if (startIndex < 0) return;

    const firstLine = lineOfId(firstRoute.lineId);

    if (!firstLine) return;

    arrivalRoutes.forEach(secondRoute => {
      const secondIds = routeStops(secondRoute).map(String);

      const secondLine = lineOfId(secondRoute.lineId);

      if (!secondLine) return;

      const endIndex =
        secondIds.indexOf(String(arrivalId));

      if (endIndex < 0) return;

      firstIds.forEach((transferId, firstIndex) => {
        if (firstIndex === startIndex) return;

        const secondIndex =
          secondIds.indexOf(transferId);

        if (secondIndex < 0) return;

        const key = [
          firstRoute.id,
          secondRoute.id,
          transferId,
          startIndex,
          endIndex
        ].join("|");

        if (seen.has(key)) return;

        seen.add(key);

        const firstStops =
          firstIds.slice(startIndex, firstIndex + 1);

        const secondStops =
          secondIds.slice(secondIndex, endIndex + 1);

        if (
          firstStops.length < 2 ||
          secondStops.length < 2
        ) {
          return;
        }

        results.push({
          type: "transfer",
          firstLine,
          firstRoute,
          secondLine,
          secondRoute,
          transferId,
          firstStops,
          secondStops
        });
      });
    });
  });

  return results;
}

function journeyCard(journey) {
  if (journey.type === "direct") {
    return `
      <article class="journey-result">

        <h3>Trajet direct</h3>

        <p>
          <strong style="color:${esc(lineColor(journey.line))}">
            ${esc(lineNo(journey.line))}
          </strong>

          — ${esc(routeLabel(journey.route))}
        </p>

        <ol>
          ${journey.stops.map(id => `
            <li>${esc(stopName(id))}</li>
          `).join("")}
        </ol>

      </article>
    `;
  }

  return `
    <article class="journey-result">

      <h3>Trajet avec correspondance</h3>

      <p>

        <strong style="color:${esc(lineColor(journey.firstLine))}">
          ${esc(lineNo(journey.firstLine))}
        </strong>

        puis

        <strong style="color:${esc(lineColor(journey.secondLine))}">
          ${esc(lineNo(journey.secondLine))}
        </strong>

      </p>

      <p>
        Correspondance à :
        <strong>${esc(stopName(journey.transferId))}</strong>
      </p>

      <p>
        ${journey.firstStops
          .map(id => esc(stopName(id)))
          .join(" → ")}
      </p>

      <p>
        ${journey.secondStops
          .map(id => esc(stopName(id)))
          .join(" → ")}
      </p>

      <small>
        Vérifie séparément les horaires des deux lignes.
      </small>

    </article>
  `;
}

function renderJourney(
  departureId,
  arrivalId,
  targetId
) {
  const area = $(targetId);

  if (!area) return;

  if (!departureId || !arrivalId) {
    area.innerHTML =
      "<p>Choisis un arrêt de départ et un arrêt d'arrivée.</p>";

    return;
  }

  if (String(departureId) === String(arrivalId)) {
    area.innerHTML =
      "<p>Le départ et l'arrivée doivent être différents.</p>";

    return;
  }

  const direct = directJourneys(
    departureId,
    arrivalId
  );

  const transfers = transferJourneys(
    departureId,
    arrivalId
  );

  const results = [...direct, ...transfers];

  if (!results.length) {
    area.innerHTML =
      "<p>Aucun itinéraire trouvé entre ces deux arrêts.</p>";

    return;
  }

  area.innerHTML = `
    <h3>
      ${results.length} itinéraire(s) trouvé(s)
    </h3>

    ${results.map(journeyCard).join("")}
  `;
}


/* =========================================================
   14. RECHERCHE DE LIGNES
   ========================================================= */

function renderLineSearchResults(matching, area) {
  if (!area) return;

  if (!matching.length) {
    area.innerHTML =
      "<p>Aucune ligne trouvée.</p>";

    return;
  }

  area.innerHTML = matching
    .map(lineCard)
    .join("");

  bindLineCards(area);
}

function searchLines(query) {
  const value = norm(query);

  if (!value) {
    return lines();
  }

  return lines().filter(line =>
    norm(lineNo(line)).includes(value) ||
    norm(lineName(line)).includes(value) ||
    norm(line.type).includes(value) ||
    norm(line.subcategory).includes(value) ||
    norm(line.serviceType).includes(value) ||
    norm(line.start).includes(value) ||
    norm(line.end).includes(value)
  );
}


/* =========================================================
   15. TRAFIC ET ACTUALITÉS
   ========================================================= */

function renderTraffic(targetId) {
  const area = $(targetId);

  if (!area) return;

  if (!traffic().length) {
    area.innerHTML =
      "<p>Aucune perturbation signalée sur le réseau.</p>";

    return;
  }

  area.innerHTML = traffic().map(item => `
    <article class="traffic-card">

      <strong>
        ${esc(
          item.title ||
          item.line ||
          "Information trafic"
        )}
      </strong>

      <p>
        ${esc(
          item.description ||
          item.message ||
          ""
        )}
      </p>

      ${
        item.date
          ? `<small>${esc(item.date)}</small>`
          : ""
      }

    </article>
  `).join("");
}

function renderNews() {
  const area = $("newsContent");

  if (!area) return;

  if (!news().length) {
    area.innerHTML =
      "<p>Aucune actualité pour le moment.</p>";

    return;
  }

  area.innerHTML = news().map(item => `
    <article class="news-card">

      <h3>${esc(item.title || "Actualité")}</h3>

      <p>
        ${esc(
          item.description ||
          item.content ||
          ""
        )}
      </p>

      ${
        item.date
          ? `<small>${esc(item.date)}</small>`
          : ""
      }

    </article>
  `).join("");
}


/* =========================================================
   16. PLAN DU RÉSEAU
   ========================================================= */

function coordinate(value) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number)
    ? number
    : null;
}

function renderMap(boxId, legendId) {
  const area = $(boxId);
  const legend = $(legendId);

  if (!area) return;

  const drawableRoutes = routes().filter(route =>
    routeStops(route).length >= 2
  );

  const paths = drawableRoutes.map(route => {
    const line = lineOfId(route.lineId);

    if (!line) return "";

    const points = routeStops(route)
      .map(id => {
        const stop = stopOfId(id);

        if (!stop) return null;

        const x = coordinate(stop.mapX);
        const y = coordinate(stop.mapY);

        if (x === null || y === null) {
          return null;
        }

        return `${x},${y}`;
      })
      .filter(Boolean);

    if (points.length < 2) {
      return "";
    }

    return `
      <polyline
        points="${points.join(" ")}"
        fill="none"
        stroke="${esc(lineColor(line))}"
        stroke-width="8"
        stroke-linecap="round"
        stroke-linejoin="round"
        opacity=".88"
      />
    `;
  }).join("");

  const stationPoints = stops().map(stop => {
    const x = coordinate(stop.mapX);
    const y = coordinate(stop.mapY);

    if (x === null || y === null) {
      return "";
    }

    return `
      <g>

        <circle
          cx="${x}"
          cy="${y}"
          r="9"
          fill="#fff"
          stroke="#183b65"
          stroke-width="3"
        />

        <text
          x="${x + 12}"
          y="${y - 12}"
          font-size="16"
          fill="#142b49"
        >
          ${esc(stop.name)}
        </text>

      </g>
    `;
  }).join("");

  if (!paths.trim() && !stationPoints.trim()) {
    area.innerHTML = `
      <p>
        Le plan n'est pas encore disponible.
        Vérifie les coordonnées mapX et mapY
        des arrêts dans data.json.
      </p>
    `;

  } else {
    area.innerHTML = `
      <svg
        viewBox="0 0 1200 760"
        role="img"
        aria-label="Plan du réseau LEGO Ville Mobilités"
      >

        ${paths}
        ${stationPoints}

      </svg>
    `;
  }

  if (legend) {
    legend.innerHTML = lines().map(line => `
      <span class="map-legend-item">

        <i style="background:${esc(lineColor(line))}"></i>

        ${esc(lineNo(line))}
        — ${esc(line.type || "")}

      </span>
    `).join("");
  }
}


/* =========================================================
   17. RACCOURCIS ET AFFICHAGE
   ========================================================= */

function showJourney() {
  showPage("home");
  scrollToElement("journeyForm");
}

function showMap() {
  showPage("move");
  scrollToElement("moveMap");
}

function showTraffic() {
  showPage("move");
  scrollToElement("moveTraffic");
}

function openLineSchedules() {
  showPage("move");

  if (selectedLine) {
    scrollToElement("selectedLineArea");
  } else {
    scrollToElement("categoryLines");
  }
}

function showDiagram() {
  showPage("move");

  const diagram = $("independentDiagram");

  if (diagram) {
    diagram.hidden = false;
    scrollToElement("independentDiagram");
  }
}


/* =========================================================
   18. SERVICES ET FONCTIONNALITÉS
   ========================================================= */

function featureMessage(feature) {
  const messages = {

    accessibilite:
      "Retrouve ici les informations sur l'accessibilité du réseau LEGO Ville Mobilités. Cette rubrique sera complétée prochainement.",

    objets:
      "La rubrique objets trouvés permettra de consulter les objets signalés sur le réseau.",

    contact:
      "La rubrique contact permettra de transmettre une question ou une remarque au réseau.",

    billet:
      "La rubrique billetterie sera complétée prochainement.",

    abonnements:
      "Les informations sur les abonnements seront disponibles prochainement.",

    tickets:
      "La rubrique billetterie sera complétée prochainement.",

    services:
      "Cette fonctionnalité sera disponible prochainement.",

    flex:
      "LEGO Ville Flexi : le service de minibus destiné aux rues étroites sera présenté ici lorsqu'il sera ajouté au réseau."
  };

  const message =
    messages[feature] ||
    "Cette fonctionnalité sera bientôt disponible.";

  const target =
    ["billet", "abonnements", "tickets"].includes(feature)
      ? "ticketFeedback"
      : "serviceFeedback";

  setFeedback(target, message);
}


/* =========================================================
   19. ACTIONS DES BOUTONS
   ========================================================= */

function initializeActions() {
  document.querySelectorAll("[data-action]").forEach(button => {
    button.addEventListener("click", () => {
      const action = button.dataset.action;

      const actions = {

        "go-move": () => {
          showPage("move");
        },

        journey: showJourney,

        "open-schedules": openLineSchedules,

        map: showMap,

        traffic: showTraffic,

        diagram: showDiagram,

        "open-flex": () => {
          featureMessage("flex");
        }

      };

      if (actions[action]) {
        actions[action]();
      } else {
        console.warn(
          `Action inconnue : ${action}`
        );
      }
    });
  });

  document.querySelectorAll("[data-feature]").forEach(button => {
    button.addEventListener("click", () => {
      featureMessage(button.dataset.feature);
    });
  });
}


/* =========================================================
   20. FORMULAIRES ET RECHERCHES
   ========================================================= */

function setMode(mode) {
  journeyMode = mode;

  $("routeTab")?.classList.toggle(
    "active",
    mode === "route"
  );

  $("timeTab")?.classList.toggle(
    "active",
    mode === "time"
  );

  setHidden("depField", mode !== "route");
  setHidden("arrField", mode !== "route");
  setHidden("searchField", mode !== "time");

  const form = $("journeyForm");

  if (form) {
    form.dataset.mode = mode;
  }
}

function initializeForms() {
  $("routeTab")?.addEventListener("click", () => {
    setMode("route");
  });

  $("timeTab")?.addEventListener("click", () => {
    setMode("time");
  });

  $("journeyForm")?.addEventListener("submit", event => {
    event.preventDefault();

    if (journeyMode === "route") {
      renderJourney(
        $("departure")?.value,
        $("arrival")?.value,
        "searchResults"
      );

      return;
    }

    const query =
      $("timetableSearch")?.value || "";

    const matching = searchLines(query);

    renderLineSearchResults(
      matching,
      $("searchResults")
    );
  });

  $("moveSearchButton")?.addEventListener("click", () => {
    renderJourney(
      $("moveDeparture")?.value,
      $("moveArrival")?.value,
      "moveResults"
    );
  });

  $("selectedCalendar")?.addEventListener(
    "change",
    renderSelectedSchedule
  );

  $("timetableSearch")?.addEventListener("input", event => {
    if (journeyMode !== "time") return;

    const matching = searchLines(event.target.value);

    renderLineSearchResults(
      matching,
      $("searchResults")
    );
  });
}


/* =========================================================
   21. CATÉGORIES
   ========================================================= */

function initializeCategories() {
  document.querySelectorAll("[data-category]").forEach(button => {
    button.addEventListener("click", () => {
      chooseCategory(button.dataset.category);
    });
  });

  document.querySelectorAll("[data-subcategory]").forEach(button => {
    button.addEventListener("click", () => {
      chooseSubcategory(button.dataset.subcategory);
    });
  });
}


/* =========================================================
   22. ANNÉE DU PIED DE PAGE
   ========================================================= */

function initializeYear() {
  const year = $("year");

  if (year) {
    year.textContent = new Date().getFullYear();
  }
}


/* =========================================================
   23. INITIALISATION GÉNÉRALE
   ========================================================= */

function initializeApplication() {
  if (applicationInitialized) {
    console.warn(
      "L'application est déjà initialisée."
    );
    return;
  }

  applicationInitialized = true;

  initializeYear();
  initializeNavigation();
  initializeActions();
  initializeForms();
  initializeCategories();

  fillStops();

  cleanFavorites();
  saveFavorites();

  renderLines();
  renderFavorites();

  renderTraffic("trafficHome");
  renderTraffic("trafficMove");

  renderNews();

  renderMap("mapHome", "legendHome");
  renderMap("mapMove", "legendMove");

  initDiagram();

  renderCategoryLines();

  setHidden("categoryPrompt", false);
  setHidden("selectedLineArea", true);
  setHidden("flexNotice", true);
  setHidden("busSubcategories", true);
  setHidden("independentDiagram", true);

  const diagramStops = $("diagramStops");

  if (diagramStops) {
    diagramStops.innerHTML =
      "<p>Choisis une ligne pour afficher son schéma.</p>";
  }

  setMode("route");

  console.log(
    "LEGO Ville Mobilités est prêt.",
    {
      version: data.version,
      lignes: lines().length,
      arrêts: stops().length,
      itinéraires: routes().length,
      horaires: schedules().length,
      configurationsHoraires: configs().length,
      favoris: favorites.length
    }
  );
}


/* =========================================================
   24. DÉMARRAGE
   ========================================================= */

document.addEventListener(
  "DOMContentLoaded",
  loadNetworkData,
  { once: true }
);
