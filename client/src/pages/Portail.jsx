import React, { useEffect, useState } from 'react';
import { rest, dateFr, dateHeureFr } from '../api.js';

function Message({ msg }) {
  if (!msg) return null;
  return <div className={msg.type === 'ok' ? 'succes' : 'erreur'}>{msg.texte}</div>;
}

export default function Portail() {
  const [patients, setPatients] = useState([]);
  const [patientId, setPatientId] = useState('P001');
  const [profil, setProfil] = useState(null);
  const [rdvs, setRdvs] = useState([]);
  const [ordonnances, setOrdonnances] = useState([]);
  const [medecins, setMedecins] = useState([]);
  const [specialite, setSpecialite] = useState('');
  const [creneaux, setCreneaux] = useState([]);
  const [creneauId, setCreneauId] = useState('');
  const [motif, setMotif] = useState('');
  const [modif, setModif] = useState(null); // { id, creneauId }
  const [msg, setMsg] = useState(null);

  const ok = (texte) => setMsg({ type: 'ok', texte });
  const ko = (e) => setMsg({ type: 'ko', texte: e.message });

  useEffect(() => {
    rest('/patients').then(setPatients);
    rest('/medecins').then((m) => {
      setMedecins(m);
      setSpecialite(m.find((x) => x.specialite !== 'Urgences')?.specialite || '');
    });
  }, []);

  const chargerPatient = () => {
    rest(`/patients/${patientId}`).then(setProfil).catch(ko);
    rest(`/rendez-vous?patientId=${patientId}`).then(setRdvs).catch(ko);
    rest(`/patients/${patientId}/ordonnances`).then(setOrdonnances).catch(ko);
  };
  const chargerCreneaux = () => {
    if (specialite) rest(`/creneaux?specialite=${encodeURIComponent(specialite)}`).then((c) => { setCreneaux(c); setCreneauId(c[0]?.id || ''); });
  };

  useEffect(() => { setMsg(null); chargerPatient(); }, [patientId]);
  useEffect(chargerCreneaux, [specialite]);

  const enregistrerProfil = async (e) => {
    e.preventDefault();
    const { telephone, email, adresse, contactUrgence } = profil;
    try {
      setProfil(await rest(`/patients/${patientId}`, { method: 'PUT', body: { telephone, email, adresse, contactUrgence } }));
      ok('Profil mis à jour (PUT /patients/{id})');
    } catch (err) { ko(err); }
  };

  const reserver = async () => {
    try {
      const r = await rest('/rendez-vous', { method: 'POST', body: { patientId, creneauId, motif } });
      ok(`Rendez-vous ${r.id} confirmé avec ${r.medecin} le ${dateHeureFr(r.debut)} (POST /rendez-vous)`);
      setMotif('');
      chargerPatient();
      chargerCreneaux();
    } catch (err) { ko(err); }
  };

  const annuler = async (id) => {
    try {
      await rest(`/rendez-vous/${id}`, { method: 'DELETE' });
      ok(`Rendez-vous ${id} annulé (DELETE /rendez-vous/{id})`);
      chargerPatient();
      chargerCreneaux();
    } catch (err) { ko(err); }
  };

  const ouvrirModif = async (r) => {
    const libres = await rest(`/creneaux?medecinId=${r.medecinId}`);
    setModif({ id: r.id, creneauId: libres[0]?.id || '', libres });
  };

  const validerModif = async () => {
    try {
      const r = await rest(`/rendez-vous/${modif.id}`, { method: 'PUT', body: { creneauId: modif.creneauId } });
      ok(`Rendez-vous ${r.id} déplacé au ${dateHeureFr(r.debut)} (PUT /rendez-vous/{id})`);
      setModif(null);
      chargerPatient();
      chargerCreneaux();
    } catch (err) { ko(err); }
  };

  const specialites = [...new Set(medecins.filter((m) => m.specialite !== 'Urgences').map((m) => m.specialite))];

  return (
    <div className="page">
      <section className="carte ligne-action">
        <label>Connecté en tant que :</label>
        <select value={patientId} onChange={(e) => setPatientId(e.target.value)}>
          {patients.map((p) => <option key={p.id} value={p.id}>{p.prenom} {p.nom} ({p.id})</option>)}
        </select>
      </section>

      <Message msg={msg} />

      <section className="deux-colonnes">
        <div className="carte">
          <h2>Prendre un rendez-vous</h2>
          <div className="formulaire">
            <label>Spécialité
              <select value={specialite} onChange={(e) => setSpecialite(e.target.value)}>
                {specialites.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            <label>Créneau disponible ({creneaux.length})
              <select value={creneauId} onChange={(e) => setCreneauId(e.target.value)}>
                {creneaux.map((c) => <option key={c.id} value={c.id}>{dateHeureFr(c.debut)} — {c.medecin}</option>)}
              </select>
            </label>
            <label>Motif
              <input value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="Ex. contrôle annuel" />
            </label>
            <button className="btn" onClick={reserver} disabled={!creneauId}>Réserver</button>
          </div>
        </div>

        <div className="carte">
          <h2>Mes rendez-vous</h2>
          {!rdvs.length && <p className="vide">Aucun rendez-vous.</p>}
          <ul className="liste-rdv">
            {rdvs.map((r) => (
              <li key={r.id} className={r.statut === 'ANNULE' ? 'barre' : ''}>
                <div>
                  <b>{dateHeureFr(r.debut)}</b> — {r.medecin} <small className="muted">({r.specialite})</small>
                  <br /><small>{r.id} · {r.motif}</small>
                </div>
                <span className={`badge statut-${r.statut.toLowerCase()}`}>{r.statut}</span>
                {r.statut === 'CONFIRME' && (
                  <div className="ligne-action">
                    <button className="btn btn-secondaire" onClick={() => ouvrirModif(r)}>Modifier</button>
                    <button className="btn btn-danger" onClick={() => annuler(r.id)}>Annuler</button>
                  </div>
                )}
                {modif?.id === r.id && (
                  <div className="ligne-action pleine">
                    <select value={modif.creneauId} onChange={(e) => setModif({ ...modif, creneauId: e.target.value })}>
                      {modif.libres.map((c) => <option key={c.id} value={c.id}>{dateHeureFr(c.debut)}</option>)}
                    </select>
                    <button className="btn" onClick={validerModif}>Valider</button>
                    <button className="btn btn-secondaire" onClick={() => setModif(null)}>×</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="deux-colonnes">
        <div className="carte">
          <h2>Mon profil</h2>
          {profil && (
            <form className="formulaire" onSubmit={enregistrerProfil}>
              <p className="muted">{profil.prenom} {profil.nom} · né(e) le {dateFr(profil.dateNaissance)}</p>
              {['telephone', 'email', 'adresse', 'contactUrgence'].map((k) => (
                <label key={k}>{{ telephone: 'Téléphone', email: 'Email', adresse: 'Adresse', contactUrgence: "Contact d'urgence" }[k]}
                  <input value={profil[k] || ''} onChange={(e) => setProfil({ ...profil, [k]: e.target.value })} />
                </label>
              ))}
              <button className="btn" type="submit">Enregistrer</button>
            </form>
          )}
        </div>

        <div className="carte">
          <h2>Mes ordonnances</h2>
          {!ordonnances.length && <p className="vide">Aucune ordonnance.</p>}
          {ordonnances.map((o) => (
            <div key={o.id} className="ordonnance">
              <div><b>{o.id}</b> · {dateFr(o.date)} · {o.medecin} {o.renouvelable && <span className="tag">renouvelable</span>}</div>
              <ul className="liste-simple">
                {o.medicaments.map((m) => <li key={m.nom}><b>{m.nom}</b> — {m.posologie} <small className="muted">({m.duree})</small></li>)}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
