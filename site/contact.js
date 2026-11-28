/*
 * Le formulaire de contact du site.
 *
 * Sans script, la page montre seulement l'adresse email : le formulaire
 * reste masqué, car il parle à l'API en JSON. Avec le script, il apparaît
 * et l'envoi passe par fetch vers https://api.meriz.fr/api/contact.
 *
 * Deux pièges à robots, sans service tiers. Le champ « website » est
 * caché aux personnes : rempli, il trahit un robot. Et « elapsed » donne
 * le temps passé sur la page, mesuré ici, pour ne pas dépendre de l'heure
 * de l'appareil. Le serveur ignore un envoi suspect mais répond comme
 * d'habitude, pour que le robot n'apprenne rien.
 *
 * Le message se lit ensuite dans l'admin, Pilotage > Messages de contact.
 */
;(function () {
  var form = document.querySelector('[data-contact]')
  if (!form || !window.fetch) return

  var english = document.documentElement.lang === 'en'
  var MESSAGES = english
    ? {
        sending: 'Sending…',
        sent: 'Message sent. You will get an answer by email.',
        tooMany: 'Too many messages from this connection. Please try again in an hour.',
        failed: 'The message could not be sent. Check your connection, or write to yassdaif10@gmail.com.',
        invalid: 'Some fields need fixing.',
      }
    : {
        sending: 'Envoi…',
        sent: 'Message envoyé. Vous recevrez une réponse par email.',
        tooMany: 'Trop de messages depuis cette connexion. Réessayez dans une heure.',
        failed: "Le message n'est pas parti. Vérifiez la connexion, ou écrivez à yassdaif10@gmail.com.",
        invalid: 'Certains champs sont à corriger.',
      }

  var openedAt = window.performance ? performance.now() : Date.now()
  var now = function () {
    return window.performance ? performance.now() : Date.now()
  }

  var field = function (name) {
    return form.elements.namedItem(name)
  }
  var button = form.querySelector('[data-envoyer]')
  var status = form.querySelector('[data-etat]')
  var label = button.textContent
  var sending = false

  form.hidden = false

  /** Affiche ou retire l'erreur d'un champ, reliée par aria-describedby. */
  function mark(name, wrong) {
    var input = field(name)
    var error = form.querySelector('[data-erreur="' + name + '"]')
    if (!input || !error) return
    error.hidden = !wrong
    var ids = (input.getAttribute('aria-describedby') || '').split(' ').filter(function (id) {
      return id && id !== error.id
    })
    if (wrong) ids.push(error.id)
    input.setAttribute('aria-describedby', ids.join(' '))
    if (wrong) input.setAttribute('aria-invalid', 'true')
    else input.removeAttribute('aria-invalid')
  }

  function check() {
    var email = field('email')
    var message = field('message')
    var text = message.value.trim()
    var wrong = []
    if (!email.value.trim() || !email.validity.valid) wrong.push('email')
    if (text.length < 20 || text.length > 4000) wrong.push('message')
    mark('email', wrong.indexOf('email') !== -1)
    mark('message', wrong.indexOf('message') !== -1)
    return wrong
  }

  function say(text, tone) {
    status.textContent = text
    status.dataset.ton = tone || ''
  }

  // Une erreur corrigée disparaît dès la saisie, sans attendre l'envoi.
  form.addEventListener('input', function (event) {
    var name = event.target.name
    if (event.target.getAttribute('aria-invalid') === 'true') {
      if (name === 'email') mark('email', !event.target.validity.valid || !event.target.value.trim())
      if (name === 'message') {
        var length = event.target.value.trim().length
        mark('message', length < 20 || length > 4000)
      }
    }
  })

  form.addEventListener('submit', function (event) {
    event.preventDefault()
    if (sending) return

    var wrong = check()
    if (wrong.length > 0) {
      say(MESSAGES.invalid, 'erreur')
      field(wrong[0]).focus()
      return
    }

    sending = true
    button.disabled = true
    button.textContent = MESSAGES.sending
    say('')

    var body = {
      name: field('name').value.trim() || null,
      email: field('email').value.trim(),
      topic: field('topic').value,
      message: field('message').value.trim(),
      language: field('language').value,
      website: field('website').value,
      elapsed: Math.round(now() - openedAt),
    }

    fetch(form.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    })
      .then(function (response) {
        if (response.status === 202) {
          form.reset()
          say(MESSAGES.sent, 'ok')
          status.focus()
        } else if (response.status === 429) {
          say(MESSAGES.tooMany, 'erreur')
        } else if (response.status === 422) {
          return response.json().then(function (data) {
            var errors = (data && data.errors) || {}
            var fields = ['email', 'message'].filter(function (name) {
              return errors[name]
            })
            fields.forEach(function (name) {
              mark(name, true)
            })
            say(fields.length > 0 ? MESSAGES.invalid : MESSAGES.failed, 'erreur')
            if (fields.length > 0) field(fields[0]).focus()
          })
        } else {
          say(MESSAGES.failed, 'erreur')
        }
      })
      .catch(function () {
        say(MESSAGES.failed, 'erreur')
      })
      .then(function () {
        sending = false
        button.disabled = false
        button.textContent = label
      })
  })
})()
