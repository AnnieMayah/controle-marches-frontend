import api from "./api";

export const getCircuit = (idControle) => api.get(`/transferts/controle/${idControle}`).then((r) => r.data);
export const avancerControle = (idControle) => api.post(`/transferts/controle/${idControle}/avancer`).then((r) => r.data);
export const renvoyerControle = (idControle, motif) => api.post(`/transferts/controle/${idControle}/renvoyer`, { motif }).then((r) => r.data);
export const getATraiter = () => api.get("/transferts/a-traiter").then((r) => r.data.ids);

// Fiches Excel envoyées à chaque transfert (historique)
export const getFichesControle = (idControle) => api.get(`/transferts/controle/${idControle}/fiches`).then((r) => r.data);
export const telechargerFiche = async (fiche) => {
  const r = await api.get(`/transferts/fiches/${fiche.id}/telecharger`, { responseType: "blob" });
  const url = window.URL.createObjectURL(r.data);
  const a = document.createElement("a");
  a.href = url; a.download = fiche.nom_fichier;
  document.body.appendChild(a); a.click(); a.remove();
  window.URL.revokeObjectURL(url);
};