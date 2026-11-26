import { useEffect, useState } from "react";
import Icone from "../components/ui/Icone";
import Pagination from "../components/ui/Pagination";
import { useAuth } from "../context/AuthContext";
import { getControles } from "../services/controles";
import { urlRapportPdf, urlRapportGlobal, urlExportExcel } from "../services/divers";
import { formaterErreur } from "../utils/erreurs";
import { formatDate, statutControle } from "../utils/format";

const TAILLE_PAGE = 8;

// Calendrier d'années : grille de 12 années, navigation ‹ ›
function SelecteurAnnee({ valeur, onChange }) {
  const [ouvert, setOuvert] = useState(false);
  const anneeCourante = new Date().getFullYear();
  const [debut, setDebut] = useState(anneeCourante - 11);
  const annees = Array.from({ length: 12 }, (_, i) => debut + i);
  const choisir = (a) => { onChange(a === "" ? "" : String(a)); setOuvert(false); };
  return (
    <div style={{ position: "relative" }}>
      <button type="button" className="input" onClick={() => setOuvert((v) => !v)}
              style={{ textAlign: "left", cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span>{valeur || "Toutes les années"}</span><span>▾</span>
      </button>
      {ouvert && (
        <div className="card" style={{ position: "absolute", zIndex: 30, top: "105%", left: 0, width: 270, padding: 10, margin: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <button type="button" className="btn-icone" title="Années précédentes" onClick={() => setDebut(debut - 12)}>‹</button>
            <strong>{debut} – {debut + 11}</strong>
            <button type="button" className="btn-icone" title="Années suivantes" disabled={debut + 11 >= anneeCourante} onClick={() => setDebut(Math.min(debut + 12, anneeCourante - 11))}>›</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
            {annees.map((a) => (
              <button key={a} type="button" className={`btn btn-sm ${String(a) === valeur ? "" : "btn-secondaire"}`} disabled={a > anneeCourante} onClick={() => choisir(a)}>{a}</button>
            ))}
          </div>
          <button type="button" className="btn btn-secondaire btn-sm" style={{ width: "100%", marginTop: 8 }} onClick={() => choisir("")}>Toutes les années</button>
        </div>
      )}
    </div>
  );
}

export default function Rapports({ naviguer }) {
  const { utilisateur } = useAuth();
  const estAdmin = utilisateur.role === "ADMIN"; // le rapport global concerne tous les contrôles
  const peutExporter = estAdmin || utilisateur.role === "CHEF_SERVICE"; // export Excel (CC et membres)
  const [controles, setControles] = useState([]);
  const [debut, setDebut] = useState("");
  const [fin, setFin] = useState("");
  const [nature, setNature] = useState("");
  const [page, setPage] = useState(1);
  const [erreur, setErreur] = useState(null);
  const [succes, setSucces] = useState(null);
  const [chargement, setChargement] = useState(true);
  const [modal, setModal] = useState(false);
  const [p, setP] = useState({ annee: "", debut: "", fin: "", region: "" });
  const maj = (k) => (e) => setP({ ...p, [k]: e.target.value });

  useEffect(() => { getControles().then(setControles).catch((e) => setErreur(formaterErreur(e))).finally(() => setChargement(false)); }, []);
  useEffect(() => { if (!succes) return; const t = setTimeout(() => setSucces(null), 3500); return () => clearTimeout(t); }, [succes]);
  useEffect(() => { if (!erreur) return; const t = setTimeout(() => setErreur(null), 7000); return () => clearTimeout(t); }, [erreur]);

  // seuls les contrôles validés (conclus) ont un rapport
  const valides = controles.filter((c) => c.valide);
  const rapports = valides.filter((c) =>
    (!nature || c.nature === nature) && (!debut || c.date_controle >= debut) && (!fin || c.date_controle <= fin));
  const natures = [...new Set(valides.map((c) => c.nature))];
  const visibles = rapports.slice((page - 1) * TAILLE_PAGE, page * TAILLE_PAGE);

  const generer = () => {
    if (p.debut && p.fin && p.debut > p.fin) { setErreur("La date de début doit être antérieure à la date de fin."); return; }
    setErreur(null);
    window.open(urlRapportGlobal(p), "_blank");
    setModal(false);
    setSucces("Génération du rapport Word lancée. Le téléchargement démarre.");
  };

  return (
    <>
      <div style={{ position: "fixed", top: 16, left: "50%", transform: "translateX(-50%)", zIndex: 2000, width: "min(560px, 92vw)", display: "flex", flexDirection: "column", gap: 8, pointerEvents: "none" }}>
        {succes && <div className="alerte alerte-succes" style={{ pointerEvents: "auto", margin: 0, boxShadow: "0 8px 24px rgba(0,0,0,.45)" }}>{succes}</div>}
        {erreur && <div className="alerte alerte-erreur" style={{ pointerEvents: "auto", margin: 0, cursor: "pointer", boxShadow: "0 8px 24px rgba(0,0,0,.45)" }} onClick={() => setErreur(null)}>{erreur}</div>}
      </div>

      <div className="page-header">
        <div><h1>Rapports</h1><p>Consultez et téléchargez les rapports des contrôles validés.</p></div>
        {estAdmin && <button className="btn" onClick={() => setModal(true)}><Icone nom="telecharger" /> Générer le rapport Word</button>}
      </div>

      <div className="card">
        <div className="barre-filtres">
          <label style={{ fontSize: 12.5, color: "var(--text-muted)" }}>Période du</label>
          <input className="input" type="date" value={debut} onChange={(e) => { setDebut(e.target.value); setPage(1); }} />
          <label style={{ fontSize: 12.5, color: "var(--text-muted)" }}>au</label>
          <input className="input" type="date" value={fin} onChange={(e) => { setFin(e.target.value); setPage(1); }} />
          <select className="input" value={nature} onChange={(e) => { setNature(e.target.value); setPage(1); }}>
            <option value="">Tous les types</option>{natures.map((n) => <option key={n}>{n}</option>)}
          </select>
          {peutExporter && (
            <a className="btn btn-secondaire btn-sm"
               href={urlExportExcel({ date_debut: debut, date_fin: fin, type: nature })}>
              <Icone nom="telecharger" taille={15} /> Exporter en Excel
            </a>
          )}
        </div>

        {chargement ? <p>Chargement…</p> : rapports.length === 0 ? <div className="vide">Aucun rapport validé pour ces critères.</div> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>N°</th><th>Titre</th><th>Entité</th><th>Type</th><th>Date</th><th>Statut</th><th className="num">Actions</th></tr></thead>
              <tbody>
                {visibles.map((c) => {
                  const s = statutControle(c);
                  return (
                    <tr key={c.id}>
                      <td className="nowrap">RPT-{String(c.id).padStart(3, "0")}</td><td>Rapport de contrôle — {c.reference_marche}</td><td>{c.entite}</td><td>{c.nature}</td>
                      <td>{formatDate(c.date_controle)}</td><td><span className={`badge ${s.classe}`}>{s.label}</span></td>
                      <td><div className="actions">
                        <button className="btn-icone" title="Voir le contrôle" onClick={() => naviguer("detail-controle", { idControle: c.id })}><Icone nom="oeil" /></button>
                        <a className="btn-icone" title="Télécharger le PDF" href={urlRapportPdf(c.id_marche)} target="_blank" rel="noreferrer"><Icone nom="telecharger" /></a>
                      </div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination total={rapports.length} page={page} taille={TAILLE_PAGE} onChange={setPage} />
      </div>

      {modal && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.6)", zIndex: 900, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
             onClick={() => setModal(false)}>
          <div className="card" onClick={(e) => e.stopPropagation()}
               style={{ width: "min(600px, 100%)", maxHeight: "90vh", overflowY: "auto", margin: 0 }}>
            <div className="card-entete">
              <h3>Rapport global de mission (Word)</h3>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span className="badge badge-info">Format .docx</span>
                <button type="button" className="btn-icone" title="Fermer" onClick={() => setModal(false)}>×</button>
              </div>
            </div>
            <p style={{ color: "var(--text)", marginTop: 0 }}>
              Génère le rapport de tous les contrôles <strong>validés</strong> (couverture, méthodologie, tableaux, graphiques, irrégularités,
              recommandations, conclusion et annexes). Les passages à rédiger sont surlignés « [À compléter] ».
            </p>
            <div className="form-grille">
              <div className="champ"><label>Exercice (année)</label>
                <SelecteurAnnee valeur={p.annee} onChange={(a) => setP({ ...p, annee: a })} /></div>
              <div className="champ"><label htmlFor="g-region">Région (couverture)</label>
                <input id="g-region" className="input" placeholder="Ex : Haute Matsiatra" value={p.region} onChange={maj("region")} /></div>
              <div className="champ"><label htmlFor="g-debut">Contrôles du</label>
                <input id="g-debut" className="input" type="date" value={p.debut} onChange={maj("debut")} /></div>
              <div className="champ"><label htmlFor="g-fin">au</label>
                <input id="g-fin" className="input" type="date" value={p.fin} onChange={maj("fin")} /></div>
            </div>
            <div className="form-actions" style={{ justifyContent: "flex-end" }}>
              <button className="btn btn-secondaire" type="button" onClick={() => setModal(false)}>Annuler</button>
              <button className="btn" type="button" onClick={generer}><Icone nom="telecharger" /> Générer</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}