
/* =========================================
   LEGO VILLE MOBILITÉS
   MODULE DE GESTION DES ARRÊTS
========================================= */

const ARRETS_STORAGE_KEY = "legoVilleAdminStops_v1";
const LIGNES_STORAGE_KEY = "legoVilleAdminLines_v1";

let arrets = [];
let arretEnModification = null;

const pageArrets = document.getElementById("modules");
const boutonArrets = document.querySelector('[data-page="arrets"]');

function chargerArrets() {
    try {
        const donnees = JSON.parse(
            localStorage.getItem(ARRETS_STORAGE_KEY) || "[]"
        );

        arrets = Array.isArray(donnees) ? donnees : [];
    } catch (erreur) {
        arrets = [];
    }
}

function chargerLignesDisponibles() {
    try {
        const donnees = JSON.parse(
            localStorage.getItem(LIGNES_STORAGE_KEY) || "[]"
        );

        return Array.isArray(donnees) ? donnees : [];
    } catch (erreur) {
        return [];
    }
}

function sauvegarderArrets() {
    localStorage.setItem(
        ARRETS_STORAGE_KEY,
        JSON.stringify(arrets)
    );
}

function afficherGestionArrets() {
    if (!pageArrets) return;

    chargerArrets();

    pageArrets.innerHTML = `
        <div class="page-title">
            <h2>Gestion des arrêts</h2>
            <p>Création et organisation des arrêts du réseau.</p>
        </div>

        <div class="stop-toolbar">
            <span id="stop-count">0 arrêt enregistré</span>

            <button class="stop-primary-button" id="stop-add-button">
                + Ajouter un arrêt
            </button>
        </div>

        <div class="stop-panel" id="stop-form-panel" style="display:none">

            <h3 id="stop-form-title">Créer un arrêt</h3>

            <form id="stop-form">

                <div class="stop-form-grid">

                    <div class="stop-field">
                        <label for="stop-name">Nom de l'arrêt</label>
                        <input
                            type="text"
                            id="stop-name"
                            placeholder="Exemple : Hôtel de Ville"
                            required
                        >
                    </div>

                    <div class="stop-field">
                        <label for="stop-sector">Commune ou secteur</label>
                        <input
                            type="text"
                            id="stop-sector"
                            placeholder="Exemple : Centre-ville"
                            required
                        >
                    </div>

                </div>

                <div class="stop-lines-area">
                    <h4>Lignes desservant cet arrêt</h4>
                    <p class="stop-help">
                        Sélectionne les lignes qui passent par cet arrêt.
                    </p>
                    <div id="stop-lines-list"></div>
                </div>

                <div class="stop-form-actions">
                    <button type="submit" class="stop-primary-button">
                        Enregistrer l'arrêt
                    </button>

                    <button
                        type="button"
                        class="stop-secondary-button"
                        id="stop-cancel-button"
                    >
                        Annuler
                    </button>
                </div>

            </form>
        </div>

        <div class="stop-panel">

            <h3>Liste des arrêts</h3>

            <div class="stop-table-wrap">
                <table class="stop-table">
                    <thead>
                        <tr>
                            <th>Nom de l'arrêt</th>
                            <th>Secteur</th>
                            <th>Lignes</th>
                            <th>Actions</th>
                        </tr>
                    </thead>

                    <tbody id="stops-table-body"></tbody>
                </table>
            </div>

            <div class="stop-empty" id="stops-empty">
                Aucun arrêt enregistré.<br>
                Clique sur « Ajouter un arrêt » pour commencer.
            </div>

        </div>
    `;

    installerStylesArrets();
    afficherListeArrets();
    installerEvenementsArrets();
}

function installerStylesArrets() {
    if (document.getElementById("stop-module-styles")) return;

    const style = document.createElement("style");
    style.id = "stop-module-styles";

    style.textContent = `
        .stop-toolbar {
            display:flex;
            justify-content:space-between;
            align-items:center;
            gap:15px;
            flex-wrap:wrap;
            margin-bottom:20px;
            font-size:13px;
        }

        .stop-panel {
            background:white;
            border:1px solid #e3e9f0;
            border-radius:10px;
            padding:23px;
            margin-bottom:20px;
        }

        .stop-panel h3 {
            font-size:16px;
            margin-bottom:20px;
        }

        .stop-primary-button,
        .stop-secondary-button,
        .stop-edit-button,
        .stop-delete-button {
            border:none;
            border-radius:7px;
            padding:11px 15px;
            cursor:pointer;
            font-size:13px;
            font-weight:bold;
        }

        .stop-primary-button {
            background:#2463a8;
            color:white;
        }

        .stop-primary-button:hover {
            background:#194e88;
        }

        .stop-secondary-button {
            background:#eaf0f7;
            color:#26364d;
        }

        .stop-form-grid {
            display:grid;
            grid-template-columns:repeat(2,minmax(0,1fr));
            gap:16px;
        }

        .stop-field {
            display:flex;
            flex-direction:column;
            gap:7px;
        }

        .stop-field label {
            font-size:12px;
            font-weight:bold;
        }

        .stop-field input {
            padding:11px;
            border:1px solid #e3e9f0;
            border-radius:6px;
            font-size:14px;
        }

        .stop-lines-area {
            margin-top:24px;
        }

        .stop-lines-area h4 {
            font-size:14px;
            margin-bottom:7px;
        }

        .stop-help {
            color:#8190a5;
            font-size:12px;
            margin-bottom:14px;
        }

        .stop-line-option {
            display:inline-flex;
            align-items:center;
            gap:8px;
            padding:9px 12px;
            margin:0 8px 8px 0;
            background:#f2f5f9;
            border-radius:6px;
            font-size:13px;
        }

        .stop-form-actions {
            display:flex;
            gap:10px;
            margin-top:22px;
        }

        .stop-table-wrap {
            overflow-x:auto;
        }

        .stop-table {
            width:100%;
            border-collapse:collapse;
            min-width:600px;
        }

        .stop-table th {
            background:#f6f8fb;
            color:#65758b;
            font-size:11px;
            text-align:left;
            padding:14px;
            text-transform:uppercase;
        }

        .stop-table td {
            padding:15px 14px;
            border-bottom:1px solid #e3e9f0;
            font-size:13px;
        }

        .stop-edit-button {
            background:#eaf2fc;
            color:#2463a8;
            padding:7px 10px;
            font-size:11px;
        }

        .stop-delete-button {
            background:#fff0f0;
            color:#c74646;
            padding:7px 10px;
            font-size:11px;
        }

        .stop-actions {
            display:flex;
            gap:7px;
        }

        .stop-empty {
            padding:28px 10px;
            text-align:center;
            color:#8190a5;
            font-size:13px;
            line-height:1.8;
        }

        .stop-line-tag {
            display:inline-block;
            margin:2px 4px 2px 0;
            padding:5px 8px;
            border-radius:5px;
            background:#edf2f7;
            font-size:11px;
            font-weight:bold;
        }

        @media(max-width:700px) {
            .stop-form-grid {
                grid-template-columns:1fr;
            }
        }
    `;

    document.head.appendChild(style);
}

function installerEvenementsArrets() {
    const boutonAjouter = document.getElementById("stop-add-button");
    const boutonAnnuler = document.getElementById("stop-cancel-button");
    const formulaire = document.getElementById("stop-form");

    boutonAjouter.addEventListener("click", () => {
        ouvrirFormulaireArret();
    });

    boutonAnnuler.addEventListener("click", () => {
        fermerFormulaireArret();
    });

    formulaire.addEventListener("submit", enregistrerArret);
}

function afficherChoixLignes(lignesSelectionnees = []) {
    const conteneur = document.getElementById("stop-lines-list");
    const lignes = chargerLignesDisponibles();

    conteneur.replaceChildren();

    if (lignes.length === 0) {
        const message = document.createElement("p");
        message.className = "stop-help";
        message.textContent =
            "Aucune ligne disponible. Crée d'abord des lignes dans le module Lignes.";

        conteneur.appendChild(message);
        return;
    }

    lignes.forEach(ligne => {
        const etiquette = document.createElement("label");
        etiquette.className = "stop-line-option";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.name = "stop-lines";
        checkbox.value = ligne.id;
        checkbox.checked = lignesSelectionnees.includes(ligne.id);

        const texte = document.createElement("span");
        texte.textContent = ligne.numero + " — " + ligne.nom;

        etiquette.append(checkbox, texte);
        conteneur.appendChild(etiquette);
    });
}

function ouvrirFormulaireArret(arret = null) {
    const panneau = document.getElementById("stop-form-panel");
    const formulaire = document.getElementById("stop-form");

    panneau.style.display = "block";

    if (arret) {
        arretEnModification = arret.id;

        document.getElementById("stop-form-title").textContent =
            "Modifier l'arrêt";

        document.getElementById("stop-name").value = arret.nom;
        document.getElementById("stop-sector").value = arret.secteur;

        afficherChoixLignes(arret.lignes || []);

    } else {
        arretEnModification = null;
        formulaire.reset();

        document.getElementById("stop-form-title").textContent =
            "Créer un arrêt";

        afficherChoixLignes();
    }

    document.getElementById("stop-name").focus();
}

function fermerFormulaireArret() {
    document.getElementById("stop-form-panel").style.display = "none";
    document.getElementById("stop-form").reset();

    arretEnModification = null;
}

function enregistrerArret(event) {
    event.preventDefault();

    const nom = document.getElementById("stop-name").value.trim();
    const secteur = document.getElementById("stop-sector").value.trim();

    const lignesSelectionnees = Array.from(
        document.querySelectorAll(
            'input[name="stop-lines"]:checked'
        )
    ).map(checkbox => checkbox.value);

    if (!nom || !secteur) {
        alert("Merci de remplir le nom et le secteur de l'arrêt.");
        return;
    }

    const doublon = arrets.some(arret =>
        arret.nom.toLowerCase() === nom.toLowerCase() &&
        arret.id !== arretEnModification
    );

    if (doublon) {
        alert("Un arrêt portant déjà ce nom existe.");
        return;
    }

    if (arretEnModification !== null) {
        const index = arrets.findIndex(
            arret => arret.id === arretEnModification
        );

        if (index !== -1) {
            arrets[index] = {
                ...arrets[index],
                nom,
                secteur,
                lignes: lignesSelectionnees
            };
        }

    } else {
        arrets.push({
            id: Date.now().toString(),
            nom,
            secteur,
            lignes: lignesSelectionnees
        });
    }

    sauvegarderArrets();
    afficherListeArrets();
    fermerFormulaireArret();
}

function afficherListeArrets() {
    const corps = document.getElementById("stops-table-body");
    const messageVide = document.getElementById("stops-empty");
    const compteur = document.getElementById("stop-count");

    if (!corps) return;

    corps.replaceChildren();

    compteur.textContent =
        arrets.length +
        (arrets.length > 1 ? " arrêts enregistrés" : " arrêt enregistré");

    messageVide.style.display = arrets.length ? "none" : "block";

    const lignesDisponibles = chargerLignesDisponibles();

    arrets.forEach(arret => {
        const tr = document.createElement("tr");

        ajouterCelluleArret(tr, arret.nom);
        ajouterCelluleArret(tr, arret.secteur);

        const celluleLignes = document.createElement("td");

        const lignesAssociees = lignesDisponibles.filter(ligne =>
            (arret.lignes || []).includes(ligne.id)
        );

        if (lignesAssociees.length === 0) {
            celluleLignes.textContent = "Aucune ligne";
        } else {
            lignesAssociees.forEach(ligne => {
                const etiquette = document.createElement("span");
                etiquette.className = "stop-line-tag";
                etiquette.textContent = ligne.numero;
                etiquette.style.borderLeft =
                    "4px solid " + ligne.couleur;

                celluleLignes.appendChild(etiquette);
            });
        }

        tr.appendChild(celluleLignes);

        const celluleActions = document.createElement("td");
        const conteneurActions = document.createElement("div");
        conteneurActions.className = "stop-actions";

        const boutonModifier = document.createElement("button");
        boutonModifier.className = "stop-edit-button";
        boutonModifier.textContent = "Modifier";

        boutonModifier.addEventListener("click", () => {
            ouvrirFormulaireArret(arret);
        });

        const boutonSupprimer = document.createElement("button");
        boutonSupprimer.className = "stop-delete-button";
        boutonSupprimer.textContent = "Supprimer";

        boutonSupprimer.addEventListener("click", () => {
            supprimerArret(arret.id);
        });

        conteneurActions.append(
            boutonModifier,
            boutonSupprimer
        );

        celluleActions.appendChild(conteneurActions);
        tr.appendChild(celluleActions);

        corps.appendChild(tr);
    });
}

function ajouterCelluleArret(ligne, texte) {
    const cellule = document.createElement("td");
    cellule.textContent = texte;
    ligne.appendChild(cellule);
}

function supprimerArret(id) {
    const arret = arrets.find(item => item.id === id);

    if (!arret) return;

    const confirmation = confirm(
        "Veux-tu vraiment supprimer l'arrêt « " + arret.nom + " » ?"
    );

    if (!confirmation) return;

    arrets = arrets.filter(item => item.id !== id);

    sauvegarderArrets();
    afficherListeArrets();
}

/* OUVERTURE DU MODULE */

if (boutonArrets) {
    boutonArrets.addEventListener("click", afficherGestionArrets);
}
