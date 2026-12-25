
"use strict";

/* LEGO VILLE MOBILITÉS
   Application principale
   Les données du réseau sont chargées depuis data.json.
*/

const FAVORITES_KEY = "legoVilleFavoriteLines_v1";

let DATA = {
  lines: [],
  stops: [],
  routes: [],
  schedules: [],
  traffic: [],
  news: []
};

let selectedLine = null;
let selectedCategory = null;
let selectedSubcategory = null;
let selectedDirection = "Aller";
let selectedDays = "semaine";

const $ = id => document.getElementById(id);

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function favoritesGet() {
  try {
    return JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
  } catch {
    return [];
  }
}

function favoritesSave(ids) {
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(ids));
}

function lineById(id) {
  return DATA.lines.find(line => line.id === id);
}

function stopById(id) {
  return DATA.stops.find(stop => stop.id === id);
}

function lineColor(line) {
  return line?.color || "#174b91";
}

function lineStops(line, direction = "Aller") {
  const route = DATA.routes.find(item =>
    item.lineId === line.id &&
    item.direction.toLowerCase() === direction.toLowerCase()
  );

  if (route) {
    return route.stopIds.map(stopById).filter(Boolean);
  }

  const other = DATA.routes.find(item => item.lineId === line.id);
  if (other) return other.stopIds.map(stopById).filter(Boolean);

  return DATA.stops.filter(stop => stop.lineIds?.includes(line.id));
}

function lineSchedules(line, direction, days) {
  return DATA.schedules.filter(item =>
    item.lineId === line.id &&
    item.direction.toLowerCase() === direction.toLowerCase() &&
    item.days === days
  );
}

function lineCard(line) {
  const favorite = favoritesGet().includes(line.id);

  return `
    <article class="card line-card" style="border-top-color:${escapeHTML(lineColor(line))}">
      <div class="line-card-top">
        <span class="line-number" style="background:${escapeHTML(lineColor(line))}">
          ${escapeHTML(line.number)}
        </span>
        <button class="favorite-button" data-favorite="${escapeHTML(line.id)}">
          ${favorite ? "★ Favori" : "☆ Ajouter"}
        </button>
      </div>
      <h2>${escapeHTML(line.name)}</h2>
      <p>${escapeHTML(line.type)} · ${escapeHTML(line.start)} → ${escapeHTML(line.end)}</p>
      <p>${escapeHTML(line.description || "Ligne du réseau LEGO Ville.")}</p>
      <div class="line-actions">
        <button class="secondary" data-select-line="${escapeHTML(line.id)}">Horaires</button>
        <button class="secondary" data-diagram-line="${escapeHTML(line.id)}">Schéma</button>
      </div>
    </article>
  `;
}

function renderLines() {
  $("linesHome").innerHTML = DATA.lines.map(lineCard).join("");
  renderFavorites();
}

function renderFavorites() {
  const ids = favoritesGet();
  const lines = DATA.lines.filter(line => ids.includes(line.id));

  $("favoritesContent").innerHTML = lines.length
    ? lines.map(lineCard).join("")
    : `<div class="notice">Vous n'avez pas encore de ligne favorite.</div>`;
}

function toggleFavorite(id) {
  let ids = favoritesGet();

  if (ids.includes(id)) {
    ids = ids.filter(item => item !== id);
  } else {
    ids.push(id);
  }

  favoritesSave(ids);
  renderLines();
  renderCategoryLines();
}

function renderStopOptions() {
  $("stopsList").innerHTML = DATA.stops.map(stop =>
    `<option value="${escapeHTML(stop.name)}"></option>`
  ).join("");
}

function renderCategories() {
  document.querySelectorAll("[data-category]").forEach(button => {
    button.addEventListener("click", () => {
      selectedCategory = button.dataset.category;
      selectedSubcategory = null;

      document.querySelectorAll("[data-category]").forEach(item =>
        item.classList.toggle("active", item === button)
      );

      $("categoryPrompt").textContent =
        `Mode sélectionné : ${selectedCategory}. Choisissez une ligne.`;

      $("busSubcategories").classList.toggle("hidden", selectedCategory !== "bus");
      $("flexNotice").classList.add("hidden");

      renderCategoryLines();
    });
  });

  document.querySelectorAll("[data-subcategory]").forEach(button => {
    button.addEventListener("click", () => {
      selectedSubcategory = button.dataset.subcategory;

      document.querySelectorAll("[data-subcategory]").forEach(item =>
        item.classList.toggle("active", item === button)
      );

      $("flexNotice").classList.toggle("hidden", selectedSubcategory !== "flex");
      renderCategoryLines();
    });
  });
}

function renderCategoryLines() {
  let lines = DATA.lines;

  if (selectedCategory) {
    lines = lines.filter(line =>
      line.type.toLowerCase() === selectedCategory.toLowerCase()
    );
  }

  if (selectedCategory === "bus" && selectedSubcategory) {
    lines = lines.filter(line =>
      (line.subcategory || "urbain").toLowerCase() === selectedSubcategory
    );
  }

  $("categoryLines").innerHTML = lines.length
    ? lines.map(lineCard).join("")
    : `<div class="notice">Aucune ligne ne correspond à ce choix.</div>`;
}

function selectLine(id) {
  selectedLine = lineById(id);
  if (!selectedLine) return;

  selectedDirection = "Aller";
  selectedDays = "semaine";

  renderSelectedLine();
  $("diagramLine").value = id;
  renderDiagram();
}

function renderSelectedLine() {
  if (!selectedLine) return;

  const line = selectedLine;
  const stops = lineStops(line, selectedDirection);
  const schedules = lineSchedules(line, selectedDirection, selectedDays);

  $("selectedLineArea").innerHTML = `
    <h2>
      <span class="line-number" style="background:${escapeHTML(lineColor(line))}">
        ${escapeHTML(line.number)}
      </span>
      ${escapeHTML(line.name)}
    </h2>
    <p>${escapeHTML(line.type)} · ${escapeHTML(line.start)} → ${escapeHTML(line.end)}</p>
    <p>${escapeHTML(line.description || "")}</p>

    <h3>Parcours ${escapeHTML(selectedDirection)}</h3>
    <ol>${stops.map(stop => `<li>${escapeHTML(stop.name)}</li>`).join("")}</ol>

    <div class="schedule-controls">
      <button data-direction="Aller" class="${selectedDirection === "Aller" ? "active" : ""}">Aller</button>
      <button data-direction="Retour" class="${selectedDirection === "Retour" ? "active" : ""}">Retour</button>
    </div>

    <div class="schedule-controls">
      <button data-days="semaine" class="${selectedDays === "semaine" ? "active" : ""}">Lundi–Vendredi</button>
      <button data-days="samedi" class="${selectedDays === "samedi" ? "active" : ""}">Samedi</button>
      <button data-days="dimanche" class="${selectedDays === "dimanche" ? "active" : ""}">Dimanche et fêtes</button>
    </div>

    ${renderScheduleTable(schedules, stops)}
  `;

  $("selectedLineArea").querySelectorAll("[data-direction]").forEach(button => {
    button.addEventListener("click", () => {
      selectedDirection = button.dataset.direction;
      renderSelectedLine();
      renderDiagram();
    });
  });

  $("selectedLineArea").querySelectorAll("[data-days]").forEach(button => {
    button.addEventListener("click", () => {
      selectedDays = button.dataset.days;
      renderSelectedLine();
    });
  });
}

function renderScheduleTable(schedules, stops) {
  if (!schedules.length) {
    return `<div class="notice">Aucun horaire renseigné pour cette période.</div>`;
  }

  const orderedStops = stops.length ? stops : DATA.stops;

  const trips = [...new Set(schedules.map(item => item.tripId))];

  return `
    <h3>Horaires</h3>
    <div style="overflow:auto">
      <table class="schedule-table">
        <thead>
          <tr>
            <th>Arrêt</th>
            ${trips.map(trip => `<th>${escapeHTML(trip)}</th>`).join("")}
          </tr>
        </thead>
        <tbody>
          ${orderedStops.map(stop => `
            <tr>
              <td>${escapeHTML(stop.name)}</td>
              ${trips.map(trip => {
                const entry = schedules.find(item =>
                  item.tripId === trip && item.stopId === stop.id
                );
                return `<td>${escapeHTML(entry?.time || "—")}</td>`;
              }).join("")}
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderDiagram() {
  const id = $("diagramLine").value;
  const line = lineById(id);

  if (!line) {
    $("independentDiagram").innerHTML = `<p>Choisissez une ligne.</p>`;
    return;
  }

  const stops = lineStops(line, "Aller");

  $("independentDiagram").innerHTML = `
    <h3 style="color:${escapeHTML(lineColor(line))}">${escapeHTML(line.number)} — ${escapeHTML(line.name)}</h3>
    ${stops.map((stop, index) => `
      <div class="diagram-stop" style="border-left-color:${escapeHTML(lineColor(line))}">
        <strong>${index + 1}</strong>
        <span>${escapeHTML(stop.name)}<br><small>${escapeHTML(stop.place || "")}</small></span>
      </div>
    `).join("")}
  `;
}

function renderDiagramOptions() {
  $("diagramLine").innerHTML = DATA.lines.map(line =>
    `<option value="${escapeHTML(line.id)}">${escapeHTML(line.number)} — ${escapeHTML(line.name)}</option>`
  ).join("");

  $("diagramLine").addEventListener("change", renderDiagram);
  renderDiagram();
}

function renderMap(containerId, legendId) {
  const width = 800;
  const height = 420;

  const linesSVG = DATA.routes.map(route => {
    const line = lineById(route.lineId);
    if (!line) return "";

    const stops = route.stopIds.map(stopById).filter(Boolean);
    const points = stops.map(stop =>
      `${stop.mapX ?? 50},${stop.mapY ?? 50}`
    ).join(" ");

    return `
      <polyline points="${points}" fill="none" stroke="${escapeHTML(lineColor(line))}"
        stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
    `;
  }).join("");

  const stopsSVG = DATA.stops.map(stop => `
    <circle cx="${stop.mapX ?? 50}" cy="${stop.mapY ?? 50}" r="8" fill="#fff"
      stroke="#103568" stroke-width="3"/>
    <text x="${(stop.mapX ?? 50) + 10}" y="${(stop.mapY ?? 50) - 10}"
      font-size="12" fill="#142b49">${escapeHTML(stop.name)}</text>
  `).join("");

  $(containerId).innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Plan du réseau">
      ${linesSVG}${stopsSVG}
    </svg>
  `;

  $(legendId).innerHTML = DATA.lines.map(line => `
    <div class="legend-item">
      <span class="legend-color" style="background:${escapeHTML(lineColor(line))}"></span>
      <span>${escapeHTML(line.number)} — ${escapeHTML(line.name)}</span>
    </div>
  `).join("");
}

function renderTraffic() {
  const html = DATA.traffic.length
    ? DATA.traffic.map(item => `
      <article class="traffic-entry">
        <h3>${escapeHTML(item.title)}</h3>
        <p>${escapeHTML(item.description)}</p>
        <span class="status ${item.status === "Perturbation" ? "warning" : ""}">
          ${escapeHTML(item.status)}
        </span>
      </article>
    `).join("")
    : `<div class="notice">Aucune perturbation signalée sur le réseau.</div>`;

  $("trafficHome").innerHTML = html;
  $("trafficMove").innerHTML = html;
}

function renderNews() {
  $("newsContent").innerHTML = DATA.news.length
    ? DATA.news.map(item => `
      <article class="news-entry">
        <h3>${escapeHTML(item.title)}</h3>
        <p>${escapeHTML(item.description)}</p>
        <small>${escapeHTML(item.date || "")}</small>
      </article>
    `).join("")
    : `<div class="notice">Aucune actualité pour le moment.</div>`;
}

function findStop(value) {
  const normalized = value.trim().toLowerCase();
  return DATA.stops.find(stop => stop.name.toLowerCase() === normalized);
}

function findRoute(departure, arrival) {
  const dep = findStop(departure);
  const arr = findStop(arrival);

  if (!dep || !arr) {
    return { error: "Sélectionnez deux arrêts présents dans le réseau." };
  }

  if (dep.id === arr.id) {
    return { error: "Le départ et l'arrivée sont identiques." };
  }

  for (const route of DATA.routes) {
    const depIndex = route.stopIds.indexOf(dep.id);
    const arrIndex = route.stopIds.indexOf(arr.id);

    if (depIndex !== -1 && arrIndex !== -1 && depIndex < arrIndex) {
      const line = lineById(route.lineId);
      return {
        line,
        stops: route.stopIds.slice(depIndex, arrIndex + 1).map(stopById),
        direction: route.direction
      };
    }
  }

  for (const route of DATA.routes) {
    const depIndex = route.stopIds.indexOf(arr.id);
    const arrIndex = route.stopIds.indexOf(dep.id);

    if (depIndex !== -1 && arrIndex !== -1 && depIndex < arrIndex) {
      const line = lineById(route.lineId);
      return {
        line,
        stops: route.stopIds.slice(depIndex, arrIndex + 1).reverse().map(stopById),
        direction: "Retour"
      };
    }
  }

  return { error: "Aucun trajet direct trouvé entre ces deux arrêts." };
}

function showJourneyResult(containerId, departure, arrival) {
  const result = findRoute(departure, arrival);

  if (result.error) {
    $(containerId).innerHTML = `<div class="notice">${escapeHTML(result.error)}</div>`;
    return;
  }

  $(containerId).innerHTML = `
    <div class="result-card">
      <h3>Itinéraire proposé</h3>
      <p><strong>Ligne ${escapeHTML(result.line.number)}</strong> — ${escapeHTML(result.line.name)}</p>
      <p>${escapeHTML(departure)} → ${escapeHTML(arrival)}</p>
      <p>Arrêts à parcourir : ${result.stops.map(stop => escapeHTML(stop.name)).join(" → ")}</p>
      <button class="secondary" data-select-line="${escapeHTML(result.line.id)}">Voir les horaires</button>
    </div>
  `;
}

function renderServices() {
  document.querySelectorAll("[data-service]").forEach(button => {
    button.addEventListener("click", () => {
      const service = button.dataset.service;
      const messages = {
        accessibilite: "Les informations d'accessibilité sont à consulter dans les fiches des lignes et des arrêts.",
        objets: "Pour un objet trouvé ou perdu, contactez le service voyageurs du réseau LEGO Ville.",
        contact: "Contact réseau : contact@legoville-mobilites.example (adresse fictive)."
      };

      $("serviceFeedback").textContent = messages[service] || "Service indisponible.";
    });
  });

  document.querySelectorAll("[data-ticket]").forEach(button => {
    button.addEventListener("click", () => {
      const messages = {
        billet: "Billet occasionnel : informations et tarifs à compléter selon les règles de votre réseau fictif.",
        abonnements: "Abonnements : informations et tarifs à compléter selon les règles de votre réseau fictif."
      };

      $("ticketFeedback").textContent = messages[button.dataset.ticket] || "";
    });
  });
}

function showPage(id) {
  document.querySelectorAll(".page").forEach(page =>
    page.classList.toggle("active", page.id === id)
  );

  document.querySelectorAll("[data-page]").forEach(button =>
    button.classList.toggle("active", button.dataset.page === id)
  );

  window.location.hash = id;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderNavigation() {
  document.querySelectorAll("[data-page]").forEach(button => {
    button.addEventListener("click", () => showPage(button.dataset.page));
  });

  document.querySelectorAll("[data-action]").forEach(button => {
    button.addEventListener("click", () => {
      const target = button.dataset.action === "map" ? "mapMove" : "trafficMove";
      showPage("deplacements");
      setTimeout(() => $(target).scrollIntoView({ behavior: "smooth" }), 100);
    });
  });

  const hash = window.location.hash.replace("#", "");
  if (["accueil", "deplacements", "services", "billets"].includes(hash)) {
    showPage(hash);
  }
}

function renderEvents() {
  document.addEventListener("click", event => {
    const favoriteButton = event.target.closest("[data-favorite]");
    if (favoriteButton) {
      toggleFavorite(favoriteButton.dataset.favorite);
      return;
    }

    const lineButton = event.target.closest("[data-select-line]");
    if (lineButton) {
      selectLine(lineButton.dataset.selectLine);
      showPage("deplacements");
      $("selectedLineArea").scrollIntoView({ behavior: "smooth" });
      return;
    }

    const diagramButton = event.target.closest("[data-diagram-line]");
    if (diagramButton) {
      $("diagramLine").value = diagramButton.dataset.diagramLine;
      renderDiagram();
      showPage("deplacements");
      $("independentDiagram").scrollIntoView({ behavior: "smooth" });
    }
  });

  $("journeyForm").addEventListener("submit", event => {
    event.preventDefault();
    showJourneyResult("searchResults", $("depField").value, $("arrField").value);
  });

  $("moveSearchButton").addEventListener("click", () => {
    showJourneyResult("moveResults", $("moveDeparture").value, $("moveArrival").value);
  });
}

async function init() {
  $("year").textContent = new Date().getFullYear();

  try {
    const response = await fetch("./data.json");

    if (!response.ok) {
      throw new Error("Impossible de charger data.json");
    }

    DATA = await response.json();

    DATA.lines ||= [];
    DATA.stops ||= [];
    DATA.routes ||= [];
    DATA.schedules ||= [];
    DATA.traffic ||= [];
    DATA.news ||= [];

    renderStopOptions();
    renderLines();
    renderCategories();
    renderDiagramOptions();
    renderMap("mapHome", "legendHome");
    renderMap("mapMove", "legendMove");
    renderTraffic();
    renderNews();
    renderServices();
    renderNavigation();
    renderEvents();
  } catch (error) {
    console.error(error);
    document.querySelector("main").insertAdjacentHTML(
      "afterbegin",
      `<div class="notice">Erreur de chargement des données. Vérifiez que data.json est bien présent et contient du JSON valide.</div>`
    );
  }
}

init();
