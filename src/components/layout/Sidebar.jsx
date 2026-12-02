
import { useState } from "react";
import Icone from "../ui/Icone";
import { useTheme } from "../../theme/ThemeContext";
import { useAuth } from "../../context/AuthContext";

// Rôles : null = visible par tous ; sinon liste des rôles autorisés.
// CC et administrateur = même rôle (ADMIN).
// Les rôles historiques gardent l'accès à tout.
export const PAGES = [
  { id: "accueil", label: "Accueil", icone: "accueil", roles: ["CHEF_SERVICE", "CV"] },
  {
    id: "tableau-bord",
    label: "Tableau de bord",
    icone: "accueil",
    roles: ["ADMIN"],
  },
  {
    id: "entites-marches",
    label: "Entités & Prmp & Marchés",
    icone: "entites",
    roles: null,
  },
  {
    id: "controles",
    label: "Contrôles",
    icone: "controles",
    roles: ["ADMIN", "CHEF_SERVICE", "CV"],
  },
  {
    id: "detection",
    label: "Détection des anomalies",
    icone: "detection",
    roles: ["ADMIN"],
  },
  {
    id: "rapports",
    label: "Rapports",
    icone: "rapports",
    roles: ["ADMIN", "CHEF_SERVICE"],
  },
  {
    id: "recommandations",
    label: "Recommandations",
    icone: "recommandations",
    roles: ["ADMIN"],
  },
  {
    id: "guide",
    label: "Guide d'utilisation",
    icone: "livre",
    roles: ["ADMIN", "CHEF_SERVICE","CV"],
  },
  {
    id: "parametres",
    label: "Paramètres",
    icone: "parametres",
    roles: ["ADMIN", "CHEF_SERVICE","CV"],
  },
];

const ROLES_COMMISSION = ["CHEF_SERVICE", "CV"];

/** Le rôle peut-il voir cette page ? */
export function peutVoirPage(page, role) {
  const p = typeof page === "string" ? PAGES.find((x) => x.id === page) : page;
  if (p?.id === "accueil") return ROLES_COMMISSION.includes(role); // accueil réservé au membre et au CV
  if (!ROLES_COMMISSION.includes(role)) return true; // CC / admin et rôles historiques : tout
  if (!p) return false;                              // page hors menu (ex. PRMP) : interdite aux membres et CV
  return p.roles === null || p.roles.includes(role);
}

/** Première page à afficher après la connexion selon le rôle. */
export const pageAccueil = (role) => (ROLES_COMMISSION.includes(role) ? "accueil" : peutVoirPage("tableau-bord", role) ? "tableau-bord" : "entites-marches");


export default function Sidebar({ pageActive, naviguer }) {
  const { theme, basculerTheme } = useTheme();
  const { utilisateur, seDeconnecter } = useAuth();

  const [confirmerDeconnexion, setConfirmerDeconnexion] =
    useState(false);

  // La page de détail d'un contrôle reste rattachée au menu Contrôles.
  const actif =
    pageActive === "detail-controle"
      ? "controles"
      : pageActive;

  const pages = PAGES.filter((p) =>
    peutVoirPage(p, utilisateur?.role)
  );

  const confirmerEtDeconnecter = () => {
    seDeconnecter();
    setConfirmerDeconnexion(false);
  };

  return (
    <aside className="sidebar">

      {/* Logo et nom de l'application */}
      <div className="sidebar-brand">
        <Icone nom="logo" taille={34} />
        <span>
          Contrôle a posteriori
          <br />
          des marchés publics
        </span>
      </div>

      {/* Navigation */}
      <nav>
        {pages.map((p) => (
          <button
            key={p.id}
            className={`nav-item ${
              actif === p.id ? "actif" : ""
            }`}
            onClick={() => naviguer(p.id)}
            title={p.label}
          >
            <Icone nom={p.icone} taille={19} />
            <span className="libelle">{p.label}</span>
          </button>
        ))}
      </nav>

      {/* Pied de la barre latérale */}
      <div className="sidebar-footer">

        {/* Changement de thème */}
        <div className="switch-ligne">
          <Icone
            nom={theme === "dark" ? "lune" : "soleil"}
            taille={18}
          />

          <button
            className={`switch ${
              theme === "dark" ? "on" : ""
            }`}
            onClick={basculerTheme}
            aria-label="Basculer entre mode clair et mode sombre"
          />
        </div>

        {/* Bouton de déconnexion */}
        <button
          className="icon-btn-dark"
          onClick={() => setConfirmerDeconnexion(true)}
          title="Se déconnecter"
          aria-label="Se déconnecter"
        >
          <Icone nom="deconnexion" taille={19} />
        </button>
      </div>

      {/* Fenêtre de confirmation */}
      {confirmerDeconnexion && (
        <div
          className="modal-overlay"
          onClick={() => setConfirmerDeconnexion(false)}
        >
          <div
            className="modal-deconnexion"
            role="dialog"
            aria-modal="true"
            aria-labelledby="titre-deconnexion"
            onClick={(e) => e.stopPropagation()}
          >

            {/* En-tête avec icône et titre */}
            <div className="modal-entete">
              <div className="modal-icone">
                <Icone nom="deconnexion" taille={24} />
              </div>

              <h3 id="titre-deconnexion">
                Déconnexion
              </h3>
            </div>

            {/* Message */}
            <p>
              Êtes-vous sûr de vouloir quitter votre session ?
              Vous devrez vous reconnecter pour accéder à votre espace.
            </p>

            {/* Boutons */}
            <div className="modal-actions">
              <button
                type="button"
                className="btn-annuler"
                onClick={() =>
                  setConfirmerDeconnexion(false)
                }
              >
                Annuler
              </button>

              <button
                type="button"
                className="btn-deconnexion"
                onClick={confirmerEtDeconnecter}
              >
                Se déconnecter
              </button>
            </div>

          </div>
        </div>
      )}

    </aside>
  );
}
