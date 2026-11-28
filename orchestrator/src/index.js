// Orchestrateur — intégrateur du processus métier « prise en charge d'une alerte à domicile »
import express from 'express';
import cors from 'cors';
import { ecouterAlertes } from './clients.js';
import { traiterAlerte, workflows, evenements } from './workflow.js';

const PORT = Number(process.env.PORT || 8004);
const app = express();
app.use(cors());

app.get('/health', (_req, res) => res.json({ service: 'orchestrator', status: 'UP', workflows: workflows.length }));

app.get('/workflows', (req, res) => res.json(workflows.slice(0, Number(req.query.limit) || 50)));

app.get('/workflows/:id', (req, res) => {
  const wf = workflows.find((w) => w.id === req.params.id);
  return wf ? res.json(wf) : res.status(404).json({ erreur: 'Workflow introuvable' });
});

// Flux Server-Sent Events : chaque mise à jour d'un workflow est poussée au client
app.get('/events', (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  const envoyer = (wf) => res.write(`event: workflow\ndata: ${JSON.stringify(wf)}\n\n`);
  const ping = setInterval(() => res.write(': ping\n\n'), 20_000);
  evenements.on('workflow', envoyer);
  req.on('close', () => { clearInterval(ping); evenements.off('workflow', envoyer); });
});

// Seules les alertes CRITICAL déclenchent le processus de prise en charge
ecouterAlertes((alerte) => {
  if (alerte.severity !== 'CRITICAL') return;
  traiterAlerte(alerte).catch((err) => console.error('Workflow en erreur', err));
});

app.listen(PORT, () => console.log(`✅ Orchestrateur prêt sur http://localhost:${PORT}`));
