/* Ascend Real Estate – contact tracking + sticky contact bar + quick lead form.
   One file, loaded on every page. No data is stored: the form only builds a WhatsApp message. */
(function () {
  'use strict';
  if (window.__ascendLead) return;
  window.__ascendLead = true;
  if (/\/admin\.html$/.test(location.pathname)) return;

  var AW = 'AW-18619042609';
  var CONV = {
    whatsapp: AW + '/YCOCCKj-uccdELGWoK5F',
    call: AW + '/q8tFCKv-uccdELGWoK5F',
    lead: AW + '/b5l9CK7-uccdELGWoK5F'
  };
  var WA_NUMBER = '201004104887';
  var TEL = '+201004104887';
  var EN = (document.documentElement.lang || '').toLowerCase().indexOf('en') === 0;

  /* ---------- Google tag ---------- */
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  if (!document.querySelector('script[src*="googletagmanager.com/gtag/js?id=' + AW + '"]')) {
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + AW;
    document.head.appendChild(s);
  }
  gtag('js', new Date());
  gtag('config', AW);

  function pageInfo() {
    var h1 = document.querySelector('h1');
    var m = location.pathname.match(/-(\d{10,})\.html$/);
    return {
      title: (h1 ? h1.textContent : document.title).replace(/\s+/g, ' ').trim().slice(0, 120),
      url: location.origin + location.pathname,
      id: m ? m[1] : ''
    };
  }

  var sent = {};
  function track(kind, label) {
    var key = kind + '|' + (label || '');
    var now = Date.now();
    if (sent[key] && now - sent[key] < 1500) return; // ignore double taps
    sent[key] = now;
    var p = pageInfo();
    try {
      gtag('event', 'conversion', { send_to: CONV[kind] });
      gtag('event', kind === 'lead' ? 'generate_lead' : 'contact_click', {
        method: kind, page_path: location.pathname, property_id: p.id, link_label: label || ''
      });
    } catch (e) { /* tracking must never block the contact */ }
  }

  /* Track every WhatsApp / phone link on the page, including ones added later */
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (/wa\.me\/|api\.whatsapp\.com|whatsapp:\/\//i.test(href)) track('whatsapp', a.getAttribute('data-asc') || 'link');
    else if (/^tel:/i.test(href)) track('call', a.getAttribute('data-asc') || 'link');
  }, true);

  /* ---------- Texts ---------- */
  var T = EN ? {
    wa: 'WhatsApp us', waUnit: 'Ask for the price', call: 'Call', plan: 'Payment plan', planLong: 'Get payment plan',
    hello: 'Hello Ascend, I am interested in: ',
    formTitle: 'Get the payment plan & latest price',
    formSub: 'Fill in 3 quick fields and we will reply on WhatsApp.',
    need: 'I want', needs: ['The payment plan', 'A site visit', 'The latest price', 'Similar units'],
    name: 'Your name', budget: 'Budget (EGP)',
    budgets: ['Up to 5M', '5M – 10M', '10M – 20M', '20M – 40M', 'Over 40M'],
    time: 'Best time to contact', times: ['Now', 'Morning', 'Afternoon', 'Evening'],
    send: 'Send on WhatsApp', close: 'Close',
    trust: 'Registered real estate broker in Egypt · CR 35257',
    msgNeed: 'Request', msgName: 'Name', msgBudget: 'Budget', msgTime: 'Best time', msgPage: 'Page'
  } : {
    wa: 'كلمنا واتساب', waUnit: 'اسأل على السعر', call: 'اتصال', plan: 'خطة السداد', planLong: 'اطلب خطة السداد',
    hello: 'مرحبًا Ascend، مهتم بـ: ',
    formTitle: 'اطلب خطة السداد وأحدث سعر',
    formSub: 'املأ 3 خانات بسرعة ونرد عليك على واتساب.',
    need: 'عايز', needs: ['خطة السداد', 'أحجز معاينة', 'أحدث سعر', 'وحدات مشابهة'],
    name: 'اسمك', budget: 'الميزانية (جنيه)',
    budgets: ['لحد 5 مليون', 'من 5 لـ 10 مليون', 'من 10 لـ 20 مليون', 'من 20 لـ 40 مليون', 'أكتر من 40 مليون'],
    time: 'أنسب وقت نكلمك فيه', times: ['دلوقتي', 'الصبح', 'الضهر', 'بالليل'],
    send: 'ابعت على واتساب', close: 'إغلاق',
    trust: 'وسيط عقاري مسجل في مصر · سجل تجاري 35257',
    msgNeed: 'الطلب', msgName: 'الاسم', msgBudget: 'الميزانية', msgTime: 'أنسب وقت', msgPage: 'الصفحة'
  };

  function waLink(text) { return 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(text); }
  function quickText() { var p = pageInfo(); return T.hello + p.title + (p.id ? ' (#' + p.id + ')' : '') + '\n' + p.url; }

  /* ---------- Styles ---------- */
  var css = '' +
    '.asc-bar{position:fixed;left:0;right:0;bottom:0;z-index:9990;display:flex;align-items:stretch;gap:8px;padding:8px 10px calc(8px + env(safe-area-inset-bottom));background:rgba(11,15,13,.97);border-top:1px solid rgba(255,255,255,.12);backdrop-filter:blur(6px);font-family:Cairo,system-ui,sans-serif}' +
    '.asc-bar a,.asc-bar button{display:flex;align-items:center;justify-content:center;gap:7px;min-height:50px;border-radius:14px;font-weight:700;font-size:15px;text-decoration:none;border:0;cursor:pointer;font-family:inherit;white-space:nowrap}' +
    '.asc-wa{flex:1.7;background:#25d366;color:#04210d;font-size:17px!important;box-shadow:0 4px 16px rgba(37,211,102,.45);position:relative}' +
    '.asc-wa svg{width:24px!important;height:24px!important}' +
    '.asc-plan{flex:1;background:#0b0f0d;color:#22e584;border:1.5px solid #22e584!important}' +
    '.asc-call{flex:none;width:52px;background:#1f2a24;color:#e8ece9;border:1px solid rgba(255,255,255,.18)!important}.asc-call span{display:none}' +
    '.asc-bar svg{width:20px;height:20px;flex:none}' +
    '@keyframes ascPulse{0%{box-shadow:0 0 0 0 rgba(37,211,102,.6)}70%{box-shadow:0 0 0 12px rgba(37,211,102,0)}100%{box-shadow:0 0 0 0 rgba(37,211,102,0)}}' +
    '.asc-wa.asc-nudge{animation:ascPulse 1.6s ease-out 3}' +
    '@media(prefers-reduced-motion:reduce){.asc-wa.asc-nudge{animation:none}}' +
    'body.asc-pad{padding-bottom:80px}' +
    '.asc-hide-float{display:none!important}' +
    '@media(min-width:1280px){.asc-bar{left:auto;right:auto;' + (EN ? 'right:20px' : 'left:20px') + ';bottom:20px;width:auto;flex-direction:column;background:none;border:0;padding:0;backdrop-filter:none}.asc-bar a,.asc-bar button{flex:none;width:auto;min-width:220px;box-shadow:0 6px 20px rgba(0,0,0,.35)}.asc-call span{display:inline}body.asc-pad{padding-bottom:0}}' +
    '.asc-ov{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.6);display:none;align-items:flex-end;justify-content:center;font-family:Cairo,system-ui,sans-serif}' +
    '.asc-ov.open{display:flex}@media(min-width:640px){.asc-ov{align-items:center}}' +
    '.asc-box{background:#111814;color:#e8ece9;width:100%;max-width:440px;border-radius:18px 18px 0 0;padding:20px;box-shadow:0 -10px 40px rgba(0,0,0,.5);max-height:92vh;overflow:auto}' +
    '@media(min-width:640px){.asc-box{border-radius:18px}}' +
    '.asc-box h2{font-size:19px;font-weight:700;margin:0 0 4px;color:#22e584}.asc-box p{margin:0 0 14px;font-size:14px;opacity:.85}' +
    '.asc-box label{display:block;font-size:13px;margin:10px 0 4px;opacity:.9}' +
    '.asc-box input,.asc-box select{width:100%;box-sizing:border-box;min-height:44px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:#0b0f0d;color:#e8ece9;padding:8px 12px;font-size:15px;font-family:inherit}' +
    '.asc-chips{display:flex;flex-wrap:wrap;gap:6px}.asc-chips button{border:1px solid rgba(255,255,255,.22);background:#0b0f0d;color:#e8ece9;border-radius:999px;padding:7px 12px;font-size:14px;cursor:pointer;font-family:inherit}' +
    '.asc-chips button[aria-pressed=true]{background:#22e584;color:#06240f;border-color:#22e584;font-weight:700}' +
    '.asc-send{margin-top:16px;width:100%;min-height:48px;border:0;border-radius:12px;background:#25d366;color:#06240f;font-weight:700;font-size:16px;cursor:pointer;font-family:inherit}' +
    '.asc-x{float:' + (EN ? 'right' : 'left') + ';background:none;border:0;color:#e8ece9;font-size:22px;cursor:pointer;line-height:1}' +
    '.asc-trust{margin-top:12px;font-size:12px;opacity:.7;text-align:center}';

  var ICON_WA = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 2s.8 2.3.9 2.5c.1.2 1.6 2.5 4 3.5 1.5.6 2 .7 2.8.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z"/></svg>';
  var ICON_CALL = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z"/></svg>';

  function el(tag, attrs, html) {
    var n = document.createElement(tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (html != null) n.innerHTML = html;
    return n;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function chips(name, list) {
    return '<div class="asc-chips" role="group" data-name="' + name + '">' + list.map(function (v, i) {
      return '<button type="button" aria-pressed="' + (i === 0) + '">' + esc(v) + '</button>';
    }).join('') + '</div>';
  }

  function build() {
    var st = el('style', {}, css);
    document.head.appendChild(st);

    /* Sticky bar */
    var bar = el('div', { class: 'asc-bar', role: 'region', 'aria-label': EN ? 'Contact Ascend' : 'تواصل مع Ascend' });
    var waLabel = pageInfo().id ? T.waUnit : T.wa;
    var wa = el('a', { class: 'asc-wa', href: waLink(quickText()), target: '_blank', rel: 'noopener', 'data-asc': 'sticky' }, ICON_WA + '<span>' + waLabel + '</span>');
    var call = el('a', { class: 'asc-call', href: 'tel:' + TEL, 'data-asc': 'sticky', 'aria-label': T.call }, ICON_CALL + '<span>' + T.call + '</span>');
    var plan = el('button', { class: 'asc-plan', type: 'button', 'aria-haspopup': 'dialog', title: T.planLong }, '<span>' + T.plan + '</span>');
    wa.addEventListener('mouseenter', function () { wa.href = waLink(quickText()); });
    wa.addEventListener('touchstart', function () { wa.href = waLink(quickText()); }, { passive: true });
    /* The bar's WhatsApp button replaces any older floating WhatsApp button, which sat behind the bar on phones */
    [].forEach.call(document.querySelectorAll('a[href*="wa.me"],a[href*="whatsapp"]'), function (x) {
      for (var n = x; n && n !== document.body; n = n.parentElement) { if (getComputedStyle(n).position === 'fixed') { if (n === x || n.children.length === 1) n.classList.add('asc-hide-float'); return; } }
    });
    /* WhatsApp first: on the right in Arabic, on the left in English */
    bar.appendChild(wa); bar.appendChild(plan); bar.appendChild(call);
    /* A short pulse once the visitor has read part of the page, to draw the eye to WhatsApp */
    var nudged = false;
    function nudge() {
      if (nudged) return;
      var h = document.documentElement.scrollHeight - innerHeight;
      if (h > 0 && scrollY / h < 0.35) return;
      nudged = true; wa.classList.add('asc-nudge'); removeEventListener('scroll', nudge);
    }
    addEventListener('scroll', nudge, { passive: true });
    document.body.appendChild(bar);
    document.body.classList.add('asc-pad');

    /* Lead form */
    var ov = el('div', { class: 'asc-ov', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'asc-t' });
    ov.innerHTML = '<form class="asc-box" novalidate>' +
      '<button type="button" class="asc-x" aria-label="' + T.close + '">×</button>' +
      '<h2 id="asc-t">' + T.formTitle + '</h2><p>' + T.formSub + '</p>' +
      '<label>' + T.need + '</label>' + chips('need', T.needs) +
      '<label for="asc-n">' + T.name + '</label><input id="asc-n" name="name" autocomplete="name" maxlength="60">' +
      '<label for="asc-b">' + T.budget + '</label><select id="asc-b" name="budget"><option value="">—</option>' + T.budgets.map(function (b) { return '<option>' + esc(b) + '</option>'; }).join('') + '</select>' +
      '<label>' + T.time + '</label>' + chips('time', T.times) +
      '<button type="submit" class="asc-send">' + T.send + '</button>' +
      '<div class="asc-trust">' + T.trust + '</div></form>';
    document.body.appendChild(ov);

    var form = ov.querySelector('form');
    form.addEventListener('click', function (e) {
      var b = e.target.closest('.asc-chips button');
      if (!b) return;
      b.parentNode.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
    });
    function picked(name) { var b = form.querySelector('[data-name="' + name + '"] [aria-pressed="true"]'); return b ? b.textContent : ''; }
    function open(need) {
      if (need) form.querySelectorAll('[data-name="need"] button').forEach(function (x) { x.setAttribute('aria-pressed', String(x.textContent === need)); });
      ov.classList.add('open');
      setTimeout(function () { var n = form.querySelector('#asc-n'); if (n) n.focus(); }, 50);
      try { gtag('event', 'lead_form_open', { page_path: location.pathname }); } catch (e) {}
    }
    function close() { ov.classList.remove('open'); plan.focus(); }
    plan.addEventListener('click', function () { open(); });
    ov.querySelector('.asc-x').addEventListener('click', close);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ov.classList.contains('open')) close(); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var p = pageInfo();
      var name = form.querySelector('#asc-n').value.trim(), budget = form.querySelector('#asc-b').value;
      var lines = [
        T.hello + p.title + (p.id ? ' (#' + p.id + ')' : ''),
        T.msgNeed + ': ' + picked('need'),
        name ? T.msgName + ': ' + name : '',
        budget ? T.msgBudget + ': ' + budget : '',
        T.msgTime + ': ' + picked('time'),
        T.msgPage + ': ' + p.url
      ].filter(Boolean);
      track('lead', picked('need'));
      window.open(waLink(lines.join('\n')), '_blank', 'noopener');
      close();
    });

    /* Any link or button on the page marked data-asc-plan opens the form */
    document.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[data-asc-plan]');
      if (t) { e.preventDefault(); open(t.getAttribute('data-asc-plan') || ''); }
    });
    window.ascendOpenLeadForm = open;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
