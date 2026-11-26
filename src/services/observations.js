import api from "./api"; // adapte l'import à ce que font tes autres services (ex. services/controles.js)

export const getCatalogue = () => api.get("/observations").then((r) => r.data);

export const ajouterObservationCatalogue = (id_etape, libelle) =>
  api.post("/observations", { id_etape, libelle }).then((r) => r.data);

export const supprimerObservationCatalogue = (id, idUtilisateur) =>
  api.delete(`/observations/${id}`, { params: { id_utilisateur: idUtilisateur } });

export const modifierObservationCatalogue = (id, libelle) =>
  api.put(`/observations/${id}`, { libelle }).then((r) => r.data);