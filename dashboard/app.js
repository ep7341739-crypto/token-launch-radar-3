// Token Radar's dashboard, radar-3. It reads window.RADAR (written beside dashboard/ by main.ts) and
// renders the ranked board, a filterable table, a per-protocol detail drawer with the model's own
// inputs and the protocol's farm plan, and the calibration that the model was fitted from. No network:
// every byte it shows is in data.js. radar-3 adds three things radar-2 lacked: a proof line on every
// row (source, protocol page and snapshot date, carried in data.js), a dark stats strip that states
// the coverage up front, and a full-page detail view (#focus=detail) so a protocol's model, proof and
// all ten farm steps fit in one screenshot with nothing cut off.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', watchlistOnly: false, tab: 'pre-token', sort: 'implied', dir: -1, selected: null, focus: null };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtBand(lo, hi) {
    var loStr = lo >= 1e9 ? '$' + (lo / 1e9) + 'B' : '$' + Math.round(lo / 1e6) + 'M';
    if (hi === null || hi === undefined) return loStr + '+';
    var hiStr = hi >= 1e9 ? '$' + (hi / 1e9) + 'B' : '$' + Math.round(hi / 1e6) + 'M';
    return loStr + ' - ' + hiStr;
  }
  // The model in one function: the page recomputes a row from the fitted multiple and the snapshot
  // figures and checks the number board.json carries, so the page's code and the board's data are
  // visibly the same arithmetic.
  function multipleOf(tvl, model) {
    if (!tvl || tvl <= 0) return model.multiple_max;
    var fitted = Math.exp(model.fit_intercept + model.fit_slope * Math.log(tvl));
    return Math.min(model.multiple_max, Math.max(model.multiple_min, fitted));
  }
  function impliedOf(row, model) {
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * model.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    return Math.max(1, Math.round(row.tvl_usd * multipleOf(row.tvl_usd, model) * growthMult * maturity));
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('wl') === '1') state.watchlistOnly = true;
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('focus')) state.focus = params.get('focus');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.watchlistOnly) params.set('wl', '1');
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.selected) params.set('p', state.selected);
    if (state.focus) params.set('focus', state.focus);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.watchlistOnly && !r.watchlist) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'multiple') { av = a.multiple; bv = b.multiple; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name', text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'DefiLlama protocol index' }),
        el('span', { text: DATA.model_version + ' model' })
      )
    );
  }

  // The coverage strip: the whole board in five numbers, up front, so the board answers "how much
  // is here" before the first row. The totals are computed from the same rows the table shows.
  function statsStrip() {
    var values = DATA.rows.map(function (r) { return r.implied_value_usd; });
    var total = values.reduce(function (a, b) { return a + b; }, 0);
    var ordered = values.slice().sort(function (a, b) { return a - b; });
    var median = ordered.length % 2 === 1 ? ordered[Math.floor(ordered.length / 2)] : Math.round((ordered[ordered.length / 2 - 1] + ordered[ordered.length / 2]) / 2);
    return el('div', { class: 'stats' },
      el('div', { class: 'stat' }, el('span', { text: 'Pre-token rows' }), el('b', { text: String(DATA.board_size) })),
      el('div', { class: 'stat' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
      el('div', { class: 'stat' }, el('span', { text: 'Total implied value' }), el('b', { text: fmtUsd(total) })),
      el('div', { class: 'stat' }, el('span', { text: 'Median implied value' }), el('b', { text: fmtUsd(median) })),
      el('div', { class: 'stat' }, el('span', { text: 'Live-token set aside' }), el('b', { text: String(DATA.live_size) }))
    );
  }

  function lede() {
    var values = DATA.rows.map(function (r) { return r.implied_value_usd; }).sort(function (a, b) { return a - b; });
    var medianImplied = values.length % 2 === 1 ? values[Math.floor(values.length / 2)] : Math.round((values[values.length / 2 - 1] + values[values.length / 2]) / 2);
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: DATA.board_size + ' pre-token protocols, ranked by implied value' }),
        el('p', { text: 'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. The early radar carries every other genuine pre-token protocol the snapshot holds, ' + DATA.early_size + ' of them. Implied value is a model fitted to the live market, not a promise.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Early rows below the floor' }), el('b', { text: String(DATA.early_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Median implied value' }), el('b', { text: fmtUsd(medianImplied) })),
        el('div', { class: 'fact' }, el('span', { text: 'Live-token protocols set aside' }), el('b', { text: String(DATA.live_size) }))
      )
    );
  }

  function calibrationPanel() {
    var c = DATA.calibration;
    var m = DATA.model;
    var bandRows = c.bands.map(function (b) {
      return el('tr', null,
        el('td', { text: fmtBand(b.lo_usd, b.hi_usd) }),
        el('td', { class: 'num', text: String(b.n) }),
        el('td', { class: 'num', text: b.median.toFixed(3) })
      );
    });
    return el('section', { class: 'panel calibration' },
      el('div', { class: 'model', style: 'margin-top: 0;' },
        el('h2', { text: 'Calibrated from the live market, not guessed' }),
        el('p', { class: 'sub', text: c.live_n + ' protocols in this snapshot already trade a token, so their market cap over TVL is a fact. The median is ' + c.overall_median.toFixed(2) + ', and it falls hard with size: a token is worth a smaller share of TVL the bigger the protocol is. The model fits that fall and reads the multiple off it.' }),
        el('div', { class: 'formula', text: 'log(mcap / TVL) = ' + m.fit_intercept.toFixed(3) + ' + ' + m.fit_slope.toFixed(3) + ' x log(TVL), fitted over ' + m.fit_n + ' live protocols, R^2 ' + m.fit_r2.toFixed(3) }),
        el('table', { class: 'bands' },
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'TVL band' }),
            el('th', { scope: 'col', class: 'num', text: 'Live protocols' }),
            el('th', { scope: 'col', class: 'num', text: 'Median mcap / TVL' })
          )),
          el('tbody', null, bandRows)
        ),
        el('p', { class: 'sub', text: 'The eight largest live-token protocols show the same fall up close: the bigger the TVL, the smaller the multiple.' }),
        el('table', { class: 'bands' },
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'Live protocol' }),
            el('th', { scope: 'col', class: 'num', text: 'TVL' }),
            el('th', { scope: 'col', class: 'num', text: 'Market cap' }),
            el('th', { scope: 'col', class: 'num', text: 'mcap / TVL' })
          )),
          el('tbody', null, DATA.live.slice(0, 8).map(function (r) {
            var multiple = r.mcap_usd !== null && r.tvl_usd > 0 ? r.mcap_usd / r.tvl_usd : null;
            return el('tr', null,
              el('td', { text: r.name }),
              el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
              el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
              el('td', { class: 'num', text: multiple === null ? 'n/a' : multiple.toFixed(3) })
            );
          }))
        ),
        el('p', { class: 'sub', text: 'Seven-day growth and age barely move the live multiple (correlations ' + c.growth_corr.toFixed(2) + ' and ' + c.age_corr.toFixed(2) + '), so they nudge each value by a little instead of driving it. Wrapped, staked and bridged products are left out of the board entirely: their token already trades.' })
      )
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var select = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    select.addEventListener('change', function () { state.category = select.value; writeHash(); render(); });
    var chains = Array.from(new Set(DATA.rows.flatMap(function (r) { return r.chains || []; }))).sort();
    var chainSelect = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); })
    );
    chainSelect.addEventListener('change', function () { state.chain = chainSelect.value; writeHash(); render(); });
    var watchlistToggle = el('button', { type: 'button', 'aria-pressed': state.watchlistOnly ? 'true' : 'false', text: state.watchlistOnly ? 'Watchlist only: on' : 'Watchlist only: off', onclick: function () { state.watchlistOnly = !state.watchlistOnly; writeHash(); render(); } });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; render(); } });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), select),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSelect),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Watchlist' }), watchlistToggle),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      el('span', { class: 'count', text: state.tab === 'pre-token' ? rows().length + ' rows shown' : DATA.live.length + ' live-token protocols' })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function boardTable() {
    var list = sortedRows(rows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; writeHash(); render(); } })
      ));
    }
    var max = list[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', null, el('span', { class: 'rank-badge' + (r.rank <= 3 ? ' top' : ''), text: String(r.rank) })),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name + (r.watchlist ? ' ★' : '') }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { class: 'num', text: r.multiple.toFixed(3) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        )),
        // Every row shows its proof: the source, the protocol's own page and the snapshot date.
        el('td', { class: 'proof' },
          el('div', null, el('b', { text: r.proof_source }), ' ↗'),
          el('div', { text: r.proof_url }),
          el('div', { text: 'Snapshot ' + r.proof_date })
        )
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. Select a row for its model and farm plan. Every row shows its proof: source, protocol page and snapshot date.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('multiple', 'Multiple'),
            sortHeader('implied', 'Implied value'),
            el('th', { scope: 'col', text: 'Proof' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'status', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function modelPanel() {
    var m = DATA.model;
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'Every row is scored by one function of the snapshot figures, fitted to the live market at run time. No protocol name is special-cased, and no row is hand-picked.' }),
      el('div', { class: 'formula' },
        'implied = round( tvl_usd x exp(' + m.fit_intercept.toFixed(3) + ' + ' + m.fit_slope.toFixed(3) + ' x log(tvl_usd)) x (1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 x ' + m.growth_weight + ') x (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' x ' + m.maturity_range + ') )'
      ),
      el('p', { class: 'sub', text: 'The multiple is the fitted one: a protocol twice as big does not get twice the multiple, because the live market pays a smaller share of TVL as protocols grow. TVL and seven-day growth come from the snapshot. Age is the time since the protocol was first listed, the best record of how long it has run with no token; an unlisted age uses ' + m.unknown_age_days + ' days. The board is every genuine pre-token protocol the snapshot holds, and the live-token protocols are set aside with their market caps shown.' }),
      el('p', { class: 'sub', text: 'An honest limit: the fit is weak (R^2 ' + m.fit_r2.toFixed(3) + '), because live multiples scatter widely inside every band. The band medians are the robust evidence, and the fitted multiple is a market average, not a promise for any one protocol: a launch can land far from it.' }),
      el('h3', { text: 'What this radar does not yet know' }),
      el('ul', { class: 'unknowns' },
        el('li', null, el('b', { text: 'Whether a protocol will ever issue a token. ' }), 'A large pre-token protocol may stay tokenless for years, or never launch one at all; the ranking is a value if it does, not a prediction that it will.'),
        el('li', null, el('b', { text: 'What a launch price would be. ' }), 'Implied value is a market average from the live-token fit, not a price: a real launch can land far above or below it.'),
        el('li', null, el('b', { text: 'What happens after the snapshot date. ' }), 'Every figure here is the snapshot of ' + DATA.as_of + '. TVL, growth and any token announcement after that date are not in this board.')
      )
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var steps = row.farm_steps || [];
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') + (row.watchlist ? ' · on the watchlist ★' : '') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Fitted multiple' }), el('b', { class: 'num', text: row.multiple.toFixed(3) })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
        el('div', null, el('span', { text: 'Growth multiplier' }), el('b', { class: 'num', text: String(row.growth_multiplier) })),
        el('div', null, el('span', { text: 'Maturity multiplier' }), el('b', { class: 'num', text: String(row.maturity_multiplier) })),
        el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) }))
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the same function scores every protocol. The page recomputes this row as ' + fmtUsd(impliedOf(row, DATA.model)) + (impliedOf(row, DATA.model) === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' This is an estimate, not a price.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Proof' }),
      el('p', { class: 'sub', text: 'Check any number on this page against its source.' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'Source' }), el('b', { class: 'num', text: row.proof_source })),
        el('div', null, el('span', { text: 'Protocol page' }), el('b', { class: 'num', text: row.proof_url })),
        el('div', null, el('span', { text: 'Snapshot date' }), el('b', { class: 'num', text: row.proof_date }))
      )
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    // The live protocols nearest this one in TVL, with their own multiples: a reader can check the
    // fitted multiple against the market's own numbers at the same size.
    var comparables = DATA.live
      .filter(function (r) { return r.mcap_usd !== null && r.tvl_usd > 0; })
      .map(function (r) { return { r: r, gap: Math.abs(Math.log(r.tvl_usd) - Math.log(row.tvl_usd)) }; })
      .sort(function (a, b) { return a.gap - b.gap; })
      .slice(0, 3);
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Comparable live tokens' }),
      el('p', { class: 'sub', text: 'The three live-token protocols nearest this one in TVL, and what the market pays for them. The fitted multiple of ' + row.multiple.toFixed(3) + ' is the fit through all ' + DATA.calibration.live_n + ' of them, not these three alone.' }),
      el('div', { class: 'equation' }, comparables.map(function (c) {
        return el('div', null,
          el('span', { text: c.r.name + ' (' + fmtUsd(c.r.tvl_usd) + ' TVL)' }),
          el('b', { class: 'num', text: (c.r.mcap_usd / c.r.tvl_usd).toFixed(3) })
        );
      }))
    ));
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  // The same protocol as a full page, not a drawer: its model, its proof, its comparables and all
  // ten farm steps in two columns, so one screenshot shows the whole detail with nothing cut off.
  function detailPage(row) {
    var steps = row.farm_steps || [];
    var comparables = DATA.live
      .filter(function (r) { return r.mcap_usd !== null && r.tvl_usd > 0; })
      .map(function (r) { return { r: r, gap: Math.abs(Math.log(r.tvl_usd) - Math.log(row.tvl_usd)) }; })
      .sort(function (a, b) { return a.gap - b.gap; })
      .slice(0, 3);
    return el('div', { class: 'detail-page' },
      el('div', { class: 'back' },
        el('button', { class: 'button', type: 'button', text: '← Back to the board', onclick: function () { state.selected = null; state.focus = null; writeHash(); render(); } })
      ),
      el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + (row.watchlist ? ' · on the watchlist ★' : '') }),
      el('h1', { text: row.name }),
      el('p', { class: 'lede-line', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') + '. No token on record. Implied value is a model fitted to the live market, not a promise.' }),
      el('div', { class: 'detail-grid' },
        el('div', { class: 'detail-col' },
          el('div', { class: 'detail-block' },
            el('h3', { text: 'Implied value' }),
            el('div', { class: 'equation' },
              el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
              el('div', null, el('span', { text: 'Fitted multiple' }), el('b', { class: 'num', text: row.multiple.toFixed(3) })),
              el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
              el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
              el('div', null, el('span', { text: 'Growth multiplier' }), el('b', { class: 'num', text: String(row.growth_multiplier) })),
              el('div', null, el('span', { text: 'Maturity multiplier' }), el('b', { class: 'num', text: String(row.maturity_multiplier) })),
              el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) }))
            ),
            el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the page recomputes this row as ' + fmtUsd(impliedOf(row, DATA.model)) + (impliedOf(row, DATA.model) === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') })
          ),
          el('div', { class: 'detail-block' },
            el('h3', { text: 'Proof' }),
            el('div', { class: 'proof-lines' },
              el('div', null, el('span', { text: 'Source' }), el('b', { text: row.proof_source })),
              el('div', null, el('span', { text: 'Protocol page' }), el('b', { text: row.proof_url })),
              el('div', null, el('span', { text: 'Snapshot date' }), el('b', { text: row.proof_date }))
            ),
            el('p', { class: 'sub', text: 'Check any number on this page against its source.' })
          ),
          el('div', { class: 'detail-block' },
            el('h3', { text: 'Comparable live tokens' }),
            el('p', { class: 'sub', text: 'The three live-token protocols nearest this one in TVL, and what the market pays for them.' }),
            el('div', { class: 'equation' }, comparables.map(function (c) {
              return el('div', null,
                el('span', { text: c.r.name + ' (' + fmtUsd(c.r.tvl_usd) + ' TVL)' }),
                el('b', { class: 'num', text: (c.r.mcap_usd / c.r.tvl_usd).toFixed(3) })
              );
            }))
          )
        ),
        el('div', { class: 'detail-col' },
          el('div', { class: 'detail-block' },
            el('h3', { text: 'Farm plan: ten steps' }),
            el('ol', { class: 'steps-compact' }, steps.map(function (s) {
              var at = s.indexOf(' Cost: ');
              var action = at >= 0 ? s.slice(0, at) : s;
              var tail = at >= 0 ? s.slice(at + 1) : '';
              return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
            }))
          )
        )
      )
    );
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    // A board screenshot wants the table itself in frame: #focus=board leaves the lede and the
    // calibration panel out, so the ranked table starts near the top of the viewport.
    if (state.focus === 'detail' && state.selected) {
      var row = DATA.rows.filter(function (r) { return r.slug === state.selected; })[0];
      if (row) {
        shell.appendChild(detailPage(row));
        app.appendChild(shell);
        app.setAttribute('aria-busy', 'false');
        return;
      }
    }
    if (state.focus !== 'board') {
      shell.appendChild(lede());
      shell.appendChild(calibrationPanel());
    } else {
      shell.appendChild(statsStrip());
    }
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') shell.appendChild(modelPanel());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
