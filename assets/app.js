// Everything topic-specific comes from config/domain.json via assets/config.js (see scripts/build.js).
const PULSE = window.PULSE_CONFIG;
const CVE_ON = !!(PULSE.cve && PULSE.cve.enabled);
const MIN_CVSS = CVE_ON ? Number(PULSE.cve.minCvss) : 0;
const CVSS_TAG = `CVSS > ${MIN_CVSS.toFixed(1)}`;
const RAW_BASE = `https://raw.githubusercontent.com/${PULSE.repo}/${PULSE.branch}`;
const LIVE_FEED_JSON_URL = `${RAW_BASE}/data/news.json`;
const LIVE_SUMMARY_JSON_URL = `${RAW_BASE}/data/summary.json`;
const LIVE_TR_JSON_URL = `${RAW_BASE}/data/news.tr.json`;
const LIVE_FEED_COMMIT_API_URL =
  `https://api.github.com/repos/${PULSE.repo}/commits?path=data/news.json&per_page=1`;

let newsData = [];
let isLoading = true;
let loadError = false;

const trustedSources = PULSE.trustedSources || [];
const categories = ['All', ...PULSE.categories.map(c => c.name)];
const quickTags = [...(CVE_ON ? [CVSS_TAG] : []), ...(PULSE.quickTags || [])];

// --- Language (EN / TR) -------------------------------------------------------------------------
// UI strings live in I18N; topic-specific labels (categories, tagline, ...) come from
// config/domain.json -> i18n.tr. Feed text is translated by scripts/translate_feed.py into
// data/news.tr.json (cached by item id); missing translations fall back to the original text.
const LANG_KEY = `${PULSE.slug}_lang`;
const LANGS = ['en', 'tr'];
const I18N = {
  en: {
    connecting: 'CONNECTING...', sync: 'Sync Feed', syncTitle: 'Fetch the latest JSON feed from GitHub',
    watchlist: 'Ops Watchlist', exportMd: 'Export .MD', exportTitle: 'Download saved watchlist or filtered items as Markdown',
    sources: 'Trusted Sources', execTitle: 'Executive Summary', tracked: 'Tracked Advisories',
    kev: 'Active Exploits (KEV)', newRecent: 'New · Last 2 Days', impactAria: 'Impact level breakdown',
    searchAria: 'Search advisories', filterSeverity: 'Filter by impact level', filterSource: 'Filter by source type',
    filterDate: 'Filter by date range', allImpact: 'All Impact Levels', allSources: 'All Source Types',
    'sev_Critical Patch': 'Critical Patch', 'sev_Major Release': 'Major Release',
    'sev_Feature Update': 'Feature Update', 'sev_Industry Trend': 'Industry Trend',
    srcOpt_Vendor: 'Official Vendor Engineering', srcOpt_Independent: 'Independent Tech Journalism',
    src_Vendor: 'Vendor', src_Independent: 'Independent',
    allDates: 'All Dates', last1: 'Last 1 Day', last7: 'Last 7 Days', last30: 'Last 30 Days',
    stackTags: 'STACK TAGS:', resetFilters: 'Reset Filters', showAll: 'Show All Advisories',
    resetAll: 'Reset All Filters', syncNow: 'Sync Feed Now', modalTitle: 'Trusted Intelligence Sources', close: 'Close',
    all: 'All', newBadge: 'NEW', also: 'also', alsoTitle: 'Also covered under these domains',
    actionItem: 'SRE Action Item', readSource: 'Read Source', whyMatters: 'Why it matters:', action: 'Action:',
    hintNew: 'New versions', hintFeature: 'New capabilities', hintTrend: 'Market signals',
    impactCvss: 'Impact level from CVSS score', impactManual: 'Impact level set manually',
    impactAuto: 'Impact level auto-classified from the headline; may be imprecise',
    saveWl: 'Save to Ops Watchlist', removeWl: 'Remove from Ops Watchlist',
    savedToast: 'Saved to Ops Watchlist', removedToast: 'Removed from Ops Watchlist',
    cvssOnly: tag => `${tag} CVEs Only`, savedView: 'Saved Ops Watchlist',
    lastDays: d => `Last ${d} Day${d === '1' ? '' : 's'}`,
    activeView: (parts, n) => `Active View: ${parts} (${n} matching advisories)`,
    resultsStatus: n => `${n} advisories match the current filters.`,
    showingOf: (shown, total, next) => `Showing ${shown} of ${total} · Show ${next} more`,
    errTitle: 'Could not load data/news.json from GitHub.',
    errDesc: (repo, wf) => `Verify that ${repo} is Public and that the ${wf} workflow has populated data/news.json.`,
    emptyFeedTitle: 'data/news.json is currently empty.',
    emptyFeedDesc: wf => `Run the "${wf}" workflow in GitHub Actions to populate data/news.json, then click Sync Feed Now.`,
    noMatchTitle: 'No advisories match your active filters.',
    noMatchDesc: 'Try widening the date range (Last 30 Days / All Dates), clearing your keyword search, or resetting filters.',
    aiGenerated: 'AI-generated', syncError: 'SYNC ERROR', commit: 'COMMIT',
    synced: (n, stamp) => `Synced ${n} advisories · ${stamp}`, syncFail: 'Failed to fetch data/news.json from GitHub.',
    searchPh: hints => `Search headlines, sources, ${hints}...`,
    modalSub: n => `Authoritative vendor engineering blogs and independent journalism across all ${n} domains`,
    noExport: 'No advisories available to export.',
    mdWatch: name => `# ${name} Watchlist Briefing`, mdFiltered: (name, title) => `# ${name} Filtered ${title}`,
    mdGenerated: 'Generated', mdTotal: 'Total Items', mdDomain: 'Domain', mdImpact: 'Impact', mdDate: 'Date',
    mdSource: 'Source', mdSummary: 'Operational Summary', mdAction: 'SRE Action Item',
    exported: n => `Exported ${n} advisories to Markdown (.md)`
  },
  tr: {
    connecting: 'BAĞLANIYOR...', sync: 'Akışı Güncelle', syncTitle: 'En güncel JSON akışını GitHub\'dan getir',
    watchlist: 'İzleme Listesi', exportMd: 'MD Olarak Dışa Aktar', exportTitle: 'Kayıtlı izleme listesini veya filtrelenmiş haberleri Markdown olarak indir',
    sources: 'Güvenilir Kaynaklar', execTitle: 'Yönetici Özeti', tracked: 'Takip Edilen Haberler',
    kev: 'Aktif Sömürülen Açıklar (KEV)', newRecent: 'Yeni · Son 2 Gün', impactAria: 'Etki seviyesi dağılımı',
    searchAria: 'Haberlerde ara', filterSeverity: 'Etki seviyesine göre filtrele', filterSource: 'Kaynak türüne göre filtrele',
    filterDate: 'Tarih aralığına göre filtrele', allImpact: 'Tüm Etki Seviyeleri', allSources: 'Tüm Kaynak Türleri',
    'sev_Critical Patch': 'Kritik Yama', 'sev_Major Release': 'Büyük Sürüm',
    'sev_Feature Update': 'Özellik Güncellemesi', 'sev_Industry Trend': 'Sektör Trendi',
    srcOpt_Vendor: 'Resmi Kurumsal Kaynaklar', srcOpt_Independent: 'Bağımsız Gazetecilik',
    src_Vendor: 'Kurumsal', src_Independent: 'Bağımsız',
    allDates: 'Tüm Tarihler', last1: 'Son 1 Gün', last7: 'Son 7 Gün', last30: 'Son 30 Gün',
    stackTags: 'ETİKETLER:', resetFilters: 'Filtreleri Sıfırla', showAll: 'Tüm Haberleri Göster',
    resetAll: 'Tüm Filtreleri Sıfırla', syncNow: 'Akışı Şimdi Güncelle', modalTitle: 'Güvenilir İstihbarat Kaynakları', close: 'Kapat',
    all: 'Tümü', newBadge: 'YENİ', also: 'ayrıca', alsoTitle: 'Bu alanlarda da yer alıyor',
    actionItem: 'Önerilen Aksiyon', readSource: 'Kaynağı Oku', whyMatters: 'Neden önemli:', action: 'Aksiyon:',
    hintNew: 'Yeni sürümler', hintFeature: 'Yeni yetenekler', hintTrend: 'Piyasa sinyalleri',
    impactCvss: 'Etki seviyesi CVSS puanından gelir', impactManual: 'Etki seviyesi elle belirlendi',
    impactAuto: 'Etki seviyesi başlığa göre otomatik sınıflandırıldı; kesin olmayabilir',
    saveWl: 'İzleme Listesine Kaydet', removeWl: 'İzleme Listesinden Çıkar',
    savedToast: 'İzleme Listesine kaydedildi', removedToast: 'İzleme Listesinden çıkarıldı',
    cvssOnly: tag => `Yalnızca ${tag} CVE'ler`, savedView: 'Kayıtlı İzleme Listesi',
    lastDays: d => `Son ${d} Gün`,
    activeView: (parts, n) => `Aktif Görünüm: ${parts} (${n} eşleşen haber)`,
    resultsStatus: n => `${n} haber mevcut filtrelerle eşleşiyor.`,
    showingOf: (shown, total, next) => `${total} haberden ${shown} tanesi gösteriliyor · ${next} tane daha göster`,
    errTitle: 'data/news.json GitHub\'dan yüklenemedi.',
    errDesc: (repo, wf) => `${repo} deposunun herkese açık olduğunu ve "${wf}" iş akışının data/news.json dosyasını doldurduğunu kontrol edin.`,
    emptyFeedTitle: 'data/news.json şu anda boş.',
    emptyFeedDesc: wf => `data/news.json dosyasını doldurmak için GitHub Actions'ta "${wf}" iş akışını çalıştırın, ardından Akışı Şimdi Güncelle'ye tıklayın.`,
    noMatchTitle: 'Etkin filtrelerinizle eşleşen haber yok.',
    noMatchDesc: 'Tarih aralığını genişletmeyi (Son 30 Gün / Tüm Tarihler), anahtar kelime aramasını temizlemeyi veya filtreleri sıfırlamayı deneyin.',
    aiGenerated: 'Yapay zekâ ile üretildi', syncError: 'SENKRONİZASYON HATASI', commit: 'COMMIT',
    synced: (n, stamp) => `${n} haber güncellendi · ${stamp}`, syncFail: 'data/news.json GitHub\'dan alınamadı.',
    searchPh: hints => `Başlık, kaynak, ${hints} ara...`,
    modalSub: n => `Tüm ${n} alanı kapsayan güvenilir kurumsal kaynaklar ve bağımsız gazetecilik`,
    noExport: 'Dışa aktarılacak haber yok.',
    mdWatch: name => `# ${name} İzleme Listesi Bülteni`, mdFiltered: (name, title) => `# ${name} Filtrelenmiş ${title}`,
    mdGenerated: 'Oluşturulma', mdTotal: 'Toplam Kayıt', mdDomain: 'Alan', mdImpact: 'Etki', mdDate: 'Tarih',
    mdSource: 'Kaynak', mdSummary: 'Özet', mdAction: 'Önerilen Aksiyon',
    exported: n => `${n} haber Markdown (.md) olarak dışa aktarıldı`
  }
};

function detectLang() {
  const fromHash = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('lang');
  if (LANGS.includes(fromHash)) return fromHash;
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (LANGS.includes(saved)) return saved;
  } catch (_) { /* storage can be blocked in sandboxed embeds */ }
  return 'en';
}
let LANG = detectLang();
let trNews = {};     // id -> {headline, summary, takeaway}
let trSummary = {};  // id -> {headline, why, action}

const trCfg = () => (LANG === 'tr' && PULSE.i18n && PULSE.i18n.tr) || {};
// t('key', ...args): string or function entries; falls back to English, then to the key itself.
function t(key, ...args) {
  const v = I18N[LANG][key] !== undefined ? I18N[LANG][key] : I18N.en[key];
  return typeof v === 'function' ? v(...args) : (v !== undefined ? v : key);
}
const catLabel = name => (trCfg().categories || {})[name] || name;
const subTagLabel = name => (trCfg().subTags || {})[name] || name;
const groupLabel = name => (trCfg().trustedGroups || {})[name] || name;
function itemText(item, field) {
  if (LANG === 'tr') {
    const v = (trNews[item.id] || {})[field];
    if (v) return v;
  }
  return item[field];
}

// Full class strings must stay literal here so Tailwind's scanner compiles them.
const COLOR_BADGES = {
  amber: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  blue: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  cyan: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  fuchsia: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30',
  indigo: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  lime: 'bg-lime-500/15 text-lime-300 border-lime-500/30',
  orange: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  purple: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  rose: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  sky: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  teal: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
  violet: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  yellow: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30'
};

const ICON_PATHS = {
  database: 'M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4',
  cloud: 'M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z',
  cube: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4',
  swap: 'M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4',
  chip: 'M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z',
  lock: 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z',
  server: 'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10',
  bolt: 'M13 10V3L4 14h7v7l9-11h-7z',
  building: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
  disk: 'M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2',
  globe: 'M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9',
  chart: 'M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z',
  refresh: 'M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15',
  code: 'M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4'
};

const categoryStyles = Object.fromEntries(PULSE.categories.map(c => [
  c.name,
  { badge: COLOR_BADGES[c.color] || COLOR_BADGES.sky, icon: ICON_PATHS[c.icon] || ICON_PATHS.globe }
]));
const DEFAULT_CATEGORY_STYLE = categoryStyles[PULSE.categories[0].name];

const severityStyles = {
  'Critical Patch': 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  'Major Release':  'bg-indigo-500/15 text-indigo-300 border-indigo-500/40',
  'Feature Update': 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  'Industry Trend': 'bg-slate-700/60 text-slate-300 border-slate-600'
};

const PAGE_SIZE = 24;
const EMBED_MODE = new URLSearchParams(window.location.search).get('embed') === '1';
if (EMBED_MODE) document.documentElement.classList.add('embed');

let lastFilterSignature = '';

// Sandboxed iframes (Google Sites embeds) throw SecurityError on any localStorage access.
// Storage is a convenience only: never let it stop the dashboard from loading.
const WATCHLIST_KEY = `${PULSE.slug}_watchlist_v3`;
function loadWatchlist() {
  try {
    const saved = JSON.parse(localStorage.getItem(WATCHLIST_KEY) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch (_) {
    return [];
  }
}
function saveWatchlist(list) {
  try {
    localStorage.setItem(WATCHLIST_KEY, JSON.stringify(list));
  } catch (_) { /* in-memory only for this session */ }
}

let state = {
  visible: PAGE_SIZE,
  category: 'All',
  search: '',
  severity: 'All',
  sourceType: 'All',
  dateRange: 'All',
  activeTag: '',
  cvssOnly: false,
  watchlistOnly: false,
  watchlist: loadWatchlist()
};

function renderCategoryTabs() {
  const container = document.getElementById('categoryTabs');
  container.innerHTML = categories.map(cat => {
    const count = cat === 'All'
      ? newsData.length
      : newsData.filter(item => item.category === cat).length;
    const active = state.category === cat;
    return `
      <button onclick="setCategory('${cat}')"
        class="px-3 py-1.5 rounded-lg text-xs font-medium transition flex items-center gap-1.5 ${
          active
            ? 'bg-sky-600 text-white shadow-sm shadow-sky-900/50'
            : 'bg-slate-950/80 text-slate-300 hover:bg-slate-800 border border-slate-800'
        }">
        <span>${esc(cat === 'All' ? t('all') : catLabel(cat))}</span>
        <span class="text-[11px] font-mono ${active ? 'text-sky-100' : 'text-slate-400'}">${count}</span>
      </button>
    `;
  }).join('');
}

function renderTechPills() {
  const container = document.getElementById('techPills');
  container.innerHTML = quickTags.map(tag => {
    const isActive = (tag === CVSS_TAG && state.cvssOnly) || state.activeTag === tag;
    return `
      <button onclick="toggleTechTag('${tag}')"
        class="px-2.5 py-1 rounded-md text-[11px] font-mono transition border ${
          isActive
            ? 'bg-sky-500/20 text-sky-300 border-sky-500/50'
            : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700 hover:text-slate-200'
        }">
        #${tag}
      </button>
    `;
  }).join('');
}

function getFilteredItems(ignoreSeverity = false) {
  return newsData.filter(item => {
    if (item.cveId && !(typeof item.cvssScore === 'number' && item.cvssScore > MIN_CVSS)) {
      return false;
    }
    if (state.cvssOnly && !(item.cveId && item.cvssScore > MIN_CVSS)) return false;
    if (state.watchlistOnly && !state.watchlist.includes(item.id)) return false;
    if (state.category !== 'All' && item.category !== state.category) return false;
    if (!ignoreSeverity && state.severity !== 'All' && item.severity !== state.severity) return false;
    if (state.sourceType !== 'All' && item.sourceType !== state.sourceType) return false;

    if (state.dateRange !== 'All') {
      const days = Number(state.dateRange);
      const itemTime = new Date((item.date || '') + 'T00:00:00Z').getTime();
      const cutoffTime = Date.now() - days * 24 * 60 * 60 * 1000;
      if (!Number.isNaN(itemTime) && itemTime < cutoffTime) return false;
    }

    if (state.activeTag && state.activeTag !== CVSS_TAG) {
      const tagHaystack = `${item.subTag || ''} ${item.headline || ''} ${item.summary || ''}`.toLowerCase();
      if (!tagHaystack.includes(state.activeTag.toLowerCase())) return false;
    }

    if (state.search.trim()) {
      const q = state.search.toLowerCase();
      const tr = LANG === 'tr' ? (trNews[item.id] || {}) : {};
      const haystack = `${item.headline || ''} ${item.category || ''} ${item.subTag || ''} ${item.cveId || ''} ${item.cvssScore || ''} ${item.summary || ''} ${item.takeaway || ''} ${item.sourceName || ''} ${tr.headline || ''} ${tr.summary || ''} ${tr.takeaway || ''} ${LANG === 'tr' ? catLabel(item.category) : ''}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

// Feed content is third-party data: escape before inserting into HTML and only allow http(s) links.
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

function safeUrl(value) {
  try {
    const u = new URL(String(value ?? ''), window.location.href);
    return (u.protocol === 'https:' || u.protocol === 'http:') ? esc(u.href) : '#';
  } catch (_) {
    return '#';
  }
}

const impactCardStyles = {
  'Critical Patch': { hint: CVSS_TAG, text: 'text-rose-300', num: 'text-rose-400', border: 'border-rose-950/80', active: 'border-rose-400 ring-1 ring-rose-400/60 bg-rose-950/40' },
  'Major Release':  { hint: 'hintNew', text: 'text-indigo-300', num: 'text-indigo-400', border: 'border-indigo-950/70', active: 'border-indigo-400 ring-1 ring-indigo-400/60 bg-indigo-950/40' },
  'Feature Update': { hint: 'hintFeature', text: 'text-emerald-300', num: 'text-emerald-400', border: 'border-emerald-950/70', active: 'border-emerald-400 ring-1 ring-emerald-400/60 bg-emerald-950/40' },
  'Industry Trend': { hint: 'hintTrend', text: 'text-slate-300', num: 'text-slate-200', border: 'border-slate-800', active: 'border-slate-300 ring-1 ring-slate-300/50 bg-slate-800/60' }
};

// Counts honour every active filter except the impact level itself, so the cards show the full breakdown.
function renderImpactStrip() {
  const counts = {};
  getFilteredItems(true).forEach(i => { counts[i.severity] = (counts[i.severity] || 0) + 1; });
  document.getElementById('impactStrip').innerHTML = Object.entries(impactCardStyles)
    .filter(([key]) => CVE_ON || key !== 'Critical Patch')
    .map(([key, st]) => {
    const isActive = state.severity === key;
    return `<button type="button" onclick="setSeverity('${key}')" aria-pressed="${isActive}"
      class="text-left rounded-xl border p-4 transition hover:bg-slate-800/70 ${isActive ? st.active : 'bg-slate-900/85 ' + st.border}">
      <p class="text-xs font-medium ${st.text} uppercase tracking-wider">${esc(t('sev_' + key))}</p>
      <p class="text-2xl font-bold ${st.num} font-mono mt-1">${counts[key] || 0}</p>
      <p class="text-[11px] text-slate-400 mt-0.5">${esc(st.hint === CVSS_TAG ? st.hint : t(st.hint))}</p>
    </button>`;
  }).join('');
}

function setSeverity(sev) {
  state.severity = state.severity === sev ? 'All' : sev;
  document.getElementById('severityFilter').value = state.severity;
  renderDashboard();
}

// --- Shareable view: filters are mirrored into the URL hash (#cat=Security&sev=Critical%20Patch&range=7) ---
const HASH_KEYS = { category: 'cat', severity: 'sev', sourceType: 'src', dateRange: 'range', search: 'q', activeTag: 'tag' };

function writeHash() {
  const params = new URLSearchParams();
  Object.entries(HASH_KEYS).forEach(([field, key]) => {
    if (state[field] && state[field] !== 'All') params.set(key, state[field]);
  });
  if (state.cvssOnly) params.set('cvss', '1');
  if (state.watchlistOnly) params.set('wl', '1');
  if (LANG !== 'en') params.set('lang', LANG);
  const hash = params.toString();
  try {
    history.replaceState(null, '', hash ? `#${hash}` : window.location.pathname + window.location.search);
  } catch (_) { /* sandboxed embeds may forbid history changes */ }
}

function readHash() {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  Object.entries(HASH_KEYS).forEach(([field, key]) => {
    if (params.has(key)) state[field] = params.get(key);
  });
  state.cvssOnly = params.get('cvss') === '1';
  state.watchlistOnly = params.get('wl') === '1';
  if (!categories.includes(state.category) && state.category !== 'All') state.category = 'All';
  document.getElementById('searchInput').value = state.search;
  document.getElementById('severityFilter').value = state.severity;
  document.getElementById('sourceTypeFilter').value = state.sourceType;
  document.getElementById('dateRangeFilter').value = state.dateRange;
}

function isNewItem(item) {
  const t = new Date((item.date || '') + 'T00:00:00Z').getTime();
  return Number.isFinite(t) && Date.now() - t <= 2 * 86400000;
}

function showMore() {
  state.visible += PAGE_SIZE;
  renderDashboard();
}

function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

function renderDashboard() {
  const loadingEl = document.getElementById('loadingState');
  const grid = document.getElementById('newsGrid');
  const empty = document.getElementById('emptyState');

  if (isLoading) {
    loadingEl.classList.remove('hidden');
    grid.classList.add('hidden');
    empty.classList.add('hidden');
    return;
  }
  loadingEl.classList.add('hidden');

  const filtered = getFilteredItems();

  // A changed filter starts again from the first page
  const signature = JSON.stringify([state.category, state.search, state.severity, state.sourceType, state.dateRange, state.activeTag, state.cvssOnly, state.watchlistOnly]);
  if (signature !== lastFilterSignature) {
    state.visible = PAGE_SIZE;
    lastFilterSignature = signature;
  }
  writeHash();
  document.getElementById('resultsStatus').textContent = t('resultsStatus', filtered.length);

  document.getElementById('metricTotal').textContent = filtered.length;
  // CVE-only widgets are removed from the page when the topic has no CVE feed.
  if (CVE_ON) {
    document.getElementById('metricCritical').textContent = filtered.filter(i => i.cvssScore && i.cvssScore > MIN_CVSS).length;
    document.getElementById('metricKev').textContent = filtered.filter(i => i.isKev).length;
  }
  document.getElementById('metricNew').textContent = filtered.filter(isNewItem).length;
  document.getElementById('watchlistCountBadge').textContent = state.watchlist.length;
  renderImpactStrip();

  const cvssBtn = document.getElementById('cvssOnlyBtn');
  if (cvssBtn) cvssBtn.className = state.cvssOnly
    ? 'inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-rose-600 text-white border border-rose-400 shadow-sm transition'
    : 'inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-rose-950/50 hover:bg-rose-900/60 text-rose-300 border border-rose-500/40 transition';

  const wlBtn = document.getElementById('toggleWatchlistBtn');
  wlBtn.className = state.watchlistOnly
    ? 'inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-amber-500/20 text-amber-200 border border-amber-500/50 transition'
    : 'inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700/80 transition';

  const hasFilters = state.category !== 'All' || state.search || state.severity !== 'All' || state.sourceType !== 'All' || state.dateRange !== 'All' || state.activeTag || state.cvssOnly || state.watchlistOnly;
  document.getElementById('resetFiltersBtn').classList.toggle('hidden', !hasFilters);

  const banner = document.getElementById('activeStatusBanner');
  if (state.cvssOnly || state.watchlistOnly || state.dateRange !== 'All') {
    banner.classList.remove('hidden');
    const parts = [];
    if (state.cvssOnly) parts.push(t('cvssOnly', CVSS_TAG));
    if (state.watchlistOnly) parts.push(t('savedView'));
    if (state.dateRange !== 'All') parts.push(t('lastDays', state.dateRange));
    document.getElementById('activeStatusText').textContent = t('activeView', parts.join(' · '), filtered.length);
  } else {
    banner.classList.add('hidden');
  }

  if (filtered.length === 0) {
    grid.classList.add('hidden');
    grid.innerHTML = '';
    empty.classList.remove('hidden');

    if (loadError) {
      document.getElementById('emptyStateTitle').textContent = t('errTitle');
      document.getElementById('emptyStateDesc').textContent = t('errDesc', PULSE.repo, PULSE.workflowName);
    } else if (newsData.length === 0) {
      document.getElementById('emptyStateTitle').textContent = t('emptyFeedTitle');
      document.getElementById('emptyStateDesc').textContent = t('emptyFeedDesc', PULSE.workflowName);
    } else {
      document.getElementById('emptyStateTitle').textContent = t('noMatchTitle');
      document.getElementById('emptyStateDesc').textContent = t('noMatchDesc');
    }
    return;
  }

  empty.classList.add('hidden');
  grid.classList.remove('hidden');

  const pageItems = filtered.slice(0, state.visible);
  const moreWrap = document.getElementById('loadMoreWrap');
  moreWrap.classList.toggle('hidden', filtered.length <= pageItems.length);
  document.getElementById('loadMoreLabel').textContent =
    t('showingOf', pageItems.length, filtered.length, Math.min(PAGE_SIZE, filtered.length - pageItems.length));

  grid.innerHTML = pageItems.map(item => {
    const catMeta = categoryStyles[item.category] || DEFAULT_CATEGORY_STYLE;
    const sevClass = severityStyles[item.severity] || severityStyles['Industry Trend'];
    const isSaved = state.watchlist.includes(item.id);

    const cvssBadge = item.cvssScore
      ? `<span class="px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40">CVSS ${Number(item.cvssScore).toFixed(1)} (${esc(item.cvssVersion || 'v3.1')})</span>`
      : '';
    const kevBadge = item.isKev
      ? `<span class="px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">CISA KEV</span>`
      : '';
    const newBadge = isNewItem(item)
      ? `<span class="px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-sky-500/20 text-sky-300 border border-sky-500/40">${esc(t('newBadge'))}</span>`
      : '';
    const alsoInBadge = Array.isArray(item.alsoIn) && item.alsoIn.length
      ? `<span class="px-2 py-0.5 rounded text-[11px] font-mono bg-slate-950 text-slate-400 border border-slate-800" title="${esc(t('alsoTitle'))}">${esc(t('also'))}: ${esc(item.alsoIn.map(catLabel).join(', '))}</span>`
      : '';
    const impactHint = item.cveId
      ? t('impactCvss')
      : (item.impactAuto === false ? t('impactManual') : t('impactAuto'));
    const headline = itemText(item, 'headline');
    const takeaway = itemText(item, 'takeaway');
    const takeawayBlock = takeaway
      ? `<div class="rounded-lg bg-slate-950/90 border border-slate-800/90 p-2.5">
            <p class="text-[11px] font-mono uppercase tracking-wider text-sky-400 mb-0.5">${esc(t('actionItem'))}</p>
            <p class="text-xs text-slate-200 leading-snug">${esc(takeaway)}</p>
          </div>`
      : '';

    return `
      <article class="group rounded-xl bg-slate-900/90 hover:bg-slate-900 border ${item.cvssScore ? 'border-rose-900/60 hover:border-rose-500/50' : 'border-slate-800 hover:border-slate-700'} p-5 flex flex-col justify-between transition shadow-sm">
        <div>
          <div class="flex items-start justify-between gap-2 mb-3">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${catMeta.badge}">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="${catMeta.icon}" />
                </svg>
                ${esc(catLabel(item.category))}
              </span>
              <span class="px-2 py-0.5 rounded text-[11px] font-mono bg-slate-950 text-slate-300 border border-slate-800">
                ${esc(item.subTag ? subTagLabel(item.subTag) : catLabel(item.category))}
              </span>
              ${cvssBadge}
              ${kevBadge}
              ${newBadge}
              ${alsoInBadge}
            </div>

            <button onclick="toggleBookmark('${esc(item.id)}')" aria-pressed="${isSaved}"
              aria-label="${esc(isSaved ? t('removeWl') : t('saveWl'))}: ${esc(headline)}"
              class="p-1.5 rounded-lg border transition shrink-0 ${
                isSaved
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-amber-300 hover:border-slate-700'
              }"
              title="${esc(isSaved ? t('removeWl') : t('saveWl'))}">
              <svg class="w-4 h-4" fill="${isSaved ? 'currentColor' : 'none'}" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
              </svg>
            </button>
          </div>

          <div class="flex items-center justify-between text-[11px] mb-2.5">
            <span class="px-2 py-0.5 rounded font-medium border ${sevClass}" title="${esc(impactHint)}">${esc(severityStyles[item.severity] ? t('sev_' + item.severity) : (item.severity || 'Update'))}${item.cveId || item.impactAuto === false ? '' : ' <span aria-hidden="true" class="opacity-70">≈</span>'}</span>
            <span class="font-mono text-slate-400">${esc(item.date || '')}</span>
          </div>

          <h3 class="text-base font-bold leading-snug mb-2.5">
            <a href="${safeUrl(item.sourceUrl)}" target="_blank" rel="noopener noreferrer"
              class="text-slate-100 hover:text-sky-400 transition inline-flex items-start gap-1.5 group/link">
              <span>${esc(headline)}</span>
              <svg class="w-3.5 h-3.5 mt-1 shrink-0 text-slate-400 group-hover/link:text-sky-400 transition" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
            </a>
          </h3>

          <p class="text-xs sm:text-[13px] text-slate-300 leading-relaxed mb-4">
            ${esc(itemText(item, 'summary'))}
          </p>
        </div>

        <div class="space-y-3 pt-3 border-t border-slate-800/90">
          ${takeawayBlock}

          <div class="flex items-center justify-between text-[11px] text-slate-400">
            <span class="truncate pr-2">
              <strong class="text-slate-300 font-medium">${esc(item.sourceName)}</strong>
              <span class="text-slate-400"> · ${esc(I18N.en['src_' + item.sourceType] ? t('src_' + item.sourceType) : item.sourceType)}</span>
            </span>
            <a href="${safeUrl(item.sourceUrl)}" target="_blank" rel="noopener noreferrer"
              class="shrink-0 font-mono font-medium text-sky-400 hover:text-sky-300 inline-flex items-center gap-1">
              <span>${esc(t('readSource'))}</span>
              <span>↗</span>
            </a>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

function setCategory(cat) {
  state.category = cat;
  renderCategoryTabs();
  renderDashboard();
}

function toggleTechTag(tag) {
  if (tag === CVSS_TAG) {
    toggleCvssOnly();
    return;
  }
  state.activeTag = state.activeTag === tag ? '' : tag;
  renderTechPills();
  renderDashboard();
}

function toggleCvssOnly() {
  state.cvssOnly = !state.cvssOnly;
  renderTechPills();
  renderDashboard();
}

function toggleWatchlistView() {
  state.watchlistOnly = !state.watchlistOnly;
  renderDashboard();
}

function toggleBookmark(id) {
  const idx = state.watchlist.indexOf(id);
  if (idx > -1) {
    state.watchlist.splice(idx, 1);
    showToast(t('removedToast'));
  } else {
    state.watchlist.push(id);
    showToast(t('savedToast'));
  }
  saveWatchlist(state.watchlist);
  renderDashboard();
}

function resetFilters() {
  state.category = 'All';
  state.search = '';
  state.severity = 'All';
  state.sourceType = 'All';
  state.dateRange = 'All';
  state.activeTag = '';
  state.cvssOnly = false;
  state.watchlistOnly = false;
  document.getElementById('searchInput').value = '';
  document.getElementById('severityFilter').value = 'All';
  document.getElementById('sourceTypeFilter').value = 'All';
  document.getElementById('dateRangeFilter').value = 'All';
  renderCategoryTabs();
  renderTechPills();
  renderDashboard();
}

function exportWatchlistMarkdown() {
  const itemsToExport = state.watchlist.length > 0
    ? newsData.filter(i => state.watchlist.includes(i.id))
    : getFilteredItems();

  if (itemsToExport.length === 0) {
    showToast(t('noExport'));
    return;
  }

  const briefingTitle = trCfg().briefingTitle || PULSE.briefingTitle;
  const title = state.watchlist.length > 0
    ? t('mdWatch', PULSE.shortName)
    : t('mdFiltered', PULSE.shortName, briefingTitle);

  const mdLines = [
    title,
    `${t('mdGenerated')}: ${new Date().toISOString().split('T')[0]} | ${t('mdTotal')}: ${itemsToExport.length}${CVE_ON ? ` | CVE Filter: ${CVSS_TAG}` : ''}`,
    '',
    ...itemsToExport.map(item => {
      const cvssInfo = item.cvssScore ? ` | **CVSS ${Number(item.cvssScore).toFixed(1)} (${item.cvssVersion || 'v3.1'})**${item.isKev ? ' [CISA KEV]' : ''}` : '';
      const sev = severityStyles[item.severity] ? t('sev_' + item.severity) : item.severity;
      const takeaway = itemText(item, 'takeaway');
      return [
        `## [${itemText(item, 'headline')}](${item.sourceUrl})`,
        `- **${t('mdDomain')}:** ${catLabel(item.category)} (\`${item.subTag ? subTagLabel(item.subTag) : catLabel(item.category)}\`) | **${t('mdImpact')}:** ${sev}${cvssInfo} | **${t('mdDate')}:** ${item.date}`,
        `- **${t('mdSource')}:** [${item.sourceName}](${item.sourceUrl}) (${item.sourceType})`,
        `- **${t('mdSummary')}:** ${itemText(item, 'summary')}`,
        ...(takeaway ? [`- **${t('mdAction')}:** ${takeaway}`] : []),
        ''
      ].join('\n');
    }),
    '---',
    'Prompted by Ufuk Yavuz'
  ];

  const blob = new Blob([mdLines.join('\n')], { type: 'text/markdown;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${PULSE.slug}-briefing-${new Date().toISOString().slice(0, 10)}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast(t('exported', itemsToExport.length));
}

function openSourcesModal() {
  const body = document.getElementById('sourcesModalBody');
  body.innerHTML = trustedSources.map(sec => `
    <div class="rounded-xl bg-slate-950/90 border border-slate-800 p-4">
      <h3 class="text-xs font-mono font-semibold uppercase tracking-wider text-sky-400 mb-3">${esc(groupLabel(sec.group))}</h3>
      <ul class="space-y-2">
        ${sec.items.map(src => `
          <li class="flex items-center justify-between gap-2 text-xs">
            <a href="${src.url}" target="_blank" rel="noopener noreferrer" class="text-slate-200 hover:text-sky-400 transition truncate">
              ${src.name} ↗
            </a>
            <span class="px-2 py-0.5 rounded text-[10px] font-mono shrink-0 ${
              src.type === 'Vendor'
                ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
            }">${esc(I18N.en['src_' + src.type] ? t('src_' + src.type) : src.type)}</span>
          </li>
        `).join('')}
      </ul>
    </div>
  `).join('');
  document.getElementById('sourcesModal').classList.remove('hidden');
}

function closeSourcesModal() {
  document.getElementById('sourcesModal').classList.add('hidden');
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.remove('hidden');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => toast.classList.add('hidden'), 2600);
}

function formatIstanbulDateTime(isoString) {
  const parsed = isoString ? new Date(isoString) : new Date();
  const targetDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;

  const datePart = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(targetDate);

  const timePart = new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(targetDate);

  return `${datePart} ${timePart} TRT`;
}

async function fetchLatestFeedCommitTimestamp() {
  try {
    const commitRes = await fetch(LIVE_FEED_COMMIT_API_URL, {
      headers: { 'Accept': 'application/vnd.github+json' }
    });
    if (!commitRes.ok) return null;
    const commits = await commitRes.json();
    const latestCommit = Array.isArray(commits) ? commits[0] : null;
    return (
      latestCommit?.commit?.committer?.date ||
      latestCommit?.commit?.author?.date ||
      null
    );
  } catch (commitErr) {
    console.warn('Could not fetch commit timestamp for data/news.json:', commitErr);
    return null;
  }
}

// LLM-written summary: every field is escaped, links come from the feed (never from the model).
let execData = null;
function renderExecSummary() {
  const box = document.getElementById('execSummary');
  const items = execData && Array.isArray(execData.items) ? execData.items.slice(0, 5) : [];
  if (!items.length) {
    box.classList.add('hidden');
    return;
  }
  const field = (it, f) => (LANG === 'tr' && (trSummary[it.id] || {})[f]) || it[f];
  document.getElementById('execSummaryList').innerHTML = items.map(it => `
    <li class="rounded-lg bg-slate-950/70 border border-slate-800 p-3.5 space-y-1.5">
      <div class="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-slate-400">
        <span>${esc(catLabel(it.category))}</span>
        ${it.isKev ? '<span class="px-1.5 rounded bg-amber-500/20 text-amber-300">KEV</span>' : ''}
        ${it.cveId ? `<span class="text-rose-300">${esc(it.cveId)}</span>` : ''}
      </div>
      <p class="text-sm font-semibold text-slate-100">${esc(field(it, 'headline'))}</p>
      <p class="text-xs text-slate-300"><span class="font-semibold text-slate-200">${esc(t('whyMatters'))}</span> ${esc(field(it, 'why'))}</p>
      <p class="text-xs text-sky-300"><span class="font-semibold">${esc(t('action'))}</span> ${esc(field(it, 'action'))}</p>
      <a href="${safeUrl(it.sourceUrl)}" target="_blank" rel="noopener noreferrer" class="inline-block text-[11px] text-slate-400 hover:text-sky-300 underline">${esc(it.sourceName)} &rarr;</a>
    </li>`).join('');
  const when = execData.generatedAt ? formatIstanbulDateTime(execData.generatedAt) : '';
  document.getElementById('execSummaryMeta').textContent = `${t('aiGenerated')}${execData.model ? ' · ' + execData.model : ''}${when ? ' · ' + when : ''}`;
  box.classList.remove('hidden');
}

async function loadExecSummary() {
  try {
    const res = await fetch(LIVE_SUMMARY_JSON_URL + '?t=' + Date.now());
    if (!res.ok) throw new Error('HTTP ' + res.status);
    execData = await res.json();
    if (!Array.isArray(execData.items) || !execData.items.length) throw new Error('empty summary');
    renderExecSummary();
  } catch (err) {
    console.warn('Executive summary unavailable:', err);
    execData = null;
    renderExecSummary();
  }
}

// Turkish translations are optional: if the file is missing or stale the UI falls back to the original text.
async function loadTranslations() {
  try {
    const res = await fetch(LIVE_TR_JSON_URL + '?t=' + Date.now());
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    trNews = (data && typeof data.items === 'object' && data.items) || {};
    const s = data && data.summary;
    // Only use summary translations that belong to the summary currently published.
    trSummary = s && execData && s.generatedAt === execData.generatedAt ? (s.items || {}) : {};
  } catch (err) {
    console.warn('Turkish translations unavailable:', err);
    trNews = {};
    trSummary = {};
  }
}

// Sync badge state is kept so it can be re-rendered when the language changes.
let badgeState = { kind: 'connecting' };
function renderBadge() {
  const badge = document.getElementById('feedSyncBadge');
  if (badgeState.kind === 'ok') {
    badge.textContent = `${t('commit')} · ${badgeState.stamp} (${badgeState.count})`;
    badge.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono bg-sky-500/15 text-sky-300 border border-sky-500/40';
  } else if (badgeState.kind === 'error') {
    badge.textContent = t('syncError');
    badge.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono bg-rose-500/15 text-rose-300 border border-rose-500/40';
  } else {
    badge.textContent = t('connecting');
  }
}

async function loadDailyFeed(isManual = false) {
  const syncIcon = document.getElementById('syncIcon');
  if (syncIcon) syncIcon.classList.add('animate-spin');

  // Summary first (the translation of it is matched against its generatedAt), then translations.
  const translationsReady = loadExecSummary().then(loadTranslations).then(renderExecSummary);
  try {
    const [feedRes, commitIso] = await Promise.all([
      fetch(LIVE_FEED_JSON_URL + '?t=' + Date.now()),
      fetchLatestFeedCommitTimestamp()
    ]);

    if (!feedRes.ok) throw new Error('HTTP ' + feedRes.status);
    const freshItems = await feedRes.json();

    if (!Array.isArray(freshItems)) throw new Error('Invalid JSON feed format');

    newsData = freshItems.filter(item => !item.cveId || Number(item.cvssScore) > MIN_CVSS);
    loadError = false;
    isLoading = false;
    await translationsReady; // cards render with translations from the first paint

    renderCategoryTabs();
    renderTechPills();
    renderDashboard();

    const stampLabel = commitIso
      ? formatIstanbulDateTime(commitIso)
      : `${newsData[0]?.date || formatIstanbulDateTime().slice(0, 10)} (sync)`;

    badgeState = { kind: 'ok', stamp: stampLabel, count: newsData.length };
    renderBadge();
    if (isManual) showToast(t('synced', newsData.length, stampLabel));
  } catch (err) {
    console.error('Failed to load remote news.json:', err);
    loadError = true;
    isLoading = false;
    renderCategoryTabs();
    renderTechPills();
    renderDashboard();

    badgeState = { kind: 'error' };
    renderBadge();
    if (isManual) showToast(t('syncFail'));
  } finally {
    if (syncIcon) syncIcon.classList.remove('animate-spin');
  }
}

document.addEventListener('click', function (e) {
  const link = e.target.closest('a[href^="http"]');
  if (!link) return;

  e.preventDefault();
  const url = link.href;
  // No "noopener" feature here: it makes window.open() return null even on success, which used to
  // trigger the fallback below and navigate the whole page as well. Sever the opener manually instead.
  let win = null;
  try {
    win = window.open(url, '_blank');
    if (win) win.opener = null;
  } catch (_) { /* fall through to the fallback */ }
  if (!win) {
    try { window.top.location.href = url; } catch (_) { window.location.href = url; }
  }
});

const applySearch = debounce(value => {
  state.search = value;
  renderDashboard();
}, 150);
document.getElementById('searchInput').addEventListener('input', e => applySearch(e.target.value));
document.getElementById('severityFilter').addEventListener('change', e => {
  state.severity = e.target.value;
  renderDashboard();
});
document.getElementById('sourceTypeFilter').addEventListener('change', e => {
  state.sourceType = e.target.value;
  renderDashboard();
});
document.getElementById('dateRangeFilter').addEventListener('change', e => {
  state.dateRange = e.target.value;
  renderDashboard();
});
document.getElementById('sourcesModal').addEventListener('click', e => {
  if (e.target.id === 'sourcesModal') closeSourcesModal();
});

// Fills the static page chrome (titles, taglines, CVE-only controls) from config/domain.json.
function applyConfigToPage() {
  const tr = trCfg();
  const isTr = LANG === 'tr';
  const text = {
    name: PULSE.name,
    tagline: tr.tagline || PULSE.tagline,
    badge: isTr
      ? `${PULSE.categories.length} ALAN${CVE_ON ? ' · ' + CVSS_TAG : ''}`
      : `${PULSE.categories.length} DOMAINS${CVE_ON ? ' · ' + CVSS_TAG : ''}`,
    footer: tr.footer || PULSE.footer,
    credit: PULSE.credit || '',
    cvssBtn: t('cvssOnly', CVSS_TAG),
    cvssAlerts: isTr ? `${CVSS_TAG} Uyarıları` : `${CVSS_TAG} Alerts`,
    modalSub: t('modalSub', PULSE.categories.length),
    modalFeed: `${isTr ? 'Kaynak Akışı' : 'Source Feed'}: ${PULSE.repo}/${PULSE.branch}/data/news.json${CVE_ON ? ' (' + CVSS_TAG + ')' : ''}`
  };
  document.title = tr.pageTitle || PULSE.pageTitle || PULSE.name;
  document.querySelectorAll('[data-cfg]').forEach(el => {
    const v = text[el.dataset.cfg];
    if (v !== undefined) el.textContent = v;
  });
  if (!CVE_ON) document.querySelectorAll('[data-cve-only]').forEach(el => el.remove());
  const crit = document.getElementById('critPatchOption');
  if (crit) crit.textContent = `${t('sev_Critical Patch')} (${CVSS_TAG})`;
  const hints = (PULSE.quickTags || []).slice(0, 5).join(', ');
  if (hints) document.getElementById('searchInput').placeholder = t('searchPh', hints);
}

// Static page chrome marked with data-i18n (text), data-i18n-title / data-i18n-aria (attributes).
function applyStaticI18n() {
  document.documentElement.lang = LANG;
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); });
  document.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  const on = 'bg-sky-600 text-white';
  const off = 'bg-slate-900 text-slate-300 hover:bg-slate-800';
  LANGS.forEach(l => {
    const btn = document.getElementById(l === 'en' ? 'langBtnEn' : 'langBtnTr');
    const active = LANG === l;
    btn.setAttribute('aria-pressed', String(active));
    btn.className = `px-2.5 py-2 transition ${l === 'tr' ? 'border-l border-slate-700/80 ' : ''}${active ? on : off}`;
  });
}

function setLang(lang) {
  if (!LANGS.includes(lang) || lang === LANG) return;
  LANG = lang;
  try { localStorage.setItem(LANG_KEY, LANG); } catch (_) { /* in-memory only */ }
  applyStaticI18n();
  applyConfigToPage();
  renderBadge();
  renderExecSummary();
  renderCategoryTabs();
  renderTechPills();
  renderDashboard();
  if (!document.getElementById('sourcesModal').classList.contains('hidden')) openSourcesModal();
}

applyStaticI18n();
applyConfigToPage();
readHash();
renderCategoryTabs();
renderTechPills();
renderDashboard();
loadDailyFeed(false);
