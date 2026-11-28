// Capteur IoT virtuel : simule les objets connectés portés par les patients à domicile
// et envoie leurs mesures en streaming (client streaming gRPC) vers la centrale.
import { telemetry, grpc } from './proto.js';

const TARGET = process.env.GRPC_TARGET || 'localhost:50051';
const INTERVAL_MS = Number(process.env.INTERVAL_MS || 1000);
const ANOMALY_RATE = Number(process.env.ANOMALY_RATE || 0.006); // probabilité / mesure / patient

// Profil physiologique de base de chaque patient + épisodes possibles
const PROFILS = {
  P001: { hr: 82, spo2: 95, temp: 36.8, sys: 135, dia: 85, rr: 18, episodes: ['CRISE_CARDIAQUE', 'TACHYCARDIE'] },
  P002: { hr: 88, spo2: 93, temp: 36.9, sys: 128, dia: 80, rr: 21, episodes: ['DETRESSE_RESPIRATOIRE', 'HYPOXIE', 'FIEVRE'] },
  P003: { hr: 72, spo2: 96, temp: 36.6, sys: 140, dia: 82, rr: 16, episodes: ['CHUTE', 'BRADYCARDIE'] },
  P004: { hr: 76, spo2: 98, temp: 36.7, sys: 118, dia: 76, rr: 15, episodes: ['TACHYCARDIE', 'FIEVRE'] },
  P005: { hr: 85, spo2: 97, temp: 36.8, sys: 158, dia: 98, rr: 17, episodes: ['CRISE_HYPERTENSIVE', 'CRISE_CARDIAQUE'] },
};
const patientsActifs = (process.env.PATIENTS || Object.keys(PROFILS).join(',')).split(',');

const EPISODES = {
  CRISE_CARDIAQUE: (v) => ({ ...v, heartRate: 155 + rnd(0, 20), spo2: v.spo2 - 4, systolic: v.systolic + 20 }),
  TACHYCARDIE: (v) => ({ ...v, heartRate: 125 + rnd(0, 15) }),
  BRADYCARDIE: (v) => ({ ...v, heartRate: 34 + rnd(0, 5) }),
  DETRESSE_RESPIRATOIRE: (v) => ({ ...v, spo2: 81 + rnd(0, 5), respiratoryRate: 30 + rnd(0, 6), heartRate: v.heartRate + 20 }),
  HYPOXIE: (v) => ({ ...v, spo2: 89 + rnd(0, 2) }),
  FIEVRE: (v) => ({ ...v, temperature: 39 + Math.random() }),
  CRISE_HYPERTENSIVE: (v) => ({ ...v, systolic: 182 + rnd(0, 18), diastolic: 112 + rnd(0, 10) }),
  CHUTE: (v) => ({ ...v, fallDetected: true, heartRate: v.heartRate + 15 }),
};

function rnd(min, max) { return min + Math.floor(Math.random() * (max - min + 1)); }
const bruit = (x, amp) => x + (Math.random() * 2 - 1) * amp;

const client = new telemetry.TelemetryService(TARGET, grpc.credentials.createInsecure());

function demarrerCapteur(patientId) {
  const p = PROFILS[patientId];
  const deviceId = `IOT-${patientId}-CARDIO`;
  let episode = null; // { type, restant }

  const stream = client.StreamVitals((err, resume) => {
    if (err) console.error(`[${deviceId}] flux interrompu : ${err.details || err.message}`);
    else console.log(`[${deviceId}] résumé`, resume);
  });

  const timer = setInterval(() => {
    let v = {
      patientId, deviceId,
      heartRate: Math.round(bruit(p.hr, 4)),
      spo2: Math.min(100, Math.round(bruit(p.spo2, 1))),
      temperature: Math.round(bruit(p.temp, 0.15) * 10) / 10,
      systolic: Math.round(bruit(p.sys, 4)),
      diastolic: Math.round(bruit(p.dia, 3)),
      respiratoryRate: Math.round(bruit(p.rr, 1.5)),
      fallDetected: false,
      timestamp: Date.now(),
    };

    if (!episode && Math.random() < ANOMALY_RATE) {
      const type = p.episodes[rnd(0, p.episodes.length - 1)];
      episode = { type, restant: type === 'CHUTE' ? 1 : 6 };
      console.log(`⚠️  [${deviceId}] début d'épisode simulé : ${type}`);
    }
    if (episode) {
      v = EPISODES[episode.type](v);
      if (--episode.restant <= 0) episode = null;
    }

    if (!stream.write(v)) { /* back-pressure : on ignore pour la simulation */ }
  }, INTERVAL_MS);

  stream.on('error', () => {
    clearInterval(timer);
    console.log(`[${deviceId}] reconnexion dans 3 s…`);
    setTimeout(() => demarrerCapteur(patientId), 3000);
  });
}

console.log(`📡 Capteurs IoT virtuels → ${TARGET} (patients : ${patientsActifs.join(', ')})`);
patientsActifs.forEach((id, i) => setTimeout(() => demarrerCapteur(id), i * 150));
