import Icone from "../components/ui/Icone";
import { useAuth } from "../context/AuthContext";

// Page affichée seule à un compte « Invité » : aucun rôle ne lui a encore été attribué.
export default function Bienvenue() {
  const { utilisateur, seDeconnecter } = useAuth();
  const nom = [utilisateur?.prenom, utilisateur?.nom].filter(Boolean).join(" ");

  return (
    <div className="login-fond">
      <div className="login-carte" style={{ textAlign: "center" }}>
        <div className="login-logo" style={{ justifyContent: "center" }}>
          <Icone nom="logo" taille={38} /><strong>Contrôle a posteriori<br />des marchés publics</strong>
        </div>
        <h2>Bienvenue{nom ? `, ${nom}` : ""} !</h2>
        <p>Votre compte a bien été créé, mais aucun rôle ne vous a encore été attribué.</p>
        <div className="alerte alerte-info" style={{ textAlign: "left" }}>
          Veuillez contacter l'administrateur pour qu'il vous donne votre rôle (titre et service).
          Une fois votre rôle attribué, déconnectez-vous puis reconnectez-vous pour accéder à l'application.
        </div>
        <button className="btn btn-secondaire" type="button" onClick={seDeconnecter} style={{ width: "100%", justifyContent: "center" }}>
          Se déconnecter
        </button>
      </div>
    </div>
  );
}