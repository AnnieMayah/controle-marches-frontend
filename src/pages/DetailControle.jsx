import { useCallback, useEffect, useState } from "react";
import Icone from "../components/ui/Icone";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import { useAuth } from "../context/AuthContext";
import { getEtapes, getTypesDocument } from "../services/reference";
import { getIrregularitesControle, ajouterIrregularite, modifierIrregularite, supprimerIrregularite } from "../services/irregularites";
import { getDocumentsMarche, getCompletude, uploaderDocument, modifierDocument, supprimerDocument, urlFichier } from "../services/documents";
import { getAnomalies, getMarches } from "../services/marches";
import { urlFicheExcel } from "../services/divers";
import { formaterErreur } from "../utils/erreurs";
import { formatDate, formatMontant, statutControle } from "../utils/format";
import CircuitControle from "../components/CircuitControle";
import PiecesConstat from "../components/PiecesConstat";
import { getAnomaliesDetaillees } from "../services/anomalies";
import { getControle, saisirNoteEtape, validerControle, envoyerResultat } from "../services/controles";
import { getCatalogue, ajouterObservationCatalogue, modifierObservationCatalogue, supprimerObservationCatalogue } from "../services/observations";

const CONSTAT_VIDE = {
  id_controle_etape: "", irregularite: "", observation: "", observations_generales: "", description_risque: "",
  description: "", texte_applicable: "", risque: "Moyen", recommandation: "", impacte_attribution: false,
};
const COOLDOWN_MS = 5000; // bouton Enregistrer grisé quelques secondes après un enregistrement

// Les observations sélectionnées sont stockées en JSON dans la colonne "observations"
const parseObs = (s) => {
  if (!s) return [];
  try { const v = JSON.parse(s); return Array.isArray(v) ? v : [String(s)]; }
  catch { return [s]; }
};

const TXT = { overflowWrap: "anywhere", wordBreak: "break-word", minWidth: 0 };

function ObservationsEtape({ catalogue, selection, disabled, estAdmin, onToggle, onAjouter, onModifier, onSupprimer }) {
  const [ouvert, setOuvert] = useState(false);
  const [nouveau, setNouveau] = useState("");
  const [edit, setEdit] = useState(null); // { id, texte }
  const ajouter = () => { const t = nouveau.trim(); if (!t) return; onAjouter(t); setNouveau(""); };
  const validerEdit = () => {
    const t = (edit?.texte || "").trim(); if (!t) return;
    onModifier(catalogue.find((c) => c.id === edit.id), t); setEdit(null);
  };
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 6 }}>
        {selection.map((o) => (
          <span key={o} className="badge badge-info"
                style={{ ...TXT, display: "inline-flex", alignItems: "flex-start", gap: 6, whiteSpace: "normal", maxWidth: "100%", textAlign: "left" }}>
            <span style={TXT}>{o}</span>
            {!disabled && <button type="button" onClick={() => onToggle(o)}
              style={{ background: "none", border: 0, color: "inherit", cursor: "pointer", padding: 0 }}>×</button>}
          </span>
        ))}
      </div>
      <button type="button" className="input" disabled={disabled} style={{ textAlign: "left", cursor: "pointer" }}
              onClick={() => setOuvert((v) => !v)}>
        {selection.length ? `${selection.length} sélectionnée(s)` : "Sélectionner des observations"} {ouvert ? "▴" : "▾"}
      </button>
      {ouvert && !disabled && (
        <div style={{ border: "1px solid var(--border)", borderRadius: 8, padding: 6, marginTop: 4 }}>
          <div style={{ maxHeight: 260, overflowY: "auto" }}>
            {catalogue.length === 0 && <small>Liste vide : ajoute une observation ci-dessous.</small>}
            {catalogue.map((it) => (
              <div key={it.id} style={{ display: "flex", alignItems: "flex-start", gap: 6, padding: "3px 0" }}>
                {edit?.id === it.id ? (
                  <>
                    <textarea className="input" rows={2} autoFocus value={edit.texte} style={{ flex: 1 }}
                      onChange={(e) => setEdit({ ...edit, texte: e.target.value })}
                      onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); validerEdit(); } if (e.key === "Escape") setEdit(null); }} />
                    <button type="button" className="btn-icone" title="Valider la modification" onClick={validerEdit}>✓</button>
                    <button type="button" className="btn-icone" title="Annuler" onClick={() => setEdit(null)}>↩</button>
                  </>
                ) : (
                  <>
                    <label className="case" style={{ flex: 1, alignItems: "flex-start", ...TXT }}>
                      <input type="checkbox" checked={selection.includes(it.libelle)} onChange={() => onToggle(it.libelle)} />
                      <span style={TXT}>{it.libelle}</span>
                    </label>
                    <button type="button" className="btn-icone" title="Modifier" onClick={() => setEdit({ id: it.id, texte: it.libelle })}><Icone nom="crayon" /></button>
                    {estAdmin && <button type="button" className="btn-icone danger" title="Supprimer de la liste" onClick={() => onSupprimer(it)}>×</button>}
                  </>
                )}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
            <input className="input" value={nouveau} placeholder="Nouvelle observation dans la liste"
                   onChange={(e) => setNouveau(e.target.value)}
                   onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); ajouter(); } }} />
            <button type="button" className="btn btn-sm" disabled={!nouveau.trim()} onClick={ajouter}>+</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function DetailControle({ params, naviguer }) {
  const { utilisateur, droits } = useAuth();
  const id = params.idControle;
  const estAdmin = utilisateur.role === "ADMIN"; // adapte à la valeur réelle du rôle

  const [controle, setControle] = useState(null);
  const [etapes, setEtapes] = useState([]);
  const [irregs, setIrregs] = useState([]);
  const [docs, setDocs] = useState([]);
  const [anomalies, setAnomalies] = useState([]);
  const [onglet, setOnglet] = useState(params.onglet === "detection" ? "constats" : params.onglet || "infos");
  const [notes, setNotes] = useState({});
  const [catalogue, setCatalogue] = useState({});
  const [bloques, setBloques] = useState({});
  const [formOuvert, setFormOuvert] = useState(false);
  const [obsASupprimer, setObsASupprimer] = useState(null); // { idEtape, item }
  const [types, setTypes] = useState([]);
  const [completude, setCompletude] = useState(null);
  const [docModal, setDocModal] = useState(false);
  const [idType, setIdType] = useState("");
  const [fichier, setFichier] = useState(null);
  const [cleFichier, setCleFichier] = useState(0);
  const [envoi, setEnvoi] = useState(false);
  const [editDoc, setEditDoc] = useState(null); // { id, id_type_document }
  const [docASupprimer, setDocASupprimer] = useState(null);
  const [glisse, setGlisse] = useState(false);
  const [erreur, setErreur] = useState(null);
  const [succes, setSucces] = useState(null);
  const [enCours, setEnCours] = useState(null);
  const [confirmValider, setConfirmValider] = useState(false);
  const [aSupprimer, setASupprimer] = useState(null);
  const [constat, setConstat] = useState(CONSTAT_VIDE);
  const [enEdition, setEnEdition] = useState(null);
  const [prmpNom, setPrmpNom] = useState("—");
  const [suggestionsDet, setSuggestionsDet] = useState([]);
  const [enEnvoi, setEnEnvoi] = useState(false);

  const charger = useCallback(async () => {
    try {
      const [c, e] = await Promise.all([getControle(id), getEtapes()]);
      setControle(c); setEtapes(e);
      getMarches().then((ms) => setPrmpNom(ms.find((x) => x.id === c.id_marche)?.prmp || "—")).catch(() => {});
      const map = {};
      c.etapes_notees.forEach((x) => { map[x.id_etape] = { note: x.note, obs: parseObs(x.observations) }; });
      setNotes(map);
      getCatalogue().then((l) => {
        const g = {}; l.forEach((o) => { (g[o.id_etape] ||= []).push(o); }); setCatalogue(g);
      }).catch(() => {});
      const [i, d, a] = await Promise.all([getIrregularitesControle(id), getDocumentsMarche(c.id_marche), getAnomalies(c.id_marche)]);
      setIrregs(i); setDocs(d); setAnomalies(a.suggestions);
      getAnomaliesDetaillees(c.id_marche).then(setSuggestionsDet).catch(() => {});
      getTypesDocument().then(setTypes).catch(() => {});
      getCompletude(c.id_marche).then(setCompletude).catch(() => {});
    } catch (err) { setErreur(formaterErreur(err)); }
  }, [id]);
  useEffect(() => { charger(); }, [charger]);
  useEffect(() => { if (!succes) return; const t = setTimeout(() => setSucces(null), 3500); return () => clearTimeout(t); }, [succes]);
  useEffect(() => { if (!erreur) return; const t = setTimeout(() => setErreur(null), 7000); return () => clearTimeout(t); }, [erreur]);

  if (!controle) return <>{erreur ? <div className="alerte alerte-erreur">{erreur}</div> : <p>Chargement du contrôle…</p>}</>;

  const m = controle.marche;
  const utiliserSuggestion = (a) => {
    const det = suggestionsDet.find((x) => x.description === a);
    const et = det?.etape && controle.etapes_notees.find((x) => x.libelle_etape === det.etape);
    setConstat((c) => ({ ...c, description: a, texte_applicable: det?.texte_applicable || c.texte_applicable,
                         id_controle_etape: et ? String(et.id) : c.id_controle_etape }));
    setFormOuvert(true);
  };
  const statut = statutControle(controle);
  const peutEditer = droits.noter && !controle.valide && controle.niveau !== "VALIDATION";
  const toutesNotees = etapes.length > 0 && controle.nb_etapes_notees >= etapes.length;
  const peutValider = droits.valider && !controle.valide && toutesNotees && controle.niveau === "VALIDATION";
  const peutExporter = estAdmin || utilisateur.role === "CHEF_SERVICE";

  // Observations de l'étape choisie dans le formulaire de constat
  const etapeChoisie = controle.etapes_notees.find((x) => String(x.id) === String(constat.id_controle_etape));
  const obsEtape = etapeChoisie ? parseObs(etapeChoisie.observations) : [];
  const dejaUtilisee = (o) => irregs.some((i) => i.id !== enEdition && i.libelle_etape === etapeChoisie?.libelle_etape && i.irregularite === o);
  const fermerForm = () => { setEnEdition(null); setConstat(CONSTAT_VIDE); setFormOuvert(false); };

  const majNote = (idEtape, champ, valeur) => setNotes((p) => ({ ...p, [idEtape]: { ...p[idEtape], [champ]: valeur } }));

  const toggleObs = (idEtape, libelle) => setNotes((p) => {
    const obs = p[idEtape]?.obs || [];
    return { ...p, [idEtape]: { ...p[idEtape], obs: obs.includes(libelle) ? obs.filter((o) => o !== libelle) : [...obs, libelle] } };
  });

  const ajouterCatalogue = async (idEtape, libelle) => {
    try {
      const n = await ajouterObservationCatalogue(idEtape, libelle);
      setCatalogue((p) => ({ ...p, [idEtape]: [...(p[idEtape] || []), n] }));
      setSucces("Observation ajoutée à la liste.");
    } catch (err) { setErreur(formaterErreur(err)); }
  };

  const supprimerCatalogue = async (idEtape, item) => {
    try {
      await supprimerObservationCatalogue(item.id, utilisateur.id);
      setCatalogue((p) => ({ ...p, [idEtape]: (p[idEtape] || []).filter((x) => x.id !== item.id) }));
      setNotes((p) => ({ ...p, [idEtape]: { ...p[idEtape], obs: (p[idEtape]?.obs || []).filter((o) => o !== item.libelle) } }));
      setSucces("Observation supprimée de la liste.");
    } catch (err) { setErreur(formaterErreur(err)); }
  };

  // ---- Documents du marché ----
  const typeUtilise = (idTypeDoc, exceptIdDoc) => docs.some((d) => d.id !== exceptIdDoc && d.id_type_document === idTypeDoc);

  const fermerDocModal = () => { setDocModal(false); setIdType(""); setFichier(null); setCleFichier((k) => k + 1); setGlisse(false); };

  const rechargerDocs = async () => {
    const [d, comp] = await Promise.all([getDocumentsMarche(controle.id_marche), getCompletude(controle.id_marche)]);
    setDocs(d); setCompletude(comp);
    getAnomalies(controle.id_marche).then((a) => setAnomalies(a.suggestions)).catch(() => {});
  };

  const televerser = async (e) => {
    e.preventDefault(); setErreur(null);
    if (!idType) { setErreur("Choisis le type de document."); return; }
    if (!fichier) { setErreur("Choisis un fichier à déposer."); return; }
    setEnvoi(true);
    try {
      await uploaderDocument(fichier, controle.id_marche, idType);
      fermerDocModal();
      await rechargerDocs();
      setSucces("Document ajouté avec succès.");
    } catch (err) { setErreur(formaterErreur(err)); } finally { setEnvoi(false); }
  };

  const enregistrerDoc = async () => {
    try {
      await modifierDocument(editDoc.id, Number(editDoc.id_type_document));
      setEditDoc(null); await rechargerDocs(); setSucces("Document modifié avec succès.");
    } catch (err) { setErreur(formaterErreur(err)); }
  };

  const confirmerSuppDoc = async () => {
    const cible = docASupprimer; setDocASupprimer(null);
    try { await supprimerDocument(cible.id); await rechargerDocs(); setSucces("Document supprimé."); }
    catch (err) { setErreur(formaterErreur(err)); }
  };

  const modifierCatalogue = async (idEtape, item, libelle) => {
    if (!item || libelle === item.libelle) return;
    try {
      const n = await modifierObservationCatalogue(item.id, libelle);
      setCatalogue((p) => ({ ...p, [idEtape]: (p[idEtape] || []).map((x) => (x.id === item.id ? n : x)) }));
      setNotes((p) => ({ ...p, [idEtape]: { ...p[idEtape], obs: (p[idEtape]?.obs || []).map((o) => (o === item.libelle ? libelle : o)) } }));
      setSucces("Observation modifiée.");
    } catch (err) { setErreur(formaterErreur(err)); }
  };

  const enregistrerNote = async (idEtape) => {
    const s = notes[idEtape] || {};
    if (s.note === undefined || s.note === null || s.note === "") { setErreur("Choisis une note de 0 à 4 pour cette étape."); return; }
    setErreur(null); setEnCours(idEtape);
    try {
      await saisirNoteEtape(id, idEtape, Number(s.note), JSON.stringify(s.obs || []), utilisateur.id);
      setControle(await getControle(id));
      setSucces("Note et observations enregistrées avec succès.");
      setBloques((p) => ({ ...p, [idEtape]: true }));
      setTimeout(() => setBloques((p) => ({ ...p, [idEtape]: false })), COOLDOWN_MS);
    } catch (err) { setErreur(formaterErreur(err)); } finally { setEnCours(null); }
  };

  const valider = async () => {
    setConfirmValider(false); setErreur(null);
    try {
      const r = await validerControle(id, utilisateur.id);
      await charger();
      const n = r?.notification;
      setSucces(n?.ok
        ? `Contrôle validé définitivement. Résultat envoyé à ${n.destinataire}.`
        : `Contrôle validé définitivement. E-mail non envoyé : ${n?.erreur || "erreur inconnue"}`);
    } catch (err) { setErreur(formaterErreur(err)); }
  };

  const notifier = async () => {
    setErreur(null); setEnEnvoi(true);
    try {
      const r = await envoyerResultat(id);
      setSucces(r.mode_dev
        ? "Aucun e-mail réellement envoyé : config_mail.py n'est pas configuré (mode développement)."
        : `Résultat envoyé à ${r.destinataire}.`);
    } catch (err) { setErreur(formaterErreur(err)); }
    finally { setEnEnvoi(false); }
  };

  const ajouterConstat = async (e) => {
    e.preventDefault(); setErreur(null);
    if (!enEdition && !constat.id_controle_etape) { setErreur("Choisis l'étape concernée par ce constat."); return; }
    if (!constat.description.trim()) { setErreur("La description du constat est obligatoire."); return; }
    try {
      if (enEdition) { await modifierIrregularite(enEdition, constat); setEnEdition(null); }
      else await ajouterIrregularite({ ...constat, id_controle_etape: Number(constat.id_controle_etape) });
      setConstat(CONSTAT_VIDE);
      setFormOuvert(false);
      const [i, c] = await Promise.all([getIrregularitesControle(id), getControle(id)]);
      setIrregs(i); setControle(c); setSucces(enEdition ? "Constat modifié." : "Constat enregistré.");
    } catch (err) { setErreur(formaterErreur(err)); }
  };

  const confirmerSuppression = async () => {
    const cible = aSupprimer; setASupprimer(null);
    try {
      await supprimerIrregularite(cible.id);
      const [i, c] = await Promise.all([getIrregularitesControle(id), getControle(id)]);
      setIrregs(i); setControle(c); setSucces("Constat supprimé.");
    } catch (err) { setErreur(formaterErreur(err)); }
  };

  const infos = [
    ["Référence du contrôle", controle.reference], ["Marché", m.reference], ["Entité", m.entite], ["PRMP", prmpNom], ["Nature", m.nature],
    ["Mode de passation", m.mode_passation], ["Montant", formatMontant(m.montant)], ["Titulaire", m.titulaire || "—"],
    ["Année d'exercice", m.annee_exercice], ["Date du contrôle", formatDate(controle.date_controle)],
    ["Note globale", controle.note_globale !== null ? `${controle.note_globale} / 4` : "—"],
  ];

  return (
    <>
      <button className="retour" onClick={() => naviguer("controles")}>‹ Retour</button>
      <div className="page-header">
        <h1>Détail du contrôle</h1>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <span className={`badge ${statut.classe}`}>{statut.label}</span>
          {peutExporter && (
            <a className="btn btn-secondaire btn-sm" href={urlFicheExcel(controle.id)}>
              <Icone nom="telecharger" taille={15} /> Générer un rapport Excel
            </a>
          )}
          {peutValider && <button className="btn btn-sm" onClick={() => setConfirmValider(true)}><Icone nom="check" taille={15} /> Valider le contrôle</button>}
          {controle.valide && droits.valider && (
            <button className="btn btn-sm" disabled={enEnvoi} onClick={notifier}>
              {enEnvoi ? "Envoi…" : "Notifier la PRMP"}
            </button>
          )}
        </div>
      </div>

      <div style={{ position: "fixed", top: 16, left: "50%", transform: "translateX(-50%)", zIndex: 2000, width: "min(560px, 92vw)", display: "flex", flexDirection: "column", gap: 8, pointerEvents: "none" }}>
        {succes && <div className="alerte alerte-succes" style={{ pointerEvents: "auto", margin: 0, boxShadow: "0 8px 24px rgba(0,0,0,.45)" }}>{succes}</div>}
        {erreur && <div className="alerte alerte-erreur" style={{ pointerEvents: "auto", margin: 0, cursor: "pointer", boxShadow: "0 8px 24px rgba(0,0,0,.45)" }} onClick={() => setErreur(null)}>{erreur}</div>}
      </div>

      {controle.valide && <div className="alerte alerte-info">Ce contrôle est validé : il n'est plus modifiable.</div>}

      <div className="card ctrl-entete">
        <div className="ctrl-logo"><Icone nom="entites" taille={28} /></div>
        <div><h3>{m.entite}</h3><p style={{ margin: 0 }}>{m.reference} — {m.objet}</p></div>
        <div className="ctrl-meta">
          <div>Référence<strong>{controle.reference}</strong></div>
          <div>Date<strong>{formatDate(controle.date_controle)}</strong></div>
          <div>Type<strong>{m.nature}</strong></div>
        </div>
      </div>

      <div className="tabs-soulignes">
        {[
          ["infos", "Informations"],
          ["notation", "Notation des étapes"],
          ["pieces", `Pièces jointes (${docs.length})`],
          ["constats", `Constats (${irregs.length})`],
          ["circuit", "Circuit de validation"],
        ].map(([k, l]) => (
          <button key={k} className={`tab-s ${onglet === k ? "actif" : ""}`} onClick={() => setOnglet(k)}>{l}</button>
        ))}
      </div>

      {onglet === "infos" && (
        <div className="grille-2">
          <div className="card">
            <div className="card-entete"><h3>Informations générales</h3></div>
            <dl className="info-grille" style={{ margin: 0 }}>{infos.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            <div style={{ marginTop: 14, display: "flex", gap: 8, flexWrap: "wrap" }}>
              {m.hors_ppm && <span className="badge badge-danger">Hors PPM</span>}
              {m.marche_regularisation && <span className="badge badge-warning">Marché de régularisation</span>}
            </div>
          </div>
          <div className="card">
            <div className="card-entete"><h3>Constats principaux</h3></div>
            {irregs.length === 0 ? (
              <div className="constat"><span className="constat-point" style={{ background: "var(--success)" }}>✓</span>Aucune irrégularité constatée pour le moment.</div>
            ) : irregs.slice(0, 5).map((i) => (
              <div className="constat" key={i.id}>
                <span className="constat-point" style={{ background: i.impacte_attribution ? "var(--danger)" : "var(--warning)" }}>!</span>
                <span>{i.description}<br /><small style={{ color: "var(--text-muted)" }}>{i.libelle_etape}</small></span>
              </div>
            ))}
            <div className="card-entete" style={{ marginTop: 18 }}><h3>Pièces jointes</h3></div>
            {docs.length === 0 ? <p>Aucune pièce jointe.</p> : docs.slice(0, 4).map((d) => (
              <div className="constat" key={d.id} style={{ justifyContent: "space-between" }}>
                <span>{d.nom_fichier}<br /><small style={{ color: "var(--text-muted)" }}>{d.type_document}</small></span>
                <a className="btn-icone" href={urlFichier(d.chemin_fichier)} target="_blank" rel="noreferrer" title="Télécharger"><Icone nom="telecharger" /></a>
              </div>
            ))}
          </div>
        </div>
      )}

      {onglet === "notation" && (
        <div className="card">
          <div className="bandeau">
            <span>Note globale : <strong>{controle.note_globale ?? "—"}</strong> / 4</span>
            <span>Conclusion {controle.valide ? "" : "provisoire "}: <span className={`badge ${statut.classe}`}>{controle.valide ? statut.label : (controle.nb_etapes_notees ? controle.conclusion.replace("_", " ").toLowerCase() : "—")}</span></span>
            <span>Étapes notées : <strong>{controle.nb_etapes_notees} / {etapes.length}</strong></span>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Étape</th><th style={{ width: 100 }}>Note (0-4)</th><th>Observations</th><th></th></tr></thead>
              <tbody>
                {etapes.map((et, idx) => {
                  const s = notes[et.id] || {};
                  // une étape n'est modifiable que si toutes les précédentes sont enregistrées
                  const precedentesNotees = etapes.slice(0, idx).every((p) =>
                    controle.etapes_notees.some((x) => x.id_etape === p.id && x.note !== null && x.note !== undefined));
                  const verrou = !peutEditer || !precedentesNotees;
                  return (
                    <tr key={et.id} style={!precedentesNotees ? { opacity: 0.5 } : undefined}>
                      <td>{et.ordre}. {et.libelle}</td>
                      <td>
                        <select className="input" disabled={verrou} value={s.note ?? ""} onChange={(e) => majNote(et.id, "note", e.target.value)}>
                          <option value="">—</option>{[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
                        </select>
                      </td>
                      <td>
                        <ObservationsEtape catalogue={catalogue[et.id] || []} selection={s.obs || []} disabled={verrou} estAdmin={estAdmin}
                          onToggle={(o) => toggleObs(et.id, o)}
                          onAjouter={(t) => ajouterCatalogue(et.id, t)}
                          onModifier={(it, t) => modifierCatalogue(et.id, it, t)}
                          onSupprimer={(it) => setObsASupprimer({ idEtape: et.id, item: it })} />
                      </td>
                      <td>{peutEditer && (
                        <button className="btn btn-sm" disabled={verrou || enCours === et.id || bloques[et.id]} onClick={() => enregistrerNote(et.id)}>
                          {enCours === et.id ? "…" : bloques[et.id] ? "Enregistré ✓" : "Enregistrer"}
                        </button>)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="echelle">0 : importantes irrégularités · 1 : irrégularités · 2 : généralement acceptable · 3 : acceptable · 4 : excellente maîtrise.
            {!droits.noter && " Tu as un accès en lecture seule à ce contrôle."}</p>
        </div>
      )}

      {onglet === "constats" && (
        <>
          {anomalies.length > 0 && peutEditer && (
            <div className="alerte alerte-info">
              <strong>Suggestions du module de détection (aide à la décision)</strong>
              <ul>
                {anomalies.map((a, i) => (
                  <li key={i}>{a}{" "}
                    <button className="lien-voir" onClick={() => { utiliserSuggestion(a); setOnglet("constats"); }}>Utiliser comme constat</button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="card">
            <div className="card-entete"><h3>Constats enregistrés</h3>
              {peutEditer && !formOuvert && <button className="btn btn-sm" onClick={() => setFormOuvert(true)}>+ Ajouter un constat</button>}
            </div>
            {irregs.length === 0 ? <div className="vide">Aucun constat enregistré.</div> : (
              <div className="table-wrap"><table className="table">
                <thead><tr><th>Étape</th><th>Irrégularité</th><th>Observation</th><th>Observations générales</th><th>Risque</th><th>Niveau de risque</th><th>Constat</th><th>Texte applicable</th><th>Recommandation</th><th>Pièces</th><th></th></tr></thead>
                <tbody>
                  {irregs.map((i) => (
                    <tr key={i.id}>
                      <td>{i.libelle_etape}</td>
                      <td style={{ overflowWrap: "anywhere" }}>{i.irregularite || "—"}</td>
                      <td style={{ overflowWrap: "anywhere" }}>{i.observation || "—"}</td>
                      <td style={{ overflowWrap: "anywhere" }}>{i.observations_generales || "—"}</td>
                      <td style={{ overflowWrap: "anywhere" }}>{i.description_risque || "—"}</td>
                      <td>{i.risque || "—"}</td>
                      <td style={{ overflowWrap: "anywhere" }}>{i.description}{i.impacte_attribution && <> <span className="badge badge-danger">Impacte l'attribution</span></>}</td>
                      <td>{i.texte_applicable || "—"}</td><td>{i.recommandation || "—"}</td>
                      <td><PiecesConstat idIrregularite={i.id} documents={docs} editable={peutEditer} /></td>
                      <td>{peutEditer && <div className="actions">
                        <button className="btn-icone" title="Modifier" onClick={() => {
                          setFormOuvert(true); setEnEdition(i.id);
                          setConstat({
                            ...CONSTAT_VIDE,
                            id_controle_etape: String(controle.etapes_notees.find((x) => x.libelle_etape === i.libelle_etape)?.id ?? ""),
                            irregularite: i.irregularite || "",
                            observation: i.observation || "",
                            observations_generales: i.observations_generales || "",
                            description_risque: i.description_risque || "",
                            description: i.description,
                            texte_applicable: i.texte_applicable || "",
                            risque: i.risque || "Moyen",
                            recommandation: i.recommandation || "",
                            impacte_attribution: !!i.impacte_attribution,
                          });
                        }}><Icone nom="crayon" /></button>
                        <button className="btn-icone danger" title="Supprimer" onClick={() => setASupprimer(i)}><Icone nom="corbeille" /></button>
                      </div>}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </div>

          {peutEditer && formOuvert && (
            <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.6)", zIndex: 900, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }} onClick={fermerForm}>
            <form className="card" onSubmit={ajouterConstat} noValidate onClick={(e) => e.stopPropagation()}
                  style={{ width: "min(680px, 100%)", maxHeight: "90vh", overflowY: "auto", margin: 0 }}>
              <div className="card-entete"><h3>{enEdition ? "Modifier le constat" : "Ajouter un constat"}</h3>
                <button type="button" className="btn-icone" title="Fermer" onClick={fermerForm}>×</button></div>
              {controle.etapes_notees.length === 0 ? <p>Note d'abord au moins une étape (onglet « Notation des étapes ») pour pouvoir lui rattacher un constat.</p> : (
                <>
                  <div className="form-grille">
                    <div className="champ"><label>Étape concernée <span className="requis">*</span></label>
                      <select className="input" disabled={!!enEdition} value={constat.id_controle_etape} onChange={(e) => setConstat({ ...constat, id_controle_etape: e.target.value })}>
                        <option value="">Sélectionner une étape</option>
                        {controle.etapes_notees.map((x) => <option key={x.id} value={x.id}>{x.libelle_etape}</option>)}
                      </select></div>
                  </div>
                  <div className="champ"><label>Irrégularité (observations de l'étape)</label>
                    <select className="input" disabled={!constat.id_controle_etape} value={constat.irregularite}
                            onChange={(e) => setConstat({ ...constat, irregularite: e.target.value })}>
                      <option value="">{!constat.id_controle_etape ? "Choisis d'abord une étape" : obsEtape.length ? "Sélectionner une observation" : "Aucune observation pour cette étape"}</option>
                      {constat.irregularite && !obsEtape.includes(constat.irregularite) && <option value={constat.irregularite}>{constat.irregularite}</option>}
                      {obsEtape.map((o, k) => (
                        <option key={k} value={o} disabled={dejaUtilisee(o)}>{o}{dejaUtilisee(o) ? " (déjà utilisée)" : ""}</option>
                      ))}
                    </select></div>
                  <div className="champ"><label>Observation</label>
                    <textarea className="input" style={{ minHeight: 56 }} rows={2} value={constat.observation}
                      onChange={(e) => setConstat({ ...constat, observation: e.target.value })}
                      placeholder="Ex : PPM non transmis au Trésor Public" /></div>
                  <div className="champ"><label>Observations générales</label>
                    <textarea className="input" style={{ minHeight: 56 }} rows={2} value={constat.observations_generales}
                      onChange={(e) => setConstat({ ...constat, observations_generales: e.target.value })} /></div>
                  <div className="champ"><label>Description du risque</label>
                    <textarea className="input" style={{ minHeight: 56 }} rows={2} value={constat.description_risque}
                      onChange={(e) => setConstat({ ...constat, description_risque: e.target.value })} /></div>
                  <div className="champ"><label>Niveau de risque</label>
                    <select className="input" value={constat.risque}
                            onChange={(e) => setConstat({ ...constat, risque: e.target.value })}>
                      <option value="Faible">Faible</option>
                      <option value="Moyen">Moyen</option>
                      <option value="Élevé">Élevé</option>
                    </select></div>
                  <div className="champ"><label>Texte réglementaire applicable</label>
                    <textarea className="input" style={{ minHeight: 56 }} rows={2} value={constat.texte_applicable}
                      onChange={(e) => setConstat({ ...constat, texte_applicable: e.target.value })}
                      placeholder="Ex : Article 45 de la loi n°2016-055 : « … »" /></div>
                  <div className="champ"><label>Description du constat <span className="requis">*</span></label>
                    <textarea className="input" value={constat.description} onChange={(e) => setConstat({ ...constat, description: e.target.value })} /></div>
                  <div className="champ"><label>Recommandation / mesure corrective</label>
                    <textarea className="input" value={constat.recommandation} onChange={(e) => setConstat({ ...constat, recommandation: e.target.value })} /></div>
                  <label className="case"><input type="checkbox" disabled={!!enEdition} checked={constat.impacte_attribution} onChange={(e) => setConstat({ ...constat, impacte_attribution: e.target.checked })} /> Cette irrégularité impacte l'attribution du marché (non-conformité automatique)</label>
                  <div className="form-actions">
                    <button className="btn" type="submit">Enregistrer le constat</button>
                    <button className="btn btn-secondaire" type="button" onClick={fermerForm}>Annuler</button>
                  </div>
                </>
              )}
            </form>
            </div>
          )}
        </>
      )}

      {onglet === "pieces" && (
        <div className="card">
          <div className="card-entete"><h3>Pièces jointes du marché</h3>
            <button className="btn btn-secondaire btn-sm" onClick={() => setDocModal(true)}>Gérer les documents</button></div>
          {completude && (completude.complet ? (
            <div className="alerte alerte-succes"><strong>Dossier complet ✓</strong></div>
          ) : (
            <div className="alerte alerte-info">
              <strong>Pièces manquantes ({completude.pieces_manquantes.length})</strong>
              {droits.gererDocuments && <small> — clique sur une pièce pour l'ajouter</small>}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 10 }}>
                {completude.pieces_manquantes.map((p) => (
                  <button key={p} type="button" className="badge badge-warning" disabled={!droits.gererDocuments}
                    style={{ cursor: droits.gererDocuments ? "pointer" : "default", border: "1px solid currentColor", borderRadius: 8, padding: "5px 12px", background: "rgba(255,255,255,.04)" }}
                    onClick={() => { const t = types.find((x) => x.libelle === p); if (t) { setIdType(String(t.id)); setDocModal(true); } }}>{p}</button>
                ))}
              </div>
            </div>
          ))}
          {docs.length === 0 ? <div className="vide">Aucun document déposé pour ce marché.</div> : (
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Type</th><th>Fichier</th><th>Taille</th><th>Ajouté le</th><th className="num">Actions</th></tr></thead>
              <tbody>{docs.map((d) => (
                <tr key={d.id}>
                  <td>{editDoc?.id === d.id ? (
                    <select className="input" value={editDoc.id_type_document} onChange={(e) => setEditDoc({ ...editDoc, id_type_document: e.target.value })}>
                      {types.map((t) => (
                        <option key={t.id} value={t.id} disabled={typeUtilise(t.id, d.id)}>{t.libelle}{typeUtilise(t.id, d.id) ? " (déjà ajouté)" : ""}</option>
                      ))}
                    </select>) : d.type_document}</td>
                  <td style={{ overflowWrap: "anywhere" }}>{d.nom_fichier}</td>
                  <td>{d.taille_ko} Ko</td><td>{formatDate(d.date_upload)}</td>
                  <td><div className="actions">
                    {editDoc?.id === d.id ? (<>
                      <button className="btn btn-sm" onClick={enregistrerDoc}>Enregistrer</button>
                      <button className="btn btn-secondaire btn-sm" onClick={() => setEditDoc(null)}>Annuler</button></>) : (<>
                      <a className="btn-icone" href={urlFichier(d.chemin_fichier)} target="_blank" rel="noreferrer" title="Aperçu / télécharger"><Icone nom="telecharger" /></a>
                      {droits.gererDocuments && <>
                        <button className="btn-icone" title="Modifier le type" onClick={() => setEditDoc({ id: d.id, id_type_document: d.id_type_document })}><Icone nom="crayon" /></button>
                        <button className="btn-icone danger" title="Supprimer" onClick={() => setDocASupprimer(d)}><Icone nom="corbeille" /></button></>}</>)}
                  </div></td>
                </tr>
              ))}</tbody></table></div>
          )}
        </div>
      )}

      {onglet === "circuit" && <CircuitControle idControle={id} />}

      <ConfirmDialog ouvert={confirmValider} titre="Valider le contrôle" danger={false} libelleConfirmer="Valider définitivement"
        message="Une fois validé, ce contrôle ne pourra plus être modifié. La conclusion sera figée et prise en compte dans les statistiques."
        onConfirmer={valider} onAnnuler={() => setConfirmValider(false)} />
      {docModal && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.6)", zIndex: 900, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
             onClick={fermerDocModal}>
          <div className="card" onClick={(e) => e.stopPropagation()}
               style={{ width: "min(520px, 100%)", maxHeight: "90vh", overflowY: "auto", margin: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}>
              <div className="ctrl-logo" style={{ width: 42, height: 42 }}><Icone nom="televerser" taille={22} /></div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3 style={{ margin: 0 }}>Ajouter un document</h3>
                <small style={{ color: "var(--text-muted)" }}>Marché {m.reference}</small>
              </div>
              <button type="button" className="btn-icone" title="Fermer" onClick={fermerDocModal}>×</button>
            </div>

            {droits.gererDocuments ? (
              <form onSubmit={televerser} noValidate>
                <div className="champ"><label>Type de document <span className="requis">*</span></label>
                  <select className="input" value={idType} onChange={(e) => setIdType(e.target.value)}>
                    <option value="">Sélectionner un type</option>
                    {types.map((t) => (
                      <option key={t.id} value={t.id} disabled={typeUtilise(t.id)}>{t.libelle}{typeUtilise(t.id) ? " (déjà ajouté)" : ""}</option>
                    ))}
                  </select></div>

                <div className="champ"><label>Fichier <span className="requis">*</span></label>
                  <label
                    onDragOver={(e) => { e.preventDefault(); setGlisse(true); }}
                    onDragLeave={() => setGlisse(false)}
                    onDrop={(e) => { e.preventDefault(); setGlisse(false); const f = e.dataTransfer.files[0]; if (f) setFichier(f); }}
                    style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, padding: "26px 16px", textAlign: "center", cursor: "pointer",
                             border: `2px dashed ${glisse || fichier ? "var(--primary, #5b7cff)" : "var(--border)"}`, borderRadius: 12,
                             background: glisse ? "rgba(91,124,255,.12)" : "transparent", transition: "all .15s" }}>
                    <Icone nom="televerser" taille={28} />
                    {fichier ? (<>
                      <strong style={{ overflowWrap: "anywhere" }}>{fichier.name}</strong>
                      <small style={{ color: "var(--text-muted)" }}>{Math.max(1, Math.round(fichier.size / 1024))} Ko — clique pour changer de fichier</small>
                    </>) : (<>
                      <strong>Glisse un fichier ici</strong>
                      <small style={{ color: "var(--text-muted)" }}>ou clique pour parcourir</small>
                    </>)}
                    <input key={cleFichier} type="file" hidden onChange={(e) => setFichier(e.target.files[0] || null)} />
                  </label></div>

                <div className="form-actions" style={{ justifyContent: "flex-end" }}>
                  <button className="btn btn-secondaire" type="button" onClick={fermerDocModal}>Annuler</button>
                  <button className="btn" type="submit" disabled={envoi}><Icone nom="televerser" /> {envoi ? "Envoi…" : "Déposer"}</button>
                </div>
              </form>
            ) : (
              <p>Tu n'as pas le droit d'ajouter des documents.</p>
            )}
          </div>
        </div>
      )}
      <ConfirmDialog ouvert={!!docASupprimer} titre="Supprimer ce document ?"
        message={`Le fichier « ${docASupprimer?.nom_fichier ?? ""} » sera définitivement supprimé.`}
        libelleConfirmer="Supprimer" onConfirmer={confirmerSuppDoc} onAnnuler={() => setDocASupprimer(null)} />
      <ConfirmDialog ouvert={!!obsASupprimer} titre="Supprimer cette observation ?"
        message={`« ${obsASupprimer?.item.libelle ?? ""} » sera supprimée de la liste de l'étape. Les contrôles déjà enregistrés ne sont pas affectés.`}
        libelleConfirmer="Supprimer"
        onConfirmer={() => { const c = obsASupprimer; setObsASupprimer(null); supprimerCatalogue(c.idEtape, c.item); }}
        onAnnuler={() => setObsASupprimer(null)} />
      <ConfirmDialog ouvert={!!aSupprimer} titre="Supprimer ce constat ?" message="Cette action est irréversible et peut modifier la conclusion du contrôle."
        onConfirmer={confirmerSuppression} onAnnuler={() => setASupprimer(null)} />
    </>
  );
}