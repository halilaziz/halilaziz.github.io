/* Shared behaviour: theme, contact links, publication rendering, scroll reveal. */
(function () {
  'use strict';
  document.documentElement.classList.remove('no-js');

  /* ---- site settings (edit here) ---- */
  var SITE = window.SITE = {
    emailUser: 'halilaziz61', emailDomain: 'gmail.com',          // main contact e-mail (data-email)
    workUser: 'havelioglu', workDomain: 'medipol.edu.tr',         // institutional e-mail (data-email="work")
    scholar: 'https://scholar.google.com/citations?user=qJ6EFJEAAAAJ',
    orcid: 'https://orcid.org/0000-0002-2306-5937',
    github: 'https://github.com/halilaziz',
    // Profile links: one place for the whole site (hero icons, About card, footers).
    // An entry with an empty url is simply not shown; paste the address to switch it on.
    profiles: [
      { id: 'scholar',      group: 'academic', label: 'Google Scholar', url: 'https://scholar.google.com/citations?user=qJ6EFJEAAAAJ' },
      { id: 'researchgate', group: 'academic', label: 'ResearchGate',   url: 'https://www.researchgate.net/profile/Halil-Aziz-Velioglu' },
      { id: 'wos',          group: 'academic', label: 'Web of Science', url: '' },
      { id: 'orcid',        group: 'academic', label: 'ORCID', long: 'ORCID 0000-0002-2306-5937', url: 'https://orcid.org/0000-0002-2306-5937' },
      { id: 'github',       group: 'academic', label: 'GitHub',         url: 'https://github.com/halilaziz' },
      { id: 'linkedin',     group: 'social',   label: 'LinkedIn',       url: 'https://www.linkedin.com/in/halil-aziz-velioglu-4a1895128/' },
      { id: 'x',            group: 'social',   label: 'X (Twitter)',    url: 'https://x.com/halilazizsbrain' },
      { id: 'instagram',    group: 'social',   label: 'Instagram', tip: 'Instagram · personal', url: 'https://www.instagram.com/halilazizvelioglu/' },
      // Seahorse Brain Instagram (memory science): a second hero icon, listed under Seahorse Brain elsewhere
      { id: 'instagram',    group: 'social',   label: 'Instagram · Seahorse Brain (memory science)', url: 'https://www.instagram.com/seahorse_brain/', seahorse: true }
    ],
    // Seahorse Brain / Beyindeki Denizatı: Halil's science-communication channels (short explainers on memory research)
    seahorse: {
      en: [
        { id: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/seahorse_brain/' },
        { id: 'tiktok',    label: 'TikTok',    url: 'https://www.tiktok.com/@seahorse_brain' },
        { id: 'youtube',   label: 'YouTube',   url: 'https://www.youtube.com/@SeahorseBrain' },
        { id: 'x',         label: 'X',         url: 'https://x.com/SeahorseBrain' },
        { id: 'linkedin',  label: 'LinkedIn',  url: 'https://www.linkedin.com/company/seahorsebrain' }
      ],
      tr: [
        { id: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/beyindekidenizati/' },
        { id: 'tiktok',    label: 'TikTok',    url: 'https://www.tiktok.com/@beyindekidenizati' },
        { id: 'youtube',   label: 'YouTube',   url: 'https://www.youtube.com/@BeyindekiDenizati' },
        { id: 'x',         label: 'X',         url: 'https://x.com/beyindenizati' }
      ]
    }
  };

  /* ---- profile links (rendered from SITE.profiles; the static HTML inside each box is the no-JS fallback) ---- */
  var TXT = function (t, size) {
    return '<text x="12" y="' + (12 + size * 0.36) + '" text-anchor="middle" font-size="' + size + '" font-family="Arial, sans-serif" font-weight="700" fill="currentColor">' + t + '</text>';
  };
  var FRAME = '<rect x="2.5" y="2.5" width="19" height="19" rx="4.5" fill="none" stroke="currentColor" stroke-width="1.6"/>';
  var ICONS = {
    scholar: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3 1 9l11 6 9-4.91V17h2V9L12 3zm-6.18 9.72v3.5L12 20l6.18-3.78v-3.5L12 16.5l-6.18-3.78z"/></svg>',
    researchgate: '<svg viewBox="0 0 24 24" aria-hidden="true">' + FRAME + TXT('RG', 8.6) + '</svg>',
    wos: '<svg viewBox="0 0 24 24" aria-hidden="true">' + FRAME + TXT('WoS', 6.6) + '</svg>',
    orcid: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.6"/>' + TXT('iD', 9.5) + '</svg>',
    github: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .3a12 12 0 0 0-3.8 23.38c.6.12.83-.26.83-.57l-.01-2.04c-3.34.72-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.08-.74.09-.73.09-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.5 1 .1-.78.42-1.31.76-1.61-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.14-.3-.54-1.52.1-3.18 0 0 1-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.28-1.55 3.29-1.23 3.29-1.23.64 1.66.24 2.88.12 3.18a4.65 4.65 0 0 1 1.23 3.22c0 4.61-2.81 5.63-5.48 5.92.42.36.81 1.1.81 2.22l-.01 3.29c0 .31.21.69.82.57A12 12 0 0 0 12 .3"/></svg>',
    linkedin: '<svg viewBox="0 0 24 24" aria-hidden="true">' + FRAME + TXT('in', 10.5) + '</svg>',
    x: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path transform="translate(3.2 3.2) scale(.733)" d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z"/></svg>',
    instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.4" cy="6.6" r="1.05" fill="currentColor" stroke="none"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.6 3c.3 2.2 1.6 3.6 3.9 3.8v3.1c-1.4.1-2.6-.3-3.9-1.1v6c0 3.9-3.2 6.2-6.4 5.6-3.9-.7-5.2-5.6-2.5-8.2 1.2-1.1 2.8-1.5 4.4-1.2v3.2c-.4-.1-.8-.2-1.2-.1-1.4.1-2.3 1.3-2 2.7.4 1.7 2.7 2.1 3.7.7.3-.4.4-.9.4-1.4V3h3.6z"/></svg>',
    youtube: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.2" y="5.2" width="19.6" height="13.6" rx="4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 9v6l5.2-3z" fill="currentColor"/></svg>'
  };
  SITE.icons = ICONS;
  function live(group) { return SITE.profiles.filter(function (p) { return p.url && (!group || p.group === group); }); }
  function link(p, text) { return '<a href="' + p.url + '" target="_blank" rel="noopener me">' + text + '</a>'; }
  Array.prototype.forEach.call(document.querySelectorAll('[data-profile-icons]'), function (box) {
    var mailA = box.querySelector('[data-email]');
    box.innerHTML = live().map(function (p) {
      var tip = p.tip || p.label;
      return '<a href="' + p.url + '" target="_blank" rel="noopener me" aria-label="' + tip + '" title="' + tip + '">' + ICONS[p.id] + '</a>';
    }).join('');
    if (mailA) box.appendChild(mailA);
  });
  // personal social links (LinkedIn, X, Instagram); the Seahorse Brain Instagram goes on its own "Seahorse Brain" line
  function personal() { return live('social').filter(function (p) { return !p.seahorse; }); }
  function seaLine(lang) {
    return (SITE.seahorse[lang] || []).filter(function (c) { return c.url; }).map(function (c) { return link(c, c.label); }).join(' · ');
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-profile-list]'), function (box) {   // footers
    var social = personal();
    box.innerHTML = live('academic').map(function (p) { return '<p>' + link(p, p.long || p.label) + '</p>'; }).join('') +
      (social.length ? '<p>' + social.map(function (p) { return link(p, p.label); }).join(' · ') + '</p>' : '');
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-seahorse-foot]'), function (box) { // footer column under Pages
    var ch = SITE.seahorse.en.filter(function (c) { return c.url; }), rows = [];
    for (var i = 0; i < ch.length; i += 3) rows.push('<p>' + ch.slice(i, i + 3).map(function (c) { return link(c, c.label); }).join(' · ') + '</p>');
    box.innerHTML = '<p class="foot-tag"><a href="index.html#outreach">Memory science, explained →</a></p>' + rows.join('');
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-profile-inline]'), function (box) { // About card
    var academic = live('academic').map(function (p) { return link(p, p.label); }).join(' · ');
    var social = personal().map(function (p) { return link(p, p.label); }).join(' · ');
    box.innerHTML = academic + (social ? '<br>' + social : '') +
      '<br><a href="index.html#outreach">Seahorse Brain</a> · memory science: ' + seaLine('en');
  });
  // Seahorse Brain channel buttons on the home page (data-seahorse="en" | "tr")
  Array.prototype.forEach.call(document.querySelectorAll('[data-seahorse]'), function (box) {
    var list = SITE.seahorse[box.getAttribute('data-seahorse')] || [];
    box.innerHTML = list.filter(function (c) { return c.url; }).map(function (c) {
      return '<a class="chan" href="' + c.url + '" target="_blank" rel="noopener">' + ICONS[c.id] + '<span>' + c.label + '</span></a>';
    }).join('');
  });

  /* ---- theme (dark default; remembered per browser) ---- */
  var root = document.documentElement;
  function setTheme(t) {
    if (t === 'light') root.setAttribute('data-theme', 'light'); else root.removeAttribute('data-theme');
    try { localStorage.setItem('hav-theme', t); } catch (e) {}
  }
  var btn = document.querySelector('.theme-btn');
  if (btn) btn.addEventListener('click', function () {
    setTheme(root.getAttribute('data-theme') === 'light' ? 'dark' : 'light');
  });

  /* ---- contact links (assembled in JS to keep the address away from simple scrapers) ---- */
  var mail = SITE.emailUser + '@' + SITE.emailDomain;
  var work = SITE.workUser + '@' + SITE.workDomain;
  Array.prototype.forEach.call(document.querySelectorAll('[data-email]'), function (a) {
    var addr = a.getAttribute('data-email') === 'work' ? work : mail;
    a.setAttribute('href', 'mailto:' + addr);
    if (a.hasAttribute('data-email-text')) a.textContent = addr;
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-year]'), function (el) { el.textContent = new Date().getFullYear(); });

  /* ---- publications ---- */
  var ME = /(Velio[gğ]lu HA)([*#]?)/;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function authorsHTML(a) {
    return esc(a).replace(ME, function (m, name, mark) {
      return '<b>' + name + '</b>' + (mark ? '<sup>' + mark + '</sup>' : '');
    });
  }
  function highlight(raw, q) {
    if (!q) return esc(raw);
    var parts = String(raw).split(new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'i'));
    return parts.map(function (part, i) { return i % 2 ? '<mark>' + esc(part) + '</mark>' : esc(part); }).join('');
  }
  var ROLE = { first: 'First author', cofirst: 'Co-first author', senior: 'Senior author' };
  function doiURL(d) { return 'https://doi.org/' + d; }
  function pubHTML(p, opts) {
    opts = opts || {};
    var href = p.doi ? doiURL(p.doi) : (p.url || null);
    var title = highlight(p.title, opts.q);
    var tags = '';
    if (ROLE[p.role]) tags += '<span class="badge lead">' + ROLE[p.role] + '</span>';
    if (p.kind) tags += '<span class="badge">' + esc(p.kind === 'Abstract' ? 'Conference abstract' : p.kind === 'Invited' ? 'Invited talk' : 'Oral presentation') + '</span>';
    if (p.type === 'chapter') tags += '<span class="badge">Book chapter</span>';
    if (p.doi) tags += '<a class="doi" href="' + doiURL(p.doi) + '" target="_blank" rel="noopener">doi:' + esc(p.doi) + '</a>';
    return '<li class="pub">' +
      '<div class="yr">' + p.year + '</div>' +
      '<div><p class="t">' + (href ? '<a href="' + href + '" target="_blank" rel="noopener">' + title + '</a>' : title) + '</p>' +
      (p.titleTr ? '<p class="ve" lang="tr">' + esc(p.titleTr) + '</p>' : '') +
      '<p class="au">' + authorsHTML(p.authors) + '</p>' +
      '<p class="ve">' + esc(p.venue) + '</p>' +
      (tags ? '<div class="tags">' + tags + '</div>' : '') +
      '</div></li>';
  }
  window.PUB = { html: pubHTML, authorsHTML: authorsHTML, esc: esc, doiURL: doiURL };

  // fill any <ol data-pubs="46,37,41"> with those article numbers (CV numbering)
  var C = window.SITE_CONTENT;
  if (C) {
    var byN = {};
    C.articles.forEach(function (p) { byN[p.n] = p; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-pubs]'), function (ol) {
      ol.innerHTML = ol.getAttribute('data-pubs').split(',').map(function (n) { return byN[+n] ? pubHTML(byN[+n]) : ''; }).join('');
    });
    // full numbered lists on the CV page
    Array.prototype.forEach.call(document.querySelectorAll('[data-cv-list]'), function (ol) {
      var k = ol.getAttribute('data-cv-list');
      var items = k === 'articles' ? C.articles : k === 'chapter' ? [C.chapter] : C.presentations;
      ol.innerHTML = items.map(function (p) {
        var kind = p.kind === 'Invited' ? '<b>Invited speaker.</b> ' : p.kind === 'Oral' ? '<b>Oral presentation.</b> ' : '';
        return '<li>' + kind + (p.kind === 'Invited' || p.kind === 'Oral' ? '' : authorsHTML(p.authors) + ' (' + p.year + '). ') +
          esc(p.title) + (p.titleTr ? ' [' + esc(p.titleTr) + ']' : '') + '. <span class="v">' + esc(p.venue) + '</span>' +
          (p.doi ? ' <a href="' + doiURL(p.doi) + '" target="_blank" rel="noopener">doi:' + esc(p.doi) + '</a>' : '') + '</li>';
      }).join('');
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-count]'), function (el) {
      var k = el.getAttribute('data-count');
      var v = k === 'articles' ? C.articles.length
        : k === 'lead' ? C.articles.filter(function (p) { return ROLE[p.role]; }).length
        : k === 'presentations' ? C.presentations.length : '';
      el.textContent = v;
    });
  }

  /* ---- scroll reveal ---- */
  var els = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (en) {
      en.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    Array.prototype.forEach.call(els, function (el) { io.observe(el); });
  } else {
    Array.prototype.forEach.call(els, function (el) { el.classList.add('in'); });
  }
})();
