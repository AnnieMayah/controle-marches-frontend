import { useCallback, useEffect, useState } from "react";
import Icone from "../components/ui/Icone";
import Pagination from "../components/ui/Pagination";
import { useAuth } from "../context/AuthContext";
import { getControles } from "../services/controles";
import { getATraiter } from "../services/transferts";
import { getServices } from "../services/envois";
import { formaterErreur } from "../utils/erreurs";
import { formatDate, statutControle } from "../utils/format";

const TAILLE_PAGE = 8;
const TOTAL_ETAPES = 7;

export function Avancement({ c }) {
  return (
    <div className="progression">
      <div className="progression-barre"><div style={{ width: `${(c.nb_etapes_notees / TOTAL_ETAPES) * 100}%` }} /></div>
      <small>{c.nb_etapes_notees}/{TOTAL_ETAPES}</small>
    </div>
  );
}

// Un contrôle naît dès que le CC clique « À contrôler » sur un marché ; il est ensuite envoyé à un membre (service),
// puis à un CV. Chacun ne voit que ses contrôles. Un contrôle ne s'ouvre que si les informations du marché sont renseignées.
// Seul le CC / administrateur valide un contrôle dont toutes les étapes sont notées.
const aValider = (c) => !c.valide && c.nb_etapes_notees >= TOTAL_ETAPES;

export default function Controles({ naviguer }) {
  const { utilisateur } = useAuth();
  const estAdmin = utilisateur.role === "ADMIN";
  const estCV = utilisateur.role === "CV";

  const [controles, setControles] = useState([]);
  const [services, setServices] = useState([]);
  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("");
  const [filtreService, setFiltreService] = useState("");
  const [page, setPage] = useState(1);
  const [erreur, setErreur] = useState(null);
  const [chargement, setChargement] = useState(true);
  const [aTraiter, setATraiter] = useState([]);
  const [seulementMiens, setSeulementMiens] = useState(false);
  const [seulementAValider, setSeulementAValider] = useState(false);

  const charger = useCallback(() => {
    getControles().then(setControles).catch((err) => setErreur(formaterErreur(err))).finally(() => setChargement(false));
    getATraiter().then(setATraiter).catch(() => {});
    if (estAdmin) getServices().then(setServices).catch(() => {});
  }, [estAdmin]);
  useEffect(() => { charger(); }, [charger]);
  useEffect(() => { if (!erreur) return; const t = setTimeout(() => setErreur(null), 7000); return () => clearTimeout(t); }, [erreur]);

  const q = recherche.trim().toLowerCase();
  const filtres = controles.filter((c) =>
    (!filtreStatut || statutControle(c).label === filtreStatut) &&
    (!filtreService || String(c.id_service) === filtreService) &&
    (!seulementMiens || aTraiter.includes(c.id)) &&
    (!seulementAValider || aValider(c)) &&
    (!q || `${c.reference} ${c.entite} ${c.reference_marche} ${c.nature} ${c.service || ""}`.toLowerCase().includes(q))).sort((a, b) => b.id - a.id);
  const visibles = filtres.slice((page - 1) * TAILLE_PAGE, page * TAILLE_PAGE);
  const nbAValider = controles.filter(aValider).length;

  const sousTitre = estAdmin ? "Suivez l'avancement de tous les contrôles a posteriori."
    : estCV ? "Les contrôles des marchés qui t'ont été envoyés."
    : "Les contrôles des marchés notifiés à ton service.";

  return (
    <>
      <div style={{ position: "fixed", top: 16, left: "50%", transform: "translateX(-50%)", zIndex: 2000, width: "min(560px, 92vw)", display: "flex", flexDirection: "column", gap: 8, pointerEvents: "none" }}>
        {erreur && <div className="alerte alerte-erreur" style={{ pointerEvents: "auto", margin: 0, cursor: "pointer", boxShadow: "0 8px 24px rgba(0,0,0,.45)" }} onClick={() => setErreur(null)}>{erreur}</div>}
      </div>

      <div className="page-header">
        <div><h1>Contrôles</h1><p>{sousTitre}</p></div>
      </div>

      <div className="card">
        <div className="barre-filtres">
          <input className="input" style={{ minWidth: 240 }} placeholder="Rechercher un contrôle…" value={recherche} onChange={(e) => { setRecherche(e.target.value); setPage(1); }} />
          <select className="input" value={filtreStatut} onChange={(e) => { setFiltreStatut(e.target.value); setPage(1); }}>
            <option value="">Tous les statuts</option><option>À démarrer</option><option>En cours</option><option>Conforme</option><option>Non conforme</option>
          </select>
          {estAdmin && (
            <select className="input" value={filtreService} onChange={(e) => { setFiltreService(e.target.value); setPage(1); }}>
              <option value="">Tous les membres</option>
              {services.map((sv) => <option key={sv.id} value={sv.id}>{sv.nom}{sv.chef ? ` — ${sv.chef}` : ""}</option>)}
            </select>
          )}
          {estAdmin && (
            <label className="case" style={{ margin: 0 }}><input type="checkbox" checked={seulementAValider} onChange={(e) => { setSeulementAValider(e.target.checked); setPage(1); }} /> À valider ({nbAValider})</label>
          )}
          <label className="case" style={{ margin: 0 }}><input type="checkbox" checked={seulementMiens} onChange={(e) => { setSeulementMiens(e.target.checked); setPage(1); }} /> Mes contrôles à traiter ({aTraiter.length})</label>
        </div>

        {chargement ? <p>Chargement…</p> : filtres.length === 0 ? <div className="vide">Aucun contrôle.</div> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr>
                <th>N°</th><th>Établissement</th><th>Marché</th><th>Type</th><th>Date</th>
                {estAdmin && <th>Service</th>}
                <th>Avancement</th><th>Niveau</th><th>Statut</th><th className="num">Actions</th>
              </tr></thead>
              <tbody>
                {visibles.map((c) => {
                  const s = statutControle(c);
                  return (
                    <tr key={c.id}>
                      <td className="nowrap">{c.reference}</td><td>{c.entite}</td><td>{c.reference_marche}</td><td>{c.nature}</td><td>{formatDate(c.date_controle)}</td>
                      {estAdmin && <td>{c.service || "—"}</td>}
                      <td><Avancement c={c} /></td>
                      <td><span className="badge badge-info">{c.niveau || "—"}</span></td>
                      <td>
                        <span className={`badge ${s.classe}`}>{s.label}</span>
                        {estAdmin && aValider(c) && <span className="badge badge-warning" style={{ marginLeft: 6 }}>À valider</span>}
                      </td>
                      <td><div className="actions">
                        <button className="btn-icone" disabled={!c.marche_renseigne}
                                title={c.marche_renseigne ? "Ouvrir" : "Informations du marché à renseigner par le CV"}
                                style={c.marche_renseigne ? undefined : { opacity: 0.4, cursor: "not-allowed" }}
                                onClick={() => naviguer("detail-controle", { idControle: c.id })}><Icone nom="oeil" /></button>
                      </div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination total={filtres.length} page={page} taille={TAILLE_PAGE} onChange={setPage} />
      </div>
    </>
  );
}