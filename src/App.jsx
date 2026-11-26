import { useEffect, useState } from "react";
import { ThemeProvider } from "./theme/ThemeContext";
import { AuthProvider, useAuth } from "./context/AuthContext";
import Sidebar, { peutVoirPage, pageAccueil } from "./components/layout/Sidebar";
import Topbar from "./components/layout/Topbar";
import Login from "./pages/Login";
import Bienvenue from "./pages/Bienvenue";
import Accueil from "./pages/Accueil";
import Dashboard from "./pages/Dashboard";
import EntitesMarches from "./pages/EntitesMarches";
import Controles from "./pages/Controles";
import DetailControle from "./pages/DetailControle";
import Rapports from "./pages/Rapports";
import Recommandations from "./pages/Recommandations";
import Parametres from "./pages/Parametres";
import Detection from "./pages/Detection";
import Guide from "./pages/Guide";
import Prmp from "./pages/Prmp";
import "./theme.css";

const PAGES = {
  accueil: Accueil, "tableau-bord": Dashboard, "entites-marches": EntitesMarches, controles: Controles, "detail-controle": DetailControle,
  rapports: Rapports, recommandations: Recommandations, parametres: Parametres, detection: Detection, guide: Guide, prmp: Prmp,
};

// Le détail d'un contrôle est ouvert depuis Contrôles ou Marchés. Tous les rôles connectés peuvent y aller :
// le serveur n'autorise que les contrôles qui leur sont destinés (membre : son service ; CV : ceux qui lui sont assignés).
const pageAutorisee = (page, role) => (page === "detail-controle" ? true : peutVoirPage(page, role));

function Application() {
  const { utilisateur } = useAuth();
  const role = utilisateur?.role;
  // `cle` change à chaque navigation : la page est recréée (état remis à zéro, données rechargées)
  const [vue, setVue] = useState({ page: "entites-marches", params: {}, cle: 0 });
  const naviguer = (page, params = {}) => setVue((v) => (
    pageAutorisee(page, role) ? { page, params, cle: v.cle + 1 } : { page: pageAccueil(role), params: {}, cle: v.cle + 1 }));
  // à chaque connexion / déconnexion on repart de la page d'accueil du rôle
  useEffect(() => { setVue((v) => ({ page: pageAccueil(role), params: {}, cle: v.cle + 1 })); }, [utilisateur?.id, role]);

  if (!utilisateur) return <Login />;
  if (role === "INVITE") return <Bienvenue />;   // compte invité : accueil seulement, en attendant son rôle
  const page = pageAutorisee(vue.page, role) ? vue.page : pageAccueil(role);
  const Page = PAGES[page] || Dashboard;

  return (
    <div className="app-shell">
      <Sidebar pageActive={page} naviguer={naviguer} />
      <div className="main-area">
        <Topbar naviguer={naviguer} />
        <main className="page-content">
          <Page key={vue.cle} params={vue.params} naviguer={naviguer} />
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <Application />
      </AuthProvider>
    </ThemeProvider>
  );
}