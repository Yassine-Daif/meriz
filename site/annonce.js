/*
 * L'emplacement sponsorisé du site.
 *
 * Sans script, l'encart par défaut reste affiché : il présente la page
 * « Annoncer sur Meriz ». Avec le script, on demande l'annonce du moment à
 * https://api.meriz.fr/api/sponsor. Aucun cookie, aucun script tiers :
 * l'image vient du serveur Meriz, et le lien passe par l'API, qui compte
 * le clic (un total par jour) puis renvoie chez l'annonceur.
 *
 * Le cookie meriz_sans_pub est lu plus tôt, par le petit script placé
 * avant l'encart : s'il est encore valable, l'encart est déjà masqué.
 */
;(function () {
  var slots = document.querySelectorAll('[data-sponsor]')
  if (!slots.length || !window.fetch) return
  if (document.documentElement.classList.contains('sans-pub')) return

  var english = document.documentElement.lang === 'en'
  var web = /^https?:\/\//

  function render(slot, sponsor) {
    var body = slot.querySelector('[data-sponsor-body]')
    if (!body) return
    var parts = []
    if (sponsor.image_url && web.test(sponsor.image_url)) {
      var image = document.createElement('img')
      image.src = sponsor.image_url
      image.alt = ''
      image.width = 64
      image.height = 64
      image.loading = 'lazy'
      parts.push(image)
    }
    var text = document.createElement('p')
    var link = document.createElement('a')
    link.href = sponsor.click_url
    link.rel = 'sponsored noopener'
    var title = document.createElement('strong')
    title.textContent = sponsor.title
    link.appendChild(title)
    text.appendChild(link)
    text.appendChild(document.createTextNode(sponsor.text))
    parts.push(text)
    body.replaceChildren.apply(body, parts)
    slot.classList.add('is-plein')
    slot.setAttribute('aria-label', english ? 'Sponsor: ' + sponsor.advertiser : 'Sponsor : ' + sponsor.advertiser)
  }

  fetch('https://api.meriz.fr/api/sponsor', { headers: { Accept: 'application/json' } })
    .then(function (response) {
      return response.ok ? response.json() : null
    })
    .then(function (data) {
      var sponsor = data && data.sponsor
      if (!sponsor || typeof sponsor.title !== 'string' || !web.test(sponsor.click_url)) return
      slots.forEach(function (slot) {
        render(slot, sponsor)
      })
    })
    .catch(function () {})
})()
