// Service GraphQL — Tableau de Bord Médical & Consolidation de Santé
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApolloServer } from '@apollo/server';
import { startStandaloneServer } from '@apollo/server/standalone';
import { ApolloServerPluginLandingPageLocalDefault } from '@apollo/server/plugin/landingPage/default';
import { GraphQLError } from 'graphql';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import { patients, constantes, alertes, fiches } from './data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONTRACTS = process.env.CONTRACTS_DIR || path.resolve(__dirname, '../../../contracts');
const PORT = Number(process.env.PORT || 8003);
const GRPC_TARGET = process.env.GRPC_TARGET || 'localhost:50051';
const MAX_HISTO = 120;

const typeDefs = fs.readFileSync(path.join(CONTRACTS, 'schema.graphql'), 'utf8');

// ---------- Alimentation temps réel depuis le service gRPC ----------
const def = protoLoader.loadSync(path.join(CONTRACTS, 'telemetry.proto'), {
  keepCase: true, longs: Number, enums: String, defaults: true,
});
const { telemetry } = grpc.loadPackageDefinition(def);
const grpcClient = new telemetry.TelemetryService(GRPC_TARGET, grpc.credentials.createInsecure());

const iso = (ts) => new Date(Number(ts) || Date.now()).toISOString();
const versConstante = (v) => ({
  horodatage: iso(v.timestamp), frequenceCardiaque: v.heartRate, spo2: v.spo2, temperature: v.temperature,
  tensionSystolique: v.systolic, tensionDiastolique: v.diastolic, frequenceRespiratoire: v.respiratoryRate,
  chuteDetectee: v.fallDetected,
});
const versAlerte = (a) => ({
  id: a.alertId, patientId: a.patientId, type: a.type, gravite: a.severity, message: a.message, horodatage: iso(a.timestamp),
});

function pousser(map, key, item) {
  const arr = map.get(key) || [];
  arr.unshift(item);
  if (arr.length > MAX_HISTO) arr.length = MAX_HISTO;
  map.set(key, arr);
}

function souscrire(methode, onData) {
  const call = grpcClient[methode]({ patientId: '' });
  let relance = false;
  const reconnecter = () => {
    if (relance) return;
    relance = true;
    setTimeout(() => souscrire(methode, onData), 3000);
  };
  call.on('data', onData);
  call.on('error', reconnecter);
  call.on('end', reconnecter);
}

souscrire('SubscribeVitals', (v) => pousser(constantes, v.patientId, versConstante(v)));
souscrire('SubscribeAlerts', (a) => pousser(alertes, a.patientId, versAlerte(a)));

// ---------- Résolveurs ----------
const getPatient = (id) => patients.find((p) => p.id === id);
const age = (dateNaissance) => {
  const d = new Date(dateNaissance);
  const n = new Date();
  return n.getFullYear() - d.getFullYear() - (n < new Date(n.getFullYear(), d.getMonth(), d.getDate()) ? 1 : 0);
};
const compter = (items, cle) =>
  Object.entries(items.reduce((acc, x) => ({ ...acc, [cle(x)]: (acc[cle(x)] || 0) + 1 }), {}))
    .map(([k, total]) => ({ cle: k, total }));

let seqFiche = 1;

const resolvers = {
  Query: {
    patients: (_, { filtre = {} }) => {
      const r = filtre.recherche?.toLowerCase();
      return patients.filter((p) =>
        (!filtre.service || p.service === filtre.service)
        && (!filtre.niveauRisque || p.niveauRisque === filtre.niveauRisque)
        && (!filtre.pathologie || p.pathologies.some((x) => x.toLowerCase().includes(filtre.pathologie.toLowerCase())))
        && (!r || `${p.nom} ${p.prenom} ${p.id}`.toLowerCase().includes(r)));
    },
    patient: (_, { id }) => getPatient(id),
    services: () => [...new Set(patients.map((p) => p.service))].sort(),
    fichesIntervention: (_, { statut, limit }) => fiches.filter((f) => !statut || f.statut === statut).slice(0, limit ?? 20),
    ficheIntervention: (_, { id }) => fiches.find((f) => f.id === id),
    statistiques: () => {
      const uneHeure = Date.now() - 3_600_000;
      return {
        totalPatients: patients.length,
        parRisque: compter(patients, (p) => p.niveauRisque),
        parService: compter(patients, (p) => p.service),
        alertesDernieresHeure: [...alertes.values()].flat().filter((a) => Date.parse(a.horodatage) >= uneHeure).length,
        interventionsOuvertes: fiches.filter((f) => f.statut !== 'CLOTUREE').length,
      };
    },
  },

  Patient: {
    age: (p) => age(p.dateNaissance),
    derniereConstante: (p) => constantes.get(p.id)?.[0] ?? null,
    constantes: (p, { limit }) => (constantes.get(p.id) || []).slice(0, Math.min(limit ?? 10, MAX_HISTO)),
    alertes: (p, { limit }) => (alertes.get(p.id) || []).slice(0, limit ?? 5),
    traitements: (p, { actifsSeulement }) => p.traitements.filter((t) => !actifsSeulement || !t.fin),
    historiqueSoins: (p, { type, depuis, limit }) => {
      const res = [...p.soins]
        .filter((s) => (!type || s.type === type) && (!depuis || s.date >= depuis))
        .sort((a, b) => b.date.localeCompare(a.date));
      return limit ? res.slice(0, limit) : res;
    },
    resumeSoins: (p) => {
      const tries = [...p.soins].sort((a, b) => a.date.localeCompare(b.date));
      return {
        totalSoins: tries.length,
        parType: compter(tries, (s) => s.type),
        premierSoin: tries[0]?.date ?? null,
        dernierSoin: tries.at(-1) ?? null,
      };
    },
    interventions: (p) => fiches.filter((f) => f.patientId === p.id),
  },

  FicheIntervention: {
    patient: (f) => getPatient(f.patientId),
  },

  Mutation: {
    creerFicheIntervention: (_, { input }) => {
      const p = getPatient(input.patientId);
      if (!p) throw new GraphQLError(`Patient inconnu : ${input.patientId}`, { extensions: { code: 'NOT_FOUND' } });
      const alerte = { ...input.alerte, patientId: p.id };
      if (!(alertes.get(p.id) || []).some((a) => a.id === alerte.id)) pousser(alertes, p.id, alerte);

      const fiche = {
        id: `FI-${String(seqFiche++).padStart(4, '0')}`,
        patientId: p.id,
        alerte,
        assurance: input.assurance,
        action: input.action,
        feuilleDeSoins: input.feuilleDeSoins ?? null,
        statut: 'OUVERTE',
        creeLe: new Date().toISOString(),
        chronologie: input.chronologie,
      };
      fiches.unshift(fiche);

      // Consolidation : le patient passe en risque critique et l'événement rejoint son historique
      p.niveauRisque = 'CRITIQUE';
      p.soins.push({
        date: fiche.creeLe.slice(0, 10), type: 'URGENCE',
        description: `${alerte.type.replaceAll('_', ' ')} — ${input.action.type} (${input.action.reference})`,
        praticien: 'Centrale de télésurveillance',
      });
      return fiche;
    },
    mettreAJourStatutFiche: (_, { id, statut }) => {
      const f = fiches.find((x) => x.id === id);
      if (!f) return null;
      f.statut = statut;
      return f;
    },
    changerNiveauRisque: (_, { patientId, niveau }) => {
      const p = getPatient(patientId);
      if (p) p.niveauRisque = niveau;
      return p;
    },
  },
};

const server = new ApolloServer({
  typeDefs,
  resolvers,
  introspection: true,
  plugins: [ApolloServerPluginLandingPageLocalDefault({ embed: true })],
});

const { url } = await startStandaloneServer(server, { listen: { port: PORT, host: '0.0.0.0' } });
console.log(`✅ Service GraphQL prêt sur ${url}`);
