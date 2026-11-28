// Accès aux services — tout passe par l'API Gateway (/api)
import { useEffect, useRef } from 'react';

async function lire(res) {
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.erreur || data.errors?.[0]?.message || res.statusText);
  return data;
}

/** REST : portail patient */
export function rest(chemin, { method = 'GET', body } = {}) {
  return fetch(`/api/rest${chemin}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).then(lire);
}

/** GraphQL : tableau de bord médical */
export async function gql(query, variables) {
  const res = await fetch('/api/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const data = await lire(res);
  if (data.errors?.length) throw new Error(data.errors[0].message);
  return data.data;
}

/** SOAP : via la façade JSON de la Gateway (retourne aussi les enveloppes XML) */
export function soap(operation, args) {
  return fetch(`/api/soap/${operation}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  }).then(lire);
}

/** gRPC : déclenchement manuel d'une alerte */
export function declencherAlerte(patientId, type) {
  return fetch('/api/telemetry/alerts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ patientId, type }),
  }).then(lire);
}

export const getJson = (url) => fetch(url).then(lire);

/** Abonnement Server-Sent Events (flux temps réel) */
export function useSSE(url, handlers) {
  const ref = useRef(handlers);
  ref.current = handlers;
  useEffect(() => {
    const es = new EventSource(url);
    const events = Object.keys(ref.current);
    const listeners = events.map((ev) => {
      const fn = (e) => ref.current[ev](JSON.parse(e.data));
      es.addEventListener(ev, fn);
      return [ev, fn];
    });
    return () => {
      listeners.forEach(([ev, fn]) => es.removeEventListener(ev, fn));
      es.close();
    };
  }, [url]);
}

export const NOMS = {
  P001: 'Ahmed Ben Salah', P002: 'Fatma Trabelsi', P003: 'Mohamed Gharbi', P004: 'Salma Jaziri', P005: 'Karim Bouaziz',
};

export const heure = (d) => new Date(d).toLocaleTimeString('fr-FR');
export const dateFr = (d) => (d ? new Date(d).toLocaleDateString('fr-FR') : '—');
export const dateHeureFr = (d) => new Date(d).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
