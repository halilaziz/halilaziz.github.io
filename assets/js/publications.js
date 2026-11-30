/* Publications page: tabs (articles / chapter / talks), topic filters, search, grouped by year. */
(function () {
  'use strict';
  var C = window.SITE_CONTENT, PUB = window.PUB;
  var list = document.getElementById('pub-list');
  if (!C || !PUB || !list) return;

  var TOPICS = [
    { id: 'all', label: 'All', test: function () { return true; } },
    { id: 'lead', label: 'Lead author', test: function (p) { return p.role === 'first' || p.role === 'cofirst' || p.role === 'senior'; } },
    { id: 'neuromod', label: 'Neuromodulation', re: /\b(r?tms|transcranial|stimulation|tdcs|tacs|theta-burst|neuromodulation|itbs)\b|-rtms/i },
    { id: 'psychosis', label: 'Psychosis & cerebellum', re: /psychos|schizophren|antipsychotic|cerebell/i },
    { id: 'dementia', label: 'Dementia & aging', re: /alzheimer|dementia|\bmci\b|parkinson|cognitive (impairment|decline)|aging|ageing|elderly|neurodegener|aphasia/i },
    { id: 'mood', label: 'Mood & depression', re: /depress|antidepress|willpower/i },
    { id: 'imaging', label: 'MRI & connectivity', re: /fmri|connectivity|\bmri\b|resting|entropy|volum|thickness|microstruct|tractograph|white matter|network|subfield|glucose metabolism|neuroimaging/i }
  ];
  TOPICS.forEach(function (t) { if (t.re) t.test = function (p) { return t.re.test(p.title + ' ' + p.venue); }; });

  var TABS = [
    { id: 'articles', label: 'Journal articles', items: C.articles },
    { id: 'chapter', label: 'Book chapter', items: [C.chapter] },
    { id: 'talks', label: 'Conferences & talks', items: C.presentations }
  ];
  var state = { tab: 'articles', topic: 'all', q: '' };
  // restore from hash, e.g. #talks or #articles/lead
  var h = (location.hash || '').replace('#', '').split('/');
  if (TABS.some(function (t) { return t.id === h[0]; })) state.tab = h[0];
  if (TOPICS.some(function (t) { return t.id === h[1]; })) state.topic = h[1];

  var tabsEl = document.getElementById('pub-tabs'), filtEl = document.getElementById('pub-filters');
  var qEl = document.getElementById('pub-q'), countEl = document.getElementById('pub-count');

  function pill(label, n, pressed, onClick) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'pill'; b.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    b.innerHTML = PUB.esc(label) + (n != null ? '<span class="n">' + n + '</span>' : '');
    b.addEventListener('click', onClick);
    return b;
  }
  function current() { for (var i = 0; i < TABS.length; i++) if (TABS[i].id === state.tab) return TABS[i]; }
  function matchesQ(p, q) {
    if (!q) return true;
    return (p.title + ' ' + (p.titleTr || '') + ' ' + p.authors + ' ' + p.venue + ' ' + p.year).toLowerCase().indexOf(q) >= 0;
  }
  function renderControls() {
    tabsEl.innerHTML = '';
    TABS.forEach(function (t) {
      tabsEl.appendChild(pill(t.label, t.items.length, t.id === state.tab, function () {
        state.tab = t.id; state.topic = 'all'; sync();
      }));
    });
    filtEl.innerHTML = '';
    filtEl.hidden = state.tab !== 'articles';
    if (state.tab === 'articles') {
      TOPICS.forEach(function (t) {
        var n = C.articles.filter(t.test).length;
        filtEl.appendChild(pill(t.label, n, t.id === state.topic, function () { state.topic = t.id; sync(); }));
      });
    }
  }
  function renderList() {
    var tab = current(), q = state.q.trim().toLowerCase();
    var topic = TOPICS.filter(function (t) { return t.id === state.topic; })[0] || TOPICS[0];
    var items = tab.items.filter(function (p) { return (tab.id !== 'articles' || topic.test(p)) && matchesQ(p, q); });
    items = items.slice().sort(function (a, b) { return b.year - a.year || (b.n || 0) - (a.n || 0); });
    countEl.textContent = items.length + ' of ' + tab.items.length;
    if (!items.length) { list.innerHTML = '<p class="empty">Nothing matches that search.</p>'; return; }
    var html = '', year = null;
    items.forEach(function (p) {
      if (p.year !== year) {
        if (year !== null) html += '</ol></section>';
        year = p.year;
        html += '<section class="year-group"><h2>' + year + '</h2><ol class="pubs">';
      }
      html += PUB.html(p, { q: q });
    });
    html += '</ol></section>';
    list.innerHTML = html;
  }
  function sync() {
    var hash = '#' + state.tab + (state.tab === 'articles' && state.topic !== 'all' ? '/' + state.topic : '');
    if (history.replaceState) history.replaceState(null, '', hash);
    renderControls(); renderList();
  }
  var t0;
  qEl.addEventListener('input', function () { clearTimeout(t0); t0 = setTimeout(function () { state.q = qEl.value; renderList(); }, 80); });
  renderControls(); renderList();
})();
