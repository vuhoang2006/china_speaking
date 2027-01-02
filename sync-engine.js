/**
 * Firebase Auth (Google Sign-In) + Firestore Sync Engine
 * Keeps localStorage as offline cache and merges 4 data groups under users/{uid}/data/*
 */

import { suggestTopicForVocab } from './chinese-knowledge.js';

const FIREBASE_VERSION = '10.14.1';
const MAX_HISTORY = 20;

function itemTimestamp(item) {
  return Number(item?.updatedAt ?? item?.deletedAt ?? item?.ts ?? 0) || 0;
}

function toLocalDateStr(ts) {
  const d = new Date(ts || Date.now());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function safeArray(val) {
  return Array.isArray(val) ? val.filter((x) => x && typeof x === 'object') : [];
}

function normalizeVocabItem(item) {
  const ts = item.ts || item.updatedAt || Date.now();
  const updatedAt = itemTimestamp(item) || ts;
  const deleted = Boolean(item.deleted || (item.deletedAt && item.deletedAt >= updatedAt));
  const suggested = suggestTopicForVocab(item.hanzi, item.note, '');
  return {
    ...item,
    type: item.type || ([...(item.hanzi || '')].length > 1 ? 'compound' : 'single'),
    parts: Array.isArray(item.parts) ? item.parts : [],
    topicId: item.topicId || suggested.topicId,
    topicName: item.topicName || suggested.topicName,
    wrongCount: Number(item.wrongCount ?? (item.kind === 'mistake' ? 1 : 0)) || 0,
    reviewCount: Number(item.reviewCount ?? 0) || 0,
    lastScore: typeof item.lastScore === 'number' ? item.lastScore : null,
    date: item.date || toLocalDateStr(ts),
    ts,
    updatedAt,
    deleted,
    deletedAt: deleted ? (item.deletedAt || updatedAt) : null,
  };
}

function normalizePatternItem(item) {
  const ts = item.ts || item.updatedAt || Date.now();
  const updatedAt = itemTimestamp(item) || ts;
  const deleted = Boolean(item.deleted || (item.deletedAt && item.deletedAt >= updatedAt));
  return {
    ...item,
    date: item.date || toLocalDateStr(ts),
    passed: Boolean(item.passed),
    ts,
    updatedAt,
    deleted,
    deletedAt: deleted ? (item.deletedAt || updatedAt) : null,
  };
}

function mergeByKey(localList, remoteList, keyFn, extraMergeFn = null) {
  const map = new Map();
  for (const item of safeArray(remoteList)) {
    const k = keyFn(item);
    if (k) map.set(k, item);
  }
  for (const item of safeArray(localList)) {
    const k = keyFn(item);
    if (!k) continue;
    const existing = map.get(k);
    if (!existing) {
      map.set(k, item);
    } else {
      const winner = itemTimestamp(item) >= itemTimestamp(existing) ? item : existing;
      const merged = extraMergeFn ? extraMergeFn(existing, item, winner) : winner;
      map.set(k, merged);
    }
  }
  return Array.from(map.values()).sort((a, b) => itemTimestamp(b) - itemTimestamp(a));
}

export class SyncEngine {
  constructor({ getLocalState, applyMergedState, onAuthChange, onStatusChange } = {}) {
    this.getLocalState = getLocalState;
    this.applyMergedState = applyMergedState;
    this.onAuthChange = onAuthChange || (() => {});
    this.onStatusChange = onStatusChange || (() => {});

    this.auth = null;
    this.db = null;
    this.sdk = null;
    this.user = null;
    this.configured = false;
    this.syncing = false;
    this.debounceTimer = null;
  }

  async init() {
    if (!navigator.onLine) {
      this.onStatusChange('offline', 'Offline');
    }

    window.addEventListener('online', () => {
      if (this.user) this.syncNow();
    });
    window.addEventListener('offline', () => {
      this.onStatusChange('offline', 'Offline');
    });

    let firebaseConfig = null;
    try {
      const mod = await import('./firebase-config.js');
      firebaseConfig = mod.firebaseConfig;
    } catch {
      this.configured = false;
      this.onStatusChange('offline', 'Offline (chưa có config)');
      return false;
    }

    if (!firebaseConfig?.apiKey || firebaseConfig.apiKey === 'YOUR_API_KEY') {
      this.configured = false;
      this.onStatusChange('offline', 'Offline');
      return false;
    }

    try {
      const [appMod, authMod, fsMod] = await Promise.all([
        import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-app.js`),
        import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-auth.js`),
        import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-firestore.js`),
      ]);

      const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(firebaseConfig);
      this.auth = authMod.getAuth(app);
      this.db = fsMod.getFirestore(app);
      this.sdk = { authMod, fsMod };
      this.configured = true;

      // Safely resolve any pending mobile OAuth redirect result without blocking UI
      try {
        await authMod.getRedirectResult(this.auth);
      } catch (redirectErr) {
        this.onStatusChange('offline', `Offline (${redirectErr?.code || 'redirect'})`);
      }

      authMod.onAuthStateChanged(this.auth, async (user) => {
        try {
          this.user = user || null;
          this.onAuthChange(this.user);
          if (this.user) {
            await this.syncNow();
          } else {
            this.onStatusChange('offline', 'Offline');
          }
        } catch (err) {
          this.onStatusChange('error', `Lỗi đồng bộ: ${err?.message || 'unknown'}`);
        }
      });
      return true;
    } catch (err) {
      this.configured = false;
      this.onStatusChange('offline', `Offline (${err.message})`);
      return false;
    }
  }

  isConfigured() {
    return this.configured;
  }

  getUser() {
    return this.user;
  }

  async signIn() {
    if (!this.configured || !this.auth) {
      throw new Error('Firebase chưa sẵn sàng (kiểm tra firebase-config.js hoặc kết nối mạng).');
    }
    const { GoogleAuthProvider, signInWithPopup, signInWithRedirect } = this.sdk.authMod;
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(this.auth, provider);
    } catch (err) {
      if (err?.code === 'auth/popup-blocked') {
        await signInWithRedirect(this.auth, provider);
      } else {
        throw err;
      }
    }
  }

  async signOut() {
    if (!this.auth) return;
    clearTimeout(this.debounceTimer);
    await this.sdk.authMod.signOut(this.auth);
  }

  scheduleSync(delayMs = 1200) {
    if (!this.user || !navigator.onLine) return;
    clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.syncNow();
    }, delayMs);
  }

  async syncNow() {
    if (!this.user || !this.db || this.syncing) return;
    if (!navigator.onLine) {
      this.onStatusChange('offline', 'Offline');
      return;
    }

    this.syncing = true;
    this.onStatusChange('syncing', 'Đang đồng bộ');

    try {
      const { doc, getDoc, setDoc } = this.sdk.fsMod;
      const uid = this.user.uid;
      const local = this.getLocalState();

      const refs = {
        vocab: doc(this.db, 'users', uid, 'data', 'vocab'),
        patterns: doc(this.db, 'users', uid, 'data', 'patterns'),
        history: doc(this.db, 'users', uid, 'data', 'history'),
        settings: doc(this.db, 'users', uid, 'data', 'settings'),
      };

      const [vocabSnap, patternsSnap, historySnap, settingsSnap] = await Promise.all([
        getDoc(refs.vocab),
        getDoc(refs.patterns),
        getDoc(refs.history),
        getDoc(refs.settings),
      ]);

      const remoteVocab = vocabSnap.exists() ? vocabSnap.data() : { items: [], updatedAt: 0 };
      const remotePatterns = patternsSnap.exists() ? patternsSnap.data() : { items: [], updatedAt: 0 };
      const remoteHistory = historySnap.exists() ? historySnap.data() : { items: [], updatedAt: 0 };
      const remoteSettings = settingsSnap.exists() ? settingsSnap.data() : { value: null, updatedAt: 0 };

      const now = Date.now();

      // 1. Merge vocab (keep active + tombstoned items by updatedAt/deletedAt, preserve type/parts/topic/date)
      const mergedVocabAll = mergeByKey(
        safeArray(local?.vocab).map(normalizeVocabItem),
        safeArray(remoteVocab?.items).map(normalizeVocabItem),
        (x) => x.id,
        (a, b, winner) => normalizeVocabItem({
          ...winner,
          parts: winner.parts?.length ? winner.parts : (a.parts?.length ? a.parts : b.parts || []),
          topicId: winner.topicId || a.topicId || b.topicId,
          topicName: winner.topicName || a.topicName || b.topicName,
          wrongCount: Math.max(Number(a.wrongCount || 0), Number(b.wrongCount || 0)),
          reviewCount: Math.max(Number(a.reviewCount || 0), Number(b.reviewCount || 0)),
        })
      );

      // 2. Merge patterns (keep passed=true if passed on either device, preserve updatedAt/deletedAt/date)
      const mergedPatterns = mergeByKey(
        safeArray(local?.patterns).map(normalizePatternItem),
        safeArray(remotePatterns?.items).map(normalizePatternItem),
        (x) => x.key,
        (a, b, winner) => normalizePatternItem({ ...winner, passed: Boolean(a.passed || b.passed) })
      );

      // 3. Merge history (dedupe by ts+target+spoken, keep latest 20)
      const mergedHistory = mergeByKey(
        local?.history,
        remoteHistory?.items,
        (x) => `${x.ts || 0}_${x.target || ''}_${x.spoken || ''}`
      ).slice(0, MAX_HISTORY);

      // 4. Merge settings by updatedAt
      const localSettings = local?.settings && typeof local.settings === 'object' ? local.settings : {};
      const localSettingsUpdated = Number(localSettings.updatedAt || 0);
      const remoteSettingsUpdated = Number(remoteSettings?.updatedAt || 0);
      const mergedSettings =
        remoteSettings?.value && typeof remoteSettings.value === 'object' && remoteSettingsUpdated > localSettingsUpdated
          ? { ...localSettings, ...remoteSettings.value, updatedAt: remoteSettingsUpdated }
          : { ...localSettings, updatedAt: localSettingsUpdated || now };

      // Apply merged state locally first (offline cache)
      try {
        this.applyMergedState({
          vocab: mergedVocabAll,
          patterns: mergedPatterns,
          history: mergedHistory,
          settings: mergedSettings,
        });
      } catch (applyErr) {
        console.error('applyMergedState error:', applyErr);
      }

      // Write merged state back to Firestore
      await Promise.all([
        setDoc(refs.vocab, { items: mergedVocabAll, updatedAt: now }),
        setDoc(refs.patterns, { items: mergedPatterns, updatedAt: now }),
        setDoc(refs.history, { items: mergedHistory, updatedAt: now }),
        setDoc(refs.settings, { value: mergedSettings, updatedAt: mergedSettings.updatedAt }),
      ]);

      this.onStatusChange('synced', 'Đã lưu cloud');
    } catch (err) {
      this.onStatusChange('error', `Lỗi đồng bộ: ${err.message}`);
    } finally {
      this.syncing = false;
    }
  }
}
