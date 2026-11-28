// Service gRPC — Télémétrie Médicale & Alertes Urgences Temps Réel
import { EventEmitter } from 'node:events';
import { telemetry, grpc } from './proto.js';

const PORT = Number(process.env.PORT || 50051);
const COOLDOWN_MS = Number(process.env.ALERT_COOLDOWN_MS || 30_000);

const bus = new EventEmitter();
bus.setMaxListeners(0);
const latest = new Map();      // patientId -> dernière mesure
const lastAlert = new Map();   // `${patientId}|${type}` -> timestamp

let seq = 0;
const newAlertId = () => `ALT-${Date.now().toString(36).toUpperCase()}-${(++seq).toString().padStart(3, '0')}`;

/** Règles de détection des seuils critiques. */
function analyser(v) {
  const regles = [
    [v.fallDetected, 'CHUTE', 'CRITICAL', 'Chute détectée par l\'accéléromètre'],
    [v.heartRate >= 150, 'CRISE_CARDIAQUE', 'CRITICAL', `Tachycardie sévère ${v.heartRate} bpm — suspicion de crise cardiaque`],
    [v.heartRate > 0 && v.heartRate <= 40, 'BRADYCARDIE', 'CRITICAL', `Bradycardie sévère ${v.heartRate} bpm`],
    [v.spo2 > 0 && v.spo2 < 88, 'DETRESSE_RESPIRATOIRE', 'CRITICAL', `Désaturation SpO2 ${v.spo2}% — détresse respiratoire`],
    [v.systolic >= 180, 'CRISE_HYPERTENSIVE', 'CRITICAL', `Crise hypertensive ${v.systolic}/${v.diastolic} mmHg`],
    [v.heartRate >= 120 && v.heartRate < 150, 'TACHYCARDIE', 'WARNING', `Tachycardie ${v.heartRate} bpm`],
    [v.spo2 >= 88 && v.spo2 < 92, 'HYPOXIE', 'WARNING', `SpO2 basse ${v.spo2}%`],
    [v.temperature >= 39, 'FIEVRE', 'WARNING', `Fièvre ${v.temperature.toFixed(1)} °C`],
  ];
  const alertes = [];
  for (const [cond, type, severity, message] of regles) {
    if (!cond) continue;
    const key = `${v.patientId}|${type}`;
    if (Date.now() - (lastAlert.get(key) || 0) < COOLDOWN_MS) continue; // anti-rafale
    lastAlert.set(key, Date.now());
    alertes.push({ alertId: newAlertId(), patientId: v.patientId, type, severity, message, vitals: v, timestamp: Date.now() });
  }
  return alertes;
}

function publierMesure(v) {
  if (!v.timestamp) v.timestamp = Date.now();
  latest.set(v.patientId, v);
  bus.emit('vital', v);
  const alertes = analyser(v);
  for (const a of alertes) {
    console.log(`🚨 [${a.severity}] ${a.patientId} ${a.type} — ${a.message}`);
    bus.emit('alert', a);
  }
  return alertes.length;
}

/** Abonnement générique server-streaming avec filtre patient. */
function abonner(evenement) {
  return (call) => {
    const filtre = call.request.patientId;
    const ecouteur = (msg) => { if (!filtre || msg.patientId === filtre) call.write(msg); };
    bus.on(evenement, ecouteur);
    const fin = () => bus.off(evenement, ecouteur);
    call.on('cancelled', fin);
    call.on('close', fin);
    call.on('error', fin);
  };
}

const VALEURS_SIMULEES = {
  CRISE_CARDIAQUE: { heartRate: 168, spo2: 91, systolic: 150, diastolic: 95 },
  DETRESSE_RESPIRATOIRE: { spo2: 83, respiratoryRate: 34, heartRate: 118 },
  CHUTE: { fallDetected: true, heartRate: 102 },
  CRISE_HYPERTENSIVE: { systolic: 195, diastolic: 118, heartRate: 105 },
  BRADYCARDIE: { heartRate: 36 },
};

const impl = {
  StreamVitals(call, callback) {
    let received = 0;
    let alertsRaised = 0;
    let device = '';
    call.on('data', (v) => {
      received += 1;
      device = v.deviceId;
      alertsRaised += publierMesure(v);
    });
    call.on('end', () => {
      console.log(`📴 Capteur ${device} déconnecté (${received} mesures, ${alertsRaised} alertes)`);
      callback(null, { received, alertsRaised });
    });
    call.on('error', () => {});
  },

  SubscribeVitals: abonner('vital'),
  SubscribeAlerts: abonner('alert'),

  GetLatestVitals(call, callback) {
    const v = latest.get(call.request.patientId);
    if (!v) return callback({ code: grpc.status.NOT_FOUND, details: `Aucune mesure pour ${call.request.patientId}` });
    callback(null, v);
  },

  TriggerAlert(call, callback) {
    const { patientId, type } = call.request;
    if (!patientId || !VALEURS_SIMULEES[type]) {
      return callback({ code: grpc.status.INVALID_ARGUMENT, details: `Type invalide. Valeurs : ${Object.keys(VALEURS_SIMULEES).join(', ')}` });
    }
    const base = latest.get(patientId) || {
      patientId, deviceId: 'MANUEL', heartRate: 80, spo2: 97, temperature: 37, systolic: 125, diastolic: 80, respiratoryRate: 16, fallDetected: false,
    };
    const vitals = { ...base, ...VALEURS_SIMULEES[type], timestamp: Date.now() };
    const alert = {
      alertId: newAlertId(), patientId, type, severity: 'CRITICAL',
      message: `Alerte déclenchée manuellement : ${type.replaceAll('_', ' ').toLowerCase()}`,
      vitals, timestamp: Date.now(),
    };
    console.log(`🚨 [MANUEL] ${patientId} ${type}`);
    bus.emit('alert', alert);
    callback(null, alert);
  },
};

const server = new grpc.Server();
server.addService(telemetry.TelemetryService.service, impl);
server.bindAsync(`0.0.0.0:${PORT}`, grpc.ServerCredentials.createInsecure(), (err) => {
  if (err) { console.error(err); process.exit(1); }
  console.log(`✅ Service gRPC Télémétrie prêt sur 0.0.0.0:${PORT}`);
});
