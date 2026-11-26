import { useCallback, useEffect, useState } from "react";
import Icone from "../components/ui/Icone";
import Pagination from "../components/ui/Pagination";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import FormEntite from "../components/FormEntite";
import FormMarche from "../components/FormMarche";
import { useAuth } from "../context/AuthContext";
import { getEntites, supprimerEntite } from "../services/entites";
import { getMarches, supprimerMarche } from "../services/marches";
import { getPrmp, creerPrmp, modifierPrmp, supprimerPrmp } from "../services/prmp";
import { creerOuRecupererControle } from "../services/controles";
import { getServices, marquerAControler, envoyerMarches, getEquipe, assignerMarches } from "../services/envois";
import { formaterErreur } from "../utils/erreurs";
import { formatDate, formatMontant } from "../utils/format";

const TAILLE_PAGE = 8;
const VIDE_PRMP = { id: null, nom: "", id_entite: "", email: "" };
const REGEX_EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const FORMES_CONTRAT = { QUANTITE_FIXE: "À quantité fixe", COMMANDES: "À commandes" };
const FORMES_PRIX = { UNITAIRE: "Unitaire", FORFAITAIRE: "Forfaitaire" };
const montant = (v) => (v != null ? formatMontant(v) : "—");
const date = (v) => (v ? formatDate(v) : "—");

// fenêtre flottante : fermée uniquement par la croix (ou Échap) pour ne pas perdre la saisie
const STYLE_FENETRE = `
@keyframes fenetre-entree { from { opacity: 0; transform: translateY(14px) scale(.98); } to { opacity: 1; transform: none; } }
@keyframes fenetre-fond { from { opacity: 0; } to { opacity: 1; } }
.fenetre-fond { animation: fenetre-fond .15s ease; backdrop-filter: blur(4px); }
.fenetre-boite { padding: 0 !important; border-radius: 18px !important; overflow-y: auto; animation: fenetre-entree .2s ease;
  border-top: 3px solid #5b7cfa !important; box-shadow: 0 28px 70px rgba(0,0,0,.6) !important; }
.fenetre-entete { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 18px 26px;
  border-bottom: 1px solid rgba(255,255,255,.08); position: sticky; top: 0; z-index: 2; background: inherit; }
.fenetre-entete h3 { margin: 0; font-size: 1.15rem; letter-spacing: .2px; }
.fenetre-croix { width: 34px; height: 34px; border-radius: 50%; border: 0; cursor: pointer; font-size: 16px; line-height: 1;
  background: rgba(255,255,255,.07); color: inherit; transition: background .15s, transform .15s; }
.fenetre-croix:hover { background: rgba(239,68,68,.85); color: #fff; transform: rotate(90deg); }
.fenetre-corps { padding: 22px 26px 28px; }
/* le formulaire est affiché sans son propre en-tête ni lien « Retour » */
.fenetre-corps .page-header, .fenetre-corps [class*="retour"], .fenetre-corps [class*="Retour"] { display: none !important; }
.fenetre-corps .card { background: transparent !important; border: 0 !important; box-shadow: none !important; padding: 0 !important; }
`;

function Fenetre({ titre, onFermer, large, children }) {
  useEffect(() => {
    const f = (e) => { if (e.key === "Escape") onFermer(); };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [onFermer]);
  return (
    <div className="fenetre-fond" style={{ position: "fixed", inset: 0, background: "rgba(3,8,24,.65)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <style>{STYLE_FENETRE}</style>
      <div className="card fenetre-boite" style={{ width: `min(${large ? 980 : 620}px, 100%)`, maxHeight: "92vh", margin: 0 }}>
        <div className="fenetre-entete">
          <h3>{titre}</h3>
          <button type="button" className="fenetre-croix" title="Fermer" onClick={onFermer}>✕</button>
        </div>
        <div className="fenetre-corps">{children}</div>
      </div>
    </div>
  );
}

export default function EntitesMarches({ params, naviguer }) {
  const { utilisateur, droits } = useAuth();
  const estAdmin = utilisateur.role === "ADMIN";          // CC / administrateur (même rôle)
  const estChef = utilisateur.role === "CHEF_SERVICE";    // membre A, B ou C
  const estCV = utilisateur.role === "CV";                // contrôleur vérificateur : remplit les informations des marchés
  const listeCompacte = estAdmin || estChef;              // CC et membre : 4 colonnes, le reste dans la fiche (icône œil)
  const peutEntPrmp = estChef || estCV || droits.gererDonnees;      // ajouter / modifier / supprimer une entité et une PRMP : CC, membre et CV
  const peutMarches = droits.gererDonnees && !estChef && !estCV;   // ajouter / supprimer un marché : CC
  const peutModifier = peutMarches || estCV;                       // modifier un marché : CC (entité, objet) ou CV (informations)
  const [onglet, setOnglet] = useState(params.onglet || "entites");
  const [vue, setVue] = useState("liste");
  const [edition, setEdition] = useState(null);
  const [entites, setEntites] = useState([]);
  const [prmps, setPrmps] = useState([]);
  const [marches, setMarches] = useState([]);
  const [recherche, setRecherche] = useState(params.recherche || "");
  const [filtre, setFiltre] = useState("");
  const [page, setPage] = useState(1);
  const [aSupprimer, setASupprimer] = useState(null);
  const [message, setMessage] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [chargement, setChargement] = useState(true);
  const [detailMarche, setDetailMarche] = useState(null);
  const [formPrmp, setFormPrmp] = useState(VIDE_PRMP);
  const [formPrmpOuvert, setFormPrmpOuvert] = useState(false);

  // circuit d'envoi
  const [services, setServices] = useState([]);
  const [selection, setSelection] = useState([]);   // ids de marchés cochés
  const [aControler, setAControler] = useState(null); // ids en attente de confirmation « À contrôler »
  const [envoi, setEnvoi] = useState(null);           // ids en attente de confirmation d'envoi
  const [idService, setIdService] = useState("");
  const [filtreService, setFiltreService] = useState(""); // filtre « Tous les membres » (directeur)
  const [equipe, setEquipe] = useState([]);               // CV du service (pour le membre)
  const [envoiCV, setEnvoiCV] = useState(false);
  const [idCV, setIdCV] = useState("");
  const [idsCV, setIdsCV] = useState([]);                // marchés à envoyer au CV choisi
  const [filtreStatut, setFiltreStatut] = useState(""); // liste déroulante de filtre par statut (onglet Marchés)

  const charger = useCallback(() => {
    Promise.all([getEntites(), getPrmp(), getMarches()])
      .then(([e, p, m]) => { setEntites(e); setPrmps(p); setMarches(m); })
      .catch((err) => setErreur(formaterErreur(err)))
      .finally(() => setChargement(false));
    if (estAdmin) getServices().then(setServices).catch(() => {});
    if (estChef) getEquipe().then(setEquipe).catch(() => {});
  }, [estAdmin, estChef]);
  useEffect(() => { charger(); }, [charger]);
  useEffect(() => { if (!message) return; const t = setTimeout(() => setMessage(null), 4000); return () => clearTimeout(t); }, [message]);
  useEffect(() => { if (!erreur) return; const t = setTimeout(() => setErreur(null), 7000); return () => clearTimeout(t); }, [erreur]);

  const changerOnglet = (o) => { setOnglet(o); setFiltre(""); setRecherche(""); setPage(1); setFormPrmp(VIDE_PRMP); setFormPrmpOuvert(false); setSelection([]); setFiltreService(""); setFiltreStatut(""); };
  const termine = (msg) => { setVue("liste"); setEdition(null); setMessage(msg); charger(); };

  const q = recherche.trim().toLowerCase();
  const nbMarchesParEntite = (id) => marches.filter((m) => m.id_entite === id).length;

  // options du filtre par statut (selon le rôle) ; « Tous les statuts » = tout afficher
  const CASES_STATUT = estAdmin ? [
    { cle: "A_CONTROLER", label: "À contrôler", test: (m) => m.statut_controle === "A_CONTROLER" },
    { cle: "A_ENVOYER", label: "À envoyer", test: (m) => m.statut_controle === "A_ENVOYER" },
    { cle: "ENVOYE", label: "Envoyés", test: (m) => m.statut_controle === "ENVOYE" },
  ] : estChef ? [
    { cle: "A_CONTROLER", label: "À contrôler", test: (m) => m.statut_controle === "A_CONTROLER" },
    { cle: "A_TRANSMETTRE", label: "À envoyer à un CV", test: (m) => m.statut_controle === "ENVOYE" && !m.assigne_a },
    { cle: "TRANSMIS", label: "Envoyés à un CV", test: (m) => !!m.assigne_a },
  ] : estCV ? [
    { cle: "A_RENSEIGNER", label: "À renseigner", test: (m) => !m.renseigne },
    { cle: "RENSEIGNE", label: "Renseignés", test: (m) => !!m.renseigne },
  ] : [];

  const entitesFiltrees = entites.filter((e) =>
    (!filtre || e.type === filtre) && (!q || `${e.nom} ${e.region || ""}`.toLowerCase().includes(q))).sort((a, b) => b.id - a.id);
  const prmpsFiltres = prmps.filter((p) =>
    (!filtre || String(p.id_entite) === filtre) && (!q || `${p.nom} ${p.entite} ${p.email || ""}`.toLowerCase().includes(q))).sort((a, b) => b.id - a.id);
  const marchesFiltres = marches.filter((m) =>
    (!filtreStatut || CASES_STATUT.find((c) => c.cle === filtreStatut)?.test(m)) &&
    (!filtreService || String(m.id_service) === filtreService) &&
    (!filtre || m.nature === filtre) && (!q || `${m.reference || ""} ${m.objet} ${m.entite} ${m.prmp || ""} ${m.titulaire || ""} ${m.compte || ""}`.toLowerCase().includes(q))).sort((a, b) => b.id - a.id);

  const liste = onglet === "entites" ? entitesFiltrees : onglet === "prmp" ? prmpsFiltres : marchesFiltres;
  const visibles = liste.slice((page - 1) * TAILLE_PAGE, page * TAILLE_PAGE);

  // sélection multiple (directeur) : seuls les marchés pas encore envoyés sont cochables
  const statutDe = (id) => marches.find((m) => m.id === id)?.statut_controle;
  const selAControler = selection.filter((id) => statutDe(id) === "A_CONTROLER");
  const selAEnvoyer = selection.filter((id) => statutDe(id) === "A_ENVOYER");
  const estListeMarches = onglet === "marches";
  const cochables = !estListeMarches ? [] : estChef ? visibles.map((m) => m.id)
    : visibles.filter((m) => m.statut_controle !== "ENVOYE").map((m) => m.id);
  const toutCoche = cochables.length > 0 && cochables.every((id) => selection.includes(id));
  const basculer = (id) => setSelection((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const basculerTout = () => setSelection((s) => (toutCoche ? s.filter((id) => !cochables.includes(id)) : [...new Set([...s, ...cochables])]));

  const ouvrirEnvoi = (ids) => { setIdService(""); setEnvoi(ids); };

  const marquer = async () => {
    const ids = aControler; setAControler(null); setErreur(null);
    try {
      const r = await marquerAControler(ids);
      setSelection([]);
      setMessage(`${r.nb} marché(s) ajouté(s) à la liste des contrôles (statut « À envoyer »).`);
      charger();
    } catch (err) { setErreur(formaterErreur(err)); }
  };

  const confirmerEnvoi = async () => {
    if (!idService) { setErreur("Choisis le service destinataire."); return; }
    const ids = envoi; setErreur(null);
    try {
      const r = await envoyerMarches(ids, Number(idService));
      setEnvoi(null); setSelection([]);
      setMessage(`${r.nb} marché(s) envoyé(s) à ${r.service} (chef : ${r.chef}). Statut du contrôle : À démarrer.`);
      charger();
    } catch (err) { setErreur(formaterErreur(err)); }
  };

  const ouvrirEnvoiCV = (ids) => { setIdCV(""); setIdsCV(ids); setEnvoiCV(true); };

  const confirmerEnvoiCV = async () => {
    if (!idCV) { setErreur("Choisis le CV destinataire."); return; }
    setErreur(null);
    try {
      const r = await assignerMarches(idsCV, Number(idCV));
      setEnvoiCV(false); setSelection([]);
      setMessage(`${r.nb} marché(s) envoyé(s) à ${r.destinataire}.`);
      charger();
    } catch (err) { setErreur(formaterErreur(err)); }
  };

  const enregistrerPrmp = async (e) => {
    e.preventDefault(); setErreur(null);
    if (!formPrmp.nom.trim()) { setErreur("Le nom de la PRMP est obligatoire."); return; }
    if (!formPrmp.id_entite) { setErreur("Choisis l'entité de cette PRMP."); return; }
    const email = formPrmp.email.trim();
    if (email && !REGEX_EMAIL.test(email)) { setErreur("L'adresse e-mail n'est pas valide."); return; }
    const donnees = { nom: formPrmp.nom.trim(), id_entite: Number(formPrmp.id_entite), email };
    try {
      if (formPrmp.id) await modifierPrmp(formPrmp.id, donnees); else await creerPrmp(donnees);
      setMessage(formPrmp.id ? "PRMP modifiée." : "PRMP ajoutée.");
      setFormPrmp(VIDE_PRMP); setFormPrmpOuvert(false);
      charger();
    } catch (err) { setErreur(formaterErreur(err)); }
  };

  const confirmerSuppression = async () => {
    const cible = aSupprimer; setASupprimer(null); setErreur(null);
    try {
      if (cible.type === "entite") await supprimerEntite(cible.id);
      else if (cible.type === "prmp") await supprimerPrmp(cible.id);
      else await supprimerMarche(cible.id);
      setMessage(cible.type === "entite" ? "Entité supprimée." : cible.type === "prmp" ? "PRMP supprimée." : "Marché supprimé.");
      charger();
    } catch (err) { setErreur(formaterErreur(err)); }
  };

  // ouvre le contrôle déjà envoyé pour ce marché
  const controler = async (marche) => {
    try { const c = await creerOuRecupererControle(marche.id); naviguer("detail-controle", { idControle: c.id }); }
    catch (err) { setErreur(formaterErreur(err)); }
  };

  const natures = [...new Set(marches.map((m) => m.nature))].filter(Boolean);

  const messageSuppression = aSupprimer?.type === "marche"
    ? `Supprimer le marché « ${aSupprimer?.libelle} » ? Ses contrôles et documents rattachés seront aussi supprimés. Cette action est irréversible.`
    : aSupprimer?.type === "prmp"
    ? `Supprimer la PRMP « ${aSupprimer?.libelle} » ? Cette action est irréversible. Une PRMP rattachée à des marchés ne peut pas être supprimée.`
    : `Supprimer l'entité « ${aSupprimer?.libelle} » ? Cette action est irréversible.`;

  // statut du marché : bouton pour le directeur (À contrôler / À envoyer au service) et pour le membre (À envoyer au CV), simple badge pour les autres
  const celluleStatut = (m) => {
    const s = m.statut_controle;
    if (s === "ENVOYE") {
      if (estCV) return <span className="badge badge-info">{m.renseigne ? "Renseigné" : "À renseigner"}</span>;
      if (estChef && !m.assigne_a) return <button className="btn btn-sm" onClick={() => ouvrirEnvoiCV([m.id])}>À envoyer</button>;
      return <span className="badge badge-info">{m.assigne_a ? `Envoyé à ${m.assigne_a}` : m.service ? `Envoyé · ${m.service}` : "Envoyé"}</span>;
    }
    if (!estAdmin) return <span className="badge badge-warning">{s === "A_ENVOYER" ? "À envoyer" : "À contrôler"}</span>;
    if (s === "A_ENVOYER") return <button className="btn btn-sm" onClick={() => ouvrirEnvoi([m.id])}>À envoyer</button>;
    return <button className="btn btn-secondaire btn-sm" onClick={() => setAControler([m.id])}>À contrôler</button>;
  };

  // icônes d'action d'un marché (même jeu pour la liste compacte et la liste complète)
  const actionsMarche = (m) => (
    <div className="actions">
      <button className="btn-icone" title="Voir toutes les informations" onClick={() => setDetailMarche(m)}><Icone nom="oeil" /></button>
      {droits.noter && m.statut_controle === "ENVOYE" && (m.renseigne
        ? <button className="btn-icone" title="Ouvrir le contrôle" onClick={() => controler(m)}><Icone nom="controles" /></button>
        : <button className="btn-icone" disabled title="Informations à renseigner par le CV" style={{ opacity: 0.4, cursor: "not-allowed" }}><Icone nom="controles" /></button>)}
      {peutModifier && (
        <button className="btn-icone" title="Modifier" onClick={() => { setEdition(m); setVue("form-marche"); }}><Icone nom="crayon" /></button>
      )}
      {peutMarches && <button className="btn-icone danger" title="Supprimer" onClick={() => setASupprimer({ type: "marche", id: m.id, libelle: m.reference || m.objet })}><Icone nom="corbeille" /></button>}
    </div>
  );

  const caseMarche = (m) => (estAdmin || estChef) && (
    <td>{(estChef || m.statut_controle !== "ENVOYE") && <input type="checkbox" checked={selection.includes(m.id)} onChange={() => basculer(m.id)} />}</td>
  );
  const caseEntete = (estAdmin || estChef) && (
    <th style={{ width: 36 }}><input type="checkbox" checked={toutCoche} disabled={cochables.length === 0} onChange={basculerTout} title="Tout sélectionner" /></th>
  );

  return (
    <>
      <div style={{ position: "fixed", top: 16, left: "50%", transform: "translateX(-50%)", zIndex: 2000, width: "min(560px, 92vw)", display: "flex", flexDirection: "column", gap: 8, pointerEvents: "none" }}>
        {message && <div className="alerte alerte-succes" style={{ pointerEvents: "auto", margin: 0, boxShadow: "0 8px 24px rgba(0,0,0,.45)" }}>{message}</div>}
        {erreur && <div className="alerte alerte-erreur" style={{ pointerEvents: "auto", margin: 0, cursor: "pointer", boxShadow: "0 8px 24px rgba(0,0,0,.45)" }} onClick={() => setErreur(null)}>{erreur}</div>}
      </div>

      <div className="page-header">
        <div><h1>Entités, PRMP &amp; Marchés</h1><p>Liste des entités, des PRMP et des marchés publics à contrôler.</p></div>
        {(((onglet === "entites" || onglet === "prmp") && peutEntPrmp) || (onglet === "marches" && peutMarches)) && (
          <button className="btn" onClick={() => {
            if (onglet === "prmp") { setFormPrmp(VIDE_PRMP); setErreur(null); setFormPrmpOuvert(true); return; }
            setEdition(null); setVue(onglet === "entites" ? "form-entite" : "form-marche");
          }}>
            <Icone nom="plus" /> {onglet === "entites" ? "Ajouter une entité" : onglet === "prmp" ? "Ajouter une PRMP" : "Ajouter un marché"}
          </button>
        )}
      </div>

      <div className="card">
        <div className="tabs">
          <button className={`tab ${onglet === "entites" ? "actif" : ""}`} onClick={() => changerOnglet("entites")}>Entités ({entites.length})</button>
          <button className={`tab ${onglet === "prmp" ? "actif" : ""}`} onClick={() => changerOnglet("prmp")}>PRMP ({prmps.length})</button>
          <button className={`tab ${onglet === "marches" ? "actif" : ""}`} onClick={() => changerOnglet("marches")}>Marchés ({marches.length})</button>
        </div>

        <div className="barre-filtres">
          <input className="input" style={{ minWidth: 240 }} placeholder="Filtrer…" value={recherche} onChange={(e) => { setRecherche(e.target.value); setPage(1); }} />
          {onglet === "entites" ? (
            <select className="input" value={filtre} onChange={(e) => { setFiltre(e.target.value); setPage(1); }}>
              <option value="">Tous les types</option><option value="STD">STD</option><option value="CTD">CTD</option><option value="EPN">EPN</option>
            </select>
          ) : onglet === "prmp" ? (
            <select className="input" value={filtre} onChange={(e) => { setFiltre(e.target.value); setPage(1); }}>
              <option value="">Toutes les entités</option>{entites.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
            </select>
          ) : (
            <select className="input" value={filtre} onChange={(e) => { setFiltre(e.target.value); setPage(1); }}>
              <option value="">Toutes les natures</option>{natures.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          )}
          {estAdmin && onglet === "marches" && (
            <select className="input" value={filtreService} onChange={(e) => { setFiltreService(e.target.value); setPage(1); }}>
              <option value="">Tous les membres</option>
              {services.map((sv) => <option key={sv.id} value={sv.id}>{sv.nom}{sv.chef ? ` — ${sv.chef}` : ""}</option>)}
            </select>
          )}
          {onglet === "marches" && CASES_STATUT.length > 0 && (
            <select className="input" value={filtreStatut} onChange={(e) => { setFiltreStatut(e.target.value); setPage(1); }}>
              <option value="">Tous les statuts</option>
              {CASES_STATUT.map((c) => <option key={c.cle} value={c.cle}>{c.label} ({marches.filter(c.test).length})</option>)}
            </select>
          )}
        </div>

        {(estAdmin || estChef) && estListeMarches && selection.length > 0 && (
          <div className="alerte alerte-info" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <strong>{selection.length} marché(s) sélectionné(s)</strong>
            {selAControler.length > 0 && <button className="btn btn-secondaire btn-sm" onClick={() => setAControler(selAControler)}>À contrôler ({selAControler.length})</button>}
            {selAEnvoyer.length > 0 && <button className="btn btn-sm" onClick={() => ouvrirEnvoi(selAEnvoyer)}>Envoyer ({selAEnvoyer.length})</button>}
            {estChef && <button className="btn btn-sm" onClick={() => ouvrirEnvoiCV(selection)}>Envoyer à un CV</button>}
            <button className="btn btn-secondaire btn-sm" onClick={() => setSelection([])}>Désélectionner</button>
          </div>
        )}

        {chargement ? <p>Chargement…</p> : liste.length === 0 ? <div className="vide">Aucun résultat.</div> : (
          <div className="table-wrap">
            {onglet === "entites" ? (
              <table className="table">
                <thead><tr><th>N°</th><th>Nom de l'entité</th><th>Type</th><th>Région</th><th className="num">Nb marchés</th><th className="num">Actions</th></tr></thead>
                <tbody>
                  {visibles.map((e) => (
                    <tr key={e.id}>
                      <td className="nowrap">ENT-{String(e.id).padStart(3, "0")}</td><td>{e.nom}</td>
                      <td><span className="badge badge-info">{e.type}</span></td><td>{e.region || "—"}</td>
                      <td className="num">{nbMarchesParEntite(e.id)}</td>
                      <td><div className="actions">
                        <button className="btn-icone" title="Voir ses marchés" onClick={() => { setOnglet("marches"); setRecherche(e.nom); setFiltre(""); setPage(1); }}><Icone nom="oeil" /></button>
                        {peutEntPrmp && <>
                          <button className="btn-icone" title="Modifier" onClick={() => { setEdition(e); setVue("form-entite"); }}><Icone nom="crayon" /></button>
                          <button className="btn-icone danger" title="Supprimer" onClick={() => setASupprimer({ type: "entite", id: e.id, libelle: e.nom })}><Icone nom="corbeille" /></button>
                        </>}
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : onglet === "prmp" ? (
              <table className="table">
                <thead><tr><th>N°</th><th>Nom de la PRMP</th><th>Entité</th><th>E-mail</th><th className="num">Nb marchés</th><th className="num">Actions</th></tr></thead>
                <tbody>
                  {visibles.map((p) => (
                    <tr key={p.id}>
                      <td className="nowrap">PRMP-{String(p.id).padStart(3, "0")}</td><td>{p.nom}</td><td>{p.entite}</td><td>{p.email || "—"}</td><td className="num">{p.nb_marches}</td>
                      <td><div className="actions">
                        {peutEntPrmp && <>
                          <button className="btn-icone" title="Modifier" onClick={() => { setFormPrmp({ id: p.id, nom: p.nom, id_entite: String(p.id_entite), email: p.email || "" }); setErreur(null); setFormPrmpOuvert(true); }}><Icone nom="crayon" /></button>
                          <button className="btn-icone danger" title="Supprimer" onClick={() => setASupprimer({ type: "prmp", id: p.id, libelle: p.nom })}><Icone nom="corbeille" /></button>
                        </>}
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : listeCompacte ? (
              /* CC et membre : objet, compte, entité, contrôle — le reste s'ouvre avec l'icône œil */
              <table className="table">
                <thead><tr>
                  {caseEntete}
                  <th>Objet</th><th>Compte</th><th>Entité</th><th>Contrôle</th><th className="num">Actions</th>
                </tr></thead>
                <tbody>
                  {visibles.map((m) => (
                    <tr key={m.id}>
                      {caseMarche(m)}
                      <td style={{ maxWidth: 360 }}>{m.objet}</td><td className="nowrap">{m.compte || "—"}</td><td>{m.entite}</td>
                      <td>{celluleStatut(m)}</td>
                      <td>{actionsMarche(m)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="table">
                <thead><tr>
                  {caseEntete}
                  <th>Référence</th><th>Objet</th><th>Entité</th><th>PRMP</th><th>Nature</th><th>Compte</th><th>Mode de passation</th><th className="num">Montant</th><th>Année</th><th>Particularité</th><th>Contrôle</th><th className="num">Actions</th>
                </tr></thead>
                <tbody>
                  {visibles.map((m) => (
                    <tr key={m.id}>
                      {caseMarche(m)}
                      <td className="nowrap">{m.reference || "—"}</td><td style={{ maxWidth: 220 }}>{m.objet}</td><td>{m.entite}</td><td>{m.prmp || "—"}</td><td>{m.nature || "—"}</td><td className="nowrap">{m.compte || "—"}</td><td>{m.mode_passation || "—"}</td>
                      <td className="num">{montant(m.montant)}</td><td>{m.annee_exercice || "—"}</td>
                      <td>{m.hors_ppm && <span className="badge badge-danger">Hors PPM</span>} {m.marche_regularisation && <span className="badge badge-warning">Régularisation</span>}</td>
                      <td>{celluleStatut(m)}</td>
                      <td>{actionsMarche(m)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
        <Pagination total={liste.length} page={page} taille={TAILLE_PAGE} onChange={setPage} />
      </div>

      {vue === "form-entite" && (
        <Fenetre titre={edition ? "Modifier l'entité" : "Ajouter une entité"} onFermer={() => { setVue("liste"); setEdition(null); }}>
          <FormEntite entite={edition} onTermine={termine} onAnnuler={() => { setVue("liste"); setEdition(null); }} />
        </Fenetre>
      )}
      {vue === "form-marche" && (
        <Fenetre large titre={edition ? "Modifier le marché" : "Ajouter un marché"} onFermer={() => { setVue("liste"); setEdition(null); }}>
          <FormMarche marche={edition} onTermine={termine} onAnnuler={() => { setVue("liste"); setEdition(null); }} />
        </Fenetre>
      )}
      {formPrmpOuvert && peutEntPrmp && (
        <Fenetre titre={formPrmp.id ? "Modifier la PRMP" : "Ajouter une PRMP"} onFermer={() => { setFormPrmp(VIDE_PRMP); setErreur(null); setFormPrmpOuvert(false); }}>
          <form onSubmit={enregistrerPrmp} noValidate>
            <div className="form-grille">
              <div className="champ"><label>Nom de la PRMP <span className="requis">*</span></label>
                <input className="input" value={formPrmp.nom} onChange={(e) => setFormPrmp({ ...formPrmp, nom: e.target.value })} placeholder="Ex : Rakoto Hery" /></div>
              <div className="champ"><label>Entité <span className="requis">*</span></label>
                <select className="input" value={formPrmp.id_entite} onChange={(e) => setFormPrmp({ ...formPrmp, id_entite: e.target.value })}>
                  <option value="">Sélectionner une entité</option>
                  {entites.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
                </select></div>
              <div className="champ"><label>E-mail</label>
                <input className="input" type="email" value={formPrmp.email} onChange={(e) => setFormPrmp({ ...formPrmp, email: e.target.value })} placeholder="Ex : rakoto.hery@exemple.mg" /></div>
            </div>
            <div className="form-actions">
              <button className="btn" type="submit">{formPrmp.id ? "Enregistrer" : "Ajouter"}</button>
              <button className="btn btn-secondaire" type="button" onClick={() => { setFormPrmp(VIDE_PRMP); setErreur(null); setFormPrmpOuvert(false); }}>Annuler</button>
            </div>
          </form>
        </Fenetre>
      )}

      {detailMarche && (
        <div onClick={() => setDetailMarche(null)}
             style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.45)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div className="card" onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 760, maxHeight: "85vh", overflowY: "auto" }}>
            <div className="card-entete">
              <h3>Marché {detailMarche.reference || "à renseigner"}</h3>
              <button className="btn-icone" title="Fermer" onClick={() => setDetailMarche(null)}>✕</button>
            </div>
            {!detailMarche.renseigne && (
              <div className="alerte alerte-info">Les informations de ce marché ne sont pas encore renseignées par le CV.</div>
            )}
            <dl className="info-grille" style={{ margin: 0 }}>
              {[
                ["Objet", detailMarche.objet || "—"],
                ["Compte", detailMarche.compte || "—"],
                ["Entité", detailMarche.entite || "—"],
                ["Référence", detailMarche.reference || "—"],
                ["PRMP", detailMarche.prmp || "—"],
                ["Nature", detailMarche.nature || "—"],
                ["Mode de passation", detailMarche.mode_passation || "—"],
                ["Montant", montant(detailMarche.montant)],
                ["Année d'exercice", detailMarche.annee_exercice || "—"],
                ["Titulaire", detailMarche.titulaire || "—"],
                ["Particularité", [detailMarche.hors_ppm && "Hors PPM", detailMarche.marche_regularisation && "Régularisation"].filter(Boolean).join(", ") || "—"],
                ["N° de saisie", detailMarche.numero_saisie || "—"],
                ["Direction / Service", detailMarche.direction_service || "—"],
                ["Forme du contrat", FORMES_CONTRAT[detailMarche.forme_contrat] || "—"],
                ["Forme du prix", FORMES_PRIX[detailMarche.forme_prix] || "—"],
                ["Montant minimum", montant(detailMarche.montant_min)],
                ["Montant maximum", montant(detailMarche.montant_max)],
                ["Montant du TEF", montant(detailMarche.montant_tef)],
                ["Délai d'exécution", detailMarche.delai_execution || "—"],
                ["Financement", detailMarche.financement || "—"],
                ["Date de signature", date(detailMarche.date_signature)],
                ["Date d'approbation", date(detailMarche.date_approbation)],
                ["Date de notification", date(detailMarche.date_notification)],
              ].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          </div>
        </div>
      )}

      {envoi && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.6)", zIndex: 900, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
             onClick={() => setEnvoi(null)}>
          <div className="card" onClick={(e) => e.stopPropagation()} style={{ width: "min(480px, 100%)", margin: 0 }}>
            <div className="card-entete"><h3>Envoyer au chef de service</h3>
              <button type="button" className="btn-icone" title="Fermer" onClick={() => setEnvoi(null)}>×</button></div>
            <p style={{ marginTop: 0 }}>
              <strong>{envoi.length}</strong> marché(s) seront envoyés. Chaque contrôle apparaîtra avec le statut « À démarrer » chez le chef du service choisi.
            </p>
            <div className="champ"><label>Service destinataire <span className="requis">*</span></label>
              <select className="input" value={idService} onChange={(e) => setIdService(e.target.value)}>
                <option value="">Sélectionner un service</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id} disabled={!s.chef}>{s.nom} — {s.chef ? `chef : ${s.chef}` : "aucun chef de service"}</option>
                ))}
              </select></div>
            <div className="form-actions" style={{ justifyContent: "flex-end" }}>
              <button className="btn btn-secondaire" type="button" onClick={() => setEnvoi(null)}>Annuler</button>
              <button className="btn" type="button" onClick={confirmerEnvoi}>Confirmer l'envoi</button>
            </div>
          </div>
        </div>
      )}

      {envoiCV && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.6)", zIndex: 900, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
             onClick={() => setEnvoiCV(false)}>
          <div className="card" onClick={(e) => e.stopPropagation()} style={{ width: "min(480px, 100%)", margin: 0 }}>
            <div className="card-entete"><h3>Envoyer à un CV</h3>
              <button type="button" className="btn-icone" title="Fermer" onClick={() => setEnvoiCV(false)}>×</button></div>
            <p style={{ marginTop: 0 }}><strong>{idsCV.length}</strong> marché(s) seront envoyés. Le CV pourra remplir leurs informations.</p>
            <div className="champ"><label>Contrôleur vérificateur <span className="requis">*</span></label>
              <select className="input" value={idCV} onChange={(e) => setIdCV(e.target.value)}>
                <option value="">Sélectionner un CV</option>
                {equipe.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
              </select>
              {equipe.length === 0 && <small style={{ color: "var(--text-muted)" }}>Aucun CV actif dans ton service.</small>}
            </div>
            <div className="form-actions" style={{ justifyContent: "flex-end" }}>
              <button className="btn btn-secondaire" type="button" onClick={() => setEnvoiCV(false)}>Annuler</button>
              <button className="btn" type="button" onClick={confirmerEnvoiCV} disabled={equipe.length === 0}>Confirmer l'envoi</button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog ouvert={!!aControler} titre="Marquer à contrôler ?" danger={false} libelleConfirmer="Confirmer"
        message={`${aControler?.length ?? 0} marché(s) passeront au statut « À envoyer » et apparaîtront dans la liste des contrôles. Tu pourras ensuite les envoyer à un chef de service.`}
        onConfirmer={marquer} onAnnuler={() => setAControler(null)} />
      <ConfirmDialog ouvert={!!aSupprimer} titre="Confirmer la suppression"
        message={messageSuppression}
        onConfirmer={confirmerSuppression} onAnnuler={() => setASupprimer(null)} />
    </>
  );
}