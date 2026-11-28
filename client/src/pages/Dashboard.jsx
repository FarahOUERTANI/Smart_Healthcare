import React, { useCallback, useEffect, useState } from 'react';
import { gql, dateFr, dateHeureFr, heure } from '../api.js';

const Q_LISTE = `query Liste($filtre: FiltrePatients) {
  services
  statistiques { totalPatients alertesDernieresHeure interventionsOuvertes parRisque { cle total } }
  patients(filtre: $filtre) {
    id nom prenom age service pathologies niveauRisque
    derniereConstante { frequenceCardiaque spo2 tensionSystolique tensionDiastolique }
  }
  fichesIntervention(limit: 10) {
    id statut creeLe feuilleDeSoins
    patient { id nom prenom }
    alerte { type gravite }
    assurance { droitsOuverts tauxRemboursement motif }
    action { type reference details }
  }
}`;

// Une seule requête GraphQL récupère tout le dossier consolidé du patient
const Q_DETAIL = `query Dossier($id: ID!) {
  patient(id: $id) {
    id nom prenom age sexe service pathologies niveauRisque medecinReferent
    derniereConstante { horodatage frequenceCardiaque spo2 temperature tensionSystolique tensionDiastolique frequenceRespiratoire }
    alertes(limit: 5) { id type gravite message horodatage }
    traitements { medicament posologie debut }
    historiqueSoins(limit: 6) { date type description praticien }
    resumeSoins { totalSoins premierSoin parType { cle total } }
  }
}`;

const M_STATUT = `mutation($id: ID!, $statut: StatutFiche!) { mettreAJourStatutFiche(id: $id, statut: $statut) { id statut } }`;

const RISQUES = ['FAIBLE', 'MODERE', 'ELEVE', 'CRITIQUE'];

function Detail({ id }) {
  const [p, setP] = useState(null);
  useEffect(() => {
    const charger = () => gql(Q_DETAIL, { id }).then((d) => setP(d.patient));
    charger();
    const t = setInterval(charger, 3000);
    return () => clearInterval(t);
  }, [id]);
  if (!p) return <div className="carte">Chargement…</div>;
  const c = p.derniereConstante;
  return (
    <div className="carte detail">
      <div className="detail-tete">
        <div>
          <h2>{p.prenom} {p.nom}</h2>
          <p className="muted">{p.age} ans · {p.sexe} · {p.service} · référent : {p.medecinReferent}</p>
          <div className="tags">{p.pathologies.map((x) => <span key={x} className="tag">{x}</span>)}</div>
        </div>
        <span className={`badge risque-${p.niveauRisque.toLowerCase()}`}>{p.niveauRisque}</span>
      </div>

      <h3>Dernières constantes {c && <small>({heure(c.horodatage)})</small>}</h3>
      {c ? (
        <div className="kv-grille">
          <div><span>FC</span><b>{c.frequenceCardiaque} bpm</b></div>
          <div><span>SpO₂</span><b>{c.spo2} %</b></div>
          <div><span>Temp.</span><b>{c.temperature.toFixed(1)} °C</b></div>
          <div><span>TA</span><b>{c.tensionSystolique}/{c.tensionDiastolique}</b></div>
          <div><span>FR</span><b>{c.frequenceRespiratoire} /min</b></div>
        </div>
      ) : <p className="vide">Aucune mesure reçue.</p>}

      <div className="deux-colonnes serre">
        <div>
          <h3>Alertes récentes</h3>
          {p.alertes.length ? (
            <ul className="liste-simple">
              {p.alertes.map((a) => <li key={a.id}><span className={`badge gravite-${a.gravite.toLowerCase()}`}>{a.gravite}</span> {heure(a.horodatage)} — {a.message}</li>)}
            </ul>
          ) : <p className="vide">Aucune alerte.</p>}
          <h3>Traitement en cours</h3>
          <ul className="liste-simple">
            {p.traitements.map((t) => <li key={t.medicament}><b>{t.medicament}</b> — {t.posologie} <small className="muted">depuis {dateFr(t.debut)}</small></li>)}
            {!p.traitements.length && <li className="vide">Aucun traitement actif</li>}
          </ul>
        </div>
        <div>
          <h3>Historique de soins <small>{p.resumeSoins.totalSoins} soins depuis {dateFr(p.resumeSoins.premierSoin)}</small></h3>
          <div className="tags">{p.resumeSoins.parType.map((x) => <span key={x.cle} className="tag">{x.cle} × {x.total}</span>)}</div>
          <ul className="liste-simple">
            {p.historiqueSoins.map((s, i) => <li key={i}><small className="muted">{dateFr(s.date)}</small> <b>{s.type}</b> — {s.description}</li>)}
          </ul>
        </div>
      </div>

      <details>
        <summary>Requête GraphQL utilisée</summary>
        <pre>{Q_DETAIL}</pre>
      </details>
    </div>
  );
}

export default function Dashboard() {
  const [filtre, setFiltre] = useState({ service: '', niveauRisque: '', pathologie: '', recherche: '' });
  const [data, setData] = useState(null);
  const [selection, setSelection] = useState(null);
  const [erreur, setErreur] = useState('');

  const charger = useCallback(() => {
    const f = Object.fromEntries(Object.entries(filtre).filter(([, v]) => v));
    gql(Q_LISTE, { filtre: f }).then((d) => { setData(d); setErreur(''); }).catch((e) => setErreur(e.message));
  }, [filtre]);

  useEffect(() => {
    charger();
    const t = setInterval(charger, 4000);
    return () => clearInterval(t);
  }, [charger]);

  const changer = (k) => (e) => setFiltre((f) => ({ ...f, [k]: e.target.value }));
  const statutFiche = async (id, statut) => { await gql(M_STATUT, { id, statut }); charger(); };

  if (!data) return <div className="page">{erreur ? <div className="erreur">{erreur}</div> : 'Chargement…'}</div>;
  const s = data.statistiques;

  return (
    <div className="page">
      <section className="stats">
        <div className="stat"><span>Patients suivis</span><b>{s.totalPatients}</b></div>
        <div className="stat"><span>Alertes (1 h)</span><b>{s.alertesDernieresHeure}</b></div>
        <div className="stat"><span>Interventions ouvertes</span><b>{s.interventionsOuvertes}</b></div>
        <div className="stat"><span>Par risque</span><div className="tags">{s.parRisque.map((r) => <span key={r.cle} className={`badge risque-${r.cle.toLowerCase()}`}>{r.cle} {r.total}</span>)}</div></div>
      </section>

      <section className="carte">
        <div className="filtres">
          <select value={filtre.service} onChange={changer('service')}>
            <option value="">Tous les services</option>
            {data.services.map((x) => <option key={x}>{x}</option>)}
          </select>
          <select value={filtre.niveauRisque} onChange={changer('niveauRisque')}>
            <option value="">Tous les risques</option>
            {RISQUES.map((x) => <option key={x}>{x}</option>)}
          </select>
          <input placeholder="Pathologie (ex. BPCO)" value={filtre.pathologie} onChange={changer('pathologie')} />
          <input placeholder="Rechercher un patient" value={filtre.recherche} onChange={changer('recherche')} />
        </div>
        <table>
          <thead><tr><th>Patient</th><th>Service</th><th>Pathologies</th><th>FC</th><th>SpO₂</th><th>TA</th><th>Risque</th></tr></thead>
          <tbody>
            {data.patients.map((p) => (
              <tr key={p.id} onClick={() => setSelection(p.id)} className={selection === p.id ? 'selection' : ''}>
                <td><b>{p.prenom} {p.nom}</b><br /><small className="muted">{p.id} · {p.age} ans</small></td>
                <td>{p.service}</td>
                <td>{p.pathologies.join(', ')}</td>
                <td>{p.derniereConstante?.frequenceCardiaque ?? '—'}</td>
                <td>{p.derniereConstante?.spo2 ?? '—'}</td>
                <td>{p.derniereConstante ? `${p.derniereConstante.tensionSystolique}/${p.derniereConstante.tensionDiastolique}` : '—'}</td>
                <td><span className={`badge risque-${p.niveauRisque.toLowerCase()}`}>{p.niveauRisque}</span></td>
              </tr>
            ))}
            {!data.patients.length && <tr><td colSpan="7" className="vide">Aucun patient ne correspond aux filtres.</td></tr>}
          </tbody>
        </table>
        <p className="muted petit">Cliquez sur un patient pour afficher son dossier consolidé.</p>
      </section>

      {selection && <Detail id={selection} />}

      <section className="carte">
        <h2>Fiches d'intervention d'urgence <small>publiées par l'orchestrateur</small></h2>
        {!data.fichesIntervention.length && <p className="vide">Aucune fiche pour le moment.</p>}
        <div className="fiches">
          {data.fichesIntervention.map((f) => (
            <div key={f.id} className={`fiche fiche-${f.statut.toLowerCase()}`}>
              <div className="fiche-tete">
                <b>{f.id}</b>
                <span className={`badge gravite-${f.alerte.gravite.toLowerCase()}`}>{f.alerte.type.replaceAll('_', ' ')}</span>
                <span className="badge">{f.statut}</span>
              </div>
              <p><b>{f.patient.prenom} {f.patient.nom}</b> · {dateHeureFr(f.creeLe)}</p>
              <p>🚑 {f.action.details}</p>
              <p className={f.assurance.droitsOuverts ? 'ok' : 'ko'}>🛡 {f.assurance.motif}</p>
              {f.feuilleDeSoins && <p className="muted">Feuille de soins {f.feuilleDeSoins}</p>}
              <div className="ligne-action">
                {f.statut === 'OUVERTE' && <button className="btn" onClick={() => statutFiche(f.id, 'EN_COURS')}>Prendre en charge</button>}
                {f.statut !== 'CLOTUREE' && <button className="btn btn-secondaire" onClick={() => statutFiche(f.id, 'CLOTUREE')}>Clôturer</button>}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
