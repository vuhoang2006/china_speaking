import { STTEngine } from './stt-engine.js';
import { TTSEngine, getChineseVoices, isNaturalVoice } from './tts-engine.js';
import { analyzeSpeechLocal, analyzeSpeechWithApi, toPinyin } from './pinyin-analyzer.js';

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

  historyList: document.getElementById('history-list'),
  btnClearHistory: document.getElementById('btn-clear-history'),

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

function loadSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
  } catch {
    return [];
  }
}

function saveHistory(items) {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, MAX_HISTORY)));
}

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

// TTS Engine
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

  // Show warning if using browser TTS and only robotic/local voices exist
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
    });

    els.historyList.appendChild(row);
  });
}

function renderAnalysis(result) {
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

  // Diff tokens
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

  // Issues list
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

  // Suggestion
  if (result.suggestion) {
    els.suggestionBox.classList.remove('hidden');
    els.suggestionHanzi.textContent = result.suggestion;
    els.suggestionPinyin.textContent = result.suggestionPinyin;
  } else {
    els.suggestionBox.classList.add('hidden');
  }
}

// STT Engine setup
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

    renderAnalysis(analysis);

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

// Event Listeners
els.sampleSelect.addEventListener('change', (e) => {
  if (e.target.value === 'custom') {
    els.targetInput.value = '';
    els.targetInput.focus();
    updateTargetDisplay('');
  } else {
    selectSample(Number(e.target.value));
  }
  els.resultCard.classList.add('hidden');
});

els.btnRandom.addEventListener('click', () => {
  const current = Number(els.sampleSelect.value);
  let next = Math.floor(Math.random() * SAMPLES.length);
  if (SAMPLES.length > 1 && next === current) {
    next = (next + 1) % SAMPLES.length;
  }
  selectSample(next);
  els.resultCard.classList.add('hidden');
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

els.btnTts.addEventListener('click', () => {
  speakChinese(els.targetInput.value.trim(), els.btnTts);
});

els.btnTtsSuggestion.addEventListener('click', () => {
  speakChinese(els.suggestionHanzi.textContent.trim(), els.btnTtsSuggestion);
});

els.btnMic.addEventListener('click', () => {
  if (stt.isRecording()) {
    stt.stop();
  } else {
    els.resultCard.classList.add('hidden');
    stt.start();
  }
});

els.btnRetry.addEventListener('click', () => {
  els.resultCard.classList.add('hidden');
  els.liveTranscript.textContent = '';
  if (!stt.isRecording()) {
    stt.start();
  }
});

els.btnClearHistory.addEventListener('click', () => {
  localStorage.removeItem(HISTORY_KEY);
  renderHistory();
});

els.btnSettings.addEventListener('click', () => {
  syncSettingsUI();
  els.settingsDialog.showModal();
});

els.btnCloseSettings.addEventListener('click', () => {
  els.settingsDialog.close();
});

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
  };
  saveSettings(nextSettings);
  tts.configure({
    providerType: nextSettings.ttsProvider,
    voiceURI: nextSettings.ttsVoiceURI,
    endpointUrl: nextSettings.ttsEndpointUrl,
    rate: ttsRate,
  });
  stt.configure({
    providerType: nextSettings.providerType,
    endpointUrl: nextSettings.endpointUrl,
  });
  syncSettingsUI();
  els.settingsDialog.close();
});

// Init
if ('speechSynthesis' in window) {
  window.speechSynthesis.getVoices();
  window.speechSynthesis.addEventListener('voiceschanged', refreshChineseVoicesUI);
}
populateSamples();
renderHistory();
syncSettingsUI();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
  });
}
