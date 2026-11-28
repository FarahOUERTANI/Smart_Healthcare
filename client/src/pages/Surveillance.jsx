import React, { useEffect, useState } from 'react';
import { useSSE, getJson, declencherAlerte, NOMS, heure } from '../api.js';

const TYPES_ALERTE = ['CRISE_CARDIAQUE', 'DETRESSE_RESPIRATOIRE', 'CHUTE', 'CRISE_HYPERTENSIVE', 'BRADYCARDIE'];
const HISTO = 40;

function Sparkline({ valeurs, min = 30, max = 190 }) {
  if (valeurs.length < 2) return <svg className="spark" />;
  const w = 220;
  const h = 44;
  const pts = valeurs.map((v, i) => `${(i / (HISTO - 1)) * w},${h - ((Math.min(max, Math.max(min, v)) - min) / (max - min)) * h}`).join(' ');
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Mesure({ label, valeur, unite, alerte }) {
  return (
    <div className={`mesure ${alerte ? 'mesure-alerte' : ''}`}>
      <span className="mesure-label">{label}</span>
      <span className="mesure-valeur">{valeur ?? '—'}<small>{unite}</small></span>
    </div>
  );
}

function CartePatient({ id, mesures, derniereAlerte }) {
  const [type, setType] = useState(TYPES_ALERTE[0]);
  const [envoi, setEnvoi] = useState(false);
  const v = mesures.at(-1);
  const enAlerte = derniereAlerte && Date.now() - derniereAlerte.timestamp < 15_000;

  const declencher = async () => {
    setEnvoi(true);
    try { await declencherAlerte(id, type); } finally { setEnvoi(false); }
  };

  return (
    <div className={`carte carte-patient ${enAlerte ? 'carte-critique' : ''}`}>
      <div className="carte-patient-tete">
        <div>
          <strong>{NOMS[id]}</strong>
          <small>{id} · {v?.deviceId || 'capteur hors ligne'}</small>
        </div>
        {enAlerte && <span className="badge gravite-critical">{derniereAlerte.type.replaceAll('_', ' ')}</span>}
      </div>
      <div className="spark-zone"><Sparkline valeurs={mesures.map((m) => m.heartRate)} /></div>
      <div className="mesures">
        <Mesure label="FC" valeur={v?.heartRate} unite=" bpm" alerte={v && (v.heartRate >= 120 || v.heartRate <= 40)} />
        <Mesure label="SpO₂" valeur={v?.spo2} unite=" %" alerte={v && v.spo2 < 92} />
        <Mesure label="Temp." valeur={v?.temperature?.toFixed(1)} unite=" °C" alerte={v && v.temperature >= 39} />
        <Mesure label="TA" valeur={v ? `${v.systolic}/${v.diastolic}` : null} unite="" alerte={v && v.systolic >= 180} />
        <Mesure label="FR" valeur={v?.respiratoryRate} unite=" /min" alerte={v && v.respiratoryRate >= 30} />
        <Mesure label="Chute" valeur={v ? (v.fallDetected ? 'OUI' : 'non') : null} unite="" alerte={v?.fallDetected} />
      </div>
      <div className="ligne-action">
        <select value={type} onChange={(e) => setType(e.target.value)}>
          {TYPES_ALERTE.map((t) => <option key={t} value={t}>{t.replaceAll('_', ' ').toLowerCase()}</option>)}
        </select>
        <button className="btn btn-danger" onClick={declencher} disabled={envoi}>Simuler l'alerte</button>
      </div>
    </div>
  );
}

function Workflow({ wf }) {
  return (
    <div className={`workflow wf-${wf.statut.toLowerCase()}`}>
      <div className="workflow-tete">
        <strong>{wf.id}</strong>
        <span>{NOMS[wf.patientId]} — {wf.alerte.type.replaceAll('_', ' ')}</span>
        <span className={`badge statut-${wf.statut.toLowerCase()}`}>{wf.statut}</span>
        {wf.dureeTotaleMs != null && <small>{wf.dureeTotaleMs} ms</small>}
      </div>
      <ol className="etapes">
        {wf.etapes.map((e, i) => (
          <li key={i} className={`etape etape-${e.statut.toLowerCase()}`}>
            <span className={`badge proto-${e.protocole.toLowerCase()}`}>{e.protocole}</span>
            <span className="etape-nom">{e.etape}</span>
            <span className="etape-detail">{e.detail}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function Surveillance() {
  const [mesures, setMesures] = useState({});
  const [alertes, setAlertes] = useState([]);
  const [workflows, setWorkflows] = useState([]);

  useEffect(() => { getJson('/api/orchestrator/workflows?limit=20').then(setWorkflows).catch(() => {}); }, []);

  useSSE('/api/telemetry/stream', {
    vital: (v) => setMesures((m) => ({ ...m, [v.patientId]: [...(m[v.patientId] || []), v].slice(-HISTO) })),
    alert: (a) => setAlertes((l) => [a, ...l].slice(0, 40)),
  });

  useSSE('/api/orchestrator/events', {
    workflow: (wf) => setWorkflows((l) => [wf, ...l.filter((x) => x.id !== wf.id)].sort((a, b) => b.id.localeCompare(a.id)).slice(0, 20)),
  });

  const derniereAlerte = (id) => alertes.find((a) => a.patientId === id && a.severity === 'CRITICAL');

  return (
    <div className="page">
      <section className="grille-patients">
        {Object.keys(NOMS).map((id) => (
          <CartePatient key={id} id={id} mesures={mesures[id] || []} derniereAlerte={derniereAlerte(id)} />
        ))}
      </section>

      <section className="deux-colonnes">
        <div className="carte">
          <h2>Alertes reçues <small>flux gRPC SubscribeAlerts</small></h2>
          {alertes.length === 0 && <p className="vide">Aucune alerte pour le moment. Les capteurs simulent des épisodes aléatoires, ou utilisez « Simuler l'alerte ».</p>}
          <ul className="liste-alertes">
            {alertes.map((a) => (
              <li key={a.alertId}>
                <span className={`badge gravite-${a.severity.toLowerCase()}`}>{a.severity}</span>
                <span className="alerte-heure">{heure(a.timestamp)}</span>
                <strong>{NOMS[a.patientId]}</strong>
                <span>{a.message}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="carte">
          <h2>Workflows d'urgence <small>orchestrateur : gRPC → SOAP → REST → SOAP → GraphQL</small></h2>
          {workflows.length === 0 && <p className="vide">Chaque alerte critique déclenche automatiquement un workflow de prise en charge.</p>}
          {workflows.map((wf) => <Workflow key={wf.id} wf={wf} />)}
        </div>
      </section>
    </div>
  );
}
