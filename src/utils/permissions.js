/**
 * Droits par rôle — appliqués dans l'INTERFACE (affichage des boutons).
 * Le backend impose en plus la visibilité des marchés et des contrôles (membre, CV) et les actions réservées.
 *
 * ADMIN        = CC / administrateur (même rôle) : crée les marchés (objet, compte, entité) et valide les contrôles
 * CHEF_SERVICE = membre A, B ou C : reçoit les marchés de son service et les envoie à un CV
 * CV           = contrôleur vérificateur : remplit les informations des marchés reçus, puis contrôle ceux qui lui sont assignés
 */
 export function droitsPour(role) {
  return {
    gererDonnees: ["ADMIN", "COLLECTE", "CV"].includes(role),                              // entités, marchés (le CV : informations des marchés reçus)
    gererDocuments: ["ADMIN", "COLLECTE", "VERIFICATION", "CHEF_SERVICE", "CV"].includes(role), // pièces justificatives
    noter: ["ADMIN", "ANALYSE", "CHEF_SERVICE", "CV"].includes(role),                      // contrôles, notes, constats
    valider: role === "ADMIN",                                                             // validation finale : CC / administrateur seulement
    administrer: role === "ADMIN",                                                         // gestion des comptes
  };
}