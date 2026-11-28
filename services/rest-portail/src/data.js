// Données du portail patient (stockage en mémoire)

export const patients = [
  { id: 'P001', nom: 'Ben Salah', prenom: 'Ahmed', dateNaissance: '1958-03-14', telephone: '+216 71 220 114', email: 'ahmed.bensalah@mail.tn', adresse: '12 Rue de Marseille, Tunis', contactUrgence: 'Sonia Ben Salah (fille) +216 98 112 233', medecinTraitantId: 'M01' },
  { id: 'P002', nom: 'Trabelsi', prenom: 'Fatma', dateNaissance: '1972-07-02', telephone: '+216 74 410 552', email: 'fatma.trabelsi@mail.tn', adresse: '5 Avenue Habib Bourguiba, Sfax', contactUrgence: 'Mourad Trabelsi (époux) +216 22 450 118', medecinTraitantId: 'M02' },
  { id: 'P003', nom: 'Gharbi', prenom: 'Mohamed', dateNaissance: '1945-11-20', telephone: '+216 72 431 900', email: 'm.gharbi@mail.tn', adresse: '3 Rue Ibn Khaldoun, Bizerte', contactUrgence: 'Hela Gharbi (fille) +216 55 300 412', medecinTraitantId: 'M03' },
  { id: 'P004', nom: 'Jaziri', prenom: 'Salma', dateNaissance: '1990-01-09', telephone: '+216 29 871 300', email: 'salma.jaziri@mail.tn', adresse: '18 Cité El Ghazela, Ariana', contactUrgence: 'Rim Jaziri (sœur) +216 29 871 004', medecinTraitantId: 'M04' },
  { id: 'P005', nom: 'Bouaziz', prenom: 'Karim', dateNaissance: '1985-05-27', telephone: '+216 73 225 640', email: 'karim.bouaziz@mail.tn', adresse: '40 Boulevard du 14 Janvier, Sousse', contactUrgence: 'Ines Bouaziz (épouse) +216 50 640 777', medecinTraitantId: 'M01' },
];

export const medecins = [
  { id: 'M01', nom: 'Dr. Leila Mansouri', specialite: 'Cardiologie' },
  { id: 'M02', nom: 'Dr. Hichem Karray', specialite: 'Pneumologie' },
  { id: 'M03', nom: 'Dr. Amel Jlassi', specialite: 'Gériatrie' },
  { id: 'M04', nom: 'Dr. Nizar Haddad', specialite: 'Endocrinologie' },
  { id: 'M05', nom: 'Dr. Sami Ayari', specialite: 'Urgences' },
  { id: 'M06', nom: 'Dr. Yosra Belhaj', specialite: 'Médecine générale' },
];

export const ordonnances = {
  P001: [
    { id: 'ORD-1001', date: '2026-09-05', medecin: 'Dr. Leila Mansouri', renouvelable: true, medicaments: [
      { nom: 'Bisoprolol 5 mg', posologie: '1 cp le matin', duree: '3 mois' },
      { nom: 'Furosémide 40 mg', posologie: '1 cp le matin', duree: '3 mois' },
      { nom: 'Ramipril 5 mg', posologie: '1 cp le soir', duree: '3 mois' },
    ] },
    { id: 'ORD-0870', date: '2026-02-10', medecin: 'Dr. Leila Mansouri', renouvelable: false, medicaments: [
      { nom: 'Bisoprolol 2,5 mg', posologie: '1 cp le matin', duree: '6 mois' },
    ] },
  ],
  P002: [
    { id: 'ORD-1012', date: '2026-03-03', medecin: 'Dr. Hichem Karray', renouvelable: true, medicaments: [
      { nom: 'Tiotropium 18 µg', posologie: '1 inhalation / jour', duree: '6 mois' },
      { nom: 'Salbutamol 100 µg', posologie: '2 bouffées si besoin', duree: '6 mois' },
    ] },
  ],
  P003: [
    { id: 'ORD-1055', date: '2026-10-02', medecin: 'Dr. Amel Jlassi', renouvelable: true, medicaments: [
      { nom: 'Lévodopa/Carbidopa 100/25 mg', posologie: '1 cp 3 fois / jour', duree: '3 mois' },
      { nom: 'Vitamine D3 100 000 UI', posologie: '1 ampoule / mois', duree: '6 mois' },
    ] },
  ],
  P004: [
    { id: 'ORD-1020', date: '2026-04-18', medecin: 'Dr. Nizar Haddad', renouvelable: true, medicaments: [
      { nom: 'Insuline glargine', posologie: '20 UI le soir', duree: '3 mois' },
      { nom: 'Insuline asparte', posologie: 'Selon glycémie, aux repas', duree: '3 mois' },
    ] },
  ],
  P005: [
    { id: 'ORD-0990', date: '2025-12-12', medecin: 'Dr. Leila Mansouri', renouvelable: false, medicaments: [
      { nom: 'Amlodipine 10 mg', posologie: '1 cp le matin', duree: '6 mois' },
    ] },
  ],
};

export const ambulances = [
  { id: 'AMB-01', equipe: 'SAMU 01 — Tunis', disponible: true },
  { id: 'AMB-02', equipe: 'SAMU 02 — Ariana', disponible: true },
  { id: 'AMB-03', equipe: 'SMUR Sfax', disponible: true },
  { id: 'AMB-04', equipe: 'SMUR Sousse', disponible: true },
];

export const rendezVous = [];
export const urgences = [];
