import { useEffect, useMemo, useState } from "react";
import Icone from "../components/ui/Icone";
import { useAuth } from "../context/AuthContext";
import { getMarches } from "../services/marches";
import { getControles } from "../services/controles";
import { formaterErreur } from "../utils/erreurs";

const TOTAL_ETAPES = 7;

const TEINTES = {
  ambre:  { couleur: "#e8890c", rgb: "232,137,12" },
  bleu:   { couleur: "#4c6ef5", rgb: "76,110,245" },
  violet: { couleur: "#9055e8", rgb: "144,85,232" },
  vert:   { couleur: "#2f9e44", rgb: "47,158,68" },
};

const STYLE = `
.acc-banniere { position: relative; overflow: hidden; border-radius: 20px; padding: 28px 32px; color: #fff;
  background: linear-gradient(120deg, #3b5bdb 0%, #6741d9 58%, #9c36b5 100%); box-shadow: 0 18px 40px rgba(59,91,219,.28); }
.acc-banniere::after { content: ""; position: absolute; right: -70px; top: -70px; width: 260px; height: 260px; border-radius: 50%; background: rgba(255,255,255,.10); }
.acc-banniere::before { content: ""; position: absolute; right: 120px; bottom: -110px; width: 200px; height: 200px; border-radius: 50%; background: rgba(255,255,255,.07); }
.acc-banniere > * { position: relative; z-index: 1; }
.acc-date { font-size: 13px; opacity: .85; margin: 0 0 8px; letter-spacing: .3px; }
.acc-banniere h1 { margin: 0; font-size: 1.8rem; color: #fff; }
.acc-sous { margin: 6px 0 0; opacity: .92; }
.acc-puces { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
.acc-puce { display: inline-flex; align-items: center; gap: 6px; padding: 5px 13px; border-radius: 999px; background: rgba(255,255,255,.18); font-size: 12.5px; }
.acc-grille { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 16px; margin: 20px 0; }
.acc-carte { text-align: left; border: 0; cursor: pointer; padding: 18px 18px 16px; border-radius: 16px; color: inherit; font: inherit;
  background: rgba(var(--rgb), .08); box-shadow: inset 0 0 0 1px rgba(var(--rgb), .28); transition: transform .15s, box-shadow .15s; }
.acc-carte:hover { transform: translateY(-3px); box-shadow: inset 0 0 0 1px var(--couleur), 0 14px 30px rgba(0,0,0,.25); }
.acc-icone { width: 42px; height: 42px; border-radius: 12px; display: flex; align-items: center; justify-content: center;
  background: rgba(var(--rgb), .18); color: var(--couleur); }
.acc-nombre { font-size: 2.6rem; font-weight: 700; line-height: 1; margin: 16px 0 6px; color: var(--couleur); }
.acc-libelle { font-weight: 600; margin: 0; }
.acc-voir { margin: 10px 0 0; font-size: 12.5px; color: var(--couleur); }
.acc-bas { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 16px; align-items: start; }
.acc-bas h3 { margin: 0 0 6px; }
.acc-ligne { display: flex; align-items: center; gap: 12px; padding: 12px 8px; border-top: 1px solid rgba(128,128,128,.22); cursor: pointer; border-radius: 10px; transition: background .12s; }
.acc-ligne:first-of-type { border-top: 0; }
.acc-ligne:hover { background: rgba(120,140,255,.10); }
.acc-ligne-icone { width: 34px; height: 34px; flex-shrink: 0; border-radius: 10px; display: flex; align-items: center; justify-content: center;
  background: rgba(var(--rgb), .16); color: var(--couleur); }
.acc-ligne-texte { min-width: 0; }
.acc-ligne-titre { margin: 0; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.acc-ligne-sous { margin: 2px 0 0; font-size: 12.5px; opacity: .65; }
.acc-badge { margin-left: auto; flex-shrink: 0; font-size: 12px; padding: 3px 11px; border-radius: 999px; background: rgba(var(--rgb), .16); color: var(--couleur); white-space: nowrap; }
.acc-vide { text-align: center; padding: 26px 10px; opacity: .8; }
.acc-vide .acc-icone { margin: 0 auto 10px; width: 52px; height: 52px; }
.acc-anneau { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 8px 0 4px; }
.acc-anneau svg { transform: rotate(-90deg); }
.acc-anneau-pct { font-size: 1.7rem; font-weight: 700; }
`;

function Carte({ teinte, icone, nombre, libelle, action, onClick, chargement }) {
  const t = TEINTES[teinte];
  return (
    <button type="button" className="acc-carte" onClick={onClick} style={{ "--couleur": t.couleur, "--rgb": t.rgb }}>
      <div className="acc-icone"><Icone nom={icone} taille={22} /></div>
      <p className="acc-nombre">{chargement ? "–" : nombre}</p>
      <p className="acc-libelle">{libelle}</p>
      <p className="acc-voir">{action} →</p>
    </button>
  );
}

function Ligne({ teinte, icone, titre, sous, badge, onClick }) {
  const t = TEINTES[teinte];
  return (
    <div className="acc-ligne" onClick={onClick} role="button" tabIndex={0}
         onKeyDown={(e) => { if (e.key === "Enter") onClick(); }} style={{ "--couleur": t.couleur, "--rgb": t.rgb }}>
      <div className="acc-ligne-icone"><Icone nom={icone} taille={18} /></div>
      <div className="acc-ligne-texte">
        <p className="acc-ligne-titre">{titre}</p>
        {sous && <p className="acc-ligne-sous">{sous}</p>}
      </div>
      <span className="acc-badge">{badge}</span>
    </div>
  );
}

// Accueil du membre (chef de service) et du CV : ce qu'il y a à faire, en un coup d'œil.
export default function Accueil({ naviguer }) {
  const { utilisateur } = useAuth();
  const estCV = utilisateur.role === "CV";
  const [marches, setMarches] = useState([]);
  const [controles, setControles] = useState([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState(null);

  useEffect(() => {
    Promise.all([getMarches(), getControles()])
      .then(([m, c]) => { setMarches(m); setControles(c); })
      .catch((e) => setErreur(formaterErreur(e)))
      .finally(() => setChargement(false));
  }, []);

  const s = useMemo(() => {
    const termines = controles.filter((c) => c.valide || c.nb_etapes_notees >= TOTAL_ETAPES);
    const enCours = controles.filter((c) => !c.valide && c.nb_etapes_notees > 0 && c.nb_etapes_notees < TOTAL_ETAPES);
    const aDemarrer = controles.filter((c) => !c.valide && c.nb_etapes_notees === 0 && c.marche_renseigne);
    const aEnvoyer = marches.filter((m) => m.statut_controle === "ENVOYE" && !m.assigne_a);
    const aRenseigner = marches.filter((m) => !m.renseigne);
    const pct = controles.length ? Math.round((100 * termines.length) / controles.length) : 0;
    return { termines, enCours, aDemarrer, aEnvoyer, aRenseigner, pct };
  }, [marches, controles]);

  const heure = new Date().getHours();
  const salut = heure < 18 ? "Bonjour" : "Bonsoir";
  const date = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const dateMaj = date.charAt(0).toUpperCase() + date.slice(1);
  const prenom = utilisateur.prenom || utilisateur.nom;
  const titre = estCV ? "Contrôleur vérificateur" : "Membre de commission";

  const versMarches = () => naviguer("entites-marches", { onglet: "marches" });
  const versControles = () => naviguer("controles");

  const circ = 2 * Math.PI * 44;
  const aFaire = estCV
    ? [
        ...s.aRenseigner.slice(0, 3).map((m) => ({ cle: `m${m.id}`, teinte: "ambre", icone: "crayon", titre: m.objet, sous: m.entite, badge: "À renseigner", onClick: versMarches })),
        ...s.aDemarrer.slice(0, 3).map((c) => ({ cle: `c${c.id}`, teinte: "bleu", icone: "controles", titre: `${c.reference_marche} · ${c.entite}`, sous: c.reference, badge: "À démarrer", onClick: () => naviguer("detail-controle", { idControle: c.id }) })),
      ]
    : s.aEnvoyer.slice(0, 5).map((m) => ({ cle: `m${m.id}`, teinte: "ambre", icone: "entites", titre: m.objet, sous: m.entite, badge: "À envoyer", onClick: versMarches }));

  return (
    <>
      <style>{STYLE}</style>

      <div className="acc-banniere">
        <p className="acc-date">{dateMaj}</p>
        <h1>{salut} {prenom} !</h1>
        <p className="acc-sous">{estCV ? "Voici ce qui t'attend aujourd'hui." : "Voici où en sont les marchés de ton service."}</p>
        <div className="acc-puces">
          <span className="acc-puce"><Icone nom="accueil" taille={15} /> {titre}</span>
          {utilisateur.service && <span className="acc-puce"><Icone nom="entites" taille={15} /> {utilisateur.service}</span>}
        </div>
      </div>

      {erreur && <div className="alerte alerte-erreur" style={{ marginTop: 16 }}>{erreur}</div>}

      <div className="acc-grille">
        {estCV
          ? <Carte teinte="ambre" icone="crayon" nombre={s.aRenseigner.length} libelle="Marchés à renseigner" action="Ouvrir les marchés" onClick={versMarches} chargement={chargement} />
          : <Carte teinte="ambre" icone="entites" nombre={s.aEnvoyer.length} libelle="Marchés à envoyer à un CV" action="Voir les marchés" onClick={versMarches} chargement={chargement} />}
        <Carte teinte="bleu" icone="controles" nombre={s.aDemarrer.length} libelle="Contrôles à démarrer" action="Voir les contrôles" onClick={versControles} chargement={chargement} />
        <Carte teinte="violet" icone="detection" nombre={s.enCours.length} libelle="Contrôles en cours" action="Continuer" onClick={versControles} chargement={chargement} />
        <Carte teinte="vert" icone="rapports" nombre={s.termines.length} libelle="Contrôles terminés" action="Consulter" onClick={versControles} chargement={chargement} />
      </div>

      <div className="acc-bas">
        <div className="card">
          <h3>À faire en premier</h3>
          {chargement ? <p>Chargement…</p> : aFaire.length === 0 ? (
            <div className="acc-vide" style={{ "--couleur": TEINTES.vert.couleur, "--rgb": TEINTES.vert.rgb }}>
              <div className="acc-icone"><Icone nom="rapports" taille={24} /></div>
              <strong>Tout est à jour</strong>
              <p style={{ margin: "4px 0 0" }}>Rien à traiter pour le moment.</p>
            </div>
          ) : aFaire.map((l) => <Ligne key={l.cle} {...l} />)}
        </div>

        <div className="card">
          <h3>Avancement des contrôles</h3>
          <div className="acc-anneau">
            <div style={{ position: "relative", width: 112, height: 112 }}>
              <svg width="112" height="112" viewBox="0 0 112 112">
                <circle cx="56" cy="56" r="44" fill="none" stroke="rgba(128,128,128,.25)" strokeWidth="10" />
                <circle cx="56" cy="56" r="44" fill="none" stroke={TEINTES.vert.couleur} strokeWidth="10" strokeLinecap="round"
                        strokeDasharray={`${(s.pct / 100) * circ} ${circ}`} />
              </svg>
              <div className="acc-anneau-pct" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>{s.pct}%</div>
            </div>
            <small style={{ opacity: 0.75 }}>{s.termines.length} sur {controles.length} contrôle(s) terminé(s)</small>
          </div>
        </div>
      </div>
    </>
  );
}