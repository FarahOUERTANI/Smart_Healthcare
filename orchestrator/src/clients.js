// Clients des 4 services, un par protocole
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import soap from 'soap';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONTRACTS = process.env.CONTRACTS_DIR || path.resolve(__dirname, '../../contracts');

export const SOAP_URL = process.env.SOAP_URL || 'http://localhost:8001';
export const REST_URL = process.env.REST_URL || 'http://localhost:8002';
export const GRAPHQL_URL = process.env.GRAPHQL_URL || 'http://localhost:8003';
export const GRPC_TARGET = process.env.GRPC_TARGET || 'localhost:50051';
const TIMEOUT = 5000;

// ---------- gRPC ----------
const def = protoLoader.loadSync(path.join(CONTRACTS, 'telemetry.proto'), {
  keepCase: true, longs: Number, enums: String, defaults: true,
});
const { telemetry } = grpc.loadPackageDefinition(def);
export const grpcClient = new telemetry.TelemetryService(GRPC_TARGET, grpc.credentials.createInsecure());

/** Abonnement au flux d'alertes avec reconnexion automatique. */
export function ecouterAlertes(onAlert) {
  const call = grpcClient.SubscribeAlerts({ patientId: '' });
  let relance = false;
  const reconnecter = (err) => {
    if (relance) return;
    relance = true;
    console.log(`[gRPC] flux d'alertes interrompu (${err?.details || 'fin'}) — reconnexion dans 3 s`);
    setTimeout(() => ecouterAlertes(onAlert), 3000);
  };
  call.on('data', onAlert);
  call.on('error', reconnecter);
  call.on('end', reconnecter);
  call.on('metadata', () => console.log('[gRPC] abonné au flux d\'alertes'));
}

// ---------- SOAP ----------
let soapClient = null;
async function getSoapClient() {
  if (!soapClient) {
    soapClient = await soap.createClientAsync(`${SOAP_URL}/ws/dossier?wsdl`);
    soapClient.setEndpoint(`${SOAP_URL}/ws/dossier`);
  }
  return soapClient;
}

export async function appelSoap(operation, args) {
  try {
    const client = await getSoapClient();
    const [result] = await client[`${operation}Async`](args, { timeout: TIMEOUT });
    return result;
  } catch (err) {
    if (!err.root) soapClient = null; // erreur réseau : on recréera le client
    const fault = err.root?.Envelope?.Body?.Fault;
    throw new Error(fault ? `SOAP Fault : ${fault.faultstring}` : err.message);
  }
}

// ---------- REST ----------
export async function appelRest(methode, chemin, corps) {
  const res = await fetch(`${REST_URL}${chemin}`, {
    method: methode,
    headers: { 'Content-Type': 'application/json' },
    body: corps ? JSON.stringify(corps) : undefined,
    signal: AbortSignal.timeout(TIMEOUT),
  });
  const data = res.status === 204 ? null : await res.json();
  if (!res.ok) throw new Error(`REST ${res.status} : ${data?.erreur || res.statusText}`);
  return data;
}

// ---------- GraphQL ----------
export async function appelGraphql(query, variables) {
  const res = await fetch(GRAPHQL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  const data = await res.json();
  if (data.errors?.length) throw new Error(`GraphQL : ${data.errors[0].message}`);
  return data.data;
}
