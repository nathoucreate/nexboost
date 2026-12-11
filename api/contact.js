// Reçoit les formulaires de nexboost.fr (contact, rappel, diagnostic SEO) et envoie
// à contact@nexboost.fr un mail mis en page aux couleurs NexBoost.
// Identifiants SMTP (IONOS) : uniquement dans les variables d'environnement Vercel.
// Si l'envoi échoue, le navigateur repasse par FormSubmit (voir js/main.js) : aucune demande perdue.
import nodemailer from 'nodemailer';

const VIOLET = '#575da7', ENCRE = '#16172b', GRIS = '#55576e', FOND = '#f1f1f7', CLAIR = '#f0f0f8';
const LOGO = 'https://nexboost.fr/assets/mail/signature-logo.png';

const TYPES = {
  contact:    { badge: 'Nouveau message',        sujet: 'Nouveau message',               page: "page d'accueil" },
  rappel:     { badge: 'Demande de rappel',      sujet: 'À rappeler',                    page: "page d'accueil" },
  diagnostic: { badge: 'Diagnostic SEO local',   sujet: 'Demande de diagnostic SEO',     page: 'page SEO local Valenciennes' },
};

const LIMITES = { nom: 120, email: 160, telephone: 30, entreprise: 160, message: 4000 };
const echap = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const propre = (v, max) => String(v ?? '').replace(/\r/g, '').trim().slice(0, max);
const uneLigne = (v) => v.replace(/\s+/g, ' ');

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ erreur: 'methode' });
  }
  const b = req.body && typeof req.body === 'object' ? req.body : {};

  // Robots : champ piège rempli, ou formulaire envoyé en moins de 3 secondes. On répond OK sans rien envoyer.
  if (b.site_web || (b.duree !== undefined && Number(b.duree) < 3000)) return res.status(200).json({ ok: true });

  const type = TYPES[b.type] ? b.type : 'contact';
  const t = TYPES[type];
  const d = Object.fromEntries(Object.entries(LIMITES).map(([k, max]) => [k, propre(b[k], max)]));
  d.nom = uneLigne(d.nom); d.entreprise = uneLigne(d.entreprise); d.telephone = uneLigne(d.telephone);
  if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) d.email = '';
  if (!d.nom || (!d.email && !d.telephone)) return res.status(400).json({ erreur: 'incomplet' });

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, CONTACT_DEST } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return res.status(503).json({ erreur: 'non_configure' });
  const dest = CONTACT_DEST || SMTP_USER;

  const port = Number(SMTP_PORT || 465);
  const transport = nodemailer.createTransport({ host: SMTP_HOST, port, secure: port === 465, auth: { user: SMTP_USER, pass: SMTP_PASS } });

  const telLien = d.telephone.replace(/[^\d+]/g, '');
  const telAffiche = /^0\d{9}$/.test(telLien) ? telLien.replace(/(\d{2})(?=\d)/g, '$1 ') : d.telephone;
  const recu = new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const libelleEntreprise = type === 'diagnostic' ? 'Activité et ville' : 'Entreprise';
  const libelleMessage = type === 'diagnostic' ? 'Lien ou message' : 'Son message';

  const lignes = [
    ['Téléphone', telAffiche],
    ['E-mail', d.email],
    [libelleEntreprise, d.entreprise],
    ['Reçu le', recu],
    ['Provenance', `nexboost.fr, ${t.page}`],
  ].filter(([, v]) => v);

  const texte = [
    `${t.badge} : ${d.nom}`,
    '',
    ...lignes.map(([k, v]) => `${k} : ${v}`),
    d.message ? `\n${libelleMessage} :\n${d.message}` : null,
    '',
    type === 'rappel' ? 'À rappeler dans la journée (promesse affichée sur le site).' : null,
  ].filter((l) => l !== null).join('\n') + '\n';

  const bouton = (href, libelle, plein) =>
    `<a href="${href}" style="display:inline-block;margin:0 8px 8px 0;padding:13px 22px;border-radius:999px;font-size:15px;font-weight:700;text-decoration:none;` +
    (plein ? `background:${VIOLET};color:#ffffff;border:2px solid ${VIOLET}` : `background:#ffffff;color:${VIOLET};border:2px solid ${VIOLET}`) +
    `">${libelle}</a>`;
  const sujetReponse = encodeURIComponent(type === 'diagnostic' ? 'Votre diagnostic SEO local NexBoost' : 'Votre demande sur nexboost.fr');
  const boutons = [
    telLien ? bouton(`tel:${telLien}`, `Appeler ${echap(telAffiche)}`, true) : '',
    d.email ? bouton(`mailto:${echap(d.email)}?subject=${sujetReponse}`, 'Répondre par e-mail', !telLien) : '',
  ].join('');
  const ligneHtml = ([k, v]) =>
    `<tr><td style="padding:10px 0;border-bottom:1px solid #e6e6f0;color:${GRIS};font-size:14px;width:36%;vertical-align:top">${k}</td>` +
    `<td style="padding:10px 0;border-bottom:1px solid #e6e6f0;color:${ENCRE};font-size:15px;font-weight:bold">${echap(v)}</td></tr>`;

  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:${FOND};font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${FOND};padding:22px 10px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#ffffff;border-radius:12px;overflow:hidden">
  <tr><td align="center" style="padding:22px 24px 18px"><a href="https://nexboost.fr" style="text-decoration:none"><img src="${LOGO}" width="180" height="27" alt="NexBoost" style="display:block;border:0;width:180px;height:27px"></a></td></tr>
  <tr><td style="background:${VIOLET};padding:11px 26px;color:#ffffff;font-size:13px;font-weight:bold;letter-spacing:.3px">${t.badge.toUpperCase()} · DEPUIS NEXBOOST.FR</td></tr>
  ${type === 'rappel' ? `<tr><td style="background:#fff4e0;padding:12px 26px;color:#8a5300;font-size:15px;font-weight:bold;border-bottom:1px solid #f3dfb8">À rappeler dans la journée : c'est la promesse affichée sur le site.</td></tr>` : ''}
  <tr><td style="padding:26px 26px 4px">
    <div style="font-size:13px;color:${GRIS}">${echap(recu.charAt(0).toUpperCase() + recu.slice(1))}</div>
    <div style="font-size:26px;line-height:1.25;font-weight:bold;color:${ENCRE};margin:6px 0 2px">${echap(d.nom)}</div>
    ${d.entreprise ? `<div style="font-size:16px;color:${VIOLET};font-weight:bold">${echap(d.entreprise)}</div>` : ''}
  </td></tr>
  <tr><td style="padding:18px 26px 6px">${boutons}</td></tr>
  ${d.message ? `<tr><td style="padding:12px 26px 6px">
    <div style="font-size:14px;color:${GRIS};margin-bottom:8px">${libelleMessage}</div>
    <div style="background:${CLAIR};border-left:4px solid ${VIOLET};border-radius:0 8px 8px 0;padding:15px 17px;color:${ENCRE};font-size:15px;line-height:1.6;white-space:pre-wrap">${echap(d.message)}</div>
  </td></tr>` : ''}
  <tr><td style="padding:14px 26px 24px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${lignes.map(ligneHtml).join('')}</table></td></tr>
  <tr><td style="padding:15px 26px;background:${ENCRE};color:#c9cbe4;font-size:12px;line-height:1.6">Envoyé automatiquement par le formulaire de <a href="https://nexboost.fr" style="color:#ffffff;font-weight:bold;text-decoration:none">nexboost.fr</a>. ${d.email ? 'Répondre à ce mail écrit directement à la personne.' : "Pas d'e-mail laissé : rappeler par téléphone."}</td></tr>
</table></td></tr></table></body></html>`;

  try {
    await transport.sendMail({
      from: `"Site NexBoost" <${SMTP_USER}>`,
      to: dest,
      replyTo: d.email || undefined,
      subject: `[nexboost.fr] ${t.sujet} : ${d.nom}${d.entreprise ? ' (' + d.entreprise.slice(0, 60) + ')' : ''}`,
      text: texte,
      html,
    });
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('contact: envoi impossible', e.code || e.message);
    return res.status(502).json({ erreur: 'envoi' });
  }
}
