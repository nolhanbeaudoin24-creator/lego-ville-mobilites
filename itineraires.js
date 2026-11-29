
/* =========================================
   LEGO VILLE MOBILITÉS
   MODULE DE GESTION DES ITINÉRAIRES
========================================= */

const ITINERAIRES_KEY = "legoVilleAdminRoutes_v1";
const ITINERAIRES_LIGNES_KEY = "legoVilleAdminLines_v1";
const ITINERAIRES_ARRETS_KEY = "legoVilleAdminStops_v1";

let itineraires = [];
let itineraireEnModification = null;
let arretsSelectionnes = [];

function lireDonnees(cle) {
    try {
        const donnees = JSON.parse(localStorage.getItem(cle) || "[]");
        return Array.isArray(donnees) ? donnees : [];
    } catch (erreur) {
        return [];
    }
}

function chargerItineraires() {
    itineraires = lireDonnees(ITINERAIRES_KEY);
}

function sauvegarderItineraires() {
    localStorage.setItem(
        ITINERAIRES_KEY,
        JSON.stringify(itineraires)
    );
}

function ouvrirGestionItineraires() {
    const conteneur = document.getElementById("modules");
    if (!conteneur) return;

    chargerItineraires();

    conteneur.innerHTML = `
        <div class="page-title">
            <h2>Gestion des itinéraires</h2>
            <p>Construction et organisation des parcours du réseau.</p>
        </div>

        <div class="route-toolbar">
            <span id="route-count">0 itinéraire enregistré</span>
            <button class="route-primary" id="route-add">
                + Créer un itinéraire
            </button>
        </div>

        <div class="route-panel" id="route-form-panel" style="display:none">
            <h3 id="route-form-title">Créer un itinéraire</h3>

            <form id="route-form">

                <div class="route-form-grid">

                    <div class="route-field">
                        <label for="route-name">Nom du parcours</label>
                        <input
                            id="route-name"
                            type="text"
                            placeholder="Exemple : C1 - Direction Centre"
                            required
                        >
                    </div>

                    <div class="route-field">
                        <label for="route-line">Ligne concernée</label>
                        <select id="route-line" required></select>
                    </div>

                    <div class="route-field">
                        <label for="route-direction">Sens du trajet</label>
                        <input
                            id="route-direction"
                            type="text"
                            placeholder="Exemple : Vers Hôtel de Ville"
                            required
                        >
                    </div>

                    <div class="route-field">
                        <label for="route-description">Description (facultatif)</label>
                        <input
                            id="route-description"
                            type="text"
                            placeholder="Informations complémentaires"
                        >
                    </div>

                </div>

                <div class="route-stops-section">
                    <h4>Ordre des arrêts</h4>
                    <p class="route-help">
                        Ajoute les arrêts puis organise leur ordre de passage.
                    </p>

                    <div id="route-stop-list"></div>

                    <button
                        type="button"
                        class="route-secondary"
                        id="route-add-stop"
                    >
                        + Ajouter un arrêt
                    </button>
                </div>

                <div class="route-form-actions">
                    <button type="submit" class="route-primary">
                        Enregistrer l'itinéraire
                    </button>

                    <button
                        type="button"
                        class="route-secondary"
                        id="route-cancel"
                    >
                        Annuler
                    </button>
                </div>

            </form>
        </div>

        <div class="route-panel">
            <h3>Itinéraires enregistrés</h3>

            <div class="route-table-wrap">
                <table class="route-table">
                    <thead>
                        <tr>
                            <th>Parcours</th>
                            <th>Ligne</th>
                            <th>Direction</th>
                            <th>Nombre d'arrêts</th>
                            <th>Actions</th>
                        </tr>
                    </thead>

                    <tbody id="route-table-body"></tbody>
                </table>
            </div>

            <div class="route-empty" id="route-empty">
                Aucun itinéraire enregistré.<br>
                Clique sur « Créer un itinéraire » pour commencer.
            </div>
        </div>
    `;

    installerStylesItineraires();
    remplirSelectLignes();
    afficherListeItineraires();
    installerEvenementsItineraires();
}

function installerStylesItineraires() {
    if (document.getElementById("route-module-styles")) return;

    const style = document.createElement("style");
    style.id = "route-module-styles";

    style.textContent = `
        .route-toolbar {
            display:flex;
            justify-content:space-between;
            align-items:center;
            gap:15px;
            flex-wrap:wrap;
            margin-bottom:20px;
            font-size:13px;
        }

        .route-panel {
            background:white;
            border:1px solid #e3e9f0;
            border-radius:10px;
            padding:23px;
            margin-bottom:20px;
        }

        .route-panel h3 {
            font-size:16px;
            margin-bottom:20px;
        }

        .route-primary,
        .route-secondary {
            border:none;
            border-radius:7px;
            padding:11px 15px;
            cursor:pointer;
            font-size:13px;
            font-weight:bold;
        }

        .route-primary {
            background:#2463a8;
            color:white;
        }

        .route-primary:hover {
            background:#194e88;
        }

        .route-secondary {
            background:#eaf0f7;
            color:#26364d;
        }

        .route-form-grid {
            display:grid;
            grid-template-columns:repeat(2,minmax(0,1fr));
            gap:16px;
        }

        .route-field {
            display:flex;
            flex-direction:column;
            gap:7px;
        }

        .route-field label {
            font-size:12px;
            font-weight:bold;
        }

        .route-field input,
        .route-field select {
            width:100%;
            padding:11px;
            border:1px solid #e3e9f0;
            border-radius:6px;
            background:white;
            font-size:14px;
        }

        .route-stops-section {
            margin-top:25px;
        }

        .route-stops-section h4 {
            font-size:14px;
            margin-bottom:7px;
        }

        .route-help {
            font-size:12px;
            color:#8190a5;
            margin-bottom:15px;
        }

        .route-stop-row {
            display:flex;
            align-items:center;
            gap:10px;
            margin-bottom:9px;
            padding:10px;
            background:#f5f7fa;
            border:1px solid #e3e9f0;
            border-radius:7px;
        }

        .route-stop-number {
            min-width:25px;
            font-size:13px;
            font-weight:bold;
            color:#2463a8;
        }

        .route-stop-row select {
            flex:1;
            min-width:0;
            padding:9px;
            border:1px solid #dce4ed;
            border-radius:5px;
            background:white;
        }

        .route-stop-row button {
            border:none;
            border-radius:5px;
            padding:8px 10px;
            cursor:pointer;
            background:#e4ebf3;
            color:#26364d;
            font-weight:bold;
        }

        .route-stop-row .route-remove-stop {
            background:#fff0f0;
            color:#c74646;
        }

        .route-form-actions {
            display:flex;
            gap:10px;
            margin-top:22px;
        }

        .route-table-wrap {
            overflow-x:auto;
        }

        .route-table {
            width:100%;
            min-width:650px;
            border-collapse:collapse;
        }

        .route-table th {
            background:#f6f8fb;
            color:#65758b;
            font-size:11px;
            text-align:left;
            padding:14px;
            text-transform:uppercase;
        }

        .route-table td {
            padding:15px 14px;
            border-bottom:1px solid #e3e9f0;
            font-size:13px;
        }

        .route-actions {
            display:flex;
            gap:7px;
        }

        .route-edit,
        .route-delete {
            border:none;
            padding:7px 10px;
            border-radius:5px;
            cursor:pointer;
            font-size:11px;
            font-weight:bold;
        }

        .route-edit {
            background:#eaf2fc;
            color:#2463a8;
        }

        .route-delete {
            background:#fff0f0;
            color:#c74646;
        }

        .route-empty {
            padding:28px 10px;
            text-align:center;
            color:#8190a5;
            font-size:13px;
            line-height:1.8;
        }

        @media(max-width:700px) {
            .route-form-grid {
                grid-template-columns:1fr;
            }

            .route-stop-row {
                flex-wrap:wrap;
            }
        }
    `;

    document.head.appendChild(style);
}

function remplirSelectLignes() {
    const select = document.getElementById("route-line");
    const lignes = lireDonnees(ITINERAIRES_LIGNES_KEY);

    select.replaceChildren();

    const optionInitiale = document.createElement("option");
    optionInitiale.value = "";
    optionInitiale.textContent = "Choisir une ligne";
    select.appendChild(optionInitiale);

    lignes.forEach(ligne => {
        const option = document.createElement("option");
        option.value = ligne.id;
        option.textContent = ligne.numero + " — " + ligne.nom;
        select.appendChild(option);
    });
}

function installerEvenementsItineraires() {
    document.getElementById("route-add").addEventListener("click", () => {
        ouvrirFormulaireItineraire();
    });

    document.getElementById("route-cancel").addEventListener("click", () => {
        fermerFormulaireItineraire();
    });

    document.getElementById("route-add-stop").addEventListener("click", () => {
        ajouterLigneArret();
    });

    document.getElementById("route-form").addEventListener("submit", enregistrerItineraire);
}

function ouvrirFormulaireItineraire(itineraire = null) {
    const panneau = document.getElementById("route-form-panel");

    panneau.style.display = "block";

    arretsSelectionnes = [];

    const formulaire = document.getElementById("route-form");
    formulaire.reset();

    remplirSelectLignes();

    if (itineraire) {
        itineraireEnModification = itineraire.id;

        document.getElementById("route-form-title").textContent =
            "Modifier un itinéraire";

        document.getElementById("route-name").value = itineraire.nom;
        document.getElementById("route-line").value = itineraire.ligneId;
        document.getElementById("route-direction").value = itineraire.direction;
        document.getElementById("route-description").value =
            itineraire.description || "";

        arretsSelectionnes = [...itineraire.arrets];

    } else {
        itineraireEnModification = null;

        document.getElementById("route-form-title").textContent =
            "Créer un itinéraire";
    }

    afficherArretsSelectionnes();
    panneau.scrollIntoView({ behavior:"smooth", block:"start" });
}

function fermerFormulaireItineraire() {
    document.getElementById("route-form-panel").style.display = "none";
    document.getElementById("route-form").reset();

    arretsSelectionnes = [];
    itineraireEnModification = null;
}

function ajouterLigneArret() {
    const arrets = lireDonnees(ITINERAIRES_ARRETS_KEY);

    if (arrets.length === 0) {
        alert("Tu dois d'abord créer des arrêts dans le module Arrêts.");
        return;
    }

    arretsSelectionnes.push("");

    afficherArretsSelectionnes();
}

function afficherArretsSelectionnes() {
    const conteneur = document.getElementById("route-stop-list");
    const arrets = lireDonnees(ITINERAIRES_ARRETS_KEY);

    conteneur.replaceChildren();

    if (arretsSelectionnes.length === 0) {
        const message = document.createElement("p");
        message.className = "route-help";
        message.textContent = "Aucun arrêt ajouté pour le moment.";
        conteneur.appendChild(message);
        return;
    }

    arretsSelectionnes.forEach((arretId, index) => {
        const ligne = document.createElement("div");
        ligne.className = "route-stop-row";

        const numero = document.createElement("span");
        numero.className = "route-stop-number";
        numero.textContent = (index + 1) + ".";

        const select = document.createElement("select");
        select.setAttribute("aria-label", "Arrêt numéro " + (index + 1));

        const optionInitiale = document.createElement("option");
        optionInitiale.value = "";
        optionInitiale.textContent = "Choisir un arrêt";
        select.appendChild(optionInitiale);

        arrets.forEach(arret => {
            const option = document.createElement("option");
            option.value = arret.id;
            option.textContent = arret.nom + " — " + arret.secteur;
            select.appendChild(option);
        });

        select.value = arretId;

        select.addEventListener("change", () => {
            arretsSelectionnes[index] = select.value;
        });

        const boutonMonter = document.createElement("button");
        boutonMonter.type = "button";
        boutonMonter.textContent = "↑";
        boutonMonter.title = "Monter l'arrêt";
        boutonMonter.disabled = index === 0;

        boutonMonter.addEventListener("click", () => {
            if (index > 0) {
                [
                    arretsSelectionnes[index - 1],
                    arretsSelectionnes[index]
                ] = [
                    arretsSelectionnes[index],
                    arretsSelectionnes[index - 1]
                ];

                afficherArretsSelectionnes();
            }
        });

        const boutonDescendre = document.createElement("button");
        boutonDescendre.type = "button";
        boutonDescendre.textContent = "↓";
        boutonDescendre.title = "Descendre l'arrêt";
        boutonDescendre.disabled =
            index === arretsSelectionnes.length - 1;

        boutonDescendre.addEventListener("click", () => {
            if (index < arretsSelectionnes.length - 1) {
                [
                    arretsSelectionnes[index + 1],
                    arretsSelectionnes[index]
                ] = [
                    arretsSelectionnes[index],
                    arretsSelectionnes[index + 1]
                ];

                afficherArretsSelectionnes();
            }
        });

        const boutonSupprimer = document.createElement("button");
        boutonSupprimer.type = "button";
        boutonSupprimer.textContent = "Retirer";
        boutonSupprimer.className = "route-remove-stop";

        boutonSupprimer.addEventListener("click", () => {
            arretsSelectionnes.splice(index, 1);
            afficherArretsSelectionnes();
        });

        ligne.append(
            numero,
            select,
            boutonMonter,
            boutonDescendre,
            boutonSupprimer
        );

        conteneur.appendChild(ligne);
    });
}

function enregistrerItineraire(event) {
    event.preventDefault();

    const nom = document.getElementById("route-name").value.trim();
    const ligneId = document.getElementById("route-line").value;
    const direction = document.getElementById("route-direction").value.trim();
    const description =
        document.getElementById("route-description").value.trim();

    if (!nom || !ligneId || !direction) {
        alert("Merci de remplir les champs obligatoires.");
        return;
    }

    const arrets = lireDonnees(ITINERAIRES_ARRETS_KEY);

    if (arretsSelectionnes.length < 2) {
        alert("Un itinéraire doit comporter au moins deux arrêts.");
        return;
    }

    if (arretsSelectionnes.some(id => !id)) {
        alert("Merci de choisir un arrêt pour chaque emplacement.");
        return;
    }

    if (new Set(arretsSelectionnes).size !== arretsSelectionnes.length) {
        alert("Un même arrêt ne peut pas apparaître deux fois dans ce parcours.");
        return;
    }

    const arretsExistants = new Set(arrets.map(arret => arret.id));

    if (arretsSelectionnes.some(id => !arretsExistants.has(id))) {
        alert("Un des arrêts sélectionnés n'existe plus. Vérifie le parcours.");
        return;
    }

    const doublon = itineraires.some(item =>
        item.nom.toLowerCase() === nom.toLowerCase() &&
        item.id !== itineraireEnModification
    );

    if (doublon) {
        alert("Un itinéraire portant déjà ce nom existe.");
        return;
    }

    if (itineraireEnModification !== null) {
        const index = itineraires.findIndex(
            item => item.id === itineraireEnModification
        );

        if (index !== -1) {
            itineraires[index] = {
                ...itineraires[index],
                nom,
                ligneId,
                direction,
                description,
                arrets: [...arretsSelectionnes]
            };
        }

    } else {
        itineraires.push({
            id: Date.now().toString(),
            nom,
            ligneId,
            direction,
            description,
            arrets: [...arretsSelectionnes]
        });
    }

    sauvegarderItineraires();
    afficherListeItineraires();
    fermerFormulaireItineraire();
}

function ajouterCelluleItineraire(tr, texte) {
    const cellule = document.createElement("td");
    cellule.textContent = texte;
    tr.appendChild(cellule);
}

function afficherListeItineraires() {
    const corps = document.getElementById("route-table-body");
    const vide = document.getElementById("route-empty");
    const compteur = document.getElementById("route-count");

    if (!corps) return;

    corps.replaceChildren();

    compteur.textContent =
        itineraires.length +
        (itineraires.length > 1
            ? " itinéraires enregistrés"
            : " itinéraire enregistré");

    vide.style.display = itineraires.length ? "none" : "block";

    const lignes = lireDonnees(ITINERAIRES_LIGNES_KEY);

    itineraires.forEach(itineraire => {
        const tr = document.createElement("tr");

        const ligne = lignes.find(item => item.id === itineraire.ligneId);

        ajouterCelluleItineraire(tr, itineraire.nom);
        ajouterCelluleItineraire(
            tr,
            ligne ? ligne.numero : "Ligne indisponible"
        );
        ajouterCelluleItineraire(tr, itineraire.direction);
        ajouterCelluleItineraire(
            tr,
            (itineraire.arrets || []).length + " arrêts"
        );

        const celluleActions = document.createElement("td");
        const actions = document.createElement("div");
        actions.className = "route-actions";

        const modifier = document.createElement("button");
        modifier.className = "route-edit";
        modifier.textContent = "Modifier";

        modifier.addEventListener("click", () => {
            ouvrirFormulaireItineraire(itineraire);
        });

        const supprimer = document.createElement("button");
        supprimer.className = "route-delete";
        supprimer.textContent = "Supprimer";

        supprimer.addEventListener("click", () => {
            supprimerItineraire(itineraire.id);
        });

        actions.append(modifier, supprimer);
        celluleActions.appendChild(actions);
        tr.appendChild(celluleActions);

        corps.appendChild(tr);
    });
}

function supprimerItineraire(id) {
    const itineraire = itineraires.find(item => item.id === id);

    if (!itineraire) return;

    if (!confirm(
        "Veux-tu vraiment supprimer l'itinéraire « " +
        itineraire.nom + " » ?"
    )) {
        return;
    }

    itineraires = itineraires.filter(item => item.id !== id);

    sauvegarderItineraires();
    afficherListeItineraires();
}

/* OUVERTURE DEPUIS LE MENU */

const boutonMenuItineraires = document.querySelector(
    '[data-page="itineraires"]'
);

if (boutonMenuItineraires) {
    boutonMenuItineraires.addEventListener(
        "click",
        ouvrirGestionItineraires
    );
}
