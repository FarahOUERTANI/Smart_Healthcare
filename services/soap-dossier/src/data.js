// Données simulées du système institutionnel (legacy) : dossiers patients & CNAM.

// Valeur des lettres-clés (en dinars tunisiens, valeurs indicatives pour la simulation)
export const LETTRES_CLES = {
  C: 45,     // consultation généraliste
  CS: 60,    // consultation spécialiste
  V: 55,     // visite à domicile
  K: 3,      // actes techniques / chirurgie
  B: 0.35,   // biologie
  Z: 2.5,    // radiologie
  AMI: 8,    // actes infirmiers
  TRS: 150,  // transport sanitaire médicalisé
};

// Nomenclature des actes cotés
export const ACTES = {
  C:    { libelle: 'Consultation médecin généraliste', lettreCle: 'C', coefficient: 1, tauxStandard: 80 },
  CS:   { libelle: 'Consultation médecin spécialiste', lettreCle: 'CS', coefficient: 1, tauxStandard: 80 },
  V:    { libelle: 'Visite à domicile', lettreCle: 'V', coefficient: 1, tauxStandard: 80 },
  URG:  { libelle: "Prise en charge aux urgences", lettreCle: 'CS', coefficient: 2, tauxStandard: 80 },
  ECG:  { libelle: 'Électrocardiogramme', lettreCle: 'K', coefficient: 10, tauxStandard: 80 },
  BIO:  { libelle: 'Bilan biologique standard', lettreCle: 'B', coefficient: 70, tauxStandard: 80 },
  RX:   { libelle: 'Radiographie thoracique', lettreCle: 'Z', coefficient: 15, tauxStandard: 50 },
  AMI:  { libelle: 'Soins infirmiers à domicile', lettreCle: 'AMI', coefficient: 3, tauxStandard: 80 },
  AMB:  { libelle: 'Transport en ambulance médicalisée', lettreCle: 'TRS', coefficient: 1, tauxStandard: 50 },
};

export function tarifActe(codeActe) {
  const a = ACTES[codeActe];
  return Math.round(a.coefficient * LETTRES_CLES[a.lettreCle] * 100) / 100;
}

// Patients : identité + affiliation CNAM.
// regime APCI = Affection Prise en Charge Intégralement (100 %).
export const PATIENTS = {
  P001: {
    nom: 'Ben Salah', prenom: 'Ahmed', dateNaissance: '1958-03-14', sexe: 'M', groupeSanguin: 'O+',
    allergies: 'Pénicilline', antecedents: 'Insuffisance cardiaque, hypertension artérielle',
    medecinTraitant: 'Dr. Leila Mansouri (Cardiologie)', adresse: '12 Rue de Marseille, Tunis',
    contactUrgence: 'Sonia Ben Salah (fille) +216 98 112 233',
    cnam: { numeroAssure: 'CNAM-1958-004512', codeVignette: 'VG-2026-88412', dateFinValidite: '2027-03-31', regime: 'APCI', filiere: 'PUBLIQUE', plafond: 0 },
  },
  P002: {
    nom: 'Trabelsi', prenom: 'Fatma', dateNaissance: '1972-07-02', sexe: 'F', groupeSanguin: 'A+',
    allergies: 'Aucune', antecedents: 'BPCO, tabagisme sevré',
    medecinTraitant: 'Dr. Hichem Karray (Pneumologie)', adresse: '5 Avenue Habib Bourguiba, Sfax',
    contactUrgence: 'Mourad Trabelsi (époux) +216 22 450 118',
    cnam: { numeroAssure: 'CNAM-1972-017733', codeVignette: 'VG-2026-41907', dateFinValidite: '2027-01-15', regime: 'STANDARD', filiere: 'PRIVEE', plafond: 1500 },
  },
  P003: {
    nom: 'Gharbi', prenom: 'Mohamed', dateNaissance: '1945-11-20', sexe: 'M', groupeSanguin: 'B+',
    allergies: 'Aspirine', antecedents: 'Maladie de Parkinson, chutes à répétition, ostéoporose',
    medecinTraitant: 'Dr. Amel Jlassi (Gériatrie)', adresse: '3 Rue Ibn Khaldoun, Bizerte',
    contactUrgence: 'Hela Gharbi (fille) +216 55 300 412',
    cnam: { numeroAssure: 'CNAM-1945-002291', codeVignette: 'VG-2026-10388', dateFinValidite: '2027-06-30', regime: 'APCI', filiere: 'PUBLIQUE', plafond: 0 },
  },
  P004: {
    nom: 'Jaziri', prenom: 'Salma', dateNaissance: '1990-01-09', sexe: 'F', groupeSanguin: 'AB+',
    allergies: 'Aucune', antecedents: 'Diabète de type 1',
    medecinTraitant: 'Dr. Nizar Haddad (Endocrinologie)', adresse: '18 Cité El Ghazela, Ariana',
    contactUrgence: 'Rim Jaziri (sœur) +216 29 871 004',
    cnam: { numeroAssure: 'CNAM-1990-058120', codeVignette: 'VG-2026-77210', dateFinValidite: '2027-02-28', regime: 'STANDARD', filiere: 'REMBOURSEMENT', plafond: 1500 },
  },
  P005: {
    nom: 'Bouaziz', prenom: 'Karim', dateNaissance: '1985-05-27', sexe: 'M', groupeSanguin: 'O-',
    allergies: 'Produits iodés', antecedents: 'Hypertension artérielle sévère',
    medecinTraitant: 'Dr. Leila Mansouri (Cardiologie)', adresse: '40 Boulevard du 14 Janvier, Sousse',
    contactUrgence: 'Ines Bouaziz (épouse) +216 50 640 777',
    // Vignette expirée : permet de démontrer le cas "droits fermés"
    cnam: { numeroAssure: 'CNAM-1985-033456', codeVignette: 'VG-2025-90021', dateFinValidite: '2026-06-30', regime: 'STANDARD', filiere: 'PRIVEE', plafond: 1500 },
  },
};

// Historique certifié des actes (feuilles de soins déjà émises)
export const HISTORIQUE = {
  P001: [
    { numeroFeuille: 'FS-2026-000101', dateActe: '2026-02-10', codeActe: 'CS', medecin: 'Dr. Leila Mansouri', etablissement: 'Hôpital Charles Nicolle' },
    { numeroFeuille: 'FS-2026-000134', dateActe: '2026-02-10', codeActe: 'ECG', medecin: 'Dr. Leila Mansouri', etablissement: 'Hôpital Charles Nicolle' },
    { numeroFeuille: 'FS-2026-000287', dateActe: '2026-06-22', codeActe: 'BIO', medecin: 'Laboratoire Pasteur', etablissement: 'Laboratoire Pasteur Tunis' },
    { numeroFeuille: 'FS-2026-000412', dateActe: '2026-09-05', codeActe: 'CS', medecin: 'Dr. Leila Mansouri', etablissement: 'Hôpital Charles Nicolle' },
  ],
  P002: [
    { numeroFeuille: 'FS-2026-000150', dateActe: '2026-03-03', codeActe: 'CS', medecin: 'Dr. Hichem Karray', etablissement: 'Clinique Les Oliviers Sfax' },
    { numeroFeuille: 'FS-2026-000151', dateActe: '2026-03-03', codeActe: 'RX', medecin: 'Dr. Hichem Karray', etablissement: 'Clinique Les Oliviers Sfax' },
  ],
  P003: [
    { numeroFeuille: 'FS-2026-000099', dateActe: '2026-01-28', codeActe: 'V', medecin: 'Dr. Amel Jlassi', etablissement: 'Domicile' },
    { numeroFeuille: 'FS-2026-000310', dateActe: '2026-07-14', codeActe: 'URG', medecin: 'Dr. Sami Ayari', etablissement: 'Hôpital Habib Bougatfa' },
    { numeroFeuille: 'FS-2026-000311', dateActe: '2026-07-14', codeActe: 'RX', medecin: 'Dr. Sami Ayari', etablissement: 'Hôpital Habib Bougatfa' },
    { numeroFeuille: 'FS-2026-000455', dateActe: '2026-10-02', codeActe: 'AMI', medecin: 'Inf. Nadia Rekik', etablissement: 'Domicile' },
  ],
  P004: [
    { numeroFeuille: 'FS-2026-000201', dateActe: '2026-04-18', codeActe: 'CS', medecin: 'Dr. Nizar Haddad', etablissement: 'Institut National de Nutrition' },
    { numeroFeuille: 'FS-2026-000202', dateActe: '2026-04-18', codeActe: 'BIO', medecin: 'Institut National de Nutrition', etablissement: 'Institut National de Nutrition' },
  ],
  P005: [
    { numeroFeuille: 'FS-2025-004410', dateActe: '2025-12-12', codeActe: 'CS', medecin: 'Dr. Leila Mansouri', etablissement: 'Clinique Hannibal' },
  ],
};
