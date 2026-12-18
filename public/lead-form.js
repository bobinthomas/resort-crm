/**
 * Wires any <form data-enquiry-form> on the website to the ResortFlow CRM.
 * Usage: add data-enquiry-form to a <form>, give inputs name="name"/"phone"/
 * "email"/"room_or_package_interest"/"message", include a hidden honeypot input
 * named "website", and load this script once (e.g. in the theme footer):
 *
 *   <script src="https://your-crm-domain.example/lead-form.js" defer></script>
 * The endpoint is derived from this script's own origin.
 */
(function () {
  var script = document.currentScript;
  var BASE = 'https://your-crm-domain.example';
  try {
    if (script && script.src) BASE = new URL(script.src).origin;
  } catch (_) {}
  var ENDPOINT = BASE + '/api/public/enquiry';

  function getUtm() {
    var params = new URLSearchParams(window.location.search);
    var utm = {
      utm_source: params.get('utm_source') || sessionStorage.getItem('se_utm_source') || undefined,
      utm_medium: params.get('utm_medium') || sessionStorage.getItem('se_utm_medium') || undefined,
      utm_campaign: params.get('utm_campaign') || sessionStorage.getItem('se_utm_campaign') || undefined,
    };
    ['utm_source', 'utm_medium', 'utm_campaign'].forEach(function (key) {
      if (params.get(key)) sessionStorage.setItem('se_' + key, params.get(key));
    });
    return utm;
  }

  function setStatus(form, message, isError) {
    var el = form.querySelector('[data-enquiry-form-status]');
    if (!el) {
      el = document.createElement('p');
      el.setAttribute('data-enquiry-form-status', '');
      form.appendChild(el);
    }
    el.textContent = message;
    el.style.color = isError ? '#b3261e' : '#0f6a5f';
    el.style.marginTop = '8px';
    el.style.fontSize = '14px';
  }

  function handleSubmit(form) {
    return function (e) {
      e.preventDefault();
      var data = new FormData(form);
      var payload = {
        name: data.get('name') || '',
        phone: data.get('phone') || '',
        email: data.get('email') || '',
        room_or_package_interest: data.get('room_or_package_interest') || data.get('package') || '',
        message: data.get('message') || '',
        website: data.get('website') || '', // honeypot
        form_name: form.getAttribute('data-form-name') || form.getAttribute('name') || document.title,
        page: window.location.href,
        utm: getUtm(),
      };

      var submitBtn = form.querySelector('button[type="submit"], input[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
      setStatus(form, 'Sending…', false);

      fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
        .then(function (res) {
          return res.json().then(function (json) {
            return { ok: res.ok && json.ok, json: json };
          });
        })
        .then(function (result) {
          if (result.ok) {
            setStatus(form, 'Thanks! We’ll be in touch shortly.', false);
            form.reset();
          } else {
            setStatus(form, result.json.error || 'Something went wrong — please try again.', true);
          }
        })
        .catch(function () {
          setStatus(form, 'Network error — please try again.', true);
        })
        .finally(function () {
          if (submitBtn) submitBtn.disabled = false;
        });
    };
  }

  function init() {
    var forms = document.querySelectorAll('[data-enquiry-form]');
    forms.forEach(function (form) {
      form.addEventListener('submit', handleSubmit(form));
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
