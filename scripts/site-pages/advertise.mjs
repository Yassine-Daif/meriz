/**
 * Annoncer sur Meriz : le public, les emplacements, la charte, les prix et
 * le formulaire de demande. La demande part vers /api/contact avec le sujet
 * « annonce » et arrive dans l'admin, onglet « Demandes d'annonce ». Les
 * prix et les formules suivent ContactMessage::PLANS côté API.
 */
import { L, NO_ADS, ORIGIN, breadcrumbLd, document, updatedOf } from './layout.mjs'

export const ADVERTISE_PATH = NO_ADS.advertise
/** Mesure d'audience affichée : à revoir chaque trimestre, avec les prix. */
const AUDIENCE = { fr: 'environ 7 000 à 9 000 pages vues par mois', en: 'about 7,000 to 9,000 page views a month' }

const section = (id, title, body, first = false) => `
  <section style="margin-top:${first ? 44 : 48}px" aria-labelledby="${id}"><h2 class="mz-h2" id="${id}">${title}</h2>
    ${body}
  </section>`

const T = {
  fr: {
    title: 'Annoncer sur Meriz : un emplacement sans pistage, vu par des développeurs',
    description: 'Un seul annonceur à la fois sur meriz.fr et dans l’application Meriz. Pas de cookie, pas de script tiers. 29 € par mois, 79 € les 3 mois.',
    crumb: 'Annoncer sur Meriz',
    h1: 'Annoncer sur Meriz',
    lead: 'Meriz est un outil libre pour concevoir des bases de données : MCD, MLD, SQL. Un seul annonceur à la fois y a sa place, sur le site et dans l’application, sans pistage. Les annonces financent le serveur et le temps de développement.',
    whoTitle: 'Qui voit votre annonce',
    who: `<p class="mz-ex-text">Des étudiants en BTS SIO, en BUT informatique ou MMI et en école d’ingénieurs, leurs enseignants, et des développeurs qui conçoivent la base d’une application web. Ils viennent apprendre Merise, faire un exercice corrigé ou passer d’un schéma à un script SQL.</p>
    <p class="mz-ex-text" style="margin-top:12px">Le site compte ${AUDIENCE.fr} (mesure de décembre 2026), plus les sessions de l’application. Je publie ce chiffre chaque trimestre et le prix suit.</p>`,
    whereTitle: 'Où elle apparaît',
    where: `<ul class="mz-ex-pitfalls">
      <li><strong>Sur meriz.fr.</strong> L’accueil, la page sur la méthode Merise, les exercices corrigés (entre l’énoncé et le corrigé), les guides et les comparatifs.</li>
      <li><strong>Dans l’application.</strong> En bas de la liste des documents, avant d’ouvrir un schéma.</li>
      <li><strong>Jamais.</strong> Dans l’éditeur, en classe, pendant un examen, ni sur les pages Télécharger, Soutenir, Contact et Mentions légales.</li>
    </ul>
    <p class="mz-ex-text" style="margin-top:12px">Votre annonce est seule sur tous ces emplacements pendant sa période. Une personne qui soutient Meriz par un don peut masquer les publicités.</p>`,
    formatTitle: 'Le format',
    format: `<ul class="mz-ex-pitfalls">
      <li>Une image carrée, affichée en 64 × 64 pixels : fournissez au moins 128 × 128, en PNG, JPEG ou WebP, 1 Mo au plus.</li>
      <li>Un titre de 60 caractères et un texte de 140 caractères au plus.</li>
      <li>Un lien vers votre site, marqué <span class="mz-ic">rel="sponsored"</span>.</li>
    </ul>
    <p class="mz-ex-text" style="margin-top:12px">Pas d’animation, pas de script, pas de pixel de suivi. L’image est servie par le serveur de Meriz et le clic passe par lui : il compte un total d’affichages et de clics par jour, rien sur la personne. Vous recevez ces totaux sur demande.</p>`,
    charterTitle: 'La charte',
    charter: `<p class="mz-ex-text">Je relis chaque demande et je refuse ce qui sort de cette charte.</p>
    <ul class="mz-ex-pitfalls">
      <li><strong>Bienvenus.</strong> Hébergement, outils et services en ligne pour développeurs, bases de données, formations, écoles, livres, événements tech, offres d’emploi et de stage.</li>
      <li><strong>Refusés.</strong> Jeux d’argent, cryptomonnaies, rencontres, politique, alcool, tabac, et tout produit ou lien qui piste les visiteurs.</li>
    </ul>`,
    pricesTitle: 'Les prix',
    prices: `<div class="mz-prix">
      <div><span class="mz-small">1 mois</span><strong>29 €</strong><p class="mz-small">L’emplacement en exclusivité.</p></div>
      <div><span class="mz-small">3 mois</span><strong>79 €</strong><p class="mz-small">Soit environ 26 € par mois.</p></div>
      <div><span class="mz-small">Lancement</span><strong>19 € par mois</strong><p class="mz-small">Pendant 3 mois, pour le premier annonceur.</p></div>
    </div>
    <p class="mz-ex-text" style="margin-top:16px">Les prix sont revus chaque trimestre avec l’audience. Une période réservée garde son prix.</p>`,
    stepsTitle: 'Comment ça se passe',
    steps: `<ol class="mz-ex-rules">
      <li>Vous remplissez le formulaire ci-dessous.</li>
      <li>Je vous réponds par email sous quelques jours, avec la date de début possible et les modalités de paiement.</li>
      <li>Vous envoyez l’image et le texte. L’annonce est en ligne à la date prévue.</li>
    </ol>`,
    formTitle: 'Votre demande',
    noScript: 'Le formulaire a besoin de JavaScript. Vous pouvez aussi écrire à <a href="mailto:yassdaif10@gmail.com">yassdaif10@gmail.com</a>.',
    fields: {
      company: 'Entreprise ou projet', website: 'Site web', websiteHelp: 'L’adresse complète, par exemple https://exemple.fr.', siret: 'SIRET ou numéro de TVA', optional: '(facultatif)',
      name: 'Votre nom', email: 'Adresse email', emailHelp: 'Pour vous répondre, rien d’autre.',
      plan: 'Formule', plans: { month: '1 mois, 29 €', quarter: '3 mois, 79 €', launch: 'Lancement, 19 € par mois pendant 3 mois' },
      start: 'Date de début souhaitée', visual: 'Lien vers le visuel', visualHelp: 'Une image en ligne, si elle est prête.',
      message: 'Ce que vous voulez promouvoir, et pour qui', messageHelp: 'Entre 20 et 4 000 caractères.',
      charter: 'J’ai lu la charte et mon annonce la respecte.',
      send: 'Envoyer la demande', privacy: 'La demande est gardée 12 mois, puis supprimée.', privacyLink: 'Ce que deviennent vos données',
      honeypot: 'Ne pas remplir',
    },
    errors: { email: 'Indiquez une adresse email valide, par exemple nom@exemple.fr.', message: 'Écrivez au moins 20 caractères.', company: 'Indiquez le nom de l’entreprise ou du projet.', website: 'Indiquez une adresse qui commence par https://.', visual: 'Indiquez une adresse qui commence par https://.', charter: 'Cochez la case pour accepter la charte.' },
    legal: '/mentions-legales.html',
    contact: 'Une question avant de vous lancer ? <a href="/contact.html">Écrivez-moi</a>.',
  },
  en: {
    title: 'Advertise on Meriz: one tracking-free slot, seen by developers',
    description: 'One advertiser at a time on meriz.fr and in the Meriz app. No cookie, no third-party script. €29 a month, €79 for 3 months.',
    crumb: 'Advertise on Meriz',
    h1: 'Advertise on Meriz',
    lead: 'Meriz is an open-source tool to design databases: conceptual model, relational model, SQL. One advertiser at a time has a place in it, on the website and in the app, with no tracking. Ads pay for the server and development time.',
    whoTitle: 'Who sees your ad',
    who: `<p class="mz-ex-text">Students in French computing and web programmes (BTS SIO, BUT) and engineering schools, their teachers, and developers designing the database of a web application. They come to learn Merise, work through a solved exercise or turn a diagram into a SQL script.</p>
    <p class="mz-ex-text" style="margin-top:12px">The website gets ${AUDIENCE.en} (measured in December 2026), plus app sessions. I publish this figure every quarter and the price follows it.</p>`,
    whereTitle: 'Where it appears',
    where: `<ul class="mz-ex-pitfalls">
      <li><strong>On meriz.fr.</strong> The home page, the Merise method page, the solved exercises (between the brief and the solution), the guides and the comparisons.</li>
      <li><strong>In the app.</strong> At the bottom of the document list, before a diagram is opened.</li>
      <li><strong>Never.</strong> In the editor, in a class, during an exam, or on the Download, Support, Contact and Legal pages.</li>
    </ul>
    <p class="mz-ex-text" style="margin-top:12px">Your ad is alone on all these slots for its whole period. Someone who supports Meriz with a donation can hide ads.</p>`,
    formatTitle: 'The format',
    format: `<ul class="mz-ex-pitfalls">
      <li>A square image, shown at 64 × 64 pixels: send at least 128 × 128, as PNG, JPEG or WebP, 1 MB at most.</li>
      <li>A title of up to 60 characters and a text of up to 140.</li>
      <li>A link to your website, marked <span class="mz-ic">rel="sponsored"</span>.</li>
    </ul>
    <p class="mz-ex-text" style="margin-top:12px">No animation, no script, no tracking pixel. The image is served by the Meriz server and the click goes through it: it counts a daily total of views and clicks, nothing about the person. You get these totals on request.</p>`,
    charterTitle: 'The charter',
    charter: `<p class="mz-ex-text">I read every request and turn down what falls outside this charter.</p>
    <ul class="mz-ex-pitfalls">
      <li><strong>Welcome.</strong> Hosting, online tools and services for developers, databases, training, schools, books, tech events, job and internship offers.</li>
      <li><strong>Refused.</strong> Gambling, cryptocurrencies, dating, politics, alcohol, tobacco, and any product or link that tracks visitors.</li>
    </ul>`,
    pricesTitle: 'Prices',
    prices: `<div class="mz-prix">
      <div><span class="mz-small">1 month</span><strong>€29</strong><p class="mz-small">The slot, exclusively yours.</p></div>
      <div><span class="mz-small">3 months</span><strong>€79</strong><p class="mz-small">About €26 a month.</p></div>
      <div><span class="mz-small">Launch</span><strong>€19 a month</strong><p class="mz-small">For 3 months, for the first advertiser.</p></div>
    </div>
    <p class="mz-ex-text" style="margin-top:16px">Prices are reviewed every quarter with the audience. A booked period keeps its price.</p>`,
    stepsTitle: 'How it works',
    steps: `<ol class="mz-ex-rules">
      <li>You fill in the form below.</li>
      <li>I answer by email within a few days, with a possible start date and how to pay.</li>
      <li>You send the image and the text. The ad goes live on the agreed date.</li>
    </ol>`,
    formTitle: 'Your request',
    noScript: 'The form needs JavaScript. You can also write to <a href="mailto:yassdaif10@gmail.com">yassdaif10@gmail.com</a>.',
    fields: {
      company: 'Company or project', website: 'Website', websiteHelp: 'The full address, for example https://example.com.', siret: 'Company or VAT number', optional: '(optional)',
      name: 'Your name', email: 'Email address', emailHelp: 'Only to answer you.',
      plan: 'Plan', plans: { month: '1 month, €29', quarter: '3 months, €79', launch: 'Launch, €19 a month for 3 months' },
      start: 'Preferred start date', visual: 'Link to the visual', visualHelp: 'An image online, if it is ready.',
      message: 'What you want to promote, and to whom', messageHelp: 'Between 20 and 4,000 characters.',
      charter: 'I have read the charter and my ad follows it.',
      send: 'Send the request', privacy: 'The request is kept 12 months, then deleted.', privacyLink: 'What happens to your data',
      honeypot: 'Leave empty',
    },
    errors: { email: 'Enter a valid email address, for example name@example.com.', message: 'Write at least 20 characters.', company: 'Enter the name of the company or project.', website: 'Enter an address starting with https://.', visual: 'Enter an address starting with https://.', charter: 'Tick the box to accept the charter.' },
    legal: '/en/legal.html',
    contact: 'A question first? <a href="/en/contact.html">Write to me</a>.',
  },
}

/** Un champ du formulaire, avec son aide et son message d'erreur reliés. */
function field({ id, name, label, control, help, error }) {
  const described = [help && `${id}-aide`].filter(Boolean).join(' ')
  return `<div class="mz-field">
      <label for="${id}">${label}</label>
      ${control.replace(' />', `${described ? ` aria-describedby="${described}"` : ''} />`)}${help ? `
      <p class="mz-field-aide" id="${id}-aide">${help}</p>` : ''}${error ? `
      <p class="mz-field-erreur" id="${id}-erreur" data-erreur="${name}" hidden>${error}</p>` : ''}
    </div>`
}

function requestForm(lang, t) {
  const f = t.fields
  const e = t.errors
  const optional = (label) => `${label} <span class="mz-muted">${f.optional}</span>`
  return `<noscript><p class="mz-ex-text" style="margin-top:16px">${t.noScript}</p></noscript>
    <form class="mz-form" data-contact action="https://api.meriz.fr/api/contact" method="post" novalidate hidden style="margin-top:24px;max-width:640px">
    ${field({ id: 'pub-company', name: 'details[company]', label: f.company, control: '<input id="pub-company" name="details[company]" type="text" autocomplete="organization" maxlength="120" required />', error: e.company })}
    ${field({ id: 'pub-website', name: 'details[website]', label: f.website, control: '<input id="pub-website" name="details[website]" type="url" autocomplete="url" maxlength="300" required />', help: f.websiteHelp, error: e.website })}
    ${field({ id: 'pub-siret', name: 'details[siret]', label: optional(f.siret), control: '<input id="pub-siret" name="details[siret]" type="text" maxlength="30" />' })}
    ${field({ id: 'pub-name', name: 'name', label: optional(f.name), control: '<input id="pub-name" name="name" type="text" autocomplete="name" maxlength="80" />' })}
    ${field({ id: 'pub-email', name: 'email', label: f.email, control: '<input id="pub-email" name="email" type="email" autocomplete="email" maxlength="254" required />', help: f.emailHelp, error: e.email })}
    <div class="mz-field">
      <label for="pub-plan">${f.plan}</label>
      <select id="pub-plan" name="details[plan]" required>
        ${Object.entries(f.plans).map(([key, label]) => `<option value="${key}">${label}</option>`).join('\n        ')}
      </select>
    </div>
    ${field({ id: 'pub-start', name: 'details[start]', label: optional(f.start), control: '<input id="pub-start" name="details[start]" type="date" />' })}
    ${field({ id: 'pub-visual', name: 'details[visual]', label: optional(f.visual), control: '<input id="pub-visual" name="details[visual]" type="url" maxlength="500" />', help: f.visualHelp, error: e.visual })}
    <div class="mz-field">
      <label for="pub-message">${f.message}</label>
      <textarea id="pub-message" name="message" rows="6" minlength="20" maxlength="4000" required aria-describedby="pub-message-aide"></textarea>
      <p class="mz-field-aide" id="pub-message-aide">${f.messageHelp}</p>
      <p class="mz-field-erreur" id="pub-message-erreur" data-erreur="message" hidden>${e.message}</p>
    </div>
    <div class="mz-field mz-check">
      <input id="pub-charter" name="details[charter]" type="checkbox" value="1" required />
      <label for="pub-charter">${f.charter}</label>
    </div>
    <p class="mz-field-erreur" id="pub-charter-erreur" data-erreur="details[charter]" hidden style="margin-top:-14px">${e.charter}</p>
    <div class="mz-piege" aria-hidden="true">
      <label for="pub-honeypot">${f.honeypot}</label>
      <input id="pub-honeypot" name="website" type="text" tabindex="-1" autocomplete="off" />
    </div>
    <input type="hidden" name="topic" value="annonce" />
    <input type="hidden" name="language" value="${lang}" />
    <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center">
      <button type="submit" class="mz-btn mz-btn-p" data-envoyer>${f.send}</button>
      <p class="mz-small">${f.privacy} <a href="${t.legal}">${f.privacyLink}</a>.</p>
    </div>
    <div class="mz-form-etat" data-etat role="status" aria-live="polite" tabindex="-1"></div>
    </form>
    <p class="mz-ex-text" style="margin-top:28px">${t.contact}</p>`
}

export function advertisePage(lang) {
  const t = T[lang]
  const fr = lang === 'fr'
  const path = ADVERTISE_PATH[lang]
  const page = {
    path, fr: ADVERTISE_PATH.fr, en: ADVERTISE_PATH.en, noAds: true,
    title: t.title,
    description: t.description,
    crumbs: [{ name: L[lang].home, path: fr ? '/' : '/en/' }, { name: t.crumb, path }],
    scripts: ['contact.js'],
  }
  page.jsonLd = [breadcrumbLd(page), {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: t.crumb,
    description: t.description,
    inLanguage: lang,
    url: `${ORIGIN}${path}`,
    dateModified: updatedOf(path),
  }]
  const main = `
  <h1 class="mz-h1" style="margin-top:24px">${t.h1}</h1>
  <p class="mz-lead" style="margin-top:20px">${t.lead}</p>`
    + section(fr ? 'public' : 'audience', t.whoTitle, t.who, true)
    + section(fr ? 'emplacements' : 'placements', t.whereTitle, t.where)
    + section('format', t.formatTitle, t.format)
    + section(fr ? 'charte' : 'charter', t.charterTitle, t.charter)
    + section(fr ? 'prix' : 'prices', t.pricesTitle, t.prices)
    + section(fr ? 'etapes' : 'steps', t.stepsTitle, t.steps)
    + section(fr ? 'demande' : 'request', t.formTitle, requestForm(lang, t))
  return document(lang, page, main)
}
