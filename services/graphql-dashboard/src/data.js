// Données consolidées du tableau de bord médical (stockage en mémoire)

export const patients = [
  {
    id: 'P001', nom: 'Ben Salah', prenom: 'Ahmed', dateNaissance: '1958-03-14', sexe: 'M',
    service: 'Cardiologie', pathologies: ['Insuffisance cardiaque', 'Hypertension'], niveauRisque: 'ELEVE',
    medecinReferent: 'Dr. Leila Mansouri',
    traitements: [
      { medicament: 'Bisoprolol 5 mg', posologie: '1 cp le matin', debut: '2026-09-05', fin: null },
      { medicament: 'Furosémide 40 mg', posologie: '1 cp le matin', debut: '2026-09-05', fin: null },
      { medicament: 'Ramipril 5 mg', posologie: '1 cp le soir', debut: '2026-09-05', fin: null },
      { medicament: 'Bisoprolol 2,5 mg', posologie: '1 cp le matin', debut: '2026-02-10', fin: '2026-09-05' },
    ],
    soins: [
      { date: '2026-02-10', type: 'CONSULTATION', description: 'Consultation cardiologie + ECG', praticien: 'Dr. Leila Mansouri' },
      { date: '2026-04-02', type: 'HOSPITALISATION', description: 'Décompensation cardiaque — 4 jours', praticien: 'Service de cardiologie' },
      { date: '2026-06-22', type: 'EXAMEN', description: 'Bilan biologique (BNP, ionogramme)', praticien: 'Laboratoire Pasteur' },
      { date: '2026-09-05', type: 'CONSULTATION', description: 'Ajustement du traitement', praticien: 'Dr. Leila Mansouri' },
      { date: '2026-10-01', type: 'TELESURVEILLANCE', description: 'Mise en place du capteur cardiaque connecté', praticien: 'Inf. Nadia Rekik' },
    ],
  },
  {
    id: 'P002', nom: 'Trabelsi', prenom: 'Fatma', dateNaissance: '1972-07-02', sexe: 'F',
    service: 'Pneumologie', pathologies: ['BPCO'], niveauRisque: 'MODERE',
    medecinReferent: 'Dr. Hichem Karray',
    traitements: [
      { medicament: 'Tiotropium 18 µg', posologie: '1 inhalation / jour', debut: '2026-03-03', fin: null },
      { medicament: 'Salbutamol 100 µg', posologie: '2 bouffées si besoin', debut: '2026-03-03', fin: null },
    ],
    soins: [
      { date: '2026-03-03', type: 'CONSULTATION', description: 'Consultation pneumologie', praticien: 'Dr. Hichem Karray' },
      { date: '2026-03-03', type: 'EXAMEN', description: 'Radiographie thoracique', praticien: 'Clinique Les Oliviers' },
      { date: '2026-08-19', type: 'EXAMEN', description: 'Épreuves fonctionnelles respiratoires', praticien: 'Dr. Hichem Karray' },
    ],
  },
  {
    id: 'P003', nom: 'Gharbi', prenom: 'Mohamed', dateNaissance: '1945-11-20', sexe: 'M',
    service: 'Gériatrie', pathologies: ['Maladie de Parkinson', 'Ostéoporose', 'Risque de chute'], niveauRisque: 'ELEVE',
    medecinReferent: 'Dr. Amel Jlassi',
    traitements: [
      { medicament: 'Lévodopa/Carbidopa 100/25 mg', posologie: '1 cp 3 fois / jour', debut: '2026-10-02', fin: null },
      { medicament: 'Vitamine D3 100 000 UI', posologie: '1 ampoule / mois', debut: '2026-10-02', fin: null },
    ],
    soins: [
      { date: '2026-01-28', type: 'CONSULTATION', description: 'Visite à domicile gériatrique', praticien: 'Dr. Amel Jlassi' },
      { date: '2026-07-14', type: 'URGENCE', description: 'Chute à domicile — radiographie du bassin', praticien: 'Dr. Sami Ayari' },
      { date: '2026-10-02', type: 'SOINS_INFIRMIERS', description: 'Soins infirmiers à domicile', praticien: 'Inf. Nadia Rekik' },
    ],
  },
  {
    id: 'P004', nom: 'Jaziri', prenom: 'Salma', dateNaissance: '1990-01-09', sexe: 'F',
    service: 'Endocrinologie', pathologies: ['Diabète de type 1'], niveauRisque: 'FAIBLE',
    medecinReferent: 'Dr. Nizar Haddad',
    traitements: [
      { medicament: 'Insuline glargine', posologie: '20 UI le soir', debut: '2026-04-18', fin: null },
      { medicament: 'Insuline asparte', posologie: 'Selon glycémie, aux repas', debut: '2026-04-18', fin: null },
    ],
    soins: [
      { date: '2026-04-18', type: 'CONSULTATION', description: 'Consultation endocrinologie', praticien: 'Dr. Nizar Haddad' },
      { date: '2026-04-18', type: 'EXAMEN', description: 'HbA1c + bilan lipidique', praticien: 'Institut National de Nutrition' },
    ],
  },
  {
    id: 'P005', nom: 'Bouaziz', prenom: 'Karim', dateNaissance: '1985-05-27', sexe: 'M',
    service: 'Cardiologie', pathologies: ['Hypertension sévère'], niveauRisque: 'MODERE',
    medecinReferent: 'Dr. Leila Mansouri',
    traitements: [
      { medicament: 'Amlodipine 10 mg', posologie: '1 cp le matin', debut: '2025-12-12', fin: '2026-06-12' },
    ],
    soins: [
      { date: '2025-12-12', type: 'CONSULTATION', description: 'Consultation cardiologie — HTA', praticien: 'Dr. Leila Mansouri' },
    ],
  },
];

export const constantes = new Map(); // patientId -> [ConstanteVitale] (plus récente en premier)
export const alertes = new Map();    // patientId -> [Alerte] (plus récente en premier)
export const fiches = [];            // FicheIntervention (plus récente en premier)
