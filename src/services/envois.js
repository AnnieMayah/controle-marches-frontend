import api from "./api"; // même import que les autres services

export const getServices = () => api.get("/envois/services").then((r) => r.data);
export const marquerAControler = (ids) => api.post("/envois/marches/a-controler", { ids }).then((r) => r.data);
export const envoyerMarches = (ids, id_service) => api.post("/envois/marches/envoyer", { ids, id_service }).then((r) => r.data);
export const getEquipe = () => api.get("/envois/equipe").then((r) => r.data);
export const assignerMarches = (ids, id_utilisateur) => api.post("/envois/marches/assigner", { ids, id_utilisateur }).then((r) => r.data);