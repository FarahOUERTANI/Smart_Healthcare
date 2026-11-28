import React, { useEffect, useState } from 'react';
import { getJson } from './api.js';
import Surveillance from './pages/Surveillance.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Portail from './pages/Portail.jsx';
import Assurance from './pages/Assurance.jsx';

const PAGES = [
  { id: 'surveillance', titre: 'Surveillance temps réel', proto: 'gRPC', role: 'Centrale', Comp: Surveillance },
  { id: 'dashboard', titre: 'Tableau de bord médical', proto: 'GraphQL', role: 'Médecin', Comp: Dashboard },
  { id: 'portail', titre: 'Portail patient', proto: 'REST', role: 'Patient', Comp: Portail },
  { id: 'assurance', titre: 'Dossier & assurance CNAM', proto: 'SOAP', role: 'Administration', Comp: Assurance },
];

function EtatServices() {
  const [sante, setSante] = useState(null);
  useEffect(() => {
    const charger = () => fetch('/api/health').then((r) => r.json()).then(setSante).catch(() => setSante(null));
    charger();
    const t = setInterval(charger, 10_000);
    return () => clearInterval(t);
  }, []);
  if (!sante) return <div className="sante"><span className="pastille down" /> Gateway injoignable</div>;
  return (
    <div className="sante">
      {sante.services.map((s) => (
        <span key={s.service} title={s.erreur || `${s.latenceMs} ms`} className="sante-item">
          <span className={`pastille ${s.status === 'UP' ? 'up' : 'down'}`} />
          {s.service.split(' ')[0]}
        </span>
      ))}
    </div>
  );
}

export default function App() {
  const [page, setPage] = useState(() => location.hash.slice(1) || 'surveillance');
  useEffect(() => { location.hash = page; }, [page]);
  useEffect(() => {
    const suivre = () => setPage(location.hash.slice(1) || 'surveillance');
    window.addEventListener('hashchange', suivre);
    return () => window.removeEventListener('hashchange', suivre);
  }, []);
  const courante = PAGES.find((p) => p.id === page) || PAGES[0];
  const { Comp } = courante;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo">
          <span className="logo-icone">✚</span>
          <div>
            <strong>Smart Healthcare</strong>
            <small>Hôpital connecté</small>
          </div>
        </div>
        <nav>
          {PAGES.map((p) => (
            <button key={p.id} className={p.id === courante.id ? 'actif' : ''} onClick={() => setPage(p.id)}>
              <span>{p.titre}</span>
              <span className={`badge proto-${p.proto.toLowerCase()}`}>{p.proto}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-pied">
          Toutes les requêtes passent par l'API Gateway <code>/api</code>
        </div>
      </aside>
      <main>
        <header className="entete">
          <div>
            <h1>{courante.titre}</h1>
            <p className="sous-titre">Vue {courante.role} · service {courante.proto}</p>
          </div>
          <EtatServices />
        </header>
        <Comp />
      </main>
    </div>
  );
}
