import { useCallback, useEffect, useState } from "react";
import Icone from "./ui/Icone";
import { getFichesControle, telechargerFiche } from "../services/transferts";
import { formaterErreur } from "../utils/erreurs";
import { formatDate } from "../utils/format";

// Historique des fichiers Excel (fiche d'exploitation) générés automatiquement à chaque transfert du circuit.
export default function FichesExcelControle({ idControle }) {
  const [fiches, setFiches] = useState([]);
  const [erreur, setErreur] = useState(null);

  const charger = useCallback(() => {
    getFichesControle(idControle).then(setFiches).catch(() => {});
  }, [idControle]);

  // se met à jour tout seul (un transfert vient d'être fait dans le bloc du dessus)
  useEffect(() => {
    charger();
    const t = setInterval(charger, 4000);
    return () => clearInterval(t);
  }, [charger]);

  const telecharger = async (f) => {
    setErreur(null);
    try { await telechargerFiche(f); } catch (err) { setErreur(formaterErreur(err)); }
  };

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <div className="card-entete">
        <h3>Fichiers Excel transmis ({fiches.length})</h3>
        <button type="button" className="btn btn-secondaire btn-sm" onClick={charger}>Actualiser</button>
      </div>
      {erreur && <div className="alerte alerte-erreur">{erreur}</div>}
      {fiches.length === 0 ? (
        <div className="vide">Aucune fiche Excel pour le moment : elle est générée automatiquement à chaque transfert.</div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Fichier</th><th>Transfert</th><th>De</th><th>Vers</th><th>Date</th><th className="num">Télécharger</th></tr></thead>
            <tbody>
              {fiches.map((f) => (
                <tr key={f.id}>
                  <td style={{ overflowWrap: "anywhere" }}>{f.nom_fichier}<br /><small style={{ color: "var(--text-muted)" }}>{f.taille_ko} Ko</small></td>
                  <td className="nowrap"><span className="badge badge-info">{f.niveau_origine || "—"}</span> → <span className="badge badge-info">{f.niveau_destination || "—"}</span></td>
                  <td>{f.expediteur || "—"}</td>
                  <td>{f.destinataire || "—"}</td>
                  <td>{formatDate(f.date_creation)}</td>
                  <td><div className="actions">
                    <button type="button" className="btn-icone" title="Télécharger le fichier Excel" onClick={() => telecharger(f)}><Icone nom="telecharger" /></button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}