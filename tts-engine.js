/**
 * Pluggable Text-to-Speech Engine
 * - WebSpeechTTSProvider: prioritizes Natural/Neural/Online Chinese voices, lists voices, detects robotic fallback.
 * - ApiAudioTTSProvider: calls a configurable TTS API endpoint returning audio (Blob or JSON { audioUrl / audioBase64 }).
 */

const NATURAL_VOICE_HINTS = [
  'natural',
  'neural',
  'online',
  'xiaoxiao',
  'xiaoyi',
  'yunxi',
  'yunjian',
  'google',
  'wavenet',
  'studio',
];

export function isNaturalVoice(voice) {
  if (!voice) return false;
  const name = (voice.name || '').toLowerCase();
  if (NATURAL_VOICE_HINTS.some((hint) => name.includes(hint))) return true;
  // Remote/cloud voices in browsers are typically neural/natural compared to local OS SAPI voices
  return voice.localService === false;
}

export function getChineseVoices() {
  if (!('speechSynthesis' in window)) return [];
  const voices = window.speechSynthesis.getVoices() || [];
  const zhVoices = voices.filter((v) => (v.lang || '').toLowerCase().startsWith('zh'));

  // Sort: Natural/Neural first, then zh-CN, then alphabetical
  return zhVoices.sort((a, b) => {
    const aNat = isNaturalVoice(a) ? 1 : 0;
    const bNat = isNaturalVoice(b) ? 1 : 0;
    if (aNat !== bNat) return bNat - aNat;

    const aCn = (a.lang || '').toLowerCase() === 'zh-cn' ? 1 : 0;
    const bCn = (b.lang || '').toLowerCase() === 'zh-cn' ? 1 : 0;
    if (aCn !== bCn) return bCn - aCn;

    return (a.name || '').localeCompare(b.name || '');
  });
}

export class WebSpeechTTSProvider {
  constructor({ voiceURI = '', rate = 1.0, onStart, onEnd, onError } = {}) {
    this.voiceURI = voiceURI;
    this.rate = rate;
    this.onStart = onStart || (() => {});
    this.onEnd = onEnd || (() => {});
    this.onError = onError || (() => {});
  }

  speak(text, rateOverride = null) {
    if (!text || !('speechSynthesis' in window)) {
      this.onError('Trình duyệt không hỗ trợ Web Speech TTS.');
      return;
    }

    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'zh-CN';
    utter.rate = rateOverride ?? this.rate;

    const voices = getChineseVoices();
    const selected =
      (this.voiceURI && voices.find((v) => v.voiceURI === this.voiceURI)) || voices[0] || null;
    if (selected) {
      utter.voice = selected;
      utter.lang = selected.lang || 'zh-CN';
    }

    utter.onstart = () => this.onStart();
    utter.onend = () => this.onEnd();
    utter.onerror = (e) => this.onError(e?.error ? `Lỗi TTS: ${e.error}` : 'Lỗi phát âm mẫu.');
    window.speechSynthesis.speak(utter);
  }

  stop() {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.onEnd();
  }
}

export class ApiAudioTTSProvider {
  constructor({ endpointUrl = '', rate = 1.0, onStart, onEnd, onError } = {}) {
    this.endpointUrl = endpointUrl;
    this.rate = rate;
    this.onStart = onStart || (() => {});
    this.onEnd = onEnd || (() => {});
    this.onError = onError || (() => {});
    this.audio = null;
    this.objectUrl = null;
  }

  async speak(text, rateOverride = null) {
    if (!text) return;
    if (!this.endpointUrl) {
      this.onError('Chưa cấu hình TTS API Endpoint URL trong Cài đặt.');
      return;
    }

    this.stop();
    this.onStart();

    try {
      const res = await fetch(this.endpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          language: 'zh-CN',
          rate: rateOverride ?? this.rate,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const contentType = res.headers.get('content-type') || '';
      let src = '';
      if (contentType.includes('application/json')) {
        const data = await res.json();
        if (data.audioUrl) {
          src = data.audioUrl;
        } else if (data.audioBase64) {
          src = data.audioBase64.startsWith('data:')
            ? data.audioBase64
            : `data:audio/mpeg;base64,${data.audioBase64}`;
        } else {
          throw new Error('JSON không có audioUrl hoặc audioBase64');
        }
      } else {
        const blob = await res.blob();
        this.objectUrl = URL.createObjectURL(blob);
        src = this.objectUrl;
      }

      const audio = new Audio(src);
      audio.playbackRate = rateOverride ?? this.rate;
      audio.onended = () => {
        this._cleanup();
        this.onEnd();
      };
      audio.onerror = () => {
        this._cleanup();
        this.onError('Không phát được file audio từ TTS API.');
      };
      this.audio = audio;
      await audio.play();
    } catch (err) {
      this._cleanup();
      this.onError(`Lỗi TTS API: ${err.message}`);
    }
  }

  stop() {
    if (this.audio) {
      this.audio.pause();
      this.audio.currentTime = 0;
      this.audio = null;
    }
    this._cleanup();
    this.onEnd();
  }

  _cleanup() {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }
}

export class TTSEngine {
  constructor(options = {}) {
    this.options = options;
    this.providerType = options.providerType || 'webspeech';
    this.voiceURI = options.voiceURI || '';
    this.endpointUrl = options.endpointUrl || '';
    this.rate = options.rate ?? 1.0;
    this.provider = this._createProvider();
  }

  _createProvider() {
    const base = {
      rate: this.rate,
      onStart: this.options.onStart,
      onEnd: this.options.onEnd,
      onError: this.options.onError,
    };
    if (this.providerType === 'api') {
      return new ApiAudioTTSProvider({ ...base, endpointUrl: this.endpointUrl });
    }
    return new WebSpeechTTSProvider({ ...base, voiceURI: this.voiceURI });
  }

  configure({ providerType, voiceURI, endpointUrl, rate }) {
    this.stop();
    if (providerType !== undefined) this.providerType = providerType;
    if (voiceURI !== undefined) this.voiceURI = voiceURI;
    if (endpointUrl !== undefined) this.endpointUrl = endpointUrl;
    if (rate !== undefined) this.rate = rate;
    this.provider = this._createProvider();
  }

  speak(text, rateOverride = null) {
    return this.provider.speak(text, rateOverride);
  }

  stop() {
    this.provider.stop();
  }
}
