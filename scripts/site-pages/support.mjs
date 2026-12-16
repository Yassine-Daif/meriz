/**
 * Soutenir Meriz : pourquoi l'outil est gratuit, ce qu'il coûte, comment
 * aider. Les coûts viennent des factures (serveur et domaine). Les adresses
 * de don vivent ici, et site/LIENS.md dit où elles sont reprises.
 */
import { APP, L, NO_ADS, ORIGIN, breadcrumbLd, document } from './layout.mjs'

export const SUPPORT_PATH = NO_ADS.support
/** Date du dernier changement de cette page, pour la page et le sitemap. */
export const SUPPORT_UPDATED = '2026-12-15'
export const KOFI = 'https://ko-fi.com/meriz_app'
const REPO = 'https://github.com/Yassine-Daif/meriz'

const PAGES = {
  contact: { fr: '/contact.html', en: '/en/contact.html' },
  teachers: { fr: '/professeurs.html', en: '/en/teachers.html' },
}

const section = (id, title, body, first = false) => `
  <section style="margin-top:${first ? 44 : 48}px" aria-labelledby="${id}"><h2 class="mz-h2" id="${id}">${title}</h2>
    ${body}
  </section>`

export function supportPage(lang) {
  const fr = lang === 'fr'
  const path = SUPPORT_PATH[lang]
  const page = {
    path, fr: SUPPORT_PATH.fr, en: SUPPORT_PATH.en, updated: SUPPORT_UPDATED, noAds: true,
    title: fr ? 'Soutenir Meriz : un don, une étoile, un mot à un collègue' : 'Support Meriz: a donation, a star, a word to a colleague',
    description: fr
      ? 'Meriz est gratuit et libre. L’hébergement coûte environ 70 € par an. Comment aider : un don sur Ko-fi, une étoile sur GitHub, ou en parlant de Meriz.'
      : 'Meriz is free and open source. Hosting costs about €70 a year. How to help: a donation on Ko-fi, a star on GitHub, or telling others about Meriz.',
    crumbs: [{ name: L[lang].home, path: fr ? '/' : '/en/' }, { name: fr ? 'Soutenir Meriz' : 'Support Meriz', path }],
  }
  page.jsonLd = [breadcrumbLd(page), {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: fr ? 'Soutenir Meriz' : 'Support Meriz',
    description: page.description,
    inLanguage: lang,
    url: `${ORIGIN}${path}`,
    dateModified: SUPPORT_UPDATED,
  }]
  const buttons = (donate, star) => `
    <div style="margin-top:24px;display:flex;flex-wrap:wrap;gap:12px">
      <a class="mz-btn mz-btn-p" href="${KOFI}" rel="noopener">${donate}</a>
      <a class="mz-btn mz-btn-g" href="${REPO}" rel="noopener">${star}</a>
    </div>`
  const main = fr
    ? `
  <h1 class="mz-h1" style="margin-top:24px">Soutenir Meriz</h1>
  <p class="mz-lead" style="margin-top:20px">Meriz est gratuit et le restera : pas de version payante, aucune fonction réservée à ceux qui donnent. Le site et l’application montrent des publicités discrètes, sans pistage, qui financent le serveur et le développement. Si l’outil vous sert, en cours ou au travail, voici comment aider.</p>${buttons('Faire un don sur Ko-fi', 'Mettre une étoile sur GitHub')}`
      + section('gratuit', 'Pourquoi Meriz est gratuit', `
    <p class="mz-ex-text">Meriz est un logiciel libre, sous licence AGPL 3.0. Son code est public, chacun peut le lire, l’installer et le modifier. Je le développe seul, Yassine Daif, pour que les élèves, les étudiants et les profs aient un outil Merise moderne sans payer de licence.</p>`, true)
      + section('couts', 'Ce que coûte Meriz', `
    <p class="mz-ex-text">L’hébergement coûte environ 70 € par an : le serveur qui fait tourner l’application, les comptes et les classes, plus le nom de domaine meriz.fr. Les dons et les publicités couvrent cela d’abord. Le reste finance le temps de développement, les outils, et d’autres projets libres.</p>`)
      + section('don', 'Faire un don', `
    <p class="mz-ex-text">Les dons passent par <a href="${KOFI}" rel="noopener">Ko-fi</a>, par carte bancaire. Vous choisissez le montant, une fois ou chaque mois, sans créer de compte. Ko-fi ne prend pas de commission sur les dons ponctuels ; seuls les frais du prestataire de paiement s’appliquent.</p>`)
      + section('masquer-les-pubs', 'Masquer les publicités', `
    <p class="mz-ex-text">Le bouton « Masquer les publicités » est dans les préférences de l’application et sur chaque emplacement. Il s’active pendant 30 jours après un don d’au moins 3 € fait depuis cette page, avec votre compte Meriz. Passé ce délai, les publicités reviennent, sauf si vous soutenez Meriz chaque mois.</p>
    <p class="mz-ex-text" style="margin-top:12px">Pour relier le don à votre compte, ouvrez « Masquer les publicités » dans l’application : votre code de soutien s’affiche, de la forme MZ- suivi de six caractères. Collez-le dans le message de votre don sur Ko-fi. Si vous donnez avec l’adresse email de votre compte, le code n’est pas nécessaire.</p>
    <p class="mz-ex-text" style="margin-top:12px">Le masquage vaut aussi sur meriz.fr, dans le navigateur où vous êtes connecté à l’application. Il ne débloque rien d’autre : les fonctions sont les mêmes pour tout le monde. Vous voulez annoncer sur Meriz ? Voyez la page <a href="${NO_ADS.advertise.fr}">Annoncer sur Meriz</a>.</p>`)
      + section('sans-argent', 'Aider sans donner d’argent', `
    <ul class="mz-ex-pitfalls">
      <li><strong>Une étoile sur <a href="${REPO}" rel="noopener">GitHub</a>.</strong> Elle fait remonter Meriz quand d’autres profs et développeurs cherchent un outil Merise.</li>
      <li><strong>En parler.</strong> À un collègue, à votre classe, à votre équipe pédagogique. La plupart des utilisateurs arrivent par le bouche-à-oreille.</li>
      <li><strong>Signaler un problème.</strong> Un bug, une règle Merise mal appliquée, une idée : <a href="${PAGES.contact.fr}">écrivez-nous</a>.</li>
    </ul>`)
      + section('etablissements', 'Pour les établissements', `
    <p class="mz-ex-text">Un établissement qui veut soutenir Meriz par son budget aura bientôt une offre sur facture. En attendant, <a href="${PAGES.contact.fr}">écrivez-nous</a>. Ce que Meriz propose déjà aux enseignants est sur la page <a href="${PAGES.teachers.fr}">Pour les professeurs</a>.</p>
    <div style="margin-top:28px"><a class="mz-btn mz-btn-g" href="${APP}?lang=fr">Ouvrir Meriz</a></div>`)
    : `
  <h1 class="mz-h1" style="margin-top:24px">Support Meriz</h1>
  <p class="mz-lead" style="margin-top:20px">Meriz is free and will stay free: no paid edition, no feature kept for donors. The website and the app show discreet ads, with no tracking, that pay for the server and development. If the tool helps you, in class or at work, here is how to help back.</p>${buttons('Donate on Ko-fi', 'Star it on GitHub')}`
      + section('free', 'Why Meriz is free', `
    <p class="mz-ex-text">Meriz is open-source software under the AGPL 3.0 licence. Its code is public: anyone can read, install and change it. I build it alone, Yassine Daif, so that students and teachers get a modern Merise tool without paying for a licence.</p>`, true)
      + section('costs', 'What Meriz costs', `
    <p class="mz-ex-text">Hosting costs about €70 a year: the server that runs the app, the accounts and the classes, plus the meriz.fr domain. Donations and ads cover that first. The rest pays for development time, tools and other open-source projects.</p>`)
      + section('donate', 'Make a donation', `
    <p class="mz-ex-text">Donations go through <a href="${KOFI}" rel="noopener">Ko-fi</a>, by card. You choose the amount, once or every month, without creating an account. Ko-fi takes no commission on one-off donations; only the payment fees apply.</p>`)
      + section('hide-ads', 'Hiding ads', `
    <p class="mz-ex-text">The “Hide ads” button is in the app preferences and on every ad slot. It turns on for 30 days after a donation of at least €3 made from this page, with your Meriz account. After that, ads come back, unless you support Meriz every month.</p>
    <p class="mz-ex-text" style="margin-top:12px">To link the donation to your account, open “Hide ads” in the app: your supporter code appears, MZ- followed by six characters. Paste it in your donation message on Ko-fi. If you donate with your account’s email address, you do not need the code.</p>
    <p class="mz-ex-text" style="margin-top:12px">Ads are hidden on meriz.fr too, in the browser where you are signed in to the app. Nothing else is unlocked: features are the same for everyone. Want to advertise on Meriz? See <a href="${NO_ADS.advertise.en}">Advertise on Meriz</a>.</p>`)
      + section('no-money', 'Helping without money', `
    <ul class="mz-ex-pitfalls">
      <li><strong>A star on <a href="${REPO}" rel="noopener">GitHub</a>.</strong> It helps Meriz show up when other teachers and developers look for a Merise tool.</li>
      <li><strong>Tell others.</strong> A colleague, your class, your teaching team. Most users find Meriz by word of mouth.</li>
      <li><strong>Report a problem.</strong> A bug, a Merise rule applied wrongly, an idea: <a href="${PAGES.contact.en}">write to us</a>.</li>
    </ul>`)
      + section('schools', 'For schools', `
    <p class="mz-ex-text">A school that wants to support Meriz from its budget will soon have an invoiced offer. Until then, <a href="${PAGES.contact.en}">write to us</a>. What Meriz already offers teachers is on the <a href="${PAGES.teachers.en}">For teachers</a> page.</p>
    <div style="margin-top:28px"><a class="mz-btn mz-btn-g" href="${APP}?lang=en">Open Meriz</a></div>`)
  return document(lang, page, main)
}
