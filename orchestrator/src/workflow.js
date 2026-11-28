// Processus métier : prise en charge automatisée d'une alerte médicale à domicile
//
//  1. gRPC     Réception de l'alerte critique (flux temps réel)
//  2. SOAP     Consultation du dossier patient
//  3. SOAP     Vérification des droits CNAM
//  4. REST     Envoi d'une ambulance OU réservation d'une consultation d'urgence
//  5. SOAP     Émission de la feuille de soins certifiée
//  6. GraphQL  Publication de la fiche d'intervention sur le tableau de bord médecin
//
// Gestion des erreurs : l'urgence vitale prime. Si l'assurance (SOAP) est indisponible
// ou si les droits sont fermés, l'intervention est quand même déclenchée et la prise en
// charge est marquée « à régulariser ».
import { EventEmitter } from 'node:events';
import { appelSoap, appelRest, appelGraphql } from './clients.js';

export const evenements = new EventEmitter();
evenements.setMaxListeners(0);
export const workflows = [];
let seq = 1;

const ALERTES_AMBULANCE = ['CRISE_CARDIAQUE', 'DETRESSE_RESPIRATOIRE', 'CHUTE', 'CRISE_HYPERTENSIVE', 'BRADYCARDIE'];

const MUTATION_FICHE = `
  mutation CreerFiche($input: FicheInterventionInput!) {
    creerFicheIntervention(input: $input) { id statut creeLe patient { nom prenom niveauRisque } }
  }`;

function publier(wf) {
  evenements.emit('workflow', wf);
}

async function etape(wf, nom, protocole, fn) {
  const e = { etape: nom, protocole, statut: 'EN_COURS', dureeMs: 0, detail: '' };
  wf.etapes.push(e);
  publier(wf);
  const t0 = Date.now();
  try {
    const { resultat, detail } = await fn();
    Object.assign(e, { statut: 'OK', detail });
    return resultat;
  } catch (err) {
    Object.assign(e, { statut: 'ECHEC', detail: err.message });
    console.warn(`  ✖ ${nom} : ${err.message}`);
    return undefined;
  } finally {
    e.dureeMs = Date.now() - t0;
    publier(wf);
  }
}

export async function traiterAlerte(alerte) {
  const typeAction = ALERTES_AMBULANCE.includes(alerte.type) ? 'AMBULANCE' : 'CONSULTATION_URGENCE';
  const codeActe = typeAction === 'AMBULANCE' ? 'AMB' : 'URG';
  const wf = {
    id: `WF-${String(seq++).padStart(4, '0')}`,
    patientId: alerte.patientId,
    alerte: {
      id: alerte.alertId, type: alerte.type, gravite: alerte.severity, message: alerte.message,
      horodatage: new Date(Number(alerte.timestamp) || Date.now()).toISOString(), vitals: alerte.vitals,
    },
    statut: 'EN_COURS',
    debut: new Date().toISOString(),
    fin: null,
    etapes: [],
    resultat: {},
  };
  workflows.unshift(wf);
  if (workflows.length > 100) workflows.length = 100;
  console.log(`▶ ${wf.id} — ${alerte.patientId} ${alerte.type}`);

  // 1. gRPC
  await etape(wf, 'Réception de l\'alerte temps réel', 'gRPC', async () => ({
    detail: `${alerte.alertId} — ${alerte.message}`,
  }));

  // 2. SOAP : dossier
  const dossier = await etape(wf, 'Consultation du dossier patient', 'SOAP', async () => {
    const d = await appelSoap('consulterDossier', { identifiantPatient: alerte.patientId });
    return { resultat: d, detail: `${d.prenom} ${d.nom} — ${d.groupeSanguin}, allergies : ${d.allergies}` };
  });
  wf.resultat.patient = dossier ? `${dossier.prenom} ${dossier.nom}` : alerte.patientId;
  wf.resultat.dossier = dossier || null;

  // 3. SOAP : droits CNAM
  const droits = await etape(wf, 'Vérification des droits CNAM', 'SOAP', async () => {
    const d = await appelSoap('verifierDroitsCNAM', { identifiantPatient: alerte.patientId, codeActe });
    return { resultat: d, detail: `${d.motif} — taux ${d.tauxRemboursement}%` };
  });
  const assurance = droits
    ? { droitsOuverts: droits.droitsOuverts, regime: droits.regime, tauxRemboursement: Number(droits.tauxRemboursement), numeroAssure: droits.numeroAssure, motif: droits.motif }
    : { droitsOuverts: false, motif: 'Service assurance indisponible — prise en charge à régulariser' };
  wf.resultat.assurance = assurance;

  // 4. REST : ambulance / consultation d'urgence
  const urgence = await etape(wf, typeAction === 'AMBULANCE' ? 'Déclenchement de l\'ambulance' : 'Réservation d\'une consultation d\'urgence', 'REST', async () => {
    const u = await appelRest('POST', '/urgences', {
      patientId: alerte.patientId, alerteId: alerte.alertId, typeAlerte: alerte.type, gravite: alerte.severity, type: typeAction,
      priseEnCharge: assurance.droitsOuverts ? `CNAM ${assurance.tauxRemboursement}% (${assurance.regime})` : 'À régulariser',
    });
    return { resultat: u, detail: u.details };
  });
  wf.resultat.urgence = urgence || null;

  // 5. SOAP : feuille de soins
  const feuille = urgence
    ? await etape(wf, 'Émission de la feuille de soins', 'SOAP', async () => {
      const f = await appelSoap('emettreFeuilleDeSoins', {
        identifiantPatient: alerte.patientId, codeActe, medecin: 'Centrale de télésurveillance',
      });
      return { resultat: f, detail: `${f.numeroFeuille} — ${f.statut}, remboursé ${f.montantRembourse} / ${f.montantTotal} TND` };
    })
    : undefined;
  wf.resultat.feuilleDeSoins = feuille || null;

  // 6. GraphQL : fiche d'intervention
  const fiche = await etape(wf, 'Publication de la fiche d\'intervention', 'GraphQL', async () => {
    const input = {
      patientId: alerte.patientId,
      alerte: {
        id: wf.alerte.id, type: wf.alerte.type, gravite: wf.alerte.gravite, message: wf.alerte.message, horodatage: wf.alerte.horodatage,
      },
      assurance,
      action: urgence
        ? { type: urgence.type, reference: urgence.reference, details: urgence.details, heurePrevue: urgence.heurePrevue }
        : { type: 'NON_DECLENCHEE', reference: '-', details: 'Échec du déclenchement — intervention manuelle requise' },
      feuilleDeSoins: feuille?.numeroFeuille ?? null,
      chronologie: wf.etapes.map(({ etape: e, protocole, statut, dureeMs, detail }) => ({ etape: e, protocole, statut, dureeMs, detail })),
    };
    const data = await appelGraphql(MUTATION_FICHE, { input });
    const f = data.creerFicheIntervention;
    return { resultat: f, detail: `Fiche ${f.id} publiée — risque patient : ${f.patient.niveauRisque}` };
  });
  wf.resultat.ficheId = fiche?.id ?? null;

  const echecs = wf.etapes.filter((e) => e.statut === 'ECHEC');
  wf.statut = !urgence ? 'ECHEC' : echecs.length ? 'PARTIEL' : 'TERMINE';
  wf.fin = new Date().toISOString();
  wf.dureeTotaleMs = Date.parse(wf.fin) - Date.parse(wf.debut);
  publier(wf);
  console.log(`■ ${wf.id} ${wf.statut} en ${wf.dureeTotaleMs} ms`);
  return wf;
}
