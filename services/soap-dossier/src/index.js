// Service SOAP — Dossier Patient Informatisé & Facturation Assurance (CNAM)
import express from 'express';
import soap from 'soap';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ACTES, PATIENTS, HISTORIQUE, tarifActe } from './data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8001);
const WSDL_PATH = process.env.WSDL_PATH || path.resolve(__dirname, '../../../contracts/dossier.wsdl');
const wsdlXml = fs.readFileSync(WSDL_PATH, 'utf8');

let compteurFeuille = 500;

// ---------- Fonctions utilitaires ----------
function fault(message, code = 'soap:Client') {
  // Format attendu par node-soap pour renvoyer un <soap:Fault>
  return { Fault: { faultcode: code, faultstring: message } };
}

function getPatient(id) {
  const p = PATIENTS[id];
  if (!p) throw fault(`Patient inconnu : ${id}`);
  return p;
}

function getActe(code) {
  const a = ACTES[code];
  if (!a) throw fault(`Code acte inconnu : ${code}. Codes valides : ${Object.keys(ACTES).join(', ')}`);
  return a;
}

const today = () => new Date().toISOString().slice(0, 10);
const round2 = (n) => Math.round(n * 100) / 100;

function droitsOuverts(p) {
  return p.cnam.dateFinValidite >= today();
}

function tauxPour(p, codeActe) {
  return p.cnam.regime === 'APCI' ? 100 : ACTES[codeActe].tauxStandard;
}

function enrichirActe(p, a) {
  const def = ACTES[a.codeActe];
  const montant = tarifActe(a.codeActe);
  const taux = tauxPour(p, a.codeActe);
  return {
    numeroFeuille: a.numeroFeuille,
    dateActe: a.dateActe,
    codeActe: a.codeActe,
    libelle: def.libelle,
    lettreCle: def.lettreCle,
    coefficient: def.coefficient,
    montant,
    tauxRemboursement: taux,
    montantRembourse: round2((montant * taux) / 100),
    medecin: a.medecin,
    etablissement: a.etablissement,
  };
}

function plafondRestant(id, p) {
  if (!p.cnam.plafond) return -1; // -1 = pas de plafond (filière publique / APCI)
  const annee = today().slice(0, 4);
  const consomme = (HISTORIQUE[id] || [])
    .filter((a) => a.dateActe.startsWith(annee))
    .reduce((s, a) => s + enrichirActe(p, a).montantRembourse, 0);
  return round2(Math.max(0, p.cnam.plafond - consomme));
}

function garantie(p, codeActe) {
  const def = getActe(codeActe);
  const tarif = tarifActe(codeActe);
  const taux = tauxPour(p, codeActe);
  const rembourse = round2((tarif * taux) / 100);
  return {
    codeActe,
    libelle: def.libelle,
    lettreCle: `${def.lettreCle}${def.coefficient}`,
    tarifConventionnel: tarif,
    tauxRemboursement: taux,
    montantRembourse: rembourse,
    resteACharge: round2(tarif - rembourse),
    accordPrealable: ['RX', 'AMB'].includes(codeActe) && p.cnam.regime !== 'APCI',
  };
}

// ---------- Implémentation des opérations du WSDL ----------
const service = {
  DossierPatientService: {
    DossierPatientPort: {
      verifierDroitsCNAM({ identifiantPatient, codeActe }) {
        const p = getPatient(identifiantPatient);
        getActe(codeActe);
        const ouverts = droitsOuverts(p);
        return {
          droitsOuverts: ouverts,
          numeroAssure: p.cnam.numeroAssure,
          codeVignette: p.cnam.codeVignette,
          dateFinValidite: p.cnam.dateFinValidite,
          regime: p.cnam.regime,
          filiere: p.cnam.filiere,
          tauxRemboursement: ouverts ? tauxPour(p, codeActe) : 0,
          plafondRestant: plafondRestant(identifiantPatient, p),
          motif: ouverts
            ? (p.cnam.regime === 'APCI'
              ? 'Droits ouverts — affection prise en charge intégralement (APCI)'
              : `Droits ouverts — filière ${p.cnam.filiere}`)
            : `Droits fermés — vignette ${p.cnam.codeVignette} expirée le ${p.cnam.dateFinValidite}`,
        };
      },

      emettreFeuilleDeSoins({ identifiantPatient, codeActe, medecin, dateActe }) {
        const p = getPatient(identifiantPatient);
        getActe(codeActe);
        const date = dateActe || today();
        const montant = tarifActe(codeActe);
        const ouverts = droitsOuverts(p);
        const taux = ouverts ? tauxPour(p, codeActe) : 0;
        const rembourse = round2((montant * taux) / 100);
        compteurFeuille += 1;
        const numeroFeuille = `FS-${date.slice(0, 4)}-${String(compteurFeuille).padStart(6, '0')}`;

        (HISTORIQUE[identifiantPatient] ||= []).push({
          numeroFeuille, dateActe: date, codeActe, medecin: medecin || 'Non renseigné', etablissement: 'Smart Hospital',
        });

        const dateEmission = new Date().toISOString();
        const signatureCertifiee = crypto
          .createHash('sha256')
          .update(`${numeroFeuille}|${identifiantPatient}|${codeActe}|${montant}|${dateEmission}`)
          .digest('hex');

        return {
          numeroFeuille,
          statut: ouverts ? 'CERTIFIEE' : 'EN_ATTENTE_REGULARISATION',
          montantTotal: montant,
          tauxRemboursement: taux,
          montantRembourse: rembourse,
          ticketModerateur: round2(montant - rembourse),
          dateEmission,
          signatureCertifiee,
        };
      },

      consulterHistorique({ identifiantPatient }) {
        const p = getPatient(identifiantPatient);
        const actes = (HISTORIQUE[identifiantPatient] || []).map((a) => enrichirActe(p, a));
        return {
          identifiantPatient,
          nombreActes: actes.length,
          totalDepenses: round2(actes.reduce((s, a) => s + a.montant, 0)),
          totalRembourse: round2(actes.reduce((s, a) => s + a.montantRembourse, 0)),
          actes: { acte: actes },
        };
      },

      consulterDossier({ identifiantPatient }) {
        const p = getPatient(identifiantPatient);
        return {
          identifiantPatient,
          nom: p.nom,
          prenom: p.prenom,
          dateNaissance: p.dateNaissance,
          sexe: p.sexe,
          groupeSanguin: p.groupeSanguin,
          allergies: p.allergies,
          antecedents: p.antecedents,
          medecinTraitant: p.medecinTraitant,
          adresse: p.adresse,
          contactUrgence: p.contactUrgence,
        };
      },

      comparerGaranties({ identifiantPatient, codeActeA, codeActeB }) {
        const p = getPatient(identifiantPatient);
        const a = garantie(p, codeActeA);
        const b = garantie(p, codeActeB);
        let conclusion;
        if (a.resteACharge === b.resteACharge) conclusion = 'Reste à charge identique pour les deux actes.';
        else {
          const moins = a.resteACharge < b.resteACharge ? a : b;
          conclusion = `${moins.libelle} (${moins.codeActe}) est le moins coûteux pour le patient : reste à charge ${moins.resteACharge} TND.`;
        }
        return { regime: p.cnam.regime, garantieA: a, garantieB: b, conclusion };
      },
    },
  },
};

// ---------- Serveur HTTP ----------
const app = express();

app.get('/health', (_req, res) => res.json({ service: 'soap-dossier', status: 'UP' }));
app.get('/', (_req, res) =>
  res.json({
    service: 'Dossier Patient & Facturation CNAM (SOAP 1.1)',
    wsdl: `/ws/dossier?wsdl`,
    operations: Object.keys(service.DossierPatientService.DossierPatientPort),
  }),
);

app.listen(PORT, () => {
  const server = soap.listen(app, '/ws/dossier', service, wsdlXml);
  server.log = (type, data) => {
    if (type === 'info' || type === 'error') console.log(`[SOAP ${type}]`, String(data).slice(0, 200));
  };
  console.log(`✅ Service SOAP prêt sur http://localhost:${PORT}/ws/dossier?wsdl`);
});
