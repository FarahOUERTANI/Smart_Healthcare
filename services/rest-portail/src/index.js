// Service REST — Portail Patient & Prise de Rendez-vous
import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import { patients, medecins, ordonnances, ambulances, rendezVous, urgences } from './data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8002);
const OPENAPI_PATH = process.env.OPENAPI_PATH || path.resolve(__dirname, '../../../contracts/openapi.yaml');
const openapi = YAML.parse(fs.readFileSync(OPENAPI_PATH, 'utf8'));

const app = express();
app.use(cors());
app.use(express.json());
app.use((req, _res, next) => { console.log(`[REST] ${req.method} ${req.url}`); next(); });

// ---------- Utilitaires ----------
const pad = (n) => String(n).padStart(2, '0');
const localDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localDateTime = (d) => `${localDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const notFound = (res, what) => res.status(404).json({ erreur: `${what} introuvable` });
let seqRdv = 1;
let seqUrg = 1;

const findPatient = (id) => patients.find((p) => p.id === id);
const findMedecin = (id) => medecins.find((m) => m.id === id);

const HEURES = [9, 10, 11, 14, 15, 16];

/** Génère tous les créneaux des 7 prochains jours (hors dimanche). */
function tousLesCreneaux() {
  const res = [];
  const now = new Date();
  for (let j = 1; j <= 7; j++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + j);
    if (d.getDay() === 0) continue;
    for (const m of medecins.filter((x) => x.specialite !== 'Urgences')) {
      for (const h of HEURES) {
        const debut = `${localDate(d)}T${pad(h)}:00`;
        res.push({ id: `${m.id}-${debut}`, medecinId: m.id, medecin: m.nom, specialite: m.specialite, debut });
      }
    }
  }
  return res;
}

function creneauxPris() {
  return new Set(rendezVous.filter((r) => r.statut !== 'ANNULE').map((r) => r.creneauId));
}

function trouverCreneauLibre(creneauId) {
  const c = tousLesCreneaux().find((x) => x.id === creneauId);
  if (!c) return { erreur: 'Créneau inexistant ou hors période de réservation', code: 400 };
  if (creneauxPris().has(creneauId)) return { erreur: 'Créneau déjà réservé', code: 409 };
  return { creneau: c };
}

// ---------- Documentation ----------
app.get('/openapi.json', (_req, res) => res.json(openapi));
app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi));
app.get('/health', (_req, res) => res.json({ service: 'rest-portail', status: 'UP' }));

// ---------- Patients ----------
app.get('/patients', (_req, res) => res.json(patients));

app.get('/patients/:id', (req, res) => {
  const p = findPatient(req.params.id);
  return p ? res.json(p) : notFound(res, 'Patient');
});

app.put('/patients/:id', (req, res) => {
  const p = findPatient(req.params.id);
  if (!p) return notFound(res, 'Patient');
  const champs = ['telephone', 'email', 'adresse', 'contactUrgence'];
  const maj = Object.fromEntries(Object.entries(req.body || {}).filter(([k]) => champs.includes(k)));
  if (!Object.keys(maj).length) return res.status(400).json({ erreur: `Champs modifiables : ${champs.join(', ')}` });
  if (maj.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(maj.email)) return res.status(400).json({ erreur: 'Email invalide' });
  Object.assign(p, maj);
  res.json(p);
});

app.get('/patients/:id/ordonnances', (req, res) => {
  if (!findPatient(req.params.id)) return notFound(res, 'Patient');
  res.json(ordonnances[req.params.id] || []);
});

// ---------- Médecins & créneaux ----------
app.get('/medecins', (req, res) => {
  const { specialite } = req.query;
  res.json(specialite ? medecins.filter((m) => m.specialite === specialite) : medecins);
});

app.get('/creneaux', (req, res) => {
  const { specialite, medecinId, date } = req.query;
  const pris = creneauxPris();
  res.json(
    tousLesCreneaux().filter(
      (c) => !pris.has(c.id)
        && (!specialite || c.specialite === specialite)
        && (!medecinId || c.medecinId === medecinId)
        && (!date || c.debut.startsWith(date)),
    ),
  );
});

// ---------- Rendez-vous (CRUD) ----------
app.get('/rendez-vous', (req, res) => {
  const { patientId, statut } = req.query;
  res.json(
    rendezVous
      .filter((r) => (!patientId || r.patientId === patientId) && (!statut || r.statut === statut))
      .sort((a, b) => a.debut.localeCompare(b.debut)),
  );
});

app.get('/rendez-vous/:id', (req, res) => {
  const r = rendezVous.find((x) => x.id === req.params.id);
  return r ? res.json(r) : notFound(res, 'Rendez-vous');
});

function creerRendezVous({ patientId, creneauId, motif }) {
  if (!patientId || !creneauId) return { erreur: 'patientId et creneauId sont obligatoires', code: 400 };
  if (!findPatient(patientId)) return { erreur: 'Patient introuvable', code: 404 };
  const { creneau, erreur, code } = trouverCreneauLibre(creneauId);
  if (erreur) return { erreur, code };
  const rdv = {
    id: `RDV-${String(seqRdv++).padStart(4, '0')}`,
    patientId,
    creneauId,
    medecinId: creneau.medecinId,
    medecin: creneau.medecin,
    specialite: creneau.specialite,
    debut: creneau.debut,
    motif: motif || 'Consultation',
    statut: 'CONFIRME',
    creeLe: new Date().toISOString(),
  };
  rendezVous.push(rdv);
  return { rdv };
}

app.post('/rendez-vous', (req, res) => {
  const { rdv, erreur, code } = creerRendezVous(req.body || {});
  if (erreur) return res.status(code).json({ erreur });
  res.status(201).location(`/rendez-vous/${rdv.id}`).json(rdv);
});

app.put('/rendez-vous/:id', (req, res) => {
  const r = rendezVous.find((x) => x.id === req.params.id);
  if (!r) return notFound(res, 'Rendez-vous');
  if (r.statut !== 'CONFIRME') return res.status(400).json({ erreur: `Rendez-vous ${r.statut.toLowerCase()} : non modifiable` });
  const { creneauId, motif } = req.body || {};
  if (creneauId && creneauId !== r.creneauId) {
    const { creneau, erreur, code } = trouverCreneauLibre(creneauId);
    if (erreur) return res.status(code).json({ erreur });
    Object.assign(r, { creneauId, medecinId: creneau.medecinId, medecin: creneau.medecin, specialite: creneau.specialite, debut: creneau.debut });
  }
  if (motif) r.motif = motif;
  res.json(r);
});

app.delete('/rendez-vous/:id', (req, res) => {
  const r = rendezVous.find((x) => x.id === req.params.id);
  if (!r) return notFound(res, 'Rendez-vous');
  r.statut = 'ANNULE';
  res.status(204).end();
});

// ---------- Urgences (appelé par l'orchestrateur) ----------
const ALERTES_AMBULANCE = ['CRISE_CARDIAQUE', 'DETRESSE_RESPIRATOIRE', 'CHUTE', 'CRISE_HYPERTENSIVE', 'BRADYCARDIE'];

app.get('/urgences', (_req, res) => res.json([...urgences].reverse()));

app.post('/urgences', (req, res) => {
  const { patientId, alerteId, typeAlerte, gravite, priseEnCharge } = req.body || {};
  if (!patientId || !typeAlerte) return res.status(400).json({ erreur: 'patientId et typeAlerte sont obligatoires' });
  const patient = findPatient(patientId);
  if (!patient) return notFound(res, 'Patient');

  const type = req.body.type || (ALERTES_AMBULANCE.includes(typeAlerte) ? 'AMBULANCE' : 'CONSULTATION_URGENCE');
  const reference = `URG-${new Date().getFullYear()}-${String(seqUrg++).padStart(4, '0')}`;
  const urgence = {
    id: reference, reference, patientId, alerteId: alerteId || null, typeAlerte, gravite: gravite || 'CRITICAL',
    type, ambulance: null, rendezVousId: null, priseEnCharge: priseEnCharge || 'Non vérifiée',
    statut: 'DECLENCHEE', creeLe: new Date().toISOString(),
  };

  if (type === 'AMBULANCE') {
    const amb = ambulances.find((a) => a.disponible) || ambulances[0];
    amb.disponible = false;
    setTimeout(() => { amb.disponible = true; }, 60_000); // libérée après 1 min (simulation)
    const eta = 8 + Math.floor(Math.random() * 12);
    urgence.ambulance = amb.id;
    urgence.heurePrevue = new Date(Date.now() + eta * 60_000).toISOString();
    urgence.details = `Ambulance ${amb.id} (${amb.equipe}) envoyée au ${patient.adresse} — arrivée estimée dans ${eta} min`;
  } else {
    const urgentiste = findMedecin('M05');
    const debut = new Date(Date.now() + 30 * 60_000);
    debut.setMinutes(Math.ceil(debut.getMinutes() / 15) * 15, 0, 0);
    const rdv = {
      id: `RDV-${String(seqRdv++).padStart(4, '0')}`, patientId, creneauId: `URG-${localDateTime(debut)}`,
      medecinId: urgentiste.id, medecin: urgentiste.nom, specialite: urgentiste.specialite,
      debut: localDateTime(debut), motif: `Consultation d'urgence — ${typeAlerte}`, statut: 'URGENCE',
      creeLe: new Date().toISOString(),
    };
    rendezVous.push(rdv);
    urgence.rendezVousId = rdv.id;
    urgence.heurePrevue = debut.toISOString();
    urgence.details = `Consultation d'urgence réservée avec ${urgentiste.nom} à ${rdv.debut.slice(11)} (${rdv.id})`;
  }

  urgences.push(urgence);
  res.status(201).json(urgence);
});

// ---------- Données de démonstration ----------
(function seed() {
  const libres = tousLesCreneaux();
  const pick = (medecinId, idx) => libres.filter((c) => c.medecinId === medecinId)[idx]?.id;
  creerRendezVous({ patientId: 'P001', creneauId: pick('M01', 2), motif: 'Suivi insuffisance cardiaque' });
  creerRendezVous({ patientId: 'P002', creneauId: pick('M02', 4), motif: 'Contrôle BPCO' });
  creerRendezVous({ patientId: 'P004', creneauId: pick('M04', 1), motif: 'Bilan HbA1c' });
})();

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ erreur: err.message || 'Erreur interne' });
});

app.listen(PORT, () => console.log(`✅ Service REST prêt sur http://localhost:${PORT} (docs : /docs)`));
