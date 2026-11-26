import { useCallback, useEffect, useState } from "react";
import ChampMotDePasse from "../components/ui/ChampMotDePasse";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../theme/ThemeContext";
import { changerMotDePasse, getUtilisateurs, creerUtilisateur, basculerActif, changerRole, listerServices } from "../services/auth";
import { formaterErreur } from "../utils/erreurs";
import { LIBELLES_ROLES } from "../utils/format";
import { validerEmail, validerMotDePasse } from "../utils/validation";

// Titres liés à un service : le membre (chef de service) et le CV. Le CC / administrateur n'a pas de service.
const ROLES_SERVICE = ["CHEF_SERVICE", "CV"];
// Titres attribuables (seul le CC / administrateur peut les attribuer)
const LIBELLES = {
  ADMIN: "CC / Administrateur",
  CHEF_SERVICE: "Membre (chef de service)",
  CV: "Contrôleur vérificateur (CV)",
  PCNM: "PCNM",
  ENTITE: "Entité",
  INVITE: "Invité (lecture seule)",
};
const libelleRole = (r) => LIBELLES[r] || (LIBELLES_ROLES && LIBELLES_ROLES[r]) || r;
const UTILISATEUR_VIDE = { nom: "", prenom: "", email: "", login: "", mot_de_passe: "", role: "INVITE", id_service: "" };

/** Une ligne du tableau : titre (rôle) + service, enregistrés ensemble. */
function LigneUtilisateur({ u, moi, services, onEnregistrer, onBasculer }) {
  const [role, setRole] = useState(u.role);
  const [idService, setIdService] = useState(u.id_service ? String(u.id_service) : "");
  useEffect(() => { setRole(u.role); setIdService(u.id_service ? String(u.id_service) : ""); }, [u.role, u.id_service]);

  const besoinService = ROLES_SERVICE.includes(role);
  const modifie = role !== u.role || (besoinService ? idService : "") !== (u.id_service ? String(u.id_service) : "");
  // un ancien rôle (ex. COLLECTE) reste affiché tant qu'on ne l'a pas changé
  const options = LIBELLES[u.role] ? LIBELLES : { ...LIBELLES, [u.role]: libelleRole(u.role) };

  return (
    <tr>
      <td>{u.prenom} {u.nom}</td>
      <td>{u.login}</td>
      <td>{u.email || "—"}</td>
      <td>{moi ? libelleRole(u.role) : (
        <select className="input" style={{ minWidth: 200 }} value={role}
                onChange={(e) => { setRole(e.target.value); if (!ROLES_SERVICE.includes(e.target.value)) setIdService(""); }}>
          {Object.entries(options).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>)}</td>
      <td>{moi ? (u.service || "—") : (besoinService ? (
        <select className="input" style={{ minWidth: 130 }} value={idService} onChange={(e) => setIdService(e.target.value)}>
          <option value="">— Choisir —</option>
          {services.map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}
        </select>) : "—")}</td>
      <td><span className={`badge ${u.actif ? "badge-success" : "badge-muted"}`}>{u.actif ? "Actif" : "Désactivé"}</span></td>
      <td style={{ whiteSpace: "nowrap" }}>
        {!moi && modifie && <button className="btn btn-sm" style={{ marginRight: 6 }}
          onClick={() => onEnregistrer(u.id, role, besoinService ? idService : "")}>Enregistrer</button>}
        {!moi && <button className="btn btn-secondaire btn-sm" onClick={() => onBasculer(u.id)}>{u.actif ? "Désactiver" : "Réactiver"}</button>}
      </td>
    </tr>
  );
}

export default function Parametres() {
  const { utilisateur, droits } = useAuth();
  const { theme, basculerTheme } = useTheme();
  const [mdp, setMdp] = useState({ ancien: "", nouveau: "", confirmation: "" });
  const [msgMdp, setMsgMdp] = useState(null);
  const [users, setUsers] = useState([]);
  const [services, setServices] = useState([]);
  const [nouveau, setNouveau] = useState(UTILISATEUR_VIDE);
  const [msgUsers, setMsgUsers] = useState(null);

  // l'erreur éventuelle est affichée (au lieu d'être ignorée) pour comprendre pourquoi la liste est vide
  const chargerUsers = useCallback(() => {
    if (droits.administrer) {
      getUtilisateurs()
        .then((liste) => setUsers(Array.isArray(liste) ? liste : []))
        .catch((err) => setMsgUsers({ ok: false, t: "Liste des comptes : " + formaterErreur(err) }));
    }
  }, [droits.administrer]);
  useEffect(() => { chargerUsers(); }, [chargerUsers]);
  useEffect(() => {
    if (droits.administrer) {
      listerServices().then(setServices)
        .catch((err) => setMsgUsers({ ok: false, t: "Liste des services : " + formaterErreur(err) }));
    }
  }, [droits.administrer]);
  useEffect(() => { if (!msgUsers) return; const t = setTimeout(() => setMsgUsers(null), 8000); return () => clearTimeout(t); }, [msgUsers]);

  const changerMdp = async (e) => {
    e.preventDefault(); setMsgMdp(null);
    if (!mdp.ancien) return setMsgMdp({ ok: false, t: "Saisis ton mot de passe actuel." });
    const erreurRegle = validerMotDePasse(mdp.nouveau);
    if (erreurRegle) return setMsgMdp({ ok: false, t: "Nouveau mot de passe : " + erreurRegle });
    if (mdp.nouveau !== mdp.confirmation) return setMsgMdp({ ok: false, t: "La confirmation ne correspond pas au nouveau mot de passe." });
    try { await changerMotDePasse(utilisateur.id, mdp.ancien, mdp.nouveau); setMdp({ ancien: "", nouveau: "", confirmation: "" }); setMsgMdp({ ok: true, t: "Mot de passe modifié." }); }
    catch (err) { setMsgMdp({ ok: false, t: formaterErreur(err) }); }
  };

  const ajouterUser = async (e) => {
    e.preventDefault(); setMsgUsers(null);
    if (!nouveau.nom.trim() || !nouveau.login.trim()) return setMsgUsers({ ok: false, t: "Le nom et l'identifiant sont obligatoires." });
    if (nouveau.email.trim() && validerEmail(nouveau.email)) return setMsgUsers({ ok: false, t: "Adresse e-mail invalide." });
    const erreurRegle = validerMotDePasse(nouveau.mot_de_passe);
    if (erreurRegle) return setMsgUsers({ ok: false, t: "Mot de passe : " + erreurRegle });
    const besoinService = ROLES_SERVICE.includes(nouveau.role);
    if (besoinService && !nouveau.id_service) return setMsgUsers({ ok: false, t: "Choisis le service de cet utilisateur." });
    try {
      await creerUtilisateur({ ...nouveau, id_service: besoinService ? Number(nouveau.id_service) : null });
      setNouveau(UTILISATEUR_VIDE); setMsgUsers({ ok: true, t: "Compte créé." }); chargerUsers();
    } catch (err) { setMsgUsers({ ok: false, t: formaterErreur(err) }); }
  };
  const basculer = async (id) => { try { await basculerActif(id); chargerUsers(); } catch (err) { setMsgUsers({ ok: false, t: formaterErreur(err) }); } };
  const enregistrerRole = async (id, role, idService) => {
    setMsgUsers(null);
    if (ROLES_SERVICE.includes(role) && !idService) return setMsgUsers({ ok: false, t: "Choisis le service de cet utilisateur." });
    try {
      await changerRole(id, role, ROLES_SERVICE.includes(role) ? Number(idService) : null);
      setMsgUsers({ ok: true, t: "Titre et service mis à jour." }); chargerUsers();
    } catch (err) { setMsgUsers({ ok: false, t: formaterErreur(err) }); }
  };

  return (
    <>
      {msgUsers && (
        <div style={{ position: "fixed", top: 16, left: "50%", transform: "translateX(-50%)", zIndex: 2000, width: "min(560px, 92vw)" }}>
          <div className={`alerte ${msgUsers.ok ? "alerte-succes" : "alerte-erreur"}`} style={{ margin: 0, cursor: "pointer", boxShadow: "0 8px 24px rgba(0,0,0,.45)" }} onClick={() => setMsgUsers(null)}>{msgUsers.t}</div>
        </div>
      )}

      <div className="page-header"><div><h1>Paramètres</h1><p>Profil, sécurité et préférences d'affichage.</p></div></div>

      <div className="grille-2">
        <div className="card">
          <div className="card-entete"><h3>Mon profil</h3></div>
          <dl className="info-grille" style={{ margin: 0 }}>
            <div><dt>Nom</dt><dd>{utilisateur.prenom} {utilisateur.nom}</dd></div>
            <div><dt>Identifiant</dt><dd>{utilisateur.login}</dd></div>
            <div><dt>E-mail</dt><dd>{utilisateur.email || "—"}</dd></div>
            <div><dt>Titre</dt><dd>{libelleRole(utilisateur.role)}</dd></div>
            {utilisateur.service && <div><dt>Service</dt><dd>{utilisateur.service}</dd></div>}
          </dl>
          <div className="card-entete" style={{ marginTop: 22 }}><h3>Affichage</h3></div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span>Mode {theme === "dark" ? "sombre" : "clair"}</span>
            <button className="btn btn-secondaire btn-sm" onClick={basculerTheme}>Passer en mode {theme === "dark" ? "clair" : "sombre"}</button>
          </div>
        </div>

        <form className="card" onSubmit={changerMdp} noValidate>
          <div className="card-entete"><h3>Changer le mot de passe</h3></div>
          {[["ancien", "Mot de passe actuel", "current-password"], ["nouveau", "Nouveau mot de passe", "new-password"], ["confirmation", "Confirmer le nouveau mot de passe", "new-password"]].map(([k, lib, ac]) => (
            <div className="champ" key={k}><label htmlFor={`p-${k}`}>{lib}</label>
              <ChampMotDePasse id={`p-${k}`} valeur={mdp[k]} onChange={(v) => setMdp({ ...mdp, [k]: v })} autoComplete={ac} /></div>
          ))}
          <div className="indication" style={{ marginBottom: 10 }}>8 caractères minimum, avec au moins une lettre et un chiffre.</div>
          {msgMdp && <div className={`alerte ${msgMdp.ok ? "alerte-succes" : "alerte-erreur"}`}>{msgMdp.t}</div>}
          <button className="btn" type="submit">Mettre à jour</button>
        </form>
      </div>

      {droits.administrer && (
        <div className="card">
          <div className="card-entete"><h3>Gestion des utilisateurs ({users.length})</h3></div>
          <p style={{ fontSize: 12.5 }}>
            Seul le CC / administrateur attribue le titre et le service. Les comptes créés depuis l'écran de connexion arrivent avec le titre « Invité » (lecture seule) :
            choisis ici leur titre (membre, CV…) et leur service, puis clique sur « Enregistrer ». Un service n'a qu'un seul membre (chef de service) actif.
          </p>
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Nom</th><th>Identifiant</th><th>E-mail</th><th>Titre</th><th>Service</th><th>Statut</th><th></th></tr></thead>
            <tbody>{[...users].sort((a, b) => b.id - a.id).map((u) => (
              <LigneUtilisateur key={u.id} u={u} moi={u.id === utilisateur.id} services={services}
                                onEnregistrer={enregistrerRole} onBasculer={basculer} />))}</tbody></table></div>

          <form onSubmit={ajouterUser} noValidate style={{ marginTop: 20 }}>
            <h4 style={{ marginBottom: 12 }}>Créer un compte (sans vérification par e-mail)</h4>
            <div className="form-grille">
              <div className="champ"><label>Nom <span className="requis">*</span></label><input className="input" value={nouveau.nom} onChange={(e) => setNouveau({ ...nouveau, nom: e.target.value })} /></div>
              <div className="champ"><label>Prénom</label><input className="input" value={nouveau.prenom} onChange={(e) => setNouveau({ ...nouveau, prenom: e.target.value })} /></div>
              <div className="champ"><label>E-mail</label><input className="input" type="email" value={nouveau.email} onChange={(e) => setNouveau({ ...nouveau, email: e.target.value })} /></div>
              <div className="champ"><label>Identifiant <span className="requis">*</span></label><input className="input" value={nouveau.login} onChange={(e) => setNouveau({ ...nouveau, login: e.target.value })} /></div>
              <div className="champ"><label>Mot de passe <span className="requis">*</span></label><ChampMotDePasse id="nouveau-user-mdp" valeur={nouveau.mot_de_passe} onChange={(v) => setNouveau({ ...nouveau, mot_de_passe: v })} autoComplete="new-password" /></div>
              <div className="champ"><label>Titre</label>
                <select className="input" value={nouveau.role} onChange={(e) => setNouveau({ ...nouveau, role: e.target.value, id_service: ROLES_SERVICE.includes(e.target.value) ? nouveau.id_service : "" })}>
                  {Object.entries(LIBELLES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
              {ROLES_SERVICE.includes(nouveau.role) && (
                <div className="champ"><label>Service <span className="requis">*</span></label>
                  <select className="input" value={nouveau.id_service} onChange={(e) => setNouveau({ ...nouveau, id_service: e.target.value })}>
                    <option value="">— Choisir —</option>
                    {services.map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}</select></div>
              )}
            </div>
            <button className="btn" type="submit">Créer le compte</button>
          </form>
        </div>
      )}
    </>
  );
}