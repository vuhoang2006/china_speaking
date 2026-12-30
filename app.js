import { STTEngine } from './stt-engine.js';
import { TTSEngine, getChineseVoices, isNaturalVoice } from './tts-engine.js';
import { analyzeSpeechLocal, analyzeSpeechWithApi, toPinyin } from './pinyin-analyzer.js';
import { segmentAndAnalyzeVocab, detectGrammarPatterns, getPatternByKey } from './chinese-knowledge.js';
import { SyncEngine } from './sync-engine.js';

const SAMPLES = [
  { hanzi: '你好，请问洗手间在哪里？', meaning: 'Xin chào, cho hỏi nhà vệ sinh ở đâu ạ?' },
  { hanzi: '我想点一杯冰美式咖啡，谢谢。', meaning: 'Tôi muốn gọi một ly Americano đá, cảm ơn.' },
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
const MAX_HISTORY = 20;

const DEFAULT_SETTINGS = {
  ttsProvider: 'webspeech',
  ttsVoiceURI: '',
  ttsEndpointUrl: '',
  providerType: 'webspeech',
  endpointUrl: '',
  gradingMode: 'local',
  gradingEndpointUrl: '',
};

const els = {
  // Auth & Sync
  syncStatusBadge: document.getElementById('sync-status-badge'),
  btnSyncNow: document.getElementById('btn-sync-now'),
  btnAuth: document.getElementById('btn-auth'),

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
  diffRow: document.getElementById('diff-row'),
  issuesList: document.getElementById('issues-list'),
  suggestionBox: document.getElementById('suggestion-box'),
  suggestionHanzi: document.getElementById('suggestion-hanzi'),
  suggestionPinyin: document.getElementById('suggestion-pinyin'),
  btnTtsSuggestion: document.getElementById('btn-tts-suggestion'),

  mistakesSaveSection: document.getElementById('mistakes-save-section'),
  mistakesSaveList: document.getElementById('mistakes-save-list'),
  knowledgeCard: document.getElementById('knowledge-card'),
  vocabAnalysisList: document.getElementById('vocab-analysis-list'),
  patternAnalysisList: document.getElementById('pattern-analysis-list'),

  historyList: document.getElementById('history-list'),
  btnClearHistory: document.getElementById('btn-clear-history'),

  // Vocab Review View
  vocabFilterBtns: document.querySelectorAll('[data-vocab-filter]'),
  btnExportVocab: document.getElementById('btn-export-vocab'),
  btnImportVocab: document.getElementById('btn-import-vocab'),
  inputImportVocab: document.getElementById('input-import-vocab'),
  savedVocabList: document.getElementById('saved-vocab-list'),
  vocabPracticePanel: document.getElementById('vocab-practice-panel'),
  vpKindBadge: document.getElementById('vp-kind-badge'),
  vpHanzi: document.getElementById('vp-hanzi'),
  vpPinyin: document.getElementById('vp-pinyin'),
  vpNote: document.getElementById('vp-note'),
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
  btnSaveSettings: document.getElementById('btn-save-settings'),
};

let ttsRate = 1.0;
let timerInterval = null;
let recordSeconds = 0;
let activeTtsBtn = null;

let currentVocabFilter = 'all';
let selectedVocabId = null;
let selectedPatternKey = null;
let currentHintLevel = 0;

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
function updateTargetDisplay(meaningText = '') {
  const text = els.targetInput.value.trim();
  els.targetPinyin.textContent = text ? toPinyin(text) : '';
  els.targetMeaning.textContent = meaningText;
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
  const list = loadVocabRaw();
  const idx = list.findIndex((x) => x.id === item.id);
  const now = Date.now();
  if (idx >= 0 && !list[idx].deleted) {
    list[idx] = { ...list[idx], deleted: true, updatedAt: now };
    saveVocab(list);
    return false;
  }
  const entry = {
    id: item.id,
    kind: item.kind,
    hanzi: item.hanzi,
    pinyin: item.pinyin || toPinyin(item.hanzi),
    note: item.note || '',
    mastered: false,
    deleted: false,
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
    list[idx] = { ...list[idx], deleted: true, updatedAt: now };
    savePatterns(list);
    return false;
  }
  const entry = { key: pattern.key, passed: idx >= 0 ? Boolean(list[idx].passed) : false, deleted: false, ts: now, updatedAt: now };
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
      list.unshift({ key: p.key, passed: false, deleted: false, ts: now, updatedAt: now });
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
    info.innerHTML = `
      <div class="vocab-chip-hanzi">${v.hanzi}</div>
      <div class="vocab-chip-py">${v.pinyin}</div>
      <div class="vocab-chip-meta">${v.pos} · ${v.meaning}</div>
    `;

    const btn = document.createElement('button');
    btn.type = 'button';
    const saved = isVocabSaved(id);
    btn.className = `btn btn-secondary btn-xs btn-save-toggle ${saved ? 'saved' : ''}`;
    btn.textContent = saved ? 'Đã lưu ✓' : 'Lưu từ';
    btn.addEventListener('click', () => {
      const nowSaved = toggleSavedVocabItem({
        id,
        kind: 'vocab',
        hanzi: v.hanzi,
        pinyin: v.pinyin,
        note: `${v.pos} · ${v.meaning}`,
      });
      btn.classList.toggle('saved', nowSaved);
      btn.textContent = nowSaved ? 'Đã lưu ✓' : 'Lưu từ';
    });

    chip.append(info, btn);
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

  els.analysisModeBadge.textContent = result.mode === 'api' ? 'Chấm bằng AI / API' : 'Ước lượng cục bộ';
  els.spokenHanzi.textContent = result.spokenRaw || '(Không nhận được chữ)';
  els.spokenPinyin.textContent = result.spokenPinyin || '';

  els.scoreMatch.textContent = `${result.phoneticScore}%`;
  els.scoreMatch.className = `metric-value ${scoreClass(result.phoneticScore)}`;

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
        });
      } catch (err) {
        analysis = analyzeSpeechLocal(target, finalText);
        analysis.issues.unshift(`Không gọi được Grading API (${err.message}), đã chuyển sang ước lượng cục bộ.`);
      }
      els.micHint.textContent = 'Nói liên tục, bấm lại để dừng và phân tích.';
    } else {
      analysis = analyzeSpeechLocal(target, finalText);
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
      els.micLabel.textContent = 'Bấm để nói';
      els.micHint.textContent = 'Nói liên tục, bấm lại để dừng và phân tích.';
      stopTimer();
    }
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
    const item = loadVocab().find((x) => x.id === selectedVocabId);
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
        });
      } catch {
        result = analyzeSpeechLocal(item.hanzi, finalText);
      }
    } else {
      result = analyzeSpeechLocal(item.hanzi, finalText);
    }

    els.vpResultBox.classList.remove('hidden');
    els.vpSpoken.textContent = result.spokenRaw || '(Không rõ)';
    els.vpSpokenPy.textContent = result.spokenPinyin || '';
    els.vpScore.textContent = `${result.phoneticScore}%`;
    els.vpScore.className = `metric-value ${scoreClass(result.phoneticScore)}`;
    els.vpFeedback.textContent = result.issues.length
      ? result.issues.join(' ')
      : 'Phát âm chuẩn! Bạn có thể bấm "Đã thuộc".';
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

function renderSavedVocab() {
  const all = loadVocab();
  const filtered = all.filter((item) => currentVocabFilter === 'all' || item.kind === currentVocabFilter);

  if (!filtered.length) {
    els.savedVocabList.innerHTML = '<p class="empty-state">Chưa có mục nào trong bộ lọc này.</p>';
    els.vocabPracticePanel.classList.add('hidden');
    return;
  }

  els.savedVocabList.innerHTML = '';
  filtered.forEach((item) => {
    const card = document.createElement('div');
    card.className = `saved-item-card ${item.id === selectedVocabId ? 'selected' : ''} ${item.mastered ? 'mastered' : ''}`;

    const left = document.createElement('div');
    left.className = 'save-row-main';
    left.innerHTML = `
      <p class="save-row-title">${item.hanzi} <span class="vocab-chip-py">${item.pinyin}</span></p>
      <p class="save-row-sub">${item.note || ''}</p>
    `;

    const right = document.createElement('div');
    right.className = 'history-scores';
    const kindBadge = item.kind === 'mistake' ? 'Từ sai' : 'Từ vựng';
    right.innerHTML = `
      <span class="badge ${item.mastered ? 'badge-success' : 'badge-neutral'}">${item.mastered ? 'Đã thuộc' : kindBadge}</span>
    `;

    card.append(left, right);
    card.addEventListener('click', () => selectVocabItem(item.id));
    els.savedVocabList.appendChild(card);
  });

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
  els.vpKindBadge.textContent = item.kind === 'mistake' ? 'Từ sai cần ôn' : 'Từ vựng đã lưu';
  els.vpHanzi.textContent = item.hanzi;
  els.vpPinyin.textContent = item.pinyin;
  els.vpNote.textContent = item.note || '';
  els.btnVpMastered.textContent = item.mastered ? 'Bỏ đã thuộc' : 'Đã thuộc';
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
  saved.forEach((entry) => {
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
function toggleSettingsFields() {
  const isTtsApi = els.ttsProviderSelect.value === 'api';
  els.ttsVoiceField.classList.toggle('hidden', isTtsApi);
  els.ttsUrlField.classList.toggle('hidden', !isTtsApi);

  const isSttBackend = els.sttProviderSelect.value === 'mediarecorder';
  els.backendUrlField.classList.toggle('hidden', !isSttBackend);

  const isGradingApi = els.gradingModeSelect.value === 'api';
  els.gradingUrlField.classList.toggle('hidden', !isGradingApi);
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

  refreshChineseVoicesUI();
  toggleSettingsFields();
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
  updateTargetDisplay(foundIdx >= 0 ? SAMPLES[foundIdx].meaning : '');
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
    els.resultCard.classList.add('hidden');
    els.knowledgeCard.classList.add('hidden');
    stt.start();
  }
});

els.btnRetry.addEventListener('click', () => {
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
els.vocabFilterBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    currentVocabFilter = btn.dataset.vocabFilter;
    els.vocabFilterBtns.forEach((b) => b.classList.toggle('active', b === btn));
    renderSavedVocab();
  });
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
    item.deleted = true;
    item.updatedAt = Date.now();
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
    entry.deleted = true;
    entry.updatedAt = Date.now();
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
els.btnSettings.addEventListener('click', () => {
  syncSettingsUI();
  els.settingsDialog.showModal();
});
els.btnCloseSettings.addEventListener('click', () => els.settingsDialog.close());
els.ttsProviderSelect.addEventListener('change', toggleSettingsFields);
els.sttProviderSelect.addEventListener('change', toggleSettingsFields);
els.gradingModeSelect.addEventListener('change', toggleSettingsFields);

els.btnSaveSettings.addEventListener('click', () => {
  const nextSettings = {
    ttsProvider: els.ttsProviderSelect.value,
    ttsVoiceURI: els.ttsVoiceSelect.value,
    ttsEndpointUrl: els.ttsEndpointInput.value.trim(),
    providerType: els.sttProviderSelect.value,
    endpointUrl: els.sttEndpointInput.value.trim(),
    gradingMode: els.gradingModeSelect.value,
    gradingEndpointUrl: els.gradingEndpointInput.value.trim(),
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
      vocabStt.configure({ providerType: safeSettings.providerType, endpointUrl: safeSettings.endpointUrl });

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

// Init: always render app shell first before async auth/cloud sync
try {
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
