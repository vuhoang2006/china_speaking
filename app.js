import { STTEngine } from './stt-engine.js';
import { TTSEngine, getChineseVoices, isNaturalVoice } from './tts-engine.js';
import { analyzeSpeechLocal, analyzeSpeechWithApi, toPinyin, stripToneMarks } from './pinyin-analyzer.js';
import {
  DEFAULT_TOPICS,
  suggestTopicForVocab,
  normalizeSearchText,
  segmentAndAnalyzeVocab,
  detectGrammarPatterns,
  getPatternByKey,
  translateChineseToVi,
} from './chinese-knowledge.js';
import { SyncEngine } from './sync-engine.js';

const SAMPLES = [
  { hanzi: '你好， 我的名字是五黄英', meaning: 'Xin chào, tôi tên là Vũ Hoàng Anh ' },
  { hanzi: '今天，我要在家学习中文', meaning: 'Hôm nay tôi muốn học tiếng Trung ở nhà.' },
  { hanzi: '这个多少钱？可以便宜一点吗？', meaning: 'Cái này bao nhiêu tiền? Có thể bớt chút không?' },
  { hanzi: '我今天有点忙，明天再联系你吧。', meaning: 'Hôm nay tôi hơi bận, ngày mai liên lạc lại với bạn nhé.' },
  { hanzi: '虽然汉语有点难，但是我觉得很有意思。', meaning: 'Tuy tiếng Trung hơi khó nhưng tôi thấy rất thú vị.' },
  { hanzi: '请问去火车站坐几路公交车？', meaning: 'Cho hỏi đi ga tàu hỏa thì đi xe buýt tuyến số mấy?' },
  { hanzi: '我已经把文件发到你的邮箱里了。', meaning: 'Tôi đã gửi tài liệu vào email của bạn rồi.' },
  { hanzi: '周末你一般喜欢做什么？', meaning: 'Cuối tuần bạn thường thích làm gì?' },
];

const HISTORY_KEY = 'cn_speaking_history_v1';
const SETTINGS_KEY = 'cn_speaking_settings_v1';
const VOCAB_KEY = 'cn_speaking_vocab_v1';
const PATTERNS_KEY = 'cn_speaking_patterns_v1';
const TOPICS_KEY = 'cn_speaking_topics_v1';
const VOCAB_SORT_KEY = 'cn_speaking_vocab_sort_v1';
const SEARCH_HISTORY_KEY = 'cn_speaking_search_history_v1';
const THEME_KEY = 'cn_speaking_theme_v1';
const MAX_HISTORY = 20;
const MAX_SEARCH_HISTORY = 10;

const DEFAULT_SETTINGS = {
  ttsProvider: 'webspeech',
  ttsVoiceURI: '',
  ttsEndpointUrl: '',
  providerType: 'webspeech',
  endpointUrl: '',
  gradingMode: 'local',
  gradingEndpointUrl: '',
  bgEnabled: true,
  bgPreset: 'static',
  bgIntensity: 0.45,
  bgSpeed: 'slow',
};

const els = {
  // Auth & Sync
  syncStatusBadge: document.getElementById('sync-status-badge'),
  btnSyncNow: document.getElementById('btn-sync-now'),
  btnAuth: document.getElementById('btn-auth'),
  btnTheme: document.getElementById('btn-theme'),
  iconMoon: document.getElementById('icon-moon'),
  iconSun: document.getElementById('icon-sun'),

  // Tabs & Views
  tabLinks: document.querySelectorAll('.tab-link'),
  navVocabCount: document.getElementById('nav-vocab-count'),
  navPatternCount: document.getElementById('nav-pattern-count'),
  viewPractice: document.getElementById('view-practice'),
  viewVocab: document.getElementById('view-vocab'),
  viewPatterns: document.getElementById('view-patterns'),

  // Practice View
  sampleSelect: document.getElementById('sample-select'),
  btnRandom: document.getElementById('btn-random'),
  btnSpeed: document.getElementById('btn-speed'),
  btnTts: document.getElementById('btn-tts'),
  targetInput: document.getElementById('target-input'),
  btnDictateMic: document.getElementById('btn-dictate-mic'),
  dictateMicLabel: document.getElementById('dictate-mic-label'),
  btnClearInput: document.getElementById('btn-clear-input'),
  targetPinyin: document.getElementById('target-pinyin'),
  targetMeaning: document.getElementById('target-meaning'),
  voiceWarning: document.getElementById('voice-warning'),

  btnMic: document.getElementById('btn-mic'),
  micLabel: document.getElementById('mic-label'),
  sttBadge: document.getElementById('stt-badge'),
  micTimer: document.getElementById('mic-timer'),
  micHint: document.getElementById('mic-hint'),
  btnRetry: document.getElementById('btn-retry'),
  liveBox: document.getElementById('live-box'),
  liveTranscript: document.getElementById('live-transcript'),

  resultCard: document.getElementById('result-card'),
  analysisModeBadge: document.getElementById('analysis-mode-badge'),
  spokenHanzi: document.getElementById('spoken-hanzi'),
  spokenPinyin: document.getElementById('spoken-pinyin'),
  scoreMatch: document.getElementById('score-match'),
  scoreGrammar: document.getElementById('score-grammar'),
  scoreMeaning: document.getElementById('score-meaning'),
  webSpeechNote: document.getElementById('webspeech-note'),
  diffRow: document.getElementById('diff-row'),
  issuesList: document.getElementById('issues-list'),
  suggestionBox: document.getElementById('suggestion-box'),
  suggestionHanzi: document.getElementById('suggestion-hanzi'),
  suggestionPinyin: document.getElementById('suggestion-pinyin'),
  btnTtsSuggestion: document.getElementById('btn-tts-suggestion'),

  mistakesSaveSection: document.getElementById('mistakes-save-section'),
  mistakesSaveList: document.getElementById('mistakes-save-list'),
  syllableDiagSection: document.getElementById('syllable-diag-section'),
  syllableDiagList: document.getElementById('syllable-diag-list'),
  knowledgeCard: document.getElementById('knowledge-card'),
  vocabAnalysisList: document.getElementById('vocab-analysis-list'),
  patternAnalysisList: document.getElementById('pattern-analysis-list'),

  historyList: document.getElementById('history-list'),
  btnClearHistory: document.getElementById('btn-clear-history'),

  // Vocab Review View
  vocabFilterBtns: document.querySelectorAll('[data-vocab-filter]'),
  vocabSortSelect: document.getElementById('vocab-sort-select'),
  vocabSearchInput: document.getElementById('vocab-search-input'),
  btnClearVocabSearch: document.getElementById('btn-clear-vocab-search'),
  vocabSearchHistoryRow: document.getElementById('vocab-search-history-row'),
  vocabSearchHistory: document.getElementById('vocab-search-history'),
  btnClearSearchHistory: document.getElementById('btn-clear-search-history'),
  btnToggleAddTopic: document.getElementById('btn-toggle-add-topic'),
  addTopicRow: document.getElementById('add-topic-row'),
  newTopicInput: document.getElementById('new-topic-input'),
  btnSaveNewTopic: document.getElementById('btn-save-new-topic'),
  vocabToc: document.getElementById('vocab-toc'),
  btnExportVocab: document.getElementById('btn-export-vocab'),
  btnImportVocab: document.getElementById('btn-import-vocab'),
  inputImportVocab: document.getElementById('input-import-vocab'),
  savedVocabList: document.getElementById('saved-vocab-list'),
  vocabPracticePanel: document.getElementById('vocab-practice-panel'),
  vpKindBadge: document.getElementById('vp-kind-badge'),
  vpTopicSelect: document.getElementById('vp-topic-select'),
  vpHanzi: document.getElementById('vp-hanzi'),
  vpPinyin: document.getElementById('vp-pinyin'),
  vpNote: document.getElementById('vp-note'),
  vpPartsBox: document.getElementById('vp-parts-box'),
  btnVpTts: document.getElementById('btn-vp-tts'),
  btnVpMastered: document.getElementById('btn-vp-mastered'),
  btnVpDelete: document.getElementById('btn-vp-delete'),
  btnVpMic: document.getElementById('btn-vp-mic'),
  vpMicLabel: document.getElementById('vp-mic-label'),
  vpMicHint: document.getElementById('vp-mic-hint'),
  vpLiveBox: document.getElementById('vp-live-box'),
  vpLiveText: document.getElementById('vp-live-text'),
  vpResultBox: document.getElementById('vp-result-box'),
  vpSpoken: document.getElementById('vp-spoken'),
  vpSpokenPy: document.getElementById('vp-spoken-py'),
  vpScore: document.getElementById('vp-score'),
  vpFeedback: document.getElementById('vp-feedback'),

  // Patterns View
  savedPatternsList: document.getElementById('saved-patterns-list'),
  patternDetailPanel: document.getElementById('pattern-detail-panel'),
  pdStatusBadge: document.getElementById('pd-status-badge'),
  pdName: document.getElementById('pd-name'),
  btnPdDelete: document.getElementById('btn-pd-delete'),
  pdFormula: document.getElementById('pd-formula'),
  pdExplanation: document.getElementById('pd-explanation'),
  pdExample: document.getElementById('pd-example'),
  pdExamplePy: document.getElementById('pd-example-py'),
  btnPdTts: document.getElementById('btn-pd-tts'),
  pdTestInput: document.getElementById('pd-test-input'),
  btnPdCheck: document.getElementById('btn-pd-check'),
  btnPdHint: document.getElementById('btn-pd-hint'),
  pdHintBox: document.getElementById('pd-hint-box'),
  pdFeedbackBox: document.getElementById('pd-feedback-box'),

  // Settings Modal
  bgLayer: document.getElementById('bg-layer'),
  btnSettings: document.getElementById('btn-settings'),
  settingsDialog: document.getElementById('settings-dialog'),
  btnCloseSettings: document.getElementById('btn-close-settings'),
  ttsProviderSelect: document.getElementById('tts-provider-select'),
  ttsVoiceField: document.getElementById('tts-voice-field'),
  ttsVoiceSelect: document.getElementById('tts-voice-select'),
  ttsUrlField: document.getElementById('tts-url-field'),
  ttsEndpointInput: document.getElementById('tts-endpoint-input'),
  sttProviderSelect: document.getElementById('stt-provider-select'),
  backendUrlField: document.getElementById('backend-url-field'),
  sttEndpointInput: document.getElementById('stt-endpoint-input'),
  gradingModeSelect: document.getElementById('grading-mode-select'),
  gradingUrlField: document.getElementById('grading-url-field'),
  gradingEndpointInput: document.getElementById('grading-endpoint-input'),
  bgEnabledToggle: document.getElementById('bg-enabled-toggle'),
  bgPresetSelect: document.getElementById('bg-preset-select'),
  bgControlsGroup: document.getElementById('bg-controls-group'),
  bgIntensityRange: document.getElementById('bg-intensity-range'),
  bgIntensityVal: document.getElementById('bg-intensity-val'),
  bgSpeedSelect: document.getElementById('bg-speed-select'),
  btnSaveSettings: document.getElementById('btn-save-settings'),
};

let ttsRate = 1.0;
let timerInterval = null;
let recordSeconds = 0;
let activeTtsBtn = null;

let currentVocabFilter = 'all';
let currentVocabSort = localStorage.getItem(VOCAB_SORT_KEY) || 'topic';
let vocabSearchQuery = '';
const expandedSearchTopics = new Set();
let selectedVocabId = null;
let selectedPatternKey = null;
let currentHintLevel = 0;
let translateTimer = null;
let translateSeq = 0;
let searchHistoryTimer = null;

// --- Storage Helpers ---
function loadJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function loadSettings() {
  return { ...DEFAULT_SETTINGS, ...(loadJson(SETTINGS_KEY, {}) || {}) };
}

function saveSettings(settings, { sync = true } = {}) {
  const payload = { ...settings, updatedAt: settings.updatedAt || Date.now() };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(payload));
  if (sync) syncEngine?.scheduleSync();
}

function loadHistory() {
  return loadJson(HISTORY_KEY, []);
}

function saveHistory(items, { sync = true } = {}) {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, MAX_HISTORY)));
  if (sync) syncEngine?.scheduleSync();
}

function loadVocabRaw() {
  return loadJson(VOCAB_KEY, []);
}

function loadVocab() {
  return loadVocabRaw().filter((x) => !x.deleted);
}

function saveVocab(items, { sync = true } = {}) {
  localStorage.setItem(VOCAB_KEY, JSON.stringify(items));
  updateNavCounts();
  if (sync) syncEngine?.scheduleSync();
}

function loadPatternsRaw() {
  return loadJson(PATTERNS_KEY, []);
}

function loadPatterns() {
  return loadPatternsRaw().filter((x) => !x.deleted);
}

function savePatterns(items, { sync = true } = {}) {
  localStorage.setItem(PATTERNS_KEY, JSON.stringify(items));
  updateNavCounts();
  if (sync) syncEngine?.scheduleSync();
}

function updateNavCounts() {
  els.navVocabCount.textContent = String(loadVocab().length);
  els.navPatternCount.textContent = String(loadPatterns().length);
}

function getCurrentTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === 'dark' || saved === 'light') return saved;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme(theme) {
  const resolved = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = resolved;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0b1120' : '#2563eb');
  els.iconMoon?.classList.toggle('hidden', resolved === 'dark');
  els.iconSun?.classList.toggle('hidden', resolved !== 'dark');
  if (els.btnTheme) {
    els.btnTheme.title = resolved === 'dark' ? 'Chuyển sang nền sáng' : 'Chuyển sang nền tối';
  }
}

function toLocalDateStr(ts = Date.now()) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateGroupLabel(dateStr) {
  const today = toLocalDateStr(Date.now());
  const yesterday = toLocalDateStr(Date.now() - 86400000);
  if (dateStr === today) return `Hôm nay (${dateStr})`;
  if (dateStr === yesterday) return `Hôm qua (${dateStr})`;
  return dateStr;
}

function groupByDate(items) {
  const groups = new Map();
  const sorted = [...items].sort((a, b) => (b.updatedAt || b.ts || 0) - (a.updatedAt || a.ts || 0));
  for (const item of sorted) {
    const d = item.date || toLocalDateStr(item.ts || item.updatedAt || Date.now());
    if (!groups.has(d)) groups.set(d, []);
    groups.get(d).push(item);
  }
  return Array.from(groups.entries()).sort((a, b) => b[0].localeCompare(a[0]));
}

// --- UI Helpers ---
function scoreClass(score) {
  if (score === null || score === undefined) return '';
  if (score >= 85) return 'score-good';
  if (score >= 60) return 'score-mid';
  return 'score-low';
}

function formatTimer(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function startTimer() {
  stopTimer();
  recordSeconds = 0;
  els.micTimer.textContent = '00:00';
  timerInterval = setInterval(() => {
    recordSeconds += 1;
    els.micTimer.textContent = formatTimer(recordSeconds);
  }, 1000);
}

function stopTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
}

// --- TTS Engine ---
const initialSettings = loadSettings();
const tts = new TTSEngine({
  providerType: initialSettings.ttsProvider,
  voiceURI: initialSettings.ttsVoiceURI,
  endpointUrl: initialSettings.ttsEndpointUrl,
  rate: ttsRate,
  onStart: () => {
    if (activeTtsBtn) activeTtsBtn.classList.add('speaking');
  },
  onEnd: () => {
    if (activeTtsBtn) activeTtsBtn.classList.remove('speaking');
    activeTtsBtn = null;
  },
  onError: (msg) => {
    if (activeTtsBtn) activeTtsBtn.classList.remove('speaking');
    activeTtsBtn = null;
    els.voiceWarning.textContent = msg;
    els.voiceWarning.classList.remove('hidden');
  },
});

function refreshChineseVoicesUI() {
  const s = loadSettings();
  const voices = getChineseVoices();
  els.ttsVoiceSelect.innerHTML = '';

  if (!voices.length) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'Không tìm thấy giọng tiếng Trung trên máy';
    els.ttsVoiceSelect.appendChild(opt);
  } else {
    voices.forEach((v) => {
      const opt = document.createElement('option');
      opt.value = v.voiceURI;
      const tag = isNaturalVoice(v) ? 'Natural' : 'Hệ thống';
      opt.textContent = `[${tag}] ${v.name} (${v.lang})`;
      els.ttsVoiceSelect.appendChild(opt);
    });
    if (s.ttsVoiceURI && voices.some((v) => v.voiceURI === s.ttsVoiceURI)) {
      els.ttsVoiceSelect.value = s.ttsVoiceURI;
    } else {
      els.ttsVoiceSelect.value = voices[0].voiceURI;
    }
  }

  if (s.ttsProvider === 'webspeech') {
    const chosen = voices.find((v) => v.voiceURI === els.ttsVoiceSelect.value) || voices[0];
    if (!voices.length) {
      els.voiceWarning.textContent = 'Trình duyệt chưa có giọng tiếng Trung. Hãy chọn TTS API trong Cài đặt.';
      els.voiceWarning.classList.remove('hidden');
    } else if (chosen && !isNaturalVoice(chosen)) {
      els.voiceWarning.textContent = 'Máy chỉ có giọng hệ thống thô. Nên mở bằng Edge (giọng Natural) hoặc cắm TTS API trong Cài đặt.';
      els.voiceWarning.classList.remove('hidden');
    } else {
      els.voiceWarning.classList.add('hidden');
    }
  } else {
    els.voiceWarning.classList.add('hidden');
  }
}

function speakChinese(text, triggerBtn = null) {
  if (!text) return;
  if (activeTtsBtn) activeTtsBtn.classList.remove('speaking');
  activeTtsBtn = triggerBtn;
  tts.speak(text, ttsRate);
}

// --- Tab / Hash Navigation ---
function getTabFromHash() {
  const raw = (window.location.hash || '#practice').replace(/^#/, '').split('?')[0];
  return ['practice', 'vocab', 'patterns'].includes(raw) ? raw : 'practice';
}

function switchTab(tab) {
  if (stt.isRecording()) stt.stop();
  if (dictateStt.isRecording()) dictateStt.stop();
  if (vocabStt.isRecording()) vocabStt.stop();

  els.tabLinks.forEach((link) => {
    link.classList.toggle('active', link.dataset.tab === tab);
  });

  els.viewPractice.classList.toggle('hidden', tab !== 'practice');
  els.viewVocab.classList.toggle('hidden', tab !== 'vocab');
  els.viewPatterns.classList.toggle('hidden', tab !== 'patterns');

  if (tab === 'vocab') renderSavedVocab();
  if (tab === 'patterns') renderSavedPatterns();
}

window.addEventListener('hashchange', () => {
  switchTab(getTabFromHash());
});

// --- Practice View Logic ---
function updateClearButtonVisibility() {
  els.btnClearInput.classList.toggle('hidden', !els.targetInput.value.trim());
}

async function runTranslateNow(text) {
  const clean = (text || '').trim();
  const seq = ++translateSeq;
  if (!clean) {
    els.targetMeaning.textContent = '';
    return;
  }
  const sample = SAMPLES.find((s) => s.hanzi === clean);
  if (sample) {
    els.targetMeaning.textContent = sample.meaning;
    return;
  }
  if (!/[\u4e00-\u9fff]/.test(clean)) {
    els.targetMeaning.textContent = '';
    return;
  }
  els.targetMeaning.textContent = 'Đang dịch...';
  const res = await translateChineseToVi(clean);
  if (seq !== translateSeq) return;
  els.targetMeaning.textContent = res.text || '';
}

function scheduleTranslate(text) {
  clearTimeout(translateTimer);
  const clean = (text || '').trim();
  if (!clean) {
    translateSeq++;
    els.targetMeaning.textContent = '';
    return;
  }
  const sample = SAMPLES.find((s) => s.hanzi === clean);
  if (sample) {
    translateSeq++;
    els.targetMeaning.textContent = sample.meaning;
    return;
  }
  translateTimer = setTimeout(() => {
    runTranslateNow(clean);
  }, 400);
}

function updateTargetDisplay(meaningText = '', { autoTranslate = false } = {}) {
  const text = els.targetInput.value.trim();
  els.targetPinyin.textContent = text ? toPinyin(text) : '';
  updateClearButtonVisibility();
  if (meaningText) {
    clearTimeout(translateTimer);
    translateSeq++;
    els.targetMeaning.textContent = meaningText;
  } else if (autoTranslate) {
    scheduleTranslate(text);
  } else {
    els.targetMeaning.textContent = '';
  }
}

function populateSamples() {
  els.sampleSelect.innerHTML = '';
  SAMPLES.forEach((item, idx) => {
    const opt = document.createElement('option');
    opt.value = String(idx);
    opt.textContent = `Mẫu ${idx + 1}: ${item.hanzi}`;
    els.sampleSelect.appendChild(opt);
  });
  const customOpt = document.createElement('option');
  customOpt.value = 'custom';
  customOpt.textContent = 'Tự nhập câu...';
  els.sampleSelect.appendChild(customOpt);

  selectSample(0);
}

function selectSample(index) {
  const item = SAMPLES[index];
  if (!item) return;
  els.sampleSelect.value = String(index);
  els.targetInput.value = item.hanzi;
  updateTargetDisplay(item.meaning);
}

function toggleSavedVocabItem(item) {
  if (!/[\u4e00-\u9fff]/.test(item?.hanzi || '')) return false;
  const list = loadVocabRaw();
  const idx = list.findIndex((x) => x.id === item.id);
  const now = Date.now();
  if (idx >= 0 && !list[idx].deleted) {
    list[idx] = { ...list[idx], deleted: true, deletedAt: now, updatedAt: now };
    saveVocab(list);
    return false;
  }
  const suggested = suggestTopicForVocab(item.hanzi, item.note, item.pos || '');
  const entry = {
    id: item.id,
    kind: item.kind,
    type: item.type || ([...(item.hanzi || '')].length > 1 ? 'compound' : 'single'),
    parts: Array.isArray(item.parts) ? item.parts : [],
    topicId: item.topicId || suggested.topicId,
    topicName: item.topicName || suggested.topicName,
    wrongCount: item.kind === 'mistake' ? 1 : 0,
    reviewCount: 0,
    lastScore: null,
    hanzi: item.hanzi,
    pinyin: item.pinyin || toPinyin(item.hanzi),
    note: item.note || '',
    mastered: false,
    deleted: false,
    deletedAt: null,
    date: toLocalDateStr(now),
    ts: now,
    updatedAt: now,
  };
  if (idx >= 0) list[idx] = entry;
  else list.unshift(entry);
  saveVocab(list);
  return true;
}

function isVocabSaved(id) {
  return loadVocab().some((x) => x.id === id);
}

function toggleSavedPattern(pattern) {
  const list = loadPatternsRaw();
  const idx = list.findIndex((p) => p.key === pattern.key);
  const now = Date.now();
  if (idx >= 0 && !list[idx].deleted) {
    list[idx] = { ...list[idx], deleted: true, deletedAt: now, updatedAt: now };
    savePatterns(list);
    return false;
  }
  const entry = {
    key: pattern.key,
    passed: idx >= 0 ? Boolean(list[idx].passed) : false,
    deleted: false,
    deletedAt: null,
    date: toLocalDateStr(now),
    ts: now,
    updatedAt: now,
  };
  if (idx >= 0) list[idx] = entry;
  else list.unshift(entry);
  savePatterns(list);
  return true;
}

function autoCollectPatterns(target, spoken) {
  const detected = [
    ...detectGrammarPatterns(target),
    ...detectGrammarPatterns(spoken),
  ];
  if (!detected.length) return;

  const list = loadPatternsRaw();
  const now = Date.now();
  let changed = false;
  for (const p of detected) {
    const existing = list.find((item) => item.key === p.key);
    if (!existing) {
      list.unshift({
        key: p.key,
        passed: false,
        deleted: false,
        deletedAt: null,
        date: toLocalDateStr(now),
        ts: now,
        updatedAt: now,
      });
      changed = true;
    }
  }
  if (changed) savePatterns(list);
}

function renderKnowledgeBreakdown(target, mistakeItems) {
  // 1. Discrete Mistakes with quick-save toggle
  els.mistakesSaveList.innerHTML = '';
  if (mistakeItems && mistakeItems.length) {
    els.mistakesSaveSection.classList.remove('hidden');
    mistakeItems.forEach((m) => {
      const row = document.createElement('div');
      row.className = 'save-row';

      const main = document.createElement('div');
      main.className = 'save-row-main';
      main.innerHTML = `<p class="save-row-title">${m.hanzi} <span class="vocab-chip-py">${m.pinyin}</span></p><p class="save-row-sub">${m.note}</p>`;

      const btn = document.createElement('button');
      btn.type = 'button';
      const saved = isVocabSaved(m.id);
      btn.className = `btn btn-secondary btn-xs btn-save-toggle ${saved ? 'saved' : ''}`;
      btn.textContent = saved ? 'Đã lưu ✓' : 'Lưu ôn lại';
      btn.addEventListener('click', () => {
        const nowSaved = toggleSavedVocabItem(m);
        btn.classList.toggle('saved', nowSaved);
        btn.textContent = nowSaved ? 'Đã lưu ✓' : 'Lưu ôn lại';
      });

      row.append(main, btn);
      els.mistakesSaveList.appendChild(row);
    });
  } else {
    els.mistakesSaveSection.classList.add('hidden');
  }

  // 2. Vocabulary & Grammar Patterns in target sentence
  const vocabItems = segmentAndAnalyzeVocab(target);
  const patterns = detectGrammarPatterns(target);

  if (!vocabItems.length && !patterns.length) {
    els.knowledgeCard.classList.add('hidden');
    return;
  }

  els.knowledgeCard.classList.remove('hidden');

  els.vocabAnalysisList.innerHTML = '';
  vocabItems.forEach((v) => {
    const id = `vocab_${v.hanzi}`;
    const chip = document.createElement('div');
    chip.className = 'vocab-chip';

    const info = document.createElement('div');
    const typeTag = v.type === 'compound' ? 'Từ ghép' : 'Từ đơn';
    info.innerHTML = `
      <div class="vocab-chip-hanzi">${v.hanzi}</div>
      <div class="vocab-chip-py">${v.pinyin}</div>
      <div class="vocab-chip-meta">${typeTag} · ${v.pos} · ${v.meaning}</div>
    `;

    const partsBox = document.createElement('div');
    partsBox.className = 'parts-detail hidden';
    if (v.type === 'compound' && Array.isArray(v.parts) && v.parts.length > 1) {
      v.parts.forEach((pt) => {
        const pill = document.createElement('span');
        pill.className = 'part-pill';
        pill.textContent = `${pt.char} (${pt.pinyin})${pt.meaning ? `: ${pt.meaning}` : ''}`;
        partsBox.appendChild(pill);
      });
      info.appendChild(partsBox);
    }

    const actions = document.createElement('div');
    actions.className = 'vocab-chip-actions';

    const btn = document.createElement('button');
    btn.type = 'button';
    const saved = isVocabSaved(id);
    btn.className = `btn btn-secondary btn-xs btn-save-toggle ${saved ? 'saved' : ''}`;
    btn.textContent = saved ? 'Đã lưu ✓' : 'Lưu từ';
    btn.addEventListener('click', () => {
      const nowSaved = toggleSavedVocabItem({
        id,
        kind: 'vocab',
        type: v.type,
        parts: v.parts,
        hanzi: v.hanzi,
        pinyin: v.pinyin,
        pos: v.pos,
        note: `${v.pos} · ${v.meaning}`,
      });
      btn.classList.toggle('saved', nowSaved);
      btn.textContent = nowSaved ? 'Đã lưu ✓' : 'Lưu từ';
    });
    actions.appendChild(btn);

    if (v.type === 'compound' && v.parts?.length > 1) {
      const detailBtn = document.createElement('button');
      detailBtn.type = 'button';
      detailBtn.className = 'btn btn-ghost btn-xs';
      detailBtn.textContent = 'Tách chữ';
      detailBtn.addEventListener('click', () => {
        const hidden = partsBox.classList.toggle('hidden');
        detailBtn.textContent = hidden ? 'Tách chữ' : 'Thu gọn';
      });
      actions.appendChild(detailBtn);
    }

    chip.append(info, actions);
    els.vocabAnalysisList.appendChild(chip);
  });

  els.patternAnalysisList.innerHTML = '';
  if (!patterns.length) {
    els.patternAnalysisList.innerHTML = '<p class="empty-state">Câu ngắn đơn giản (chưa có cấu trúc đặc biệt).</p>';
  } else {
    const savedList = loadPatterns();
    patterns.forEach((p) => {
      const row = document.createElement('div');
      row.className = 'save-row';

      const main = document.createElement('div');
      main.className = 'save-row-main';
      main.innerHTML = `<p class="save-row-title">${p.name}</p><p class="save-row-sub">${p.formula}</p>`;

      const btn = document.createElement('button');
      btn.type = 'button';
      const isSaved = savedList.some((s) => s.key === p.key);
      btn.className = `btn btn-secondary btn-xs btn-save-toggle ${isSaved ? 'saved' : ''}`;
      btn.textContent = isSaved ? 'Đã lưu ✓' : 'Lưu cấu trúc';
      btn.addEventListener('click', () => {
        const nowSaved = toggleSavedPattern(p);
        btn.classList.toggle('saved', nowSaved);
        btn.textContent = nowSaved ? 'Đã lưu ✓' : 'Lưu cấu trúc';
      });

      row.append(main, btn);
      els.patternAnalysisList.appendChild(row);
    });
  }
}

function renderHistory() {
  const items = loadHistory();
  if (!items.length) {
    els.historyList.innerHTML = '<p class="empty-state">Chưa có lượt luyện tập nào.</p>';
    return;
  }

  els.historyList.innerHTML = '';
  items.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'history-item';
    row.title = 'Bấm để luyện lại câu này';

    const main = document.createElement('div');
    main.className = 'history-main';

    const targetEl = document.createElement('p');
    targetEl.className = 'history-target';
    targetEl.textContent = item.target || '(Nói tự do)';

    const spokenEl = document.createElement('p');
    spokenEl.className = 'history-spoken';
    spokenEl.textContent = `Bạn nói: ${item.spoken || '—'}`;

    main.append(targetEl, spokenEl);

    const phonetic = item.phoneticScore ?? item.matchScore ?? 0;
    const hasGrammar = typeof item.grammarScore === 'number' && item.mode === 'api';

    const scores = document.createElement('div');
    scores.className = 'history-scores';
    scores.innerHTML = hasGrammar
      ? `<span class="${scoreClass(phonetic)}">${phonetic}% âm</span><span>·</span><span class="${scoreClass(item.grammarScore)}">${item.grammarScore}% NP</span>`
      : `<span class="${scoreClass(phonetic)}">${phonetic}% khớp âm</span>`;

    row.append(main, scores);
    row.addEventListener('click', () => {
      els.targetInput.value = item.target;
      const foundIdx = SAMPLES.findIndex((s) => s.hanzi === item.target);
      els.sampleSelect.value = foundIdx >= 0 ? String(foundIdx) : 'custom';
      updateTargetDisplay(foundIdx >= 0 ? SAMPLES[foundIdx].meaning : '');
      els.resultCard.classList.add('hidden');
      els.knowledgeCard.classList.add('hidden');
    });

    els.historyList.appendChild(row);
  });
}

function renderAnalysis(result, target) {
  els.resultCard.classList.remove('hidden');
  els.btnRetry.disabled = false;

  els.analysisModeBadge.textContent =
    result.mode === 'api'
      ? 'Chấm bằng AI / API'
      : result.isWebSpeechEstimate
        ? 'Ước lượng từ Web Speech'
        : 'Ước lượng cục bộ';
  els.spokenHanzi.textContent = result.spokenRaw || '(Không nhận được chữ)';
  els.spokenPinyin.textContent = result.spokenPinyin || '';

  const tierLabel = result.tier?.label ? ` · ${result.tier.label}` : '';
  els.scoreMatch.textContent = `${result.phoneticScore}%`;
  els.scoreMatch.className = `metric-value ${scoreClass(result.phoneticScore)}`;
  els.scoreMatch.title = `${result.phoneticScore}%${tierLabel}`;

  if (typeof result.grammarScore === 'number') {
    els.scoreGrammar.textContent = `${result.grammarScore}%`;
    els.scoreGrammar.className = `metric-value ${scoreClass(result.grammarScore)}`;
  } else {
    els.scoreGrammar.textContent = '—';
    els.scoreGrammar.className = 'metric-value';
    els.scoreGrammar.title = 'Cần bật chế độ LLM / API trong Cài đặt để chấm ngữ pháp thực tế';
  }

  els.scoreMeaning.textContent = result.meaningLabel;
  els.scoreMeaning.className = `metric-text ${
    result.meaningTone === 'good' ? 'score-good' : result.meaningTone === 'mid' ? 'score-mid' : 'score-low'
  }`;

  if (result.webSpeechNote) {
    els.webSpeechNote.textContent = result.webSpeechNote;
    els.webSpeechNote.classList.remove('hidden');
  } else {
    els.webSpeechNote.textContent = '';
    els.webSpeechNote.classList.add('hidden');
  }

  els.diffRow.innerHTML = '';
  result.diffTokens.forEach((tok) => {
    const span = document.createElement('span');
    span.className = `diff-token diff-${tok.type}`;
    if (tok.type === 'missing') {
      span.textContent = `[+${tok.char}]`;
      span.title = `Thiếu "${tok.char}"`;
    } else if (tok.type === 'wrong') {
      span.textContent = `${tok.char}→${tok.expected}`;
      span.title = `Nói "${tok.char}", đúng là "${tok.expected}"`;
    } else if (tok.type === 'extra') {
      span.textContent = `-${tok.char}`;
      span.title = `Dư "${tok.char}"`;
    } else {
      span.textContent = tok.char;
    }
    els.diffRow.appendChild(span);
  });

  els.issuesList.innerHTML = '';
  if (result.issues.length) {
    result.issues.forEach((issue) => {
      const li = document.createElement('li');
      li.textContent = issue;
      els.issuesList.appendChild(li);
    });
  } else {
    const li = document.createElement('li');
    li.textContent = 'Phát âm và thanh điệu rất khớp với câu mẫu!';
    els.issuesList.appendChild(li);
  }

  if (result.suggestion) {
    els.suggestionBox.classList.remove('hidden');
    els.suggestionHanzi.textContent = result.suggestion;
    els.suggestionPinyin.textContent = result.suggestionPinyin;
  } else {
    els.suggestionBox.classList.add('hidden');
  }

  // Syllable-level diagnostics
  els.syllableDiagList.innerHTML = '';
  if (result.syllableDiagnostics && result.syllableDiagnostics.length) {
    els.syllableDiagSection.classList.remove('hidden');
    result.syllableDiagnostics.forEach((d) => {
      const card = document.createElement('div');
      card.className = 'diag-card';
      const actualLabel = d.actualChar ? ` (bạn đọc: ${d.actualChar} · ${d.actualPinyin || '?'})` : ' (nói thiếu)';
      card.innerHTML = `
        <div class="diag-head">
          <span>${d.char}</span>
          <span class="vocab-chip-py">${d.expectedPinyin}</span>
          <span class="save-row-sub">${actualLabel}</span>
        </div>
        <div class="diag-meta">
          <span>• Thanh điệu: ${d.toneNote}</span>
          <span>• Bật hơi: ${d.aspirationNote}</span>
          <span>• Khẩu hình/lưỡi: ${d.mouthNote}</span>
        </div>
        <p class="diag-fix">→ ${d.fixTip}</p>
      `;
      els.syllableDiagList.appendChild(card);
    });
  } else {
    els.syllableDiagSection.classList.add('hidden');
  }

  autoCollectPatterns(target, result.spokenRaw);
  renderKnowledgeBreakdown(target, result.mistakeItems || []);
}

// --- Primary STT Engine ---
const stt = new STTEngine({
  providerType: initialSettings.providerType,
  endpointUrl: initialSettings.endpointUrl,
  onInterim: (text) => {
    els.liveBox.classList.remove('hidden');
    els.liveTranscript.textContent = text || 'Đang lắng nghe...';
  },
  onFinal: async (finalText, audioBlob = null) => {
    stopTimer();
    els.liveBox.classList.add('hidden');
    const target = els.targetInput.value.trim();
    const s = loadSettings();

    let analysis;
    if (s.gradingMode === 'api' && s.gradingEndpointUrl) {
      els.micHint.textContent = 'Đang chấm điểm qua AI / API...';
      try {
        analysis = await analyzeSpeechWithApi({
          endpointUrl: s.gradingEndpointUrl,
          targetRaw: target,
          spokenRaw: finalText,
          audioBlob,
          sttProvider: s.providerType,
        });
      } catch (err) {
        analysis = analyzeSpeechLocal(target, finalText, s.providerType);
        analysis.issues.unshift(`Không gọi được Grading API (${err.message}), đã chuyển sang ước lượng cục bộ.`);
      }
      els.micHint.textContent = 'Nói liên tục, bấm lại để dừng và phân tích.';
    } else {
      analysis = analyzeSpeechLocal(target, finalText, s.providerType);
    }

    renderAnalysis(analysis, target);

    if (finalText) {
      const history = loadHistory();
      history.unshift({
        mode: analysis.mode,
        target,
        spoken: finalText,
        phoneticScore: analysis.phoneticScore,
        grammarScore: analysis.grammarScore,
        ts: Date.now(),
      });
      saveHistory(history);
      renderHistory();
    }
  },
  onError: (msg) => {
    stopTimer();
    els.liveBox.classList.add('hidden');
    els.micHint.textContent = msg;
  },
  onStateChange: (state) => {
    if (state === 'recording') {
      els.btnMic.classList.add('recording');
      els.btnMic.setAttribute('aria-pressed', 'true');
      els.micLabel.textContent = 'Đang nghe · Bấm để dừng';
      els.micHint.textContent = 'Nói tự nhiên, hệ thống tự nối tiếp nếu có khoảng nghỉ.';
      els.liveBox.classList.remove('hidden');
      els.liveTranscript.textContent = 'Đang lắng nghe...';
      startTimer();
    } else if (state === 'processing') {
      els.btnMic.classList.remove('recording');
      els.btnMic.setAttribute('aria-pressed', 'false');
      els.micLabel.textContent = 'Đang xử lý...';
      stopTimer();
    } else {
      els.btnMic.classList.remove('recording');
      els.btnMic.setAttribute('aria-pressed', 'false');
      els.micLabel.textContent = 'Luyện phát âm';
      els.micHint.textContent = 'Nói liên tục, bấm lại để dừng và phân tích.';
      stopTimer();
    }
  },
});

// --- Dictate-to-Translate Mic (fills #target-input & translates) ---
const dictateStt = new STTEngine({
  providerType: initialSettings.providerType,
  endpointUrl: initialSettings.endpointUrl,
  onInterim: (text) => {
    els.targetInput.value = text;
    els.sampleSelect.value = 'custom';
    els.targetPinyin.textContent = text ? toPinyin(text) : '';
    updateClearButtonVisibility();
  },
  onFinal: (finalText) => {
    const clean = (finalText || '').trim();
    els.targetInput.value = clean;
    els.sampleSelect.value = 'custom';
    els.targetPinyin.textContent = clean ? toPinyin(clean) : '';
    updateClearButtonVisibility();
    runTranslateNow(clean);
  },
  onError: (msg) => {
    els.micHint.textContent = msg;
  },
  onStateChange: (state) => {
    const isRec = state === 'recording';
    els.btnDictateMic.classList.toggle('recording', isRec);
    els.btnDictateMic.setAttribute('aria-pressed', String(isRec));
    els.dictateMicLabel.textContent = isRec ? 'Dừng nghe' : 'Nói để dịch';
  },
});

// --- Vocab Review View & Dedicated Mic ---
const vocabStt = new STTEngine({
  providerType: initialSettings.providerType,
  endpointUrl: initialSettings.endpointUrl,
  onInterim: (text) => {
    els.vpLiveBox.classList.remove('hidden');
    els.vpLiveText.textContent = text || 'Đang lắng nghe...';
  },
  onFinal: async (finalText, audioBlob = null) => {
    els.vpLiveBox.classList.add('hidden');
    const rawList = loadVocabRaw();
    const item = rawList.find((x) => x.id === selectedVocabId && !x.deleted);
    if (!item) return;

    const s = loadSettings();
    let result;
    if (s.gradingMode === 'api' && s.gradingEndpointUrl) {
      try {
        result = await analyzeSpeechWithApi({
          endpointUrl: s.gradingEndpointUrl,
          targetRaw: item.hanzi,
          spokenRaw: finalText,
          audioBlob,
          sttProvider: s.providerType,
        });
      } catch {
        result = analyzeSpeechLocal(item.hanzi, finalText, s.providerType);
      }
    } else {
      result = analyzeSpeechLocal(item.hanzi, finalText, s.providerType);
    }

    // Update review stats for Level sorting
    item.reviewCount = (Number(item.reviewCount) || 0) + 1;
    item.lastScore = result.phoneticScore;
    if (result.phoneticScore < 76) {
      item.wrongCount = (Number(item.wrongCount) || 0) + 1;
    }
    item.updatedAt = Date.now();
    saveVocab(rawList);
    renderSavedVocab();

    els.vpResultBox.classList.remove('hidden');
    els.vpSpoken.textContent = result.spokenRaw || '(Không rõ)';
    els.vpSpokenPy.textContent = result.spokenPinyin || '';
    els.vpScore.textContent = `${result.phoneticScore}%`;
    els.vpScore.className = `metric-value ${scoreClass(result.phoneticScore)}`;
    els.vpFeedback.textContent = result.issues.length
      ? result.issues.join(' ')
      : `Phát âm chuẩn (${result.tier?.label || ''})! Bạn có thể bấm "Đã thuộc".`;
  },
  onError: (msg) => {
    els.vpLiveBox.classList.add('hidden');
    els.vpMicHint.textContent = msg;
  },
  onStateChange: (state) => {
    if (state === 'recording') {
      els.btnVpMic.classList.add('recording');
      els.btnVpMic.setAttribute('aria-pressed', 'true');
      els.vpMicLabel.textContent = 'Đang nghe · Bấm để dừng';
      els.vpLiveBox.classList.remove('hidden');
      els.vpLiveText.textContent = 'Đang lắng nghe...';
    } else {
      els.btnVpMic.classList.remove('recording');
      els.btnVpMic.setAttribute('aria-pressed', 'false');
      els.vpMicLabel.textContent = 'Bấm để đọc lại';
    }
  },
});

// --- Topic Catalog, 2-Way Search, TOC & Sorting ---
function loadCustomTopics() {
  const list = loadJson(TOPICS_KEY, []);
  return Array.isArray(list) ? list.filter((t) => t && t.id && t.name) : [];
}

function saveCustomTopics(topics) {
  localStorage.setItem(TOPICS_KEY, JSON.stringify(topics));
  const s = loadSettings();
  saveSettings({ ...s, customTopics: topics, updatedAt: Date.now() });
}

function getAllTopics() {
  const custom = loadCustomTopics();
  const base = DEFAULT_TOPICS.filter((t) => t.id !== 'uncategorized');
  const fallback = DEFAULT_TOPICS.find((t) => t.id === 'uncategorized');
  return [...base, ...custom, fallback];
}

function resolveItemTopic(item) {
  const allTopics = getAllTopics();
  if (item.topicId) {
    const found = allTopics.find((t) => t.id === item.topicId);
    if (found) return { topicId: found.id, topicName: found.name };
  }
  const suggested = suggestTopicForVocab(item.hanzi, item.note, '');
  const found = allTopics.find((t) => t.id === suggested.topicId);
  return found ? { topicId: found.id, topicName: found.name } : { topicId: 'uncategorized', topicName: 'Chưa phân loại / Khác' };
}

function loadSearchHistory() {
  const list = loadJson(SEARCH_HISTORY_KEY, []);
  return Array.isArray(list) ? list.filter((x) => typeof x === 'string' && x.trim()) : [];
}

function saveSearchHistory(list) {
  const trimmed = list.slice(0, MAX_SEARCH_HISTORY);
  localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(trimmed));
  const s = loadSettings();
  saveSettings({ ...s, vocabSearchHistory: trimmed, updatedAt: Date.now() });
  renderSearchHistory();
}

function pushSearchHistory(term) {
  const clean = (term || '').trim();
  if (!clean) return;
  const current = loadSearchHistory().filter((x) => x.toLowerCase() !== clean.toLowerCase());
  current.unshift(clean);
  saveSearchHistory(current);
}

function renderSearchHistory() {
  const list = loadSearchHistory();
  if (!list.length) {
    els.vocabSearchHistoryRow.classList.add('hidden');
    els.vocabSearchHistory.innerHTML = '';
    return;
  }
  els.vocabSearchHistoryRow.classList.remove('hidden');
  els.vocabSearchHistory.innerHTML = '';
  list.forEach((term) => {
    const chip = document.createElement('span');
    chip.className = 'history-chip';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'history-chip-btn';
    btn.textContent = term;
    btn.addEventListener('click', () => {
      els.vocabSearchInput.value = term;
      setVocabSearchQuery(term, { recordHistory: true });
    });

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'history-chip-del';
    del.title = 'Xóa từ khóa này';
    del.textContent = '×';
    del.addEventListener('click', () => {
      saveSearchHistory(loadSearchHistory().filter((x) => x !== term));
    });

    chip.append(btn, del);
    els.vocabSearchHistory.appendChild(chip);
  });
}

function topicMatchesQuery(topic, normQ) {
  if (!normQ.raw) return false;
  const nameNorm = normalizeSearchText(topic.name);
  if (nameNorm.raw.includes(normQ.raw) || (normQ.compact && nameNorm.compact.includes(normQ.compact))) {
    return true;
  }
  return (topic.keywords || []).some((kw) => {
    const k = normalizeSearchText(kw);
    return k.raw.includes(normQ.raw) || (normQ.compact && k.compact.includes(normQ.compact));
  });
}

function vocabMatchesQuery(item, normQ) {
  if (!normQ.raw) return true;
  if ((item.hanzi || '').toLowerCase().includes(normQ.raw)) return true;

  const pyNorm = normalizeSearchText(item.pinyin || '');
  if (pyNorm.plain.includes(normQ.plain) || (normQ.compact && pyNorm.compact.includes(normQ.compact))) {
    return true;
  }

  const noteNorm = normalizeSearchText(item.note || '');
  if (noteNorm.raw.includes(normQ.raw) || (normQ.compact && noteNorm.compact.includes(normQ.compact))) {
    return true;
  }

  if (Array.isArray(item.parts)) {
    return item.parts.some((pt) => {
      if ((pt.char || '').includes(normQ.raw)) return true;
      const ptPy = normalizeSearchText(pt.pinyin || '');
      if (ptPy.plain.includes(normQ.plain) || (normQ.compact && ptPy.compact.includes(normQ.compact))) return true;
      const ptMeaning = normalizeSearchText(pt.meaning || '');
      return ptMeaning.raw.includes(normQ.raw);
    });
  }
  return false;
}

function sortVocabItems(items, sortMode) {
  const topicOrder = new Map(getAllTopics().map((t, idx) => [t.id, idx]));
  return [...items].sort((a, b) => {
    if (sortMode === 'date') {
      const dCmp = (b.date || '').localeCompare(a.date || '');
      return dCmp !== 0 ? dCmp : (b.updatedAt || b.ts || 0) - (a.updatedAt || a.ts || 0);
    }
    if (sortMode === 'level') {
      if (Boolean(a.mastered) !== Boolean(b.mastered)) return a.mastered ? 1 : -1;
      const aScore = typeof a.lastScore === 'number' ? a.lastScore : (a.kind === 'mistake' ? 40 : 80);
      const bScore = typeof b.lastScore === 'number' ? b.lastScore : (b.kind === 'mistake' ? 40 : 80);
      const aPri = (Number(a.wrongCount || 0) * 30) + (100 - aScore);
      const bPri = (Number(b.wrongCount || 0) * 30) + (100 - bScore);
      return bPri - aPri;
    }
    if (sortMode === 'pinyin') {
      const aKey = stripToneMarks(a.pinyin || a.hanzi || '').plain;
      const bKey = stripToneMarks(b.pinyin || b.hanzi || '').plain;
      return aKey.localeCompare(bKey) || (a.hanzi || '').localeCompare(b.hanzi || '');
    }
    // 'topic'
    const aIdx = topicOrder.get(resolveItemTopic(a).topicId) ?? 999;
    const bIdx = topicOrder.get(resolveItemTopic(b).topicId) ?? 999;
    if (aIdx !== bIdx) return aIdx - bIdx;
    return (b.updatedAt || b.ts || 0) - (a.updatedAt || a.ts || 0);
  });
}

function createVocabCardElement(item, { isHit = false, showTopicBadge = false } = {}) {
  const card = document.createElement('div');
  card.className = `saved-item-card ${item.id === selectedVocabId ? 'selected' : ''} ${item.mastered ? 'mastered' : ''} ${isHit ? 'search-hit' : ''}`;

  const left = document.createElement('div');
  left.className = 'save-row-main';
  const typeLabel = item.type === 'compound' ? 'Từ ghép' : '';
  const topicLabel = showTopicBadge ? resolveItemTopic(item).topicName : '';
  const scoreInfo = typeof item.lastScore === 'number' ? ` · ${item.lastScore}%` : '';
  const metaParts = [typeLabel, topicLabel, item.note].filter(Boolean).join(' · ');

  left.innerHTML = `
    <p class="save-row-title">${item.hanzi} <span class="vocab-chip-py">${item.pinyin}</span></p>
    <p class="save-row-sub">${metaParts}${scoreInfo}</p>
  `;

  const right = document.createElement('div');
  right.className = 'history-scores';
  const kindBadge = item.kind === 'mistake' ? 'Từ sai' : 'Từ vựng';
  right.innerHTML = `
    <span class="badge ${item.mastered ? 'badge-success' : 'badge-neutral'}">${item.mastered ? 'Đã thuộc' : kindBadge}</span>
  `;

  card.append(left, right);
  card.addEventListener('click', () => selectVocabItem(item.id));
  return card;
}

function renderVocabTOC(filteredItems) {
  const topics = getAllTopics();
  const counts = new Map(topics.map((t) => [t.id, 0]));
  for (const item of filteredItems) {
    const { topicId } = resolveItemTopic(item);
    counts.set(topicId, (counts.get(topicId) || 0) + 1);
  }

  els.vocabToc.innerHTML = '';
  const nonEmpty = topics.filter((t) => (counts.get(t.id) || 0) > 0 || t.custom);
  if (!nonEmpty.length) {
    els.vocabToc.innerHTML = '<span class="empty-state">Chưa có chủ đề nào.</span>';
    return;
  }

  nonEmpty.forEach((topic) => {
    const count = counts.get(topic.id) || 0;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toc-chip';
    btn.textContent = `${topic.name} (${count})`;
    btn.addEventListener('click', () => {
      if (vocabSearchQuery) {
        vocabSearchQuery = '';
        els.vocabSearchInput.value = '';
        els.btnClearVocabSearch.classList.add('hidden');
      }
      if (currentVocabSort !== 'topic') {
        currentVocabSort = 'topic';
        els.vocabSortSelect.value = 'topic';
        localStorage.setItem(VOCAB_SORT_KEY, 'topic');
      }
      renderSavedVocab();
      const targetEl = document.getElementById(`topic-section-${topic.id}`);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
    els.vocabToc.appendChild(btn);
  });
}

function renderSavedVocab() {
  const all = loadVocab();
  const filtered = all.filter((item) => currentVocabFilter === 'all' || item.kind === currentVocabFilter);

  els.vocabSortSelect.value = currentVocabSort;
  els.btnClearVocabSearch.classList.toggle('hidden', !vocabSearchQuery);
  renderVocabTOC(filtered);
  renderSearchHistory();

  if (!filtered.length) {
    els.savedVocabList.innerHTML = '<p class="empty-state">Chưa có mục nào trong bộ lọc này.</p>';
    els.vocabPracticePanel.classList.add('hidden');
    return;
  }

  els.savedVocabList.innerHTML = '';
  const topics = getAllTopics();
  const normQ = normalizeSearchText(vocabSearchQuery);

  // 2-way search active
  if (normQ.raw) {
    const byTopic = new Map(topics.map((t) => [t.id, []]));
    for (const item of filtered) {
      const { topicId } = resolveItemTopic(item);
      if (!byTopic.has(topicId)) byTopic.set(topicId, []);
      byTopic.get(topicId).push(item);
    }

    let totalRendered = 0;
    topics.forEach((topic) => {
      const topicItems = sortVocabItems(byTopic.get(topic.id) || [], currentVocabSort);
      if (!topicItems.length) return;

      const tMatch = topicMatchesQuery(topic, normQ);
      const itemHits = topicItems.filter((it) => vocabMatchesQuery(it, normQ));
      if (!tMatch && !itemHits.length) return;

      totalRendered++;
      const isExpanded = expandedSearchTopics.has(topic.id);
      const showAllInTopic = tMatch || isExpanded;
      const itemsToRender = showAllInTopic ? topicItems : itemHits;

      const section = document.createElement('div');
      section.className = 'topic-section';
      section.id = `topic-section-${topic.id}`;

      const head = document.createElement('div');
      head.className = 'topic-section-head';

      const title = document.createElement('h3');
      title.className = 'topic-section-title';
      title.innerHTML = `${topic.name} (${topicItems.length}) ${tMatch ? '<span class="badge badge-success">Khớp chủ đề</span>' : ''}`;
      head.appendChild(title);

      if (!tMatch && topicItems.length > itemHits.length) {
        const expandBtn = document.createElement('button');
        expandBtn.type = 'button';
        expandBtn.className = 'btn btn-ghost btn-xs';
        expandBtn.textContent = isExpanded ? 'Thu gọn' : `Xem cả chủ đề (${topicItems.length})`;
        expandBtn.addEventListener('click', () => {
          if (isExpanded) expandedSearchTopics.delete(topic.id);
          else expandedSearchTopics.add(topic.id);
          renderSavedVocab();
        });
        head.appendChild(expandBtn);
      }

      section.appendChild(head);
      const hitSet = new Set(itemHits.map((x) => x.id));
      itemsToRender.forEach((item) => {
        section.appendChild(createVocabCardElement(item, { isHit: hitSet.has(item.id) }));
      });
      els.savedVocabList.appendChild(section);
    });

    if (!totalRendered) {
      els.savedVocabList.innerHTML = '<p class="empty-state">Không tìm thấy từ vựng hoặc chủ đề phù hợp.</p>';
    }
  } else if (currentVocabSort === 'topic') {
    const byTopic = new Map(topics.map((t) => [t.id, []]));
    for (const item of filtered) {
      const { topicId } = resolveItemTopic(item);
      if (!byTopic.has(topicId)) byTopic.set(topicId, []);
      byTopic.get(topicId).push(item);
    }

    topics.forEach((topic) => {
      const topicItems = sortVocabItems(byTopic.get(topic.id) || [], 'date');
      if (!topicItems.length) return;

      const section = document.createElement('div');
      section.className = 'topic-section';
      section.id = `topic-section-${topic.id}`;

      const head = document.createElement('div');
      head.className = 'topic-section-head';
      head.innerHTML = `<h3 class="topic-section-title">${topic.name} (${topicItems.length})</h3>`;
      section.appendChild(head);

      topicItems.forEach((item) => {
        section.appendChild(createVocabCardElement(item));
      });
      els.savedVocabList.appendChild(section);
    });
  } else if (currentVocabSort === 'date') {
    const groups = groupByDate(filtered);
    groups.forEach(([dateStr, items]) => {
      const header = document.createElement('div');
      header.className = 'date-group-header';
      header.textContent = formatDateGroupLabel(dateStr);
      els.savedVocabList.appendChild(header);

      items.forEach((item) => {
        els.savedVocabList.appendChild(createVocabCardElement(item, { showTopicBadge: true }));
      });
    });
  } else {
    const sorted = sortVocabItems(filtered, currentVocabSort);
    sorted.forEach((item) => {
      els.savedVocabList.appendChild(createVocabCardElement(item, { showTopicBadge: true }));
    });
  }

  if (selectedVocabId && filtered.some((x) => x.id === selectedVocabId)) {
    selectVocabItem(selectedVocabId, false);
  }
}

function selectVocabItem(id, rerenderList = true) {
  const item = loadVocab().find((x) => x.id === id);
  if (!item) {
    els.vocabPracticePanel.classList.add('hidden');
    return;
  }
  selectedVocabId = id;
  if (rerenderList) renderSavedVocab();

  els.vocabPracticePanel.classList.remove('hidden');
  els.vpResultBox.classList.add('hidden');
  els.vpKindBadge.textContent = item.kind === 'mistake' ? 'Từ sai cần ôn' : (item.type === 'compound' ? 'Từ ghép đã lưu' : 'Từ vựng đã lưu');

  // Populate topic select
  const topics = getAllTopics();
  const resolved = resolveItemTopic(item);
  els.vpTopicSelect.innerHTML = '';
  topics.forEach((t) => {
    const opt = document.createElement('option');
    opt.value = t.id;
    opt.textContent = t.name;
    els.vpTopicSelect.appendChild(opt);
  });
  els.vpTopicSelect.value = resolved.topicId;

  els.vpHanzi.textContent = item.hanzi;
  els.vpPinyin.textContent = item.pinyin;
  els.vpNote.textContent = item.note || '';
  els.btnVpMastered.textContent = item.mastered ? 'Bỏ đã thuộc' : 'Đã thuộc';

  els.vpPartsBox.innerHTML = '';
  if (item.type === 'compound' && Array.isArray(item.parts) && item.parts.length > 1) {
    els.vpPartsBox.classList.remove('hidden');
    item.parts.forEach((pt) => {
      const pill = document.createElement('span');
      pill.className = 'part-pill';
      pill.textContent = `${pt.char} (${pt.pinyin})${pt.meaning ? `: ${pt.meaning}` : ''}`;
      els.vpPartsBox.appendChild(pill);
    });
  } else {
    els.vpPartsBox.classList.add('hidden');
  }
}

// --- Patterns View & Self-Test ---
function renderSavedPatterns() {
  const saved = loadPatterns();
  if (!saved.length) {
    els.savedPatternsList.innerHTML = '<p class="empty-state">Chưa có cấu trúc nào. Hãy luyện nói hoặc lưu từ mục phân tích câu mẫu.</p>';
    els.patternDetailPanel.classList.add('hidden');
    return;
  }

  els.savedPatternsList.innerHTML = '';
  const groups = groupByDate(saved);
  groups.forEach(([dateStr, items]) => {
    const header = document.createElement('div');
    header.className = 'date-group-header';
    header.textContent = formatDateGroupLabel(dateStr);
    els.savedPatternsList.appendChild(header);

    items.forEach((entry) => {
      const def = getPatternByKey(entry.key);
      if (!def) return;

      const card = document.createElement('div');
      card.className = `saved-item-card ${entry.key === selectedPatternKey ? 'selected' : ''}`;

      const left = document.createElement('div');
      left.className = 'save-row-main';
      left.innerHTML = `<p class="save-row-title">${def.name}</p><p class="save-row-sub">${def.formula}</p>`;

      const right = document.createElement('span');
      right.className = `badge ${entry.passed ? 'badge-success' : 'badge-neutral'}`;
      right.textContent = entry.passed ? 'Đã đạt' : 'Chưa đạt';

      card.append(left, right);
      card.addEventListener('click', () => selectPattern(entry.key));
      els.savedPatternsList.appendChild(card);
    });
  });

  if (selectedPatternKey && saved.some((x) => x.key === selectedPatternKey)) {
    selectPattern(selectedPatternKey, false);
  }
}

function selectPattern(key, rerenderList = true) {
  const saved = loadPatterns().find((x) => x.key === key);
  const def = getPatternByKey(key);
  if (!saved || !def) {
    els.patternDetailPanel.classList.add('hidden');
    return;
  }

  selectedPatternKey = key;
  currentHintLevel = 0;
  if (rerenderList) renderSavedPatterns();

  els.patternDetailPanel.classList.remove('hidden');
  els.pdStatusBadge.className = `badge ${saved.passed ? 'badge-success' : 'badge-neutral'}`;
  els.pdStatusBadge.textContent = saved.passed ? 'Đã đạt' : 'Chưa đạt';
  els.pdName.textContent = def.name;
  els.pdFormula.textContent = def.formula;
  els.pdExplanation.textContent = def.explanation;
  els.pdExample.textContent = def.example;
  els.pdExamplePy.textContent = toPinyin(def.example);

  els.pdTestInput.value = '';
  els.pdHintBox.classList.add('hidden');
  els.pdFeedbackBox.classList.add('hidden');
}

// --- Settings UI ---
const BG_SPEED_MAP = {
  slow: '28s',
  medium: '16s',
  fast: '9s',
};

function applyBackgroundSettings(settings = loadSettings()) {
  if (!els.bgLayer) return;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const enabled = settings.bgEnabled !== false && !reducedMotion;
  const preset = enabled ? (settings.bgPreset || 'static') : 'static';
  const intensity = Math.max(0.1, Math.min(1, Number(settings.bgIntensity ?? 0.45)));
  const duration = BG_SPEED_MAP[settings.bgSpeed] || '28s';

  els.bgLayer.dataset.bgPreset = preset;
  els.bgLayer.dataset.bgPaused = document.hidden || !enabled || preset === 'static' ? 'true' : 'false';
  els.bgLayer.style.setProperty('--bg-intensity', String(intensity));
  els.bgLayer.style.setProperty('--bg-duration', duration);
}

function toggleSettingsFields() {
  const isTtsApi = els.ttsProviderSelect.value === 'api';
  els.ttsVoiceField.classList.toggle('hidden', isTtsApi);
  els.ttsUrlField.classList.toggle('hidden', !isTtsApi);

  const isSttBackend = els.sttProviderSelect.value === 'mediarecorder';
  els.backendUrlField.classList.toggle('hidden', !isSttBackend);

  const isGradingApi = els.gradingModeSelect.value === 'api';
  els.gradingUrlField.classList.toggle('hidden', !isGradingApi);

  const showBgControls = els.bgEnabledToggle.checked && els.bgPresetSelect.value !== 'static';
  els.bgControlsGroup.classList.toggle('hidden', !showBgControls);
}

function syncSettingsUI() {
  const s = loadSettings();
  els.sttBadge.textContent = s.providerType === 'mediarecorder' ? 'MediaRecorder' : 'Web Speech';
  els.ttsProviderSelect.value = s.ttsProvider;
  els.ttsEndpointInput.value = s.ttsEndpointUrl || '';
  els.sttProviderSelect.value = s.providerType;
  els.sttEndpointInput.value = s.endpointUrl || '';
  els.gradingModeSelect.value = s.gradingMode;
  els.gradingEndpointInput.value = s.gradingEndpointUrl || '';

  els.bgEnabledToggle.checked = s.bgEnabled !== false;
  els.bgPresetSelect.value = s.bgPreset || 'static';
  const intensity = Number(s.bgIntensity ?? 0.45);
  els.bgIntensityRange.value = String(intensity);
  els.bgIntensityVal.textContent = `${Math.round(intensity * 100)}%`;
  els.bgSpeedSelect.value = s.bgSpeed || 'slow';

  refreshChineseVoicesUI();
  toggleSettingsFields();
  applyBackgroundSettings(s);
}

// --- Event Listeners ---
els.sampleSelect.addEventListener('change', (e) => {
  if (e.target.value === 'custom') {
    els.targetInput.value = '';
    els.targetInput.focus();
    updateTargetDisplay('');
  } else {
    selectSample(Number(e.target.value));
  }
  els.resultCard.classList.add('hidden');
  els.knowledgeCard.classList.add('hidden');
});

els.btnRandom.addEventListener('click', () => {
  const current = Number(els.sampleSelect.value);
  let next = Math.floor(Math.random() * SAMPLES.length);
  if (SAMPLES.length > 1 && next === current) {
    next = (next + 1) % SAMPLES.length;
  }
  selectSample(next);
  els.resultCard.classList.add('hidden');
  els.knowledgeCard.classList.add('hidden');
});

els.targetInput.addEventListener('input', () => {
  const val = els.targetInput.value.trim();
  const foundIdx = SAMPLES.findIndex((s) => s.hanzi === val);
  els.sampleSelect.value = foundIdx >= 0 ? String(foundIdx) : 'custom';
  updateTargetDisplay(foundIdx >= 0 ? SAMPLES[foundIdx].meaning : '', { autoTranslate: true });
});

els.btnDictateMic.addEventListener('click', () => {
  if (dictateStt.isRecording()) {
    dictateStt.stop();
  } else {
    if (stt.isRecording()) stt.stop();
    els.resultCard.classList.add('hidden');
    els.knowledgeCard.classList.add('hidden');
    dictateStt.start();
  }
});

els.btnClearInput.addEventListener('click', () => {
  if (dictateStt.isRecording()) dictateStt.stop();
  if (stt.isRecording()) stt.stop();
  clearTimeout(translateTimer);
  translateSeq++;
  els.targetInput.value = '';
  els.sampleSelect.value = 'custom';
  els.targetPinyin.textContent = '';
  els.targetMeaning.textContent = '';
  els.liveTranscript.textContent = '';
  els.liveBox.classList.add('hidden');
  els.resultCard.classList.add('hidden');
  els.knowledgeCard.classList.add('hidden');
  els.btnRetry.disabled = true;
  updateClearButtonVisibility();
  els.targetInput.focus();
});

els.btnSpeed.addEventListener('click', () => {
  ttsRate = ttsRate === 1.0 ? 0.75 : 1.0;
  els.btnSpeed.textContent = `${ttsRate}x`;
  tts.configure({ rate: ttsRate });
});

els.btnTts.addEventListener('click', () => speakChinese(els.targetInput.value.trim(), els.btnTts));
els.btnTtsSuggestion.addEventListener('click', () => speakChinese(els.suggestionHanzi.textContent.trim(), els.btnTtsSuggestion));

els.btnMic.addEventListener('click', () => {
  if (stt.isRecording()) {
    stt.stop();
  } else {
    if (dictateStt.isRecording()) dictateStt.stop();
    els.resultCard.classList.add('hidden');
    els.knowledgeCard.classList.add('hidden');
    stt.start();
  }
});

els.btnRetry.addEventListener('click', () => {
  if (dictateStt.isRecording()) dictateStt.stop();
  els.resultCard.classList.add('hidden');
  els.knowledgeCard.classList.add('hidden');
  els.liveTranscript.textContent = '';
  if (!stt.isRecording()) stt.start();
});

els.btnClearHistory.addEventListener('click', () => {
  localStorage.removeItem(HISTORY_KEY);
  renderHistory();
});

// Vocab Review Listeners
function setVocabSearchQuery(q, { recordHistory = false } = {}) {
  vocabSearchQuery = (q || '').trim();
  expandedSearchTopics.clear();
  renderSavedVocab();
  clearTimeout(searchHistoryTimer);
  if (recordHistory && vocabSearchQuery) {
    pushSearchHistory(vocabSearchQuery);
  } else if (vocabSearchQuery) {
    searchHistoryTimer = setTimeout(() => {
      pushSearchHistory(vocabSearchQuery);
    }, 900);
  }
}

els.vocabFilterBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    currentVocabFilter = btn.dataset.vocabFilter;
    els.vocabFilterBtns.forEach((b) => b.classList.toggle('active', b === btn));
    renderSavedVocab();
  });
});

els.vocabSortSelect.addEventListener('change', (e) => {
  currentVocabSort = e.target.value;
  localStorage.setItem(VOCAB_SORT_KEY, currentVocabSort);
  const s = loadSettings();
  saveSettings({ ...s, vocabSort: currentVocabSort, updatedAt: Date.now() });
  renderSavedVocab();
});

els.vocabSearchInput.addEventListener('input', (e) => {
  setVocabSearchQuery(e.target.value);
});

els.vocabSearchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    setVocabSearchQuery(els.vocabSearchInput.value, { recordHistory: true });
  }
});

els.btnClearVocabSearch.addEventListener('click', () => {
  els.vocabSearchInput.value = '';
  setVocabSearchQuery('');
  els.vocabSearchInput.focus();
});

els.btnClearSearchHistory.addEventListener('click', () => {
  saveSearchHistory([]);
});

els.btnToggleAddTopic.addEventListener('click', () => {
  const hidden = els.addTopicRow.classList.toggle('hidden');
  if (!hidden) els.newTopicInput.focus();
});

els.btnSaveNewTopic.addEventListener('click', () => {
  const name = els.newTopicInput.value.trim();
  if (!name) return;
  const custom = loadCustomTopics();
  const id = `custom_${Date.now().toString(36)}`;
  if (!getAllTopics().some((t) => t.name.toLowerCase() === name.toLowerCase())) {
    custom.push({ id, name, keywords: [name.toLowerCase()], custom: true });
    saveCustomTopics(custom);
  }
  els.newTopicInput.value = '';
  els.addTopicRow.classList.add('hidden');
  renderSavedVocab();
  if (selectedVocabId) selectVocabItem(selectedVocabId, false);
});

els.vpTopicSelect.addEventListener('change', () => {
  const list = loadVocabRaw();
  const item = list.find((x) => x.id === selectedVocabId && !x.deleted);
  if (!item) return;
  const chosen = getAllTopics().find((t) => t.id === els.vpTopicSelect.value);
  if (!chosen) return;
  item.topicId = chosen.id;
  item.topicName = chosen.name;
  item.updatedAt = Date.now();
  saveVocab(list);
  renderSavedVocab();
});

els.btnVpTts.addEventListener('click', () => speakChinese(els.vpHanzi.textContent.trim(), els.btnVpTts));

els.btnVpMastered.addEventListener('click', () => {
  const list = loadVocabRaw();
  const item = list.find((x) => x.id === selectedVocabId && !x.deleted);
  if (!item) return;
  item.mastered = !item.mastered;
  item.updatedAt = Date.now();
  saveVocab(list);
  selectVocabItem(item.id);
});

els.btnVpDelete.addEventListener('click', () => {
  const list = loadVocabRaw();
  const item = list.find((x) => x.id === selectedVocabId);
  if (item) {
    const now = Date.now();
    item.deleted = true;
    item.deletedAt = now;
    item.updatedAt = now;
    saveVocab(list);
  }
  selectedVocabId = null;
  els.vocabPracticePanel.classList.add('hidden');
  renderSavedVocab();
});

els.btnVpMic.addEventListener('click', () => {
  if (vocabStt.isRecording()) {
    vocabStt.stop();
  } else {
    els.vpResultBox.classList.add('hidden');
    vocabStt.start();
  }
});

els.btnExportVocab.addEventListener('click', () => {
  const data = JSON.stringify(loadVocab(), null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'cn-vocab-backup.json';
  a.click();
  URL.revokeObjectURL(url);
});

els.btnImportVocab.addEventListener('click', () => els.inputImportVocab.click());
els.inputImportVocab.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const imported = JSON.parse(await file.text());
    if (Array.isArray(imported)) {
      const current = loadVocab();
      const ids = new Set(current.map((x) => x.id));
      for (const item of imported) {
        if (item && item.hanzi && !ids.has(item.id)) {
          current.push(item);
          ids.add(item.id);
        }
      }
      saveVocab(current);
      renderSavedVocab();
    }
  } catch {
    // Ignore invalid JSON
  }
  e.target.value = '';
});

// Patterns Listeners
els.btnPdTts.addEventListener('click', () => speakChinese(els.pdExample.textContent.trim(), els.btnPdTts));

els.btnPdDelete.addEventListener('click', () => {
  const list = loadPatternsRaw();
  const entry = list.find((x) => x.key === selectedPatternKey);
  if (entry) {
    const now = Date.now();
    entry.deleted = true;
    entry.deletedAt = now;
    entry.updatedAt = now;
    savePatterns(list);
  }
  selectedPatternKey = null;
  els.patternDetailPanel.classList.add('hidden');
  renderSavedPatterns();
});

els.btnPdCheck.addEventListener('click', () => {
  const def = getPatternByKey(selectedPatternKey);
  if (!def) return;
  const userText = els.pdTestInput.value.trim();

  els.pdFeedbackBox.classList.remove('hidden', 'pass', 'fail');
  if (!/[\u4e00-\u9fff]/.test(userText)) {
    els.pdFeedbackBox.classList.add('fail');
    els.pdFeedbackBox.textContent = 'Hãy tự gõ một câu tiếng Trung (chữ Hán) để kiểm tra.';
    return;
  }

  const res = def.validate(userText);
  if (res.ok) {
    els.pdFeedbackBox.classList.add('pass');
    els.pdFeedbackBox.textContent = `Đạt! Câu "${userText}" (${toPinyin(userText)}) dùng đúng cấu trúc ${def.name}.`;
    const list = loadPatternsRaw();
    const entry = list.find((x) => x.key === selectedPatternKey && !x.deleted);
    if (entry) {
      entry.passed = true;
      entry.updatedAt = Date.now();
      savePatterns(list);
      selectPattern(selectedPatternKey);
      els.pdTestInput.value = userText;
      els.pdFeedbackBox.classList.remove('hidden');
    }
  } else {
    els.pdFeedbackBox.classList.add('fail');
    els.pdFeedbackBox.innerHTML = `<strong>Chưa đạt — hãy tự sửa lại câu của bạn:</strong><ul>${res.errors.map((e) => `<li>${e}</li>`).join('')}</ul>`;
  }
});

els.btnPdHint.addEventListener('click', () => {
  const def = getPatternByKey(selectedPatternKey);
  if (!def) return;
  currentHintLevel = Math.min(2, currentHintLevel + 1);
  els.pdHintBox.classList.remove('hidden');
  const shownHints = def.hints.slice(0, currentHintLevel);
  els.pdHintBox.innerHTML = shownHints.map((h, i) => `<div><strong>Gợi ý ${i + 1}:</strong> ${h}</div>`).join('');
});

// Settings Listeners
function previewBackgroundFromModal() {
  const intensity = Number(els.bgIntensityRange.value || 0.45);
  els.bgIntensityVal.textContent = `${Math.round(intensity * 100)}%`;
  toggleSettingsFields();
  applyBackgroundSettings({
    bgEnabled: els.bgEnabledToggle.checked,
    bgPreset: els.bgPresetSelect.value,
    bgIntensity: intensity,
    bgSpeed: els.bgSpeedSelect.value,
  });
}

els.btnSettings.addEventListener('click', () => {
  syncSettingsUI();
  els.settingsDialog.showModal();
});
els.btnCloseSettings.addEventListener('click', () => {
  applyBackgroundSettings(loadSettings());
  els.settingsDialog.close();
});
els.settingsDialog.addEventListener('cancel', () => applyBackgroundSettings(loadSettings()));
els.ttsProviderSelect.addEventListener('change', toggleSettingsFields);
els.sttProviderSelect.addEventListener('change', toggleSettingsFields);
els.gradingModeSelect.addEventListener('change', toggleSettingsFields);
els.bgEnabledToggle.addEventListener('change', previewBackgroundFromModal);
els.bgPresetSelect.addEventListener('change', previewBackgroundFromModal);
els.bgIntensityRange.addEventListener('input', previewBackgroundFromModal);
els.bgSpeedSelect.addEventListener('change', previewBackgroundFromModal);

document.addEventListener('visibilitychange', () => applyBackgroundSettings(loadSettings()));
window.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change', () => {
  applyBackgroundSettings(loadSettings());
});

els.btnSaveSettings.addEventListener('click', () => {
  const prev = loadSettings();
  const nextSettings = {
    ...prev,
    ttsProvider: els.ttsProviderSelect.value,
    ttsVoiceURI: els.ttsVoiceSelect.value,
    ttsEndpointUrl: els.ttsEndpointInput.value.trim(),
    providerType: els.sttProviderSelect.value,
    endpointUrl: els.sttEndpointInput.value.trim(),
    gradingMode: els.gradingModeSelect.value,
    gradingEndpointUrl: els.gradingEndpointInput.value.trim(),
    bgEnabled: els.bgEnabledToggle.checked,
    bgPreset: els.bgPresetSelect.value,
    bgIntensity: Number(els.bgIntensityRange.value || 0.45),
    bgSpeed: els.bgSpeedSelect.value,
    updatedAt: Date.now(),
  };
  saveSettings(nextSettings);
  tts.configure({
    providerType: nextSettings.ttsProvider,
    voiceURI: nextSettings.ttsVoiceURI,
    endpointUrl: nextSettings.ttsEndpointUrl,
    rate: ttsRate,
  });
  stt.configure({ providerType: nextSettings.providerType, endpointUrl: nextSettings.endpointUrl });
  dictateStt.configure({ providerType: nextSettings.providerType, endpointUrl: nextSettings.endpointUrl });
  vocabStt.configure({ providerType: nextSettings.providerType, endpointUrl: nextSettings.endpointUrl });
  syncSettingsUI();
  els.settingsDialog.close();
});

// --- Firebase Auth + Firestore Sync ---
const syncEngine = new SyncEngine({
  getLocalState: () => ({
    vocab: loadVocabRaw(),
    patterns: loadPatternsRaw(),
    history: loadHistory(),
    settings: loadSettings(),
  }),
  applyMergedState: ({ vocab, patterns, history, settings }) => {
    try {
      const safeVocab = Array.isArray(vocab) ? vocab : [];
      const safePatterns = Array.isArray(patterns) ? patterns : [];
      const safeHistory = Array.isArray(history) ? history : [];
      const safeSettings = { ...DEFAULT_SETTINGS, ...(settings || {}) };

      saveVocab(safeVocab, { sync: false });
      savePatterns(safePatterns, { sync: false });
      saveHistory(safeHistory, { sync: false });
      saveSettings(safeSettings, { sync: false });

      tts.configure({
        providerType: safeSettings.ttsProvider,
        voiceURI: safeSettings.ttsVoiceURI,
        endpointUrl: safeSettings.ttsEndpointUrl,
        rate: ttsRate,
      });
      stt.configure({ providerType: safeSettings.providerType, endpointUrl: safeSettings.endpointUrl });
      dictateStt.configure({ providerType: safeSettings.providerType, endpointUrl: safeSettings.endpointUrl });
      vocabStt.configure({ providerType: safeSettings.providerType, endpointUrl: safeSettings.endpointUrl });

      if (Array.isArray(safeSettings.customTopics)) {
        localStorage.setItem(TOPICS_KEY, JSON.stringify(safeSettings.customTopics));
      }
      if (safeSettings.vocabSort) {
        currentVocabSort = safeSettings.vocabSort;
        localStorage.setItem(VOCAB_SORT_KEY, currentVocabSort);
      }
      if (Array.isArray(safeSettings.vocabSearchHistory)) {
        localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(safeSettings.vocabSearchHistory.slice(0, MAX_SEARCH_HISTORY)));
      }
      if (safeSettings.theme === 'dark' || safeSettings.theme === 'light') {
        localStorage.setItem(THEME_KEY, safeSettings.theme);
        applyTheme(safeSettings.theme);
      }

      syncSettingsUI();
      renderHistory();
      renderSavedVocab();
      renderSavedPatterns();
    } catch (err) {
      console.error('Lỗi cập nhật UI sau khi đồng bộ:', err);
    }
  },
  onAuthChange: (user) => {
    try {
      if (user) {
        const label = user.displayName || user.email || 'Tài khoản';
        els.btnAuth.textContent = `Đăng xuất (${label.split(' ')[0]})`;
        els.btnSyncNow.classList.remove('hidden');
      } else {
        els.btnAuth.textContent = 'Đăng nhập Google';
        els.btnSyncNow.classList.add('hidden');
      }
    } catch (err) {
      console.error('onAuthChange error:', err);
    }
  },
  onStatusChange: (status, text) => {
    try {
      els.syncStatusBadge.textContent = text || 'Offline';
      els.syncStatusBadge.className = `badge ${
        status === 'synced' ? 'badge-success' : 'badge-neutral'
      }`;
    } catch (err) {
      console.error('onStatusChange error:', err);
    }
  },
});

els.btnAuth.addEventListener('click', async () => {
  if (syncEngine.getUser()) {
    await syncEngine.signOut();
  } else {
    try {
      await syncEngine.signIn();
    } catch (err) {
      els.syncStatusBadge.textContent = `Lỗi đăng nhập: ${err.message}`;
    }
  }
});

els.btnSyncNow.addEventListener('click', () => {
  syncEngine.syncNow();
});

els.btnTheme.addEventListener('click', () => {
  const next = getCurrentTheme() === 'dark' ? 'light' : 'dark';
  localStorage.setItem(THEME_KEY, next);
  applyTheme(next);
  const s = loadSettings();
  saveSettings({ ...s, theme: next, updatedAt: Date.now() });
});

// Init: always render app shell first before async auth/cloud sync
try {
  applyTheme(getCurrentTheme());
  if ('speechSynthesis' in window) {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener('voiceschanged', refreshChineseVoicesUI);
  }
  populateSamples();
  renderHistory();
  syncSettingsUI();
  updateNavCounts();
  switchTab(getTabFromHash());
} catch (err) {
  console.error('App shell init error:', err);
}

syncEngine.init().catch((err) => {
  console.error('SyncEngine init error:', err);
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
  });
}
