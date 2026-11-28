import React, { useState } from 'react';
import { soap, NOMS } from '../api.js';

const ACTES = {
  C: 'Consultation généraliste (C1)',
  CS: 'Consultation spécialiste (CS1)',
  V: 'Visite à domicile (V1)',
  URG: 'Prise en charge urgences (CS2)',
  ECG: 'Électrocardiogramme (K10)',
  BIO: 'Bilan biologique (B70)',
  RX: 'Radiographie thoracique (Z15)',
  AMI: 'Soins infirmiers (AMI3)',
  AMB: 'Ambulance médicalisée (TRS1)',
};

const LIBELLES = {
  verifierDroitsCNAM: 'Vérifier les droits CNAM',
  consulterDossier: 'Consulter le dossier',
  consulterHistorique: "Consulter l'historique certifié",
  emettreFeuilleDeSoins: 'Émettre une feuille de soins',
  comparerGaranties: 'Comparer deux garanties',
};

const formater = (v) => {
  if (typeof v === 'boolean') return v ? 'Oui' : 'Non';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T00:00:00/.test(v)) return v.slice(0, 10);
  return String(v);
};

/** Indentation simple d'une enveloppe XML pour l'affichage */
function indenterXml(xml = '') {
  let niveau = 0;
  return xml
    .replace(/>\s*</g, '>\n<')
    .split('\n')
    .map((ligne) => {
      if (/^<\//.test(ligne)) niveau = Math.max(0, niveau - 1);
      const sortie = '  '.repeat(niveau) + ligne;
      if (/^<[^!?/][^>]*[^/]>$/.test(ligne) && !/<\/[^>]+>$/.test(ligne)) niveau += 1;
      return sortie;
    })
    .join('\n');
}

function TableKV({ obj }) {
  return (
    <table className="kv">
      <tbody>
        {Object.entries(obj).filter(([, v]) => typeof v !== 'object').map(([k, v]) => (
          <tr key={k}><th>{k}</th><td>{formater(v)}</td></tr>
        ))}
      </tbody>
    </table>
  );
}

function Resultat({ op, data }) {
  const r = data.result;
  if (op === 'consulterHistorique') {
    const actes = [].concat(r.actes?.acte || []);
    return (
      <>
        <p>{r.nombreActes} actes · dépenses {r.totalDepenses} TND · remboursé {r.totalRembourse} TND</p>
        <table>
          <thead><tr><th>Feuille</th><th>Date</th><th>Acte</th><th>Cotation</th><th>Montant</th><th>Taux</th><th>Remboursé</th><th>Praticien</th></tr></thead>
          <tbody>
            {actes.map((a) => (
              <tr key={a.numeroFeuille}>
                <td>{a.numeroFeuille}</td><td>{formater(a.dateActe)}</td><td>{a.libelle}</td>
                <td>{a.lettreCle}{a.coefficient}</td><td>{a.montant}</td><td>{a.tauxRemboursement}%</td><td>{a.montantRembourse}</td><td>{a.medecin}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </>
    );
  }
  if (op === 'comparerGaranties') {
    return (
      <>
        <p>Régime : <b>{r.regime}</b></p>
        <div className="deux-colonnes serre">
          <div><h3>Acte A</h3><TableKV obj={r.garantieA} /></div>
          <div><h3>Acte B</h3><TableKV obj={r.garantieB} /></div>
        </div>
        <p className="succes">{r.conclusion}</p>
      </>
    );
  }
  return <TableKV obj={r} />;
}

export default function Assurance() {
  const [patientId, setPatientId] = useState('P001');
  const [codeActe, setCodeActe] = useState('CS');
  const [codeActeB, setCodeActeB] = useState('ECG');
  const [medecin, setMedecin] = useState('Dr. Leila Mansouri');
  const [reponse, setReponse] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [chargement, setChargement] = useState(false);

  const appeler = async (op) => {
    const args = {
      verifierDroitsCNAM: { identifiantPatient: patientId, codeActe },
      consulterDossier: { identifiantPatient: patientId },
      consulterHistorique: { identifiantPatient: patientId },
      emettreFeuilleDeSoins: { identifiantPatient: patientId, codeActe, medecin },
      comparerGaranties: { identifiantPatient: patientId, codeActeA: codeActe, codeActeB },
    }[op];
    setChargement(true);
    setErreur(null);
    try {
      setReponse({ op, data: await soap(op, args) });
    } catch (e) {
      setReponse(null);
      setErreur(e.message);
    } finally {
      setChargement(false);
    }
  };

  return (
    <div className="page">
      <section className="carte">
        <div className="filtres">
          <label>Patient
            <select value={patientId} onChange={(e) => setPatientId(e.target.value)}>
              {Object.entries(NOMS).map(([id, n]) => <option key={id} value={id}>{n} ({id})</option>)}
              <option value="P999">Patient inexistant (test SOAP Fault)</option>
            </select>
          </label>
          <label>Acte
            <select value={codeActe} onChange={(e) => setCodeActe(e.target.value)}>
              {Object.entries(ACTES).map(([c, l]) => <option key={c} value={c}>{c} — {l}</option>)}
            </select>
          </label>
          <label>Acte B (comparaison)
            <select value={codeActeB} onChange={(e) => setCodeActeB(e.target.value)}>
              {Object.entries(ACTES).map(([c, l]) => <option key={c} value={c}>{c} — {l}</option>)}
            </select>
          </label>
          <label>Médecin
            <input value={medecin} onChange={(e) => setMedecin(e.target.value)} />
          </label>
        </div>
        <div className="ligne-action">
          {Object.entries(LIBELLES).map(([op, l]) => (
            <button key={op} className="btn" disabled={chargement} onClick={() => appeler(op)}>{l}</button>
          ))}
        </div>
        <p className="muted petit">WSDL : <a href="/api/soap/ws?wsdl" target="_blank" rel="noreferrer">/api/soap/ws?wsdl</a></p>
      </section>

      {erreur && <div className="erreur">SOAP Fault : {erreur}</div>}

      {reponse && (
        <section className="carte">
          <h2>{LIBELLES[reponse.op]} <small>opération SOAP {reponse.op}</small></h2>
          <Resultat op={reponse.op} data={reponse.data} />
          <details>
            <summary>Enveloppes SOAP (XML)</summary>
            <h3>Requête</h3>
            <pre>{indenterXml(reponse.data.xml.request)}</pre>
            <h3>Réponse</h3>
            <pre>{indenterXml(reponse.data.xml.response)}</pre>
          </details>
        </section>
      )}
    </div>
  );
}
