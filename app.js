
"use strict";

/* =========================================================
   LEGO VILLE MOBILITÉS
   APP.JS — ESPACE VOYAGEUR

   Fichiers :
   - index.html
   - style.css
   - App.js
   - data.json

   CATÉGORIES AUTOMATIQUES :
   F = BUS FLEX
   T = TRAMWAY
   M = MÉTRO

   DONNÉES :
   1. legoVilleMobilitesData_v2 (localStorage)
   2. data.json (secours)

   Les lignes peuvent fonctionner en boucle,
   indépendamment de leur catégorie.
   ========================================================= */


/* =========================================================
   1. OUTILS GÉNÉRAUX
   ========================================================= */

const $ = id => document.getElementById(id);

const el = (tag, cls, txt) => {
 const n = document.createElement(tag);

 if (cls) n.className = cls;
 if (txt !== undefined) n.textContent = txt;

 return n;
};

const listen = (id, event, callback) => {
 const node = $(id);
 if (node) node.addEventListener(event, callback);
};

if ($("year")) {
 $("year").textContent = new Date().getFullYear();
}

let data = {};

const DATA_KEY = "legoVilleMobilitesData_v2";
const LEGACY_DATA_KEY = "legoVilleMobilitesData_v1";

const list = k => Array.isArray(data[k]) ? data[k] : [];

const lines = () => list("lines");
const stops = () => list("stops");
const routes = () => list("routes");
const schedules = () => list("schedules");
const configs = () => list("scheduleConfigs");

const norm = s => String(s || "")
 .normalize("NFD")
 .replace(/[\u0300-\u036f]/g, "")
 .toLowerCase()
 .trim()
 .replace(/\s+/g, " ");

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
 "&": "&amp;",
 "<": "&lt;",
 ">": "&gt;",
 '"': "&quot;",
 "'": "&#39;"
}[c]));

const lineNo = l => String(l.number ?? l.name ?? "Ligne");
const lineName = l => String(l.name ?? lineNo(l));

const color = l =>
 /^#[0-9a-f]{6}$/i.test(l?.color || "")
  ? l.color
  : "#174b91";

const stopName = id =>
 stops().find(s => String(s.id) === String(id))?.name || "Arrêt supprimé";

const lineOfId = id =>
 lines().find(l => String(l.id) === String(id));

const lineRoutes = l =>
 routes().filter(r => String(r.lineId) === String(l.id));

const routeStops = r =>
 Array.isArray(r?.stopIds) ? r.stopIds.map(String) : [];

const routeLabel = r =>
 r.direction || r.name || "Parcours";


/* =========================================================
   2. CALENDRIERS ET HORAIRES
   ========================================================= */

const CAL = {
 weekdays: "Semaine",
 saturday: "Samedi",
 "sunday-holiday": "Dimanche et jours fériés",
 custom: "Autres jours"
};

function calOf(s) {
 if (CAL[s.serviceType]) return s.serviceType;

 const d = s.days || [];

 if (
  d.length &&
  d.every(x =>
   ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi"].includes(x)
  )
 ) return "weekdays";

 if (d.length === 1 && d[0] === "Samedi") return "saturday";
 if (d.length === 1 && d[0] === "Dimanche") return "sunday-holiday";

 return "custom";
}

function todayCal() {
 const d = new Date().getDay();

 if (d === 6) return "saturday";
 if (d === 0) return "sunday-holiday";

 return "weekdays";
}

const toMin = t => {
 const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || ""));
 return m ? +m[1] * 60 + +m[2] : 99999;
};

const hm = m => {
 m = ((m % 1440) + 1440) % 1440;

 return String(Math.floor(m / 60)).padStart(2, "0")
  + ":" + String(m % 60).padStart(2, "0");
};

const nowMin = () =>
 new Date().getHours() * 60 + new Date().getMinutes();


/* Génération des horaires */

function generatedTrips(route, c) {
 const start = toMin(c.start);
 const end = toMin(c.end);
 const freq = Math.max(1, +c.frequency || 10);
 const interval = Math.max(0, +c.stopInterval || 2);
 const ids = routeStops(route);
 const out = [];

 if (start >= 99999 || end < start || ids.length < 2) {
  return out;
 }

 for (let dep = start; dep <= end; dep += freq) {
  const times = {};
  const timesByIndex = [];

  ids.forEach((id, i) => {
   const time = hm(dep + i * interval);

   times[id] = time;
   timesByIndex[i] = time;
  });

  out.push({
   start: dep,
   times,
   timesByIndex,
   route,
   config: c
  });
 }

 return out;
}


/* Récupération des horaires d'un parcours */

function tripsFor(line, route, calendar) {
 let out = [];

 configs()
  .filter(c =>
   String(c.lineId) === String(line.id) &&
   String(c.routeId) === String(route.id) &&
   c.enabled !== false &&
   calOf(c) === calendar
  )
  .forEach(c => {
   out.push(...generatedTrips(route, c));
  });

 const manual = schedules().filter(s =>
  String(s.lineId) === String(line.id) &&
  String(s.routeId) === String(route.id) &&
  calOf(s) === calendar &&
  s.tripId
 );

 const groups = {};

 manual.forEach(s => {
  (groups[s.tripId] = groups[s.tripId] || []).push(s);
 });

 Object.entries(groups).forEach(([tripId, recs]) => {
  const times = {};
  const timesByIndex = [];

  recs.forEach(s => {
   times[String(s.stopId)] = s.time;

   if (Number.isInteger(+s.stopIndex)) {
    timesByIndex[+s.stopIndex] = s.time;
   }
  });

  const first = Object.values(times)
   .map(toMin)
   .sort((a, b) => a - b)[0];

  if (first < 99999) {
   out.push({
    start: first,
    times,
    timesByIndex,
    route,
    manual: true
   });
  }
 });

 return out.sort((a, b) => a.start - b.start);
}


/* Heure d'un arrêt dans un trajet */

function tripTimeAt(trip, route, index) {
 const ids = routeStops(route);
 const id = ids[index];

 if (id === undefined) return null;

 if (
  trip.timesByIndex &&
  trip.timesByIndex[index]
 ) {
  return trip.timesByIndex[index];
 }

 return trip.times?.[String(id)] || null;
}


/* =========================================================
   3. CATÉGORIES DE TRANSPORT
   ========================================================= */

/*
   RÈGLES AUTOMATIQUES :

   F1, F2, F3... = Bus Flex
   T1, T2, T3... = Tramway
   M1, M2, M3... = Métro

   Les autres lignes utilisent leur type dans les données.
*/

function lineCategory(l) {
 const number = norm(l.number || l.name || "");
 const type = norm(l.type);

 const sub = String(
  l.subtype ||
  l.busType ||
  l.category ||
  ""
 ).trim();

 const text = type + " " + norm(sub);

 if (/^f/.test(number)) {
  return {
   category: "Bus",
   sub: "Flex"
  };
 }

 if (/^t/.test(number)) {
  return {
   category: "Tramway",
   sub: ""
  };
 }

 if (/^m/.test(number)) {
  return {
   category: "Métro",
   sub: ""
  };
 }

 if (/flex|transport a la demande|demande/.test(text)) {
  return {
   category: "Bus",
   sub: "Flex"
  };
 }

 if (/navette/.test(text)) {
  return {
   category: "Navette",
   sub: ""
  };
 }

 if (/metro/.test(type)) {
  return {
   category: "Métro",
   sub: ""
  };
 }

 if (/tramway|tram/.test(type)) {
  return {
   category: "Tramway",
   sub: ""
  };
 }

 if (type.includes("bus")) {
  if (/regulier/.test(text)) {
   return {
    category: "Bus",
    sub: "Régulier"
   };
  }

  if (/urbain/.test(text)) {
   return {
    category: "Bus",
    sub: "Urbain"
   };
  }

  return {
   category: "Bus",
   sub: sub
  };
 }

 return {
  category: String(l.type || "").trim() || "Autres",
  sub: ""
 };
}


const isShuttle = l =>
 lineCategory(l).category === "Navette";

const isFlex = l =>
 lineCategory(l).category === "Bus" &&
 lineCategory(l).sub === "Flex";


function typeLabel(l) {
 if (isFlex(l)) return "Bus Flex";
 if (isShuttle(l)) return "Navette urbaine";

 const category = lineCategory(l).category;

 if (category === "Métro") return "Métro";
 if (category === "Tramway") return "Tramway";
 if (category === "Bus") return "Bus";

 return l.type || "Transport";
}


/* =========================================================
   4. DÉTECTION DES LIGNES EN BOUCLE
   ========================================================= */

const flagEnabled = value =>
 value === true ||
 ["true", "oui", "1", "yes"].includes(norm(value));


function lineIsLoop(line) {
 if (!line) return false;

 const declared = [
  line.isLoop,
  line.loop,
  line.circular
 ].some(flagEnabled);

 if (declared) return true;

 return !!norm(line.start) &&
  norm(line.start) === norm(line.end);
}


function isLoop(r) {
 if (!r) return false;

 const l = lineOfId(r.lineId);

 const declared = [
  r.isLoop,
  r.loop,
  r.circular
 ].some(flagEnabled);

 if (declared) return true;

 if (lineIsLoop(l)) return true;

 const ids = routeStops(r);

 return ids.length > 2 &&
  ids[0] === ids[ids.length - 1];
}


/* Affichage des arrêts */

function displayStops(r) {
 const ids = routeStops(r);

 if (
  isLoop(r) &&
  ids.length > 1 &&
  ids[0] !== ids[ids.length - 1]
 ) {
  return [...ids, ids[0]];
 }

 return ids;
}


const rotate = (ids, k) => {
 if (!ids.length) return [];

 const start = ((k % ids.length) + ids.length) % ids.length;

 return [...ids.slice(start), ...ids.slice(0, start)];
};


/* =========================================================
   5. NAVIGATION
   ========================================================= */

function showPage(name) {
 document.querySelectorAll(".page").forEach(p => {
  p.classList.remove("active");
 });

 $("page-" + name)?.classList.add("active");

 document.querySelectorAll(
  ".nav-button,.mobile-nav-button"
 ).forEach(b => {
  b.classList.toggle("active", b.dataset.page === name);
 });

 if ($("hero")) {
  $("hero").style.display = name === "home" ? "block" : "none";
 }

 window.scrollTo({
  top: 0,
  behavior: "smooth"
 });
}


listen("brandLink", "click", e => {
 e.preventDefault();
 showPage("home");
});


document.querySelectorAll(
 ".nav-button,.mobile-nav-button"
).forEach(b => {
 b.addEventListener("click", () => {
  showPage(b.dataset.page);
 });
});


/* =========================================================
   6. FAVORIS
   ========================================================= */

const FAV_KEY = "legoVilleFavoriteLines_v1";

function favorites() {
 try {
  const a = JSON.parse(localStorage.getItem(FAV_KEY) || "[]");
  return Array.isArray(a) ? a : [];
 } catch (e) {
  return [];
 }
}


function toggleFav(l) {
 let a = favorites();
 const id = String(l.id);

 a = a.includes(id)
  ? a.filter(x => x !== id)
  : [...a, id];

 try {
  localStorage.setItem(FAV_KEY, JSON.stringify(a));
 } catch (e) {
  console.warn("Impossible d'enregistrer les favoris.", e);
 }

 renderLines();
 renderFav();
}


function lineCard(l) {
 const c = el("article", "line-card");
 const top = el("div", "line-top");

 const b = el("span", "line-badge", lineNo(l));
 b.style.background = color(l);

 const h = el("div", "line-heading");

 const terminus = [l.start, l.end]
  .filter(Boolean)
  .join(" → ");

 const loopText = lineRoutes(l).some(isLoop)
  ? " · Ligne circulaire"
  : "";

 h.append(
  el("h3", "", lineName(l)),
  el(
   "p",
   "",
   typeLabel(l) +
   (terminus ? " · " + terminus : "") +
   loopText
  )
 );

 const on = favorites().includes(String(l.id));

 const f = el(
  "button",
  "favorite" + (on ? " on" : ""),
  on ? "★" : "☆"
 );

 f.type = "button";
 f.title = "Ajouter ou retirer des favoris";

 f.addEventListener("click", () => {
  toggleFav(l);
 });

 top.append(b, h, f);
 c.append(top);

 const rs = lineRoutes(l);

 if (rs.length) {
  const wrap = el("div", "branches");

  rs.forEach(r => {
   const d = el("div", "branch");
   d.style.borderColor = color(l);

   d.append(
    el(
     "strong",
     "",
     routeLabel(r) + (isLoop(r) ? " · Boucle" : "")
    ),
    el(
     "div",
     "",
     displayStops(r).map(stopName).join(" → ")
    )
   );

   wrap.append(d);
  });

  c.append(wrap);
 }

 const btn = el("button", "secondary", "Voir les horaires");

 btn.addEventListener("click", () => {
  selectLine(l);
 });

 c.append(btn);

 return c;
}


function renderLines() {
 const c = $("linesHome");
 if (!c) return;

 c.replaceChildren();

 if (!lines().length) {
  c.append(el("div", "empty", "Aucune ligne publiée."));
 } else {
  lines().forEach(l => c.append(lineCard(l)));
 }
}


function renderFav() {
 const c = $("favoritesContent");
 if (!c) return;

 c.replaceChildren();

 const a = lines().filter(l =>
  favorites().includes(String(l.id))
 );

 if (!a.length) {
  c.append(
   el(
    "div",
    "empty",
    "Clique sur l'étoile d'une ligne pour l'ajouter ici."
   )
  );
 } else {
  a.forEach(l => c.append(lineCard(l)));
 }
}


/* =========================================================
   7. ARRÊTS
   ========================================================= */

function fillStops() {
 [
  "departure",
  "arrival",
  "moveDeparture",
  "moveArrival"
 ].forEach(id => {
  const s = $(id);
  if (!s) return;

  const old = s.value;

  s.replaceChildren();

  const o = el("option", "", "Choisir un arrêt…");
  o.value = "";
  s.append(o);

  stops().forEach(x => {
   const a = el("option", "", x.name);
   a.value = String(x.id);
   s.append(a);
  });

  if ([...s.options].some(o => o.value === old)) {
   s.value = old;
  }
 });
}


/* =========================================================
   8. TRAFIC ET NOUVEAUTÉS
   ========================================================= */

function renderTraffic(id) {
 const c = $(id);
 if (!c) return;

 c.replaceChildren();

 if (!list("traffic").length) {
  c.append(el("div", "empty", "Aucune perturbation renseignée."));
  return;
 }

 list("traffic").forEach(t => {
  const x = el("article", "entry");
  const type = t.type || "Information";

  x.append(
   el(
    "span",
    "tag" +
     (
      type === "Perturbation"
       ? " red"
       : type === "Retour à la normale"
        ? " green"
        : ""
     ),
    type
   ),
   el("br", ""),
   el("strong", "", t.title || "Information trafic"),
   el("p", "", t.text || t.description || "")
  );

  c.append(x);
 });
}


function renderNews() {
 const c = $("newsContent");
 if (!c) return;

 c.replaceChildren();

 if (!list("news").length) {
  c.append(el("div", "empty", "Aucune nouveauté renseignée."));
 }

 list("news").forEach(n => {
  const x = el("article", "entry");

  x.append(
   el("strong", "", n.title || "Nouveauté"),
   el("p", "", n.text || n.description || "")
  );

  c.append(x);
 });
}


/* =========================================================
   9. PLAN GÉNÉRAL
   ========================================================= */

function renderMap(boxId, legendId) {
 const box = $(boxId);
 const leg = $(legendId);

 if (!box || !leg) return;

 box.replaceChildren();
 leg.replaceChildren();

 const rs = routes().filter(r =>
  lineOfId(r.lineId) && routeStops(r).length >= 2
 );

 if (!rs.length) {
  box.append(
   el(
    "div",
    "empty",
    "Le plan apparaîtra avec les lignes enregistrées."
   )
  );
  return;
 }

 const used = [];

 rs.forEach(r => {
  displayStops(r).forEach(id => {
   if (
    stops().some(s => String(s.id) === id) &&
    !used.includes(id)
   ) {
    used.push(id);
   }
  });
 });

 const pos = {};

 const known = v =>
  v !== null &&
  v !== "" &&
  Number.isFinite(+v);

 used.forEach(id => {
  const s = stops().find(x => String(x.id) === id);

  if (known(s.mapX) && known(s.mapY)) {
   pos[id] = {
    x: +s.mapX,
    y: +s.mapY,
    name: s.name
   };
  }
 });

 used.forEach((id, i) => {
  if (pos[id]) return;

  const near = [];

  rs.forEach(r => {
   const ids = displayStops(r);
   const k = ids.indexOf(id);

   if (k < 0) return;

   [ids[k - 1], ids[k + 1]].forEach(n => {
    if (pos[n]) near.push(pos[n]);
   });
  });

  const avg = key =>
   near.reduce((t, p) => t + p[key], 0) / near.length;

  const stop = stops().find(x => String(x.id) === id);

  pos[id] = {
   x: near.length ? avg("x") : 130 + (i % 5) * 230,
   y: near.length ? avg("y") : 130 + Math.floor(i / 5) * 145,
   name: stop?.name || "Arrêt"
  };
 });

 const count = {};

 rs.forEach(r => {
  routeStops(r).forEach(id => {
   (count[id] = count[id] || new Set()).add(String(r.lineId));
  });
 });

 let svg =
  '<svg viewBox="0 0 1200 760" role="img" aria-label="Plan du réseau">';

 rs.forEach(r => {
  const pts = displayStops(r)
   .filter(id => pos[id])
   .map(id => pos[id]);

  const l = lineOfId(r.lineId);

  svg += '<path d="' +
   pts.map((p, i) =>
    (i ? "L" : "M") + p.x + " " + p.y
   ).join(" ") +
   '" fill="none" stroke="' + esc(color(l)) +
   '" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>';

 });

 Object.entries(pos).forEach(([id, p]) => {
  const inter = count[id] && count[id].size > 1;
  const stopLines = count[id] ? [...count[id]] : [];

  const stopColor = stopLines.length
   ? color(lineOfId(stopLines[0]))
   : "#174b91";

  svg +=
   '<g transform="translate(' + p.x + ',' + p.y + ')">' +
   '<circle r="' + (inter ? 13 : 8) +
   '" fill="#fff" stroke="' +
   (inter ? "#17365f" : esc(stopColor)) +
   '" stroke-width="' + (inter ? 5 : 3) + '"/>' +
   (inter ? '<circle r="5" fill="#ffd84d"/>' : "") +
   '<text y="26" text-anchor="middle" font-size="13" font-weight="bold" fill="#173b69" stroke="#fff" stroke-width="4" paint-order="stroke">' +
   esc(p.name) +
   '</text></g>';
 });

 box.innerHTML = svg + "</svg>";

 [...new Set(rs.map(r => String(r.lineId)))]
  .map(lineOfId)
  .filter(Boolean)
  .forEach(l => {
   const s = el("span", "");
   const i = document.createElement("i");

   i.style.background = color(l);

   s.append(
    i,
    document.createTextNode(
     lineNo(l) + " · " + lineName(l)
    )
   );

   leg.append(s);
  });
}


/* =========================================================
   10. HORAIRES : CATÉGORIES
   ========================================================= */

let selectedCategory = null;
let selectedSubcategory = null;
let selectedLine = null;


function linesForCategory() {
 return lines().filter(l => {
  const c = lineCategory(l);

  return c.category === selectedCategory &&
   (
    !selectedSubcategory ||
    norm(c.sub) === norm(selectedSubcategory)
   );
 });
}


function syncCategoryButtons() {
 const add = (boxId, cls, key, value, action) => {
  const box = $(boxId);
  if (!box) return;

  if (
   [...box.children].some(b =>
    norm(b.dataset[key]) === norm(value)
   )
  ) return;

  const b = el("button", cls, value);

  b.type = "button";
  b.dataset[key] = value;

  b.addEventListener("click", () => action(value));

  box.append(b);
 };

 lines().forEach(l => {
  const c = lineCategory(l);

  add(
   "categoryButtons",
   "category-button",
   "category",
   c.category,
   chooseCategory
  );

  if (c.category === "Bus" && c.sub) {
   add(
    "busSubcategories",
    "subcategory-button",
    "subcategory",
    c.sub,
    chooseSubcategory
   );
  }
 });
}


function chooseCategory(category) {
 selectedCategory = category;
 selectedSubcategory = null;
 selectedLine = null;

 document.querySelectorAll("[data-category]").forEach(b => {
  b.classList.toggle(
   "active",
   b.dataset.category === category
  );
 });

 if ($("busSubcategories")) {
  $("busSubcategories").hidden = category !== "Bus";
 }

 document.querySelectorAll("[data-subcategory]").forEach(b => {
  b.classList.remove("active");
 });

 if ($("flexNotice")) {
  $("flexNotice").hidden = true;
 }

 if ($("selectedLineArea")) {
  $("selectedLineArea").hidden = true;
 }

 if ($("categoryPrompt")) {
  $("categoryPrompt").hidden = false;
 }

 $("categoryLines")?.replaceChildren();

 renderCategoryLines();
}


function updateFlexNotice() {
 const notice = $("flexNotice");
 if (!notice) return;

 const flex = selectedSubcategory === "Flex";

 notice.hidden = !flex;

 const description = notice.querySelector(".description");

 if (description) {
  description.hidden = lines().some(l => isFlex(l));
 }
}


function chooseSubcategory(sub) {
 selectedSubcategory = sub;
 selectedLine = null;

 document.querySelectorAll("[data-subcategory]").forEach(b => {
  b.classList.toggle(
   "active",
   norm(b.dataset.subcategory) === norm(sub)
  );
 });

 if ($("selectedLineArea")) {
  $("selectedLineArea").hidden = true;
 }

 updateFlexNotice();
 renderCategoryLines();
}


function renderCategoryLines() {
 const c = $("categoryLines");
 if (!c) return;

 c.replaceChildren();

 const a = linesForCategory();

 if ($("categoryPrompt")) {
  $("categoryPrompt").hidden = a.length > 0;
 }

 if (!a.length) {
  if ($("categoryPrompt")) {
   $("categoryPrompt").textContent =
    "Aucune ligne n'est actuellement enregistrée dans cette catégorie.";
  }
  return;
 }

 a.forEach(l => {
  const b = el(
   "button",
   "line-choice" +
    (
     selectedLine && selectedLine.id === l.id
      ? " active"
      : ""
    )
  );

  b.type = "button";

  const badge = el("span", "line-badge", lineNo(l));
  badge.style.background = color(l);

  b.append(
   badge,
   el("span", "", lineName(l))
  );

  b.addEventListener("click", () => {
   selectLine(l);
  });

  c.append(b);
 });
}


/* =========================================================
   11. SÉLECTION D'UNE LIGNE
   ========================================================= */

function selectLine(l) {
 if (!l) return;

 showPage("move");

 const found = lineCategory(l);

 selectedCategory = found.category;
 selectedSubcategory = found.sub || null;
 selectedLine = l;

 document.querySelectorAll("[data-category]").forEach(b => {
  b.classList.toggle(
   "active",
   b.dataset.category === selectedCategory
  );
 });

 if ($("busSubcategories")) {
  $("busSubcategories").hidden = selectedCategory !== "Bus";
 }

 document.querySelectorAll("[data-subcategory]").forEach(b => {
  b.classList.toggle(
   "active",
   norm(b.dataset.subcategory) === norm(selectedSubcategory)
  );
 });

 updateFlexNotice();
 renderCategoryLines();

 if ($("selectedLineArea")) {
  $("selectedLineArea").hidden = false;
 }

 if ($("selectedLineTitle")) {
  $("selectedLineTitle").textContent =
   "Ligne " + lineNo(l) + " — " + lineName(l);
 }

 if ($("selectedCalendar")) {
  $("selectedCalendar").value = todayCal();
 }

 renderSelectedSchedule();
 renderSchematic();

 if ($("diagramLine")) {
  $("diagramLine").value = String(l.id);
 }

 diagramRouteMode = String(lineRoutes(l)[0]?.id || "common");

 renderDiagram();

 $("moveSchedules")?.scrollIntoView({
  behavior: "smooth"
 });
}


/* =========================================================
   12. HORAIRES DE LA LIGNE SÉLECTIONNÉE
   ========================================================= */

function renderSelectedSchedule() {
 const c = $("selectedSchedule");
 if (!c) return;

 c.replaceChildren();

 if (!selectedLine) return;

 const rs = lineRoutes(selectedLine);

 if (!rs.length) {
  c.append(
   el("div", "empty", "Aucun parcours enregistré pour cette ligne.")
  );
  return;
 }

 rs.forEach(r => {
  const box = el("article", "entry");

  box.append(
   el(
    "strong",
    "",
    routeLabel(r) + (isLoop(r) ? " · Ligne circulaire" : "")
   )
  );

  const trips = tripsFor(
   selectedLine,
   r,
   $("selectedCalendar")?.value || todayCal()
  );

  if (!trips.length) {
   box.append(
    el(
     "p",
     "",
     "Aucun horaire configuré pour ce parcours et ce calendrier."
    )
   );
  } else {
   box.append(
    el(
     "p",
     "",
     trips.length + " départs générés · Premier départ " +
     hm(trips[0].start) +
     " · Dernier départ " +
     hm(trips[trips.length - 1].start)
    )
   );

   const nav = el("div", "timenav");

   const first = el("button", "", "|◀");
   const prev = el("button", "", "◀");
   const next = el("button", "", "▶");
   const last = el("button", "", "▶|");
   const time = el("input", "");

   time.type = "time";

   let idx = 0;

   const timeline = el("div", "tl");
   timeline.style.setProperty("--lc", color(selectedLine));

   function draw() {
    const t = trips[idx];

    if (!t) return;

    time.value = hm(t.start);
    timeline.replaceChildren();

    const shownIds = displayStops(r);
    const originalIds = routeStops(r);

    shownIds.forEach((id, i) => {
     let v = tripTimeAt(t, r, i);

     if (
      isLoop(r) &&
      i === originalIds.length &&
      originalIds.length > 1
     ) {
      const interval = +t.config?.stopInterval || 2;
      v = hm(t.start + originalIds.length * interval);
     }

     const item = el("div", "tl-item" + (v ? "" : " off"));

     item.append(
      el("strong", "", stopName(id)),
      el("div", "tl-time", v || "—")
     );

     timeline.append(item);
    });

    first.disabled = prev.disabled = idx === 0;
    next.disabled = last.disabled = idx === trips.length - 1;
   }

   first.onclick = () => {
    idx = 0;
    draw();
   };

   prev.onclick = () => {
    idx = Math.max(0, idx - 1);
    draw();
   };

   next.onclick = () => {
    idx = Math.min(trips.length - 1, idx + 1);
    draw();
   };

   last.onclick = () => {
    idx = trips.length - 1;
    draw();
   };

   time.onchange = () => {
    const m = toMin(time.value);
    const i = trips.findIndex(t => t.start >= m);

    idx = i < 0 ? trips.length - 1 : i;
    draw();
   };

   nav.append(first, prev, time, next, last);

   box.append(nav, timeline);

   draw();
  }

  c.append(box);
 });
}


/* =========================================================
   13. SCHÉMA DE LA LIGNE
   ========================================================= */

function renderSchematic() {
 const c = $("lineSchematic");
 const inter = $("stopInterchanges");

 if (!c || !inter) return;

 c.replaceChildren();
 inter.replaceChildren();

 if (!selectedLine) return;

 const rs = lineRoutes(selectedLine);

 if (!rs.length) {
  c.append(
   el("div", "empty", "Aucun parcours à afficher.")
  );
  return;
 }

 const routeSelect = el("select", "sched-bar");

 rs.forEach(r => {
  const o = el(
   "option",
   "",
   routeLabel(r) + (isLoop(r) ? " · Boucle" : "")
  );

  o.value = String(r.id);
  routeSelect.append(o);
 });

 const routeBox = el("div", "");
 routeBox.append(routeSelect);
 c.append(routeBox);

 function draw() {
  c.querySelectorAll(".schematic-stop").forEach(x => x.remove());

  const r =
   rs.find(x => String(x.id) === routeSelect.value) || rs[0];

  displayStops(r).forEach(id => {
   const b = el("button", "schematic-stop");

   b.style.setProperty("--line-color", color(selectedLine));

   b.append(
    el("span", "stop-dot-label", stopName(id))
   );

   b.addEventListener("click", () => {
    showInterchanges(id);
   });

   c.append(b);
  });

  inter.replaceChildren();

  inter.append(
   el(
    "p",
    "description",
    "Sélectionne un arrêt sur le schéma pour afficher ses correspondances."
   )
  );
 }

 routeSelect.addEventListener("change", draw);

 draw();
}


function linesAtStop(stopId) {
 return lines().filter(l =>
  lineRoutes(l).some(r =>
   routeStops(r).includes(String(stopId))
  )
 );
}


function showInterchanges(stopId) {
 const box = $("stopInterchanges");
 if (!box) return;

 box.replaceChildren();

 box.append(
  el("h4", "", "Correspondances à " + stopName(stopId))
 );

 const others = linesAtStop(stopId).filter(l =>
  !selectedLine || String(l.id) !== String(selectedLine.id)
 );

 if (!others.length) {
  box.append(
   el(
    "p",
    "description",
    "Aucune autre ligne enregistrée à cet arrêt."
   )
  );
  return;
 }

 const wrap = el("div", "interchange-list");

 others.forEach(l => {
  const b = el("button", "interchange-button");
  const badge = el("span", "line-badge", lineNo(l));

  badge.style.background = color(l);

  b.append(
   badge,
   el("span", "", lineName(l))
  );

  b.addEventListener("click", () => {
   selectLine(l);
  });

  wrap.append(b);
 });

 box.append(wrap);
}


/* =========================================================
   14. ÉVÉNEMENTS DES CATÉGORIES
   ========================================================= */

document.querySelectorAll("[data-category]").forEach(b => {
 b.addEventListener("click", () => {
  chooseCategory(b.dataset.category);
 });
});

document.querySelectorAll("[data-subcategory]").forEach(b => {
 b.addEventListener("click", () => {
  chooseSubcategory(b.dataset.subcategory);
 });
});

listen("selectedCalendar", "change", renderSelectedSchedule);


/* =========================================================
   15. SCHÉMA INDÉPENDANT DES LIGNES
   ========================================================= */

let diagramRouteMode = "common";


function getCommonStops(line) {
 const rs = lineRoutes(line);
 const unique = [];
 const signatures = new Set();

 rs.forEach(r => {
  const ids = routeStops(r);
  const signature = [...ids].sort().join("|");

  if (!signatures.has(signature)) {
   signatures.add(signature);
   unique.push(r);
  }
 });

 if (!unique.length) return [];
 if (unique.length === 1) return displayStops(unique[0]);

 return routeStops(unique[0]).filter(id =>
  unique.every(r => routeStops(r).includes(id))
 );
}


function renderDiagram() {
 const select = $("diagramLine");
 const controls = $("diagramControls");
 const container = $("diagramStops");

 if (!select || !controls || !container) return;

 const line = lines().find(l =>
  String(l.id) === select.value
 );

 controls.replaceChildren();
 container.replaceChildren();

 if (!line) {
  container.append(
   el("div", "empty", "Choisis une ligne pour afficher son schéma.")
  );
  return;
 }

 const rs = lineRoutes(line);

 if (!rs.length) {
  container.append(
   el("div", "empty", "Aucun parcours enregistré pour cette ligne.")
  );
  return;
 }

 const isT3 = lineNo(line).toUpperCase() === "T3";

 function addControl(label, mode) {
  const button = el(
   "button",
   diagramRouteMode === mode ? "active" : "",
   label
  );

  button.type = "button";

  button.addEventListener("click", () => {
   diagramRouteMode = mode;
   renderDiagram();
  });

  controls.append(button);
 }

 if (isT3) {
  addControl("Tronc commun", "common");
 }

 rs.forEach((r, i) => {
  addControl(
   (r.direction || r.name || "Parcours " + (i + 1)) +
    (isLoop(r) ? " · Boucle" : ""),
   String(r.id)
  );
 });

 let displayedStops = [];

 if (isT3 && diagramRouteMode === "common") {
  displayedStops = getCommonStops(line);
 } else {
  const chosen =
   rs.find(r => String(r.id) === diagramRouteMode) || rs[0];

  displayedStops = displayStops(chosen);
 }

 if (!displayedStops.length) {
  container.append(
   el("div", "empty", "Aucun arrêt commun trouvé.")
  );
  return;
 }

 container.style.setProperty("--lc", color(line));

 if (isT3 && diagramRouteMode === "common") {
  container.append(
   el(
    "p",
    "description",
    "Tronc commun : arrêts présents sur les différentes branches de la T3."
   )
  );
 }

 displayedStops.forEach(id => {
  const stop = stops().find(s => String(s.id) === String(id));
  if (!stop) return;

  const item = el("div", "diagram-stop");
  const button = el("button", "", stop.name);
  const detail = el("small", "", "Voir les correspondances");

  button.type = "button";

  button.addEventListener("click", () => {
   const existing = [
    ...item.querySelectorAll(".diagram-correspondences")
   ].find(p => p.parentElement === item);

   if (existing) {
    existing.remove();
    return;
   }

   const serving = linesAtStop(id);
   const panel = el("div", "diagram-correspondences");

   panel.dataset.stopId = String(id);

   panel.append(
    el("strong", "", "Lignes desservant cet arrêt")
   );

   if (!serving.length) {
    panel.append(
     el("p", "description", "Aucune correspondance enregistrée.")
    );
   } else {
    const badges = el("div", "");

    serving.forEach(other => {
     const badge = el("span", "line-badge", lineNo(other));
     badge.style.background = color(other);
     badges.append(badge);
    });

    panel.append(badges);
   }

   item.append(panel);
  });

  item.append(button, detail);
  container.append(item);
 });
}


function initDiagram() {
 const select = $("diagramLine");
 if (!select) return;

 select.replaceChildren();

 lines().forEach(l => {
  const option = el(
   "option",
   "",
   lineNo(l) + " — " + typeLabel(l)
  );

  option.value = String(l.id);
  select.append(option);
 });

 const t3 = lines().find(l =>
  lineNo(l).toUpperCase() === "T3"
 );

 if (t3) {
  select.value = String(t3.id);
  diagramRouteMode = "common";
 } else if (select.options.length) {
  diagramRouteMode = String(select.options[0].value);
 }

 select.addEventListener("change", () => {
  const line = lines().find(l =>
   String(l.id) === select.value
  );

  if (line && lineNo(line).toUpperCase() === "T3") {
   diagramRouteMode = "common";
  } else {
   diagramRouteMode = String(
    lineRoutes(line || {})[0]?.id || "common"
   );
  }

  renderDiagram();
 });

 renderDiagram();
}


/* =========================================================
   16. RECHERCHE D'ITINÉRAIRE
   ========================================================= */

function routePathFrom(startId, route) {
 const ids = routeStops(route);
 const index = ids.indexOf(String(startId));

 if (index < 0) return [];

 if (!isLoop(route)) {
  return ids.slice(index);
 }

 return [
  ...ids.slice(index),
  ...ids.slice(0, index),
  ids[index]
 ];
}


function routeCanReach(a, b, route) {
 const path = routePathFrom(a, route);

 if (!path.length) return false;

 return path.slice(1).includes(String(b));
}


function routeSegment(a, b, route) {
 const path = routePathFrom(a, route);
 const index = path.indexOf(String(b));

 if (index < 0) return [];

 return path.slice(0, index + 1);
}


function getRouteTimeAtPosition(trip, route, position) {
 const ids = routeStops(route);
 const count = ids.length;

 if (!count) return null;

 const lap = Math.floor(position / count);
 const index = position % count;

 const original = tripTimeAt(trip, route, index);

 if (!original) return null;

 if (lap === 0) return original;

 const interval = +trip.config?.stopInterval || 2;

 return hm(toMin(original) + lap * count * interval);
}


function renderJourney(a, b, targetId) {
 const container = $(targetId);
 if (!container) return;

 container.replaceChildren();

 const startId = String(a);
 const endId = String(b);

 const direct = routes().filter(r =>
  lineOfId(r.lineId) &&
  routeCanReach(startId, endId, r)
 );

 let directCount = 0;

 direct.forEach(r => {
  const line = lineOfId(r.lineId);
  if (!line) return;

  const box = el("article", "entry");

  const segment = routeSegment(startId, endId, r);
  const startPosition = 0;
  const arrivalPosition = segment.length - 1;

  const trips = tripsFor(line, r, todayCal())
   .map(t => {
    const departure = getRouteTimeAtPosition(
     t,
     r,
     startPosition
    );

    const arrival = getRouteTimeAtPosition(
     t,
     r,
     arrivalPosition
    );

    return {
     trip: t,
     departure,
     arrival
    };
   })
   .filter(t =>
    t.departure &&
    t.arrival &&
    toMin(t.departure) >= nowMin()
   );

  box.append(
   el(
    "strong",
    "",
    "Ligne " + lineNo(line) +
    " · " + routeLabel(r) +
    (isLoop(r) ? " · Boucle" : "")
   )
  );

  box.append(
   el(
    "p",
    "",
    trips.length
     ? "Prochains départs : " +
       trips.slice(0, 3).map(t =>
        t.departure + " → " + t.arrival
       ).join(" · ")
     : "Parcours direct trouvé, mais aucun départ restant aujourd'hui dans les horaires."
   )
  );

  if (isLoop(r)) {
   box.append(
    el(
     "p",
     "description",
     "Le trajet suit la boucle jusqu'à l'arrêt demandé."
    )
   );
  }

  box.append(
   el(
    "p",
    "description",
    segment.map(stopName).join(" → ")
   )
  );

  container.append(box);
  directCount++;
 });


 /* Recherche avec une correspondance */

 const found = [];
 const seen = new Set();

 routes().forEach(r1 => {
  const line1 = lineOfId(r1.lineId);
  if (!line1) return;

  const firstPath = routePathFrom(startId, r1);

  if (!firstPath.length) return;

  routes().forEach(r2 => {
   const line2 = lineOfId(r2.lineId);

   if (!line2 || String(r1.id) === String(r2.id)) return;

   const secondPath = routePathFrom(endId, r2);

   if (!secondPath.length) return;

   const possibleTransfers = firstPath.slice(1);

   possibleTransfers.forEach(stopId => {
    if (!secondPath.includes(String(stopId))) return;

    const key =
     String(r1.id) + "|" +
     String(r2.id) + "|" +
     String(stopId);

    if (seen.has(key)) return;

    seen.add(key);

    found.push({
     r1,
     r2,
     line1,
     line2,
     stopId
    });
   });
  });
 });


 if (directCount && found.length) {
  container.append(
   el(
    "p",
    "description",
    "Autres possibilités avec correspondance :"
   )
  );
 }

 found.slice(0, 3).forEach(f => {
  const box = el("article", "entry");

  box.append(
   el(
    "strong",
    "",
    "Ligne " + lineNo(f.line1) +
    " puis ligne " + lineNo(f.line2)
   )
  );

  box.append(
   el(
    "p",
    "",
    "Prendre la ligne " + lineNo(f.line1) +
    ", puis changer à " + stopName(f.stopId) +
    " pour rejoindre la ligne " + lineNo(f.line2) + "."
   )
  );

  box.append(
   el(
    "p",
    "description",
    "Correspondance identifiée à partir des parcours enregistrés. Les horaires des deux lignes ne sont pas encore coordonnés."
   )
  );

  container.append(box);
 });

 if (!directCount && !found.length) {
  container.append(
   el(
    "div",
    "empty",
    "Aucun trajet trouvé entre ces deux arrêts avec les parcours enregistrés."
   )
  );
 }
}


/* =========================================================
   17. ACTIONS ET RACCOURCIS
   ========================================================= */

function showJourney() {
 showPage("move");

 $("moveJourney")?.scrollIntoView({
  behavior: "smooth"
 });
}

function showMap() {
 showPage("move");

 $("moveMap")?.scrollIntoView({
  behavior: "smooth"
 });
}

function showTraffic() {
 showPage("move");

 $("moveTraffic")?.scrollIntoView({
  behavior: "smooth"
 });
}

function openLineSchedules() {
 showPage("move");

 $("moveSchedules")?.scrollIntoView({
  behavior: "smooth"
 });
}


function showDiagram() {
 showPage("move");

 if ($("independentDiagram")) {
  $("independentDiagram").hidden = false;

  $("independentDiagram").scrollIntoView({
   behavior: "smooth"
  });
 }
}


function featureMessage(name) {
 const target =
  $("page-tickets")?.classList.contains("active")
   ? "ticketFeedback"
   : "serviceFeedback";

 const feedback = $(target);
 if (!feedback) return;

 feedback.textContent =
  name +
  " : cette fonctionnalité sera disponible dans une prochaine version de LEGO Ville Mobilités.";

 feedback.style.display = "block";
}


/* Boutons d'action */

document.querySelectorAll("[data-action]").forEach(button => {
 button.addEventListener("click", () => {
  switch (button.dataset.action) {
   case "go-move":
    showPage("move");
    break;

   case "journey":
    showJourney();
    break;

   case "open-schedules":
    openLineSchedules();
    break;

   case "map":
    showMap();
    break;

   case "traffic":
    showTraffic();
    break;

   case "diagram":
    showDiagram();
    break;

   case "open-flex":
    showPage("move");
    chooseCategory("Bus");
    chooseSubcategory("Flex");

    $("moveSchedules")?.scrollIntoView({
     behavior: "smooth"
    });
    break;
  }
 });
});


document.querySelectorAll("[data-feature]").forEach(button => {
 button.addEventListener("click", () => {
  featureMessage(button.dataset.feature);
 });
});


/* =========================================================
   18. FORMULAIRE DE RECHERCHE DE L'ACCUEIL
   ========================================================= */

let mode = "route";


function setMode(m) {
 mode = m;

 if ($("routeTab")) {
  $("routeTab").classList.toggle("active", m === "route");
 }

 if ($("timeTab")) {
  $("timeTab").classList.toggle("active", m === "time");
 }

 if ($("depField")) {
  $("depField").hidden = m !== "route";
 }

 if ($("arrField")) {
  $("arrField").hidden = m !== "route";
 }

 if ($("searchField")) {
  $("searchField").hidden = m !== "time";
 }

 if ($("searchButton")) {
  $("searchButton").textContent =
   m === "route"
    ? "Rechercher un itinéraire"
    : "Afficher les horaires";
 }

 $("searchResults")?.replaceChildren();

 if ($("feedback")) {
  $("feedback").style.display = "none";
 }
}


listen("routeTab", "click", () => setMode("route"));
listen("timeTab", "click", () => setMode("time"));


listen("journeyForm", "submit", e => {
 e.preventDefault();

 const feedback = $("feedback");
 $("searchResults")?.replaceChildren();

 if (mode === "time") {
  const query = norm($("timetableSearch")?.value);

  const line = lines().find(l =>
   norm(lineNo(l)) === query ||
   norm(lineName(l)) === query
  );

  if (line) {
   selectLine(line);
  } else if (feedback) {
   feedback.textContent =
    "Aucune ligne trouvée. Vérifie le numéro ou le nom saisi.";

   feedback.style.display = "block";
  }

  return;
 }

 const a = $("departure")?.value;
 const b = $("arrival")?.value;

 if (!a || !b) {
  if (feedback) {
   feedback.textContent = "Choisis un départ et une arrivée.";
  }
 } else if (a === b) {
  if (feedback) {
   feedback.textContent = "Choisis deux arrêts différents.";
  }
 } else {
  if (feedback) {
   feedback.textContent =
    "Trajet : " + stopName(a) + " → " + stopName(b);
  }

  renderJourney(a, b, "searchResults");
 }

 if (feedback) {
  feedback.style.display = "block";
 }
});


/* =========================================================
   19. RECHERCHE DEPUIS LA PAGE DÉPLACEMENTS
   ========================================================= */

listen("moveSearchButton", "click", () => {
 const a = $("moveDeparture")?.value;
 const b = $("moveArrival")?.value;
 const container = $("moveResults");

 if (!container) return;

 container.replaceChildren();

 if (!a || !b) {
  container.append(
   el("div", "empty", "Choisis un départ et une arrivée.")
  );
 } else if (a === b) {
  container.append(
   el("div", "empty", "Choisis deux arrêts différents.")
  );
 } else {
  renderJourney(a, b, "moveResults");
 }
});


/* =========================================================
   20. RENDU INITIAL
   ========================================================= */

function render() {
 syncCategoryButtons();

 renderLines();
 renderFav();

 renderTraffic("trafficHome");
 renderTraffic("trafficMove");

 renderNews();

 renderMap("mapHome", "legendHome");
 renderMap("mapMove", "legendMove");

 fillStops();
 initDiagram();

 const flexLines = lines().filter(isFlex);

 console.info(
  "LEGO Ville Mobilités :",
  lines().length,
  "lignes chargées."
 );

 console.info(
  "Bus Flex détectés :",
  flexLines.map(l => lineNo(l))
 );

 console.table(
  lines().map(l => ({
   ligne: lineNo(l),
   nom: lineName(l),
   catégorie: lineCategory(l).category,
   sousCategorie: lineCategory(l).sub,
   boucles: lineRoutes(l).filter(isLoop).length
  }))
 );
}


setMode("route");


/* =========================================================
   21. CHARGEMENT DES DONNÉES
   ========================================================= */

/*
   Priorité :
   1. Données communes de l'administration
   2. Anciennes données locales
   3. Fichier data.json

   Important :
   localStorage est propre au navigateur et à l'origine du site.
   Il ne synchronise pas automatiquement les appareils.
*/

function validNetworkData(json) {
 return !!(
  json &&
  typeof json === "object" &&
  !Array.isArray(json) &&
  Array.isArray(json.lines)
 );
}


function readLocalNetworkData() {
 const keys = [
  DATA_KEY,
  LEGACY_DATA_KEY
 ];

 for (const key of keys) {
  try {
   const raw = localStorage.getItem(key);

   if (!raw) continue;

   const json = JSON.parse(raw);

   if (validNetworkData(json)) {
    console.info("Données locales chargées depuis :", key);

    return json;
   }
  } catch (err) {
   console.warn(
    "Données locales illisibles pour " + key,
    err
   );
  }
 }

 return null;
}


async function readJsonNetworkData() {
 const dataUrl = new URL("./data.json", document.baseURI);

 console.info("Chargement de secours :", dataUrl.href);

 const response = await fetch(dataUrl.href, {
  cache: "no-store"
 });

 if (!response.ok) {
  throw new Error(
   "Le serveur a répondu avec le code HTTP " +
   response.status +
   ". Vérifie que data.json est bien publié."
  );
 }

 const json = await response.json();

 if (!validNetworkData(json)) {
  throw new Error(
   "Le fichier data.json ne contient pas un tableau lines valide."
  );
 }

 return json;
}


async function loadNetworkData() {
 try {
  /* 1. Tentative avec les données communes */
  const localData = readLocalNetworkData();

  if (localData) {
   data = localData;

   console.info("Source utilisée : administration locale.");

   render();
   return;
  }

  /* 2. Secours avec data.json */
  data = await readJsonNetworkData();

  console.info("Source utilisée : data.json.");

  render();

 } catch (err) {
  console.error(
   "Chargement du réseau impossible :",
   err
  );

  const main = document.querySelector("main");

  if (main) {
   const notice = el(
    "div",
    "notice",
    "Impossible de charger les données du réseau : " + err.message
   );

   main.prepend(notice);
  }
 }
}


loadNetworkData();


/* =========================================================
   22. ACTUALISATION DES DONNÉES
   ========================================================= */

/*
   Si l'administration modifie les données dans le même navigateur,
   l'espace voyageurs peut les recharger après un événement storage.
*/

window.addEventListener("storage", event => {
 if (
  event.key === DATA_KEY ||
  event.key === LEGACY_DATA_KEY ||
  event.key === null
 ) {
  loadNetworkData();
 }
});


window.addEventListener("focus", () => {
 const localData = readLocalNetworkData();

 if (localData) {
  data = localData;
  render();
 }
});


document.addEventListener("visibilitychange", () => {
 if (document.visibilityState === "visible") {
  const localData = readLocalNetworkData();

  if (localData) {
   data = localData;
   render();
  }
 }
});


/* =========================================================
   23. SCHÉMAS RELIÉS EN SERPENTIN
   ========================================================= */

function relierSchema(id, selector) {
 const box = $(id);
 if (!box) return;

 const NS = "http://www.w3.org/2000/svg";

 const svg = document.createElementNS(NS, "svg");
 const path = document.createElementNS(NS, "path");

 svg.setAttribute("class", "schema-trace");
 svg.setAttribute("aria-hidden", "true");

 svg.append(path);

 function draw() {
  if (!box.clientWidth) return;

  const items = [
   ...box.querySelectorAll(selector)
  ];

  if (!items.length) {
   svg.remove();
   return;
  }

  if (!svg.isConnected) {
   box.prepend(svg);
  }

  const cols = Math.max(
   2,
   Math.floor((box.clientWidth - 32) / 130)
  );

  box.style.gridTemplateColumns =
   "repeat(" + cols + ",minmax(0,1fr))";

  const others = [
   ...box.children
  ].filter(n =>
   n !== svg && !items.includes(n)
  );

  others.forEach((n, i) => {
   n.style.gridColumn = "1 / -1";
   n.style.gridRow = i + 1;
  });

  items.forEach((n, i) => {
   const row = Math.floor(i / cols);
   const pos = i % cols;

   n.style.gridColumn =
    row % 2
     ? cols - pos
     : pos + 1;

   n.style.gridRow =
    others.length + row + 1;
  });

  let d = "";

  items.forEach((n, i) => {
   const x = n.offsetLeft + n.offsetWidth / 2;
   const y = n.offsetTop + 11;

   if (!i) {
    d = "M" + x + " " + y;
    return;
   }

   if (i % cols) {
    d += " H" + x;
    return;
   }

   const right =
    Math.floor(i / cols) % 2 === 1;

   const edge = right
    ? x + n.offsetWidth / 2 + 8
    : x - n.offsetWidth / 2 - 8;

   d += " H" + edge + " V" + y + " H" + x;
  });

  path.setAttribute("d", d);

  const s = getComputedStyle(items[0]);

  path.style.stroke =
   s.getPropertyValue("--line-color") ||
   s.getPropertyValue("--lc") ||
   "#174b91";
 }

 if (typeof ResizeObserver !== "undefined") {
  new ResizeObserver(draw).observe(box);
 }

 if (typeof MutationObserver !== "undefined") {
  new MutationObserver(draw).observe(box, {
   childList: true
  });
 }

 draw();
}


/* Activation des schémas */

relierSchema("diagramStops", ".diagram-stop");
relierSchema("lineSchematic", ".schematic-stop");


/* =========================================================
   FIN DE APP.JS
   LEGO VILLE MOBILITÉS
   ========================================================= */
