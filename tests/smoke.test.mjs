// Tests de bout en bout via l'API Gateway (les services doivent être démarrés).
// Lancement : npm test   (ou GATEWAY=http://hote:8080 npm test)
import { test } from 'node:test';
import assert from 'node:assert/strict';

const G = process.env.GATEWAY || 'http://localhost:8080';
const json = async (chemin, init = {}) => {
  const res = await fetch(`${G}${chemin}`, {
    ...init,
    headers: init.body ? { 'Content-Type': 'application/json' } : undefined,
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  return { status: res.status, data: res.status === 204 ? null : await res.json() };
};
const gql = (query, variables) => json('/api/graphql', { method: 'POST', body: { query, variables } });
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

test('Gateway : tous les services sont UP', async () => {
  const { status, data } = await json('/api/health');
  assert.equal(status, 200, JSON.stringify(data));
  assert.ok(data.services.every((s) => s.status === 'UP'));
});

test('SOAP : WSDL exposé via la Gateway', async () => {
  const res = await fetch(`${G}/api/soap/ws?wsdl`);
  const xml = await res.text();
  assert.match(xml, /<definitions[\s\S]*verifierDroitsCNAM/);
});

test('SOAP : verifierDroitsCNAM (APCI = 100 %)', async () => {
  const { data } = await json('/api/soap/verifierDroitsCNAM', { method: 'POST', body: { identifiantPatient: 'P001', codeActe: 'CS' } });
  assert.equal(data.result.droitsOuverts, true);
  assert.equal(data.result.tauxRemboursement, 100);
  assert.match(data.xml.request, /verifierDroitsCNAM/);
});

test('SOAP : droits fermés pour vignette expirée', async () => {
  const { data } = await json('/api/soap/verifierDroitsCNAM', { method: 'POST', body: { identifiantPatient: 'P005', codeActe: 'C' } });
  assert.equal(data.result.droitsOuverts, false);
});

test('SOAP : Fault pour patient inconnu', async () => {
  const { status, data } = await json('/api/soap/consulterDossier', { method: 'POST', body: { identifiantPatient: 'P999' } });
  assert.equal(status, 400);
  assert.match(data.erreur, /Patient inconnu/);
});

test('REST : cycle CRUD complet d\'un rendez-vous', async () => {
  const creneaux = (await json('/api/rest/creneaux?specialite=Gériatrie')).data;
  assert.ok(creneaux.length >= 2);

  const cree = await json('/api/rest/rendez-vous', { method: 'POST', body: { patientId: 'P003', creneauId: creneaux[0].id, motif: 'Test' } });
  assert.equal(cree.status, 201);

  const conflit = await json('/api/rest/rendez-vous', { method: 'POST', body: { patientId: 'P001', creneauId: creneaux[0].id } });
  assert.equal(conflit.status, 409);

  const modifie = await json(`/api/rest/rendez-vous/${cree.data.id}`, { method: 'PUT', body: { creneauId: creneaux[1].id } });
  assert.equal(modifie.data.creneauId, creneaux[1].id);

  const supprime = await json(`/api/rest/rendez-vous/${cree.data.id}`, { method: 'DELETE' });
  assert.equal(supprime.status, 204);
  assert.equal((await json(`/api/rest/rendez-vous/${cree.data.id}`)).data.statut, 'ANNULE');
});

test('REST : mise à jour du profil + validation', async () => {
  const ok = await json('/api/rest/patients/P004', { method: 'PUT', body: { telephone: '+216 20 000 000' } });
  assert.equal(ok.data.telephone, '+216 20 000 000');
  const ko = await json('/api/rest/patients/P004', { method: 'PUT', body: { email: 'pas-un-email' } });
  assert.equal(ko.status, 400);
});

test('GraphQL : filtrage + dossier consolidé en une requête', async () => {
  const { data } = await gql(`{
    patients(filtre: { service: "Cardiologie" }) { id }
    patient(id: "P002") { nom traitements { medicament } resumeSoins { totalSoins } historiqueSoins(type: "EXAMEN") { type } }
  }`);
  assert.deepEqual(data.data.patients.map((p) => p.id).sort(), ['P001', 'P005']);
  assert.equal(data.data.patient.nom, 'Trabelsi');
  assert.ok(data.data.patient.historiqueSoins.every((s) => s.type === 'EXAMEN'));
});

test('gRPC : dernière mesure d\'un capteur', async () => {
  const { status, data } = await json('/api/telemetry/latest/P001');
  assert.equal(status, 200, 'le capteur IoT virtuel doit être lancé');
  assert.equal(data.patientId, 'P001');
  assert.ok(data.heartRate > 0);
});

test('Orchestration : alerte gRPC → SOAP → REST → SOAP → GraphQL', async () => {
  const alerte = (await json('/api/telemetry/alerts', { method: 'POST', body: { patientId: 'P002', type: 'DETRESSE_RESPIRATOIRE' } })).data;
  assert.equal(alerte.severity, 'CRITICAL');

  let wf;
  for (let i = 0; i < 20 && !wf?.fin; i++) {
    await attendre(250);
    wf = (await json('/api/orchestrator/workflows')).data.find((w) => w.alerte.id === alerte.alertId);
  }
  assert.ok(wf, 'workflow non créé');
  assert.equal(wf.statut, 'TERMINE', JSON.stringify(wf.etapes));
  assert.deepEqual(wf.etapes.map((e) => e.protocole), ['gRPC', 'SOAP', 'SOAP', 'REST', 'SOAP', 'GraphQL']);

  const { data } = await gql(`query($id: ID!) { ficheIntervention(id: $id) { action { type } patient { niveauRisque } } }`, { id: wf.resultat.ficheId });
  assert.equal(data.data.ficheIntervention.action.type, 'AMBULANCE');
  assert.equal(data.data.ficheIntervention.patient.niveauRisque, 'CRITIQUE');
});
