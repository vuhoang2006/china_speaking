/**
 * Pluggable Speech-to-Text Engine
 * - WebSpeechProvider: Continuous Chinese STT with automatic reconnect & segment concatenation.
 * - MediaRecorderBackendProvider: Records audio via MediaRecorder and POSTs to an STT backend.
 */

function mergeTranscriptParts(parts) {
  return parts
    .map((p) => (p || '').trim())
    .filter(Boolean)
    .join('');
}

export class WebSpeechProvider {
  constructor({ lang = 'zh-CN', onInterim, onFinal, onError, onStateChange } = {}) {
    this.lang = lang;
    this.onInterim = onInterim || (() => {});
    this.onFinal = onFinal || (() => {});
    this.onError = onError || (() => {});
    this.onStateChange = onStateChange || (() => {});

    this.recognition = null;
    this.shouldRecord = false;
    this.accumulatedFinal = '';
    this.instanceFinal = '';
    this.currentInterim = '';
    this.restartTimer = null;
  }

  static isSupported() {
    return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  start() {
    if (!WebSpeechProvider.isSupported()) {
      this.onError('Trình duyệt không hỗ trợ Web Speech API. Hãy dùng Chrome/Edge hoặc chuyển sang chế độ MediaRecorder Backend.');
      return false;
    }

    this.shouldRecord = true;
    this.accumulatedFinal = '';
    this.instanceFinal = '';
    this.currentInterim = '';
    this._startInstance();
    this.onStateChange('recording');
    return true;
  }

  _startInstance() {
    if (!this.shouldRecord) return;
    clearTimeout(this.restartTimer);

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SpeechRec();
    rec.lang = this.lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    this.instanceFinal = '';
    this.currentInterim = '';

    rec.onresult = (event) => {
      let finals = '';
      let interim = '';
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        const text = res[0]?.transcript || '';
        if (res.isFinal) {
          finals += text;
        } else {
          interim += text;
        }
      }
      this.instanceFinal = finals;
      this.currentInterim = interim;
      const liveText = mergeTranscriptParts([this.accumulatedFinal, this.instanceFinal, this.currentInterim]);
      this.onInterim(liveText);
    };

    rec.onerror = (event) => {
      const code = event.error;
      // Ignore benign silence/abort errors while continuous recording is active
      if ((code === 'no-speech' || code === 'aborted') && this.shouldRecord) {
        return;
      }
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        this.shouldRecord = false;
        this.onStateChange('idle');
        this.onError('Chưa được cấp quyền Micro. Vui lòng cho phép trình duyệt truy cập Micro.');
        return;
      }
      if (code === 'audio-capture') {
        this.shouldRecord = false;
        this.onStateChange('idle');
        this.onError('Không tìm thấy thiết bị Micro.');
        return;
      }
      this.onError(`Lỗi nhận diện giọng nói: ${code}`);
    };

    rec.onend = () => {
      // Commit whatever was recognized in this instance
      const segment = this.instanceFinal || this.currentInterim;
      if (segment) {
        this.accumulatedFinal = mergeTranscriptParts([this.accumulatedFinal, segment]);
      }
      this.instanceFinal = '';
      this.currentInterim = '';

      if (this.shouldRecord) {
        // Seamless auto-reconnect so long speech or pauses don't stop recording
        this.restartTimer = setTimeout(() => {
          this._startInstance();
        }, 120);
      } else {
        this.onStateChange('idle');
        this.onFinal(this.accumulatedFinal.trim());
      }
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch {
      if (this.shouldRecord) {
        this.restartTimer = setTimeout(() => this._startInstance(), 250);
      }
    }
  }

  stop() {
    if (!this.shouldRecord) return;
    this.shouldRecord = false;
    clearTimeout(this.restartTimer);

    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        const finalText = mergeTranscriptParts([this.accumulatedFinal, this.instanceFinal, this.currentInterim]);
        this.onStateChange('idle');
        this.onFinal(finalText.trim());
      }
    } else {
      const finalText = mergeTranscriptParts([this.accumulatedFinal, this.instanceFinal, this.currentInterim]);
      this.onStateChange('idle');
      this.onFinal(finalText.trim());
    }
  }
}

export class MediaRecorderBackendProvider {
  constructor({ endpointUrl = '', lang = 'zh-CN', onInterim, onFinal, onError, onStateChange } = {}) {
    this.endpointUrl = endpointUrl;
    this.lang = lang;
    this.onInterim = onInterim || (() => {});
    this.onFinal = onFinal || (() => {});
    this.onError = onError || (() => {});
    this.onStateChange = onStateChange || (() => {});

    this.mediaRecorder = null;
    this.stream = null;
    this.chunks = [];
    this.recording = false;
  }

  async start() {
    if (!this.endpointUrl) {
      this.onError('Chưa cấu hình STT Endpoint URL trong phần Cài đặt.');
      return false;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      this.onError('Trình duyệt không hỗ trợ MediaRecorder.');
      return false;
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((m) =>
        MediaRecorder.isTypeSupported(m)
      );
      this.chunks = [];
      this.mediaRecorder = mimeType
        ? new MediaRecorder(this.stream, { mimeType })
        : new MediaRecorder(this.stream);

      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) this.chunks.push(e.data);
      };

      this.mediaRecorder.onstop = async () => {
        this._cleanupStream();
        const blob = new Blob(this.chunks, { type: this.mediaRecorder.mimeType || 'audio/webm' });
        this.onStateChange('processing');
        this.onInterim('Đang gửi âm thanh tới STT backend...');

        try {
          const formData = new FormData();
          formData.append('audio', blob, 'speech.webm');
          formData.append('language', this.lang);

          const res = await fetch(this.endpointUrl, { method: 'POST', body: formData });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();
          this.onStateChange('idle');
          this.onFinal((data.text || '').trim(), blob);
        } catch (err) {
          this.onStateChange('idle');
          this.onError(`Lỗi gửi audio tới backend: ${err.message}`);
        }
      };

      this.mediaRecorder.start(500);
      this.recording = true;
      this.onStateChange('recording');
      this.onInterim('Đang ghi âm liên tục (MediaRecorder)...');
      return true;
    } catch (err) {
      this._cleanupStream();
      this.onStateChange('idle');
      this.onError(`Không thể mở Micro: ${err.message}`);
      return false;
    }
  }

  stop() {
    if (!this.recording || !this.mediaRecorder) return;
    this.recording = false;
    if (this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
  }

  _cleanupStream() {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
  }
}

export class STTEngine {
  constructor(options = {}) {
    this.options = options;
    this.providerType = options.providerType || 'webspeech';
    this.endpointUrl = options.endpointUrl || '';
    this.active = false;
    this.provider = this._createProvider();
  }

  _createProvider() {
    const callbacks = {
      lang: 'zh-CN',
      onInterim: this.options.onInterim,
      onFinal: (text, audioBlob = null) => {
        this.active = false;
        this.options.onFinal?.(text, audioBlob);
      },
      onError: (msg) => {
        this.active = false;
        this.options.onError?.(msg);
      },
      onStateChange: (state) => {
        this.active = state === 'recording';
        this.options.onStateChange?.(state);
      },
    };

    if (this.providerType === 'mediarecorder') {
      return new MediaRecorderBackendProvider({ ...callbacks, endpointUrl: this.endpointUrl });
    }
    return new WebSpeechProvider(callbacks);
  }

  configure({ providerType, endpointUrl }) {
    if (this.active) this.stop();
    this.providerType = providerType || 'webspeech';
    this.endpointUrl = endpointUrl || '';
    this.provider = this._createProvider();
  }

  async start() {
    const ok = await this.provider.start();
    if (ok) this.active = true;
    return ok;
  }

  stop() {
    this.active = false;
    this.provider.stop();
  }

  isRecording() {
    return this.active;
  }
}
