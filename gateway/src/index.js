// API Gateway — point d'entrée unique de la plateforme Smart Healthcare
//
//  /api/rest/*          → proxy vers le service REST (portail patient)
//  /api/graphql         → proxy vers le service GraphQL (tableau de bord)
//  /api/orchestrator/*  → proxy vers l'orchestrateur (workflows + SSE)
//  /api/soap/ws         → proxy SOAP brut (WSDL + enveloppes XML)
//  /api/soap/:operation → façade JSON → SOAP (pour le navigateur)
//  /api/telemetry/*     → façade HTTP/SSE → gRPC (le navigateur ne parle pas gRPC natif)
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { fileURLToPath } from 'node:url';
import { createProxyMiddleware } from 'http-proxy-middleware';
import soap from 'soap';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONTRACTS = process.env.CONTRACTS_DIR || path.resolve(__dirname, '../../contracts');
const PORT = Number(process.env.PORT || 8080);
const SOAP_URL = process.env.SOAP_URL || 'http://localhost:8001';
const REST_URL = process.env.REST_URL || 'http://localhost:8002';
const GRAPHQL_URL = process.env.GRAPHQL_URL || 'http://localhost:8003';
const ORCHESTRATOR_URL = process.env.ORCHESTRATOR_URL || 'http://localhost:8004';
const GRPC_TARGET = process.env.GRPC_TARGET || 'localhost:50051';

const app = express();
app.use(cors());

// Journalisation centralisée des accès
app.use((req, res, next) => {
  const t0 = Date.now();
  res.on('finish', () => {
    if (!req.originalUrl.includes('/stream') && !req.originalUrl.includes('/events')) {
      console.log(`[GW] ${req.method} ${req.originalUrl} → ${res.statusCode} (${Date.now() - t0} ms)`);
    }
  });
  next();
});

// ---------- Proxies ----------
const proxy = (target, extra = {}) => createProxyMiddleware({ target, changeOrigin: true, ...extra });

app.use('/api/rest', proxy(REST_URL));
app.use('/api/graphql', proxy(GRAPHQL_URL));
app.use('/api/orchestrator', proxy(ORCHESTRATOR_URL));
app.use('/api/soap/ws', proxy(SOAP_URL, {
  pathRewrite: (p) => `/ws/dossier${p.replace(/^\/(?=\?|$)/, '')}`,
}));

// ---------- Façade JSON → SOAP ----------
const OPERATIONS_SOAP = ['verifierDroitsCNAM', 'emettreFeuilleDeSoins', 'consulterHistorique', 'consulterDossier', 'comparerGaranties'];
let soapClient = null;

async function getSoapClient() {
  if (!soapClient) {
    soapClient = await soap.createClientAsync(`${SOAP_URL}/ws/dossier?wsdl`);
    soapClient.setEndpoint(`${SOAP_URL}/ws/dossier`);
  }
  return soapClient;
}

app.post('/api/soap/:operation', express.json(), async (req, res) => {
  const { operation } = req.params;
  if (!OPERATIONS_SOAP.includes(operation)) {
    return res.status(404).json({ erreur: `Opération inconnue. Disponibles : ${OPERATIONS_SOAP.join(', ')}` });
  }
  try {
    const client = await getSoapClient();
    const [result, rawResponse, , rawRequest] = await client[`${operation}Async`](req.body || {}, { timeout: 5000 });
    res.json({ operation, result, xml: { request: rawRequest, response: rawResponse } });
  } catch (err) {
    const fault = err.root?.Envelope?.Body?.Fault;
    if (!fault) soapClient = null;
    res.status(fault ? 400 : 502).json({
      erreur: fault ? fault.faultstring : `Service SOAP indisponible : ${err.message}`,
      xml: { response: err.body },
    });
  }
});

// ---------- Façade HTTP/SSE → gRPC ----------
const def = protoLoader.loadSync(path.join(CONTRACTS, 'telemetry.proto'), {
  keepCase: true, longs: Number, enums: String, defaults: true,
});
const { telemetry } = grpc.loadPackageDefinition(def);
const grpcClient = new telemetry.TelemetryService(GRPC_TARGET, grpc.credentials.createInsecure());

// Un seul abonnement gRPC par flux, redistribué à tous les navigateurs connectés
const diffusion = new EventEmitter();
diffusion.setMaxListeners(0);

function relayer(methode, evenement) {
  const call = grpcClient[methode]({ patientId: '' });
  let relance = false;
  const reconnecter = () => {
    if (relance) return;
    relance = true;
    setTimeout(() => relayer(methode, evenement), 3000);
  };
  call.on('data', (msg) => diffusion.emit(evenement, msg));
  call.on('error', reconnecter);
  call.on('end', reconnecter);
}
relayer('SubscribeVitals', 'vital');
relayer('SubscribeAlerts', 'alert');

app.get('/api/telemetry/stream', (req, res) => {
  const filtre = req.query.patientId;
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  const envoyer = (evenement) => (msg) => {
    if (!filtre || msg.patientId === filtre) res.write(`event: ${evenement}\ndata: ${JSON.stringify(msg)}\n\n`);
  };
  const onVital = envoyer('vital');
  const onAlert = envoyer('alert');
  diffusion.on('vital', onVital);
  diffusion.on('alert', onAlert);
  const ping = setInterval(() => res.write(': ping\n\n'), 20_000);
  req.on('close', () => {
    clearInterval(ping);
    diffusion.off('vital', onVital);
    diffusion.off('alert', onAlert);
  });
});

const grpcUnaire = (methode, requete) => new Promise((resolve, reject) => {
  grpcClient[methode](requete, { deadline: Date.now() + 5000 }, (err, rep) => (err ? reject(err) : resolve(rep)));
});

app.get('/api/telemetry/latest/:patientId', async (req, res) => {
  try {
    res.json(await grpcUnaire('GetLatestVitals', { patientId: req.params.patientId }));
  } catch (err) {
    res.status(err.code === grpc.status.NOT_FOUND ? 404 : 502).json({ erreur: err.details || err.message });
  }
});

app.post('/api/telemetry/alerts', express.json(), async (req, res) => {
  try {
    res.status(201).json(await grpcUnaire('TriggerAlert', req.body || {}));
  } catch (err) {
    res.status(err.code === grpc.status.INVALID_ARGUMENT ? 400 : 502).json({ erreur: err.details || err.message });
  }
});

// ---------- Santé globale ----------
async function verifier(nom, fn) {
  const t0 = Date.now();
  try {
    await fn();
    return { service: nom, status: 'UP', latenceMs: Date.now() - t0 };
  } catch (err) {
    return { service: nom, status: 'DOWN', erreur: err.message };
  }
}
const httpOk = async (url, init) => {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(2000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
};

app.get('/api/health', async (_req, res) => {
  const services = await Promise.all([
    verifier('soap-dossier (SOAP)', () => httpOk(`${SOAP_URL}/health`)),
    verifier('rest-portail (REST)', () => httpOk(`${REST_URL}/health`)),
    verifier('graphql-dashboard (GraphQL)', () => httpOk(GRAPHQL_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: '{ __typename }' }),
    })),
    verifier('grpc-telemetry (gRPC)', () => new Promise((ok, ko) => grpcClient.waitForReady(Date.now() + 2000, (e) => (e ? ko(e) : ok())))),
    verifier('orchestrator', () => httpOk(`${ORCHESTRATOR_URL}/health`)),
  ]);
  const toutOk = services.every((s) => s.status === 'UP');
  res.status(toutOk ? 200 : 503).json({ gateway: 'UP', services });
});

app.get('/', (_req, res) => res.json({
  nom: 'Smart Healthcare — API Gateway',
  routes: ['/api/health', '/api/rest/*', '/api/graphql', '/api/soap/ws?wsdl', '/api/soap/:operation', '/api/telemetry/stream', '/api/telemetry/latest/:patientId', '/api/telemetry/alerts', '/api/orchestrator/workflows', '/api/orchestrator/events'],
}));

app.listen(PORT, () => console.log(`✅ API Gateway prête sur http://localhost:${PORT}`));
