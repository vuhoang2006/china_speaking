/**
 * Pinyin conversion + Syllable-level Phonetic Diagnostics & LLM/API Speech Analyzer
 * Supports seamless toneless/joined Pinyin normalization (e.g. "tingshuo" -> "ting shuo")
 * and ignores stray ASCII characters when comparing against Hanzi.
 */

const PUNCT_REGEX = /[\s\p{P}\p{S}]/gu;
const CJK_CHAR_REGEX = /[\u4e00-\u9fff]/;

const INITIALS = [
  'zh', 'ch', 'sh',
  'b', 'p', 'm', 'f', 'd', 't', 'n', 'l',
  'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's', 'y', 'w',
];

// Valid Mandarin finals for greedy syllable splitting on joined Pinyin (e.g. "tingshuo")
const VALID_FINALS = new Set([
  'a', 'o', 'e', 'i', 'u', 'v', 'ü', 'er',
  'ai', 'ei', 'ui', 'ao', 'ou', 'iu', 'ie', 've', 'üe',
  'an', 'en', 'in', 'un', 'vn', 'ün',
  'ang', 'eng', 'ing', 'ong',
  'ia', 'iao', 'ian', 'iang', 'iong',
  'ua', 'uo', 'uai', 'uan', 'uang', 'ueng',
  'van', 'üan',
]);

const ASPIRATION_PAIRS = new Map([
  ['b', 'p'], ['p', 'b'],
  ['d', 't'], ['t', 'd'],
  ['g', 'k'], ['k', 'g'],
  ['j', 'q'], ['q', 'j'],
  ['zh', 'ch'], ['ch', 'zh'],
  ['z', 'c'], ['c', 'z'],
]);

const ASPIRATED = new Set(['p', 't', 'k', 'q', 'ch', 'c']);
const RETROFLEX = new Set(['zh', 'ch', 'sh', 'r']);
const DENTAL = new Set(['z', 'c', 's']);
const PALATAL = new Set(['j', 'q', 'x']);
const VELAR = new Set(['g', 'k', 'h']);
const LABIAL = new Set(['b', 'p', 'm', 'f']);

const TONE_DESC = {
  1: 'thanh 1 (cao, đều, kéo dài ngang)',
  2: 'thanh 2 (đi lên dứt khoát từ trung lên cao)',
  3: 'thanh 3 (hạ xuống thấp rồi hơi luyến lên)',
  4: 'thanh 4 (rơi mạnh, dứt khoát từ cao xuống thấp)',
  5: 'thanh nhẹ (đọc ngắn, nhẹ, không nhấn)',
};

const TONE_MARK_MAP = new Map([
  ['ā', ['a', 1]], ['á', ['a', 2]], ['ǎ', ['a', 3]], ['à', ['a', 4]],
  ['ē', ['e', 1]], ['é', ['e', 2]], ['ě', ['e', 3]], ['è', ['e', 4]],
  ['ī', ['i', 1]], ['í', ['i', 2]], ['ǐ', ['i', 3]], ['ì', ['i', 4]],
  ['ō', ['o', 1]], ['ó', ['o', 2]], ['ǒ', ['o', 3]], ['ò', ['o', 4]],
  ['ū', ['u', 1]], ['ú', ['u', 2]], ['ǔ', ['u', 3]], ['ù', ['u', 4]],
  ['ǖ', ['ü', 1]], ['ǘ', ['ü', 2]], ['ǚ', ['ü', 3]], ['ǜ', ['ü', 4]],
]);

export function stripPunctuation(text) {
  return (text || '').replace(PUNCT_REGEX, '').trim();
}

export function stripToneMarks(pinyinStr) {
  let tone = null;
  let plain = '';
  for (const ch of (pinyinStr || '').toLowerCase()) {
    if (TONE_MARK_MAP.has(ch)) {
      const [base, t] = TONE_MARK_MAP.get(ch);
      plain += base;
      tone = t;
    } else if (/[1-5]/.test(ch)) {
      tone = Number(ch);
    } else {
      plain += ch;
    }
  }
  return { plain, tone };
}

/**
 * Normalize joined/toneless Pinyin runs (e.g. "tingshuo" -> ["ting", "shuo"])
 */
export function splitPinyinRun(rawRun) {
  const { plain } = stripToneMarks(rawRun.replace(/[^a-zA-ZüÜāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ1-5]/g, ''));
  if (!plain) return [];

  const syllables = [];
  let idx = 0;
  while (idx < plain.length) {
    // Skip trailing/inline digits
    if (/[1-5]/.test(plain[idx])) {
      idx++;
      continue;
    }

    let matched = null;
    // Try longest valid Mandarin syllable (up to 6 chars, e.g. zhuang, chuang, shuang)
    const maxSlice = Math.min(6, plain.length - idx);
    for (let len = maxSlice; len >= 1; len--) {
      const cand = plain.slice(idx, idx + len);
      const init = INITIALS.find((i) => cand.startsWith(i)) || '';
      const fin = init ? cand.slice(init.length) : cand;
      if (VALID_FINALS.has(fin)) {
        // Guard against splitting e.g. "xinan" wrongly if "n" belongs to next syllable
        const rest = plain.slice(idx + len);
        if (rest.length > 0 && rest.length <= 1 && !VALID_FINALS.has(rest)) {
          continue;
        }
        matched = { cand, init, fin };
        break;
      }
    }

    if (matched) {
      syllables.push({
        char: matched.cand,
        toned: matched.cand,
        plain: matched.cand,
        initial: matched.init,
        final: matched.fin,
        tone: null, // toneless input
        isPinyinToken: true,
      });
      idx += matched.cand.length;
    } else {
      // Unrecognized Latin char -> ignore rather than penalizing Hanzi alignment
      idx++;
    }
  }
  return syllables;
}

export function toPinyin(text) {
  if (!text || !text.trim()) return '';
  if (window.pinyinPro?.pinyin) {
    return window.pinyinPro.pinyin(text, { toneType: 'symbol', type: 'string', nonZh: 'consecutive' });
  }
  return '';
}

/**
 * 4-tier continuous 0-100 rating:
 * 0-50: Chưa ổn | 51-75: Hơi bập bẹ | 76-90: Tạm ổn | 91-100: Phát âm ok
 */
export function getScoreTier(score) {
  const s = Math.max(0, Math.min(100, Math.round(score)));
  if (s >= 91) return { label: 'Phát âm ok', tone: 'good' };
  if (s >= 76) return { label: 'Tạm ổn', tone: 'good' };
  if (s >= 51) return { label: 'Hơi bập bẹ', tone: 'mid' };
  return { label: 'Chưa ổn', tone: 'low' };
}

function getHanziSyllableParts(chars) {
  if (!chars.length) return [];
  const text = chars.join('');
  if (window.pinyinPro?.pinyin) {
    const toned = window.pinyinPro.pinyin(text, { toneType: 'symbol', type: 'array' });
    const numToned = window.pinyinPro.pinyin(text, { toneType: 'num', type: 'array' });
    const plain = window.pinyinPro.pinyin(text, { toneType: 'none', type: 'array' });

    return chars.map((ch, idx) => {
      const p = (plain[idx] || '').toLowerCase();
      const numStr = numToned[idx] || '';
      const toneMatch = numStr.match(/[1-5]$/);
      const tone = toneMatch ? Number(toneMatch[0]) : 5;
      const initial = INITIALS.find((init) => p.startsWith(init)) || '';
      const final = initial ? p.slice(initial.length) : p;
      return { char: ch, toned: toned[idx] || '', plain: p, initial, final, tone, isPinyinToken: false };
    });
  }

  return chars.map((ch) => ({
    char: ch, toned: '', plain: '', initial: '', final: '', tone: 5, isPinyinToken: false,
  }));
}

/**
 * Extract normalized syllable units from mixed Hanzi + Pinyin text, ignoring stray ASCII/digits/punctuation.
 */
function extractNormalizedUnits(rawText) {
  const cleaned = stripPunctuation(rawText);
  const hanziOnly = [...cleaned].filter((c) => CJK_CHAR_REGEX.test(c));
  if (hanziOnly.length > 0) {
    // When Hanzi is present, ignore stray Latin/ASCII characters so they never penalize Hanzi matching
    return getHanziSyllableParts(hanziOnly);
  }
  // If user/STT provided pure Pinyin (e.g. "tingshuo" or "ni hao"), normalize into syllable units
  const parts = cleaned.split(/\s+/).filter(Boolean);
  const units = [];
  for (const p of parts) {
    units.push(...splitPinyinRun(p));
  }
  return units;
}

function articulateTip(initial, final) {
  if (RETROFLEX.has(initial)) return `Âm "${initial}" uốn đầu lưỡi lên sát ngạc cứng`;
  if (DENTAL.has(initial)) return `Âm "${initial}" đặt đầu lưỡi thẳng chạm mặt sau răng cửa trên`;
  if (PALATAL.has(initial)) return `Âm "${initial}" nâng mặt lưỡi sát ngạc cứng, khóe miệng hơi kéo ngang`;
  if (VELAR.has(initial)) return `Âm "${initial}" nâng cuống lưỡi chạm ngạc mềm`;
  if (LABIAL.has(initial)) {
    return initial === 'f'
      ? 'Âm "f" răng trên chạm nhẹ môi dưới thổi hơi'
      : `Âm "${initial}" khép hai môi rồi bật ra`;
  }
  if (final.includes('ü') || final.includes('v') || (PALATAL.has(initial) && final.startsWith('u'))) {
    return 'Khẩu hình tròn môi nhỏ cho vần "ü"';
  }
  return 'Giữ khẩu hình rõ và mở đúng độ rộng vận mẫu';
}

function buildSyllableDiagnostic(tPart, sPart, type) {
  if (type === 'missing') {
    return {
      char: tPart.char,
      expectedPinyin: tPart.toned,
      actualChar: '',
      actualPinyin: '',
      toneNote: `Chưa đọc ${TONE_DESC[tPart.tone] || ''}`,
      aspirationNote: ASPIRATED.has(tPart.initial) ? `Cần bật hơi ở âm "${tPart.initial}"` : 'Không bật hơi',
      mouthNote: articulateTip(tPart.initial, tPart.final),
      fixTip: `Đọc rõ âm "${tPart.toned}" (${TONE_DESC[tPart.tone]}).`,
    };
  }

  const toneKnown = sPart.tone !== null && tPart.tone !== null;
  const toneDiff = toneKnown && tPart.tone !== sPart.tone;
  const aspPair = ASPIRATION_PAIRS.get(tPart.initial) === sPart.initial;
  const retroVsDental =
    (RETROFLEX.has(tPart.initial) && DENTAL.has(sPart.initial)) ||
    (DENTAL.has(tPart.initial) && RETROFLEX.has(sPart.initial));

  const toneNote = !toneKnown
    ? `Cần đọc đúng ${TONE_DESC[tPart.tone] || ''}`
    : toneDiff
      ? `Lệch từ thanh ${sPart.tone} sang thanh ${tPart.tone} (${TONE_DESC[tPart.tone]})`
      : `Đúng thanh ${tPart.tone}`;

  let aspirationNote = 'Đúng độ bật hơi';
  if (aspPair) {
    aspirationNote = ASPIRATED.has(tPart.initial)
      ? `Thiếu bật hơi: "${tPart.initial}" phải đẩy luồng hơi mạnh hơn "${sPart.initial}"`
      : `Bật hơi dư: "${tPart.initial}" không bật hơi như "${sPart.initial}"`;
  } else if (tPart.initial !== sPart.initial && ASPIRATED.has(tPart.initial)) {
    aspirationNote = `Lưu ý bật hơi rõ âm "${tPart.initial}"`;
  }

  let mouthNote = articulateTip(tPart.initial, tPart.final);
  if (retroVsDental) {
    mouthNote = RETROFLEX.has(tPart.initial)
      ? `Nhầm âm đầu lưỡi thẳng "${sPart.initial}" → cần uốn đầu lưỡi lên cho "${tPart.initial}"`
      : `Nhầm âm uốn lưỡi "${sPart.initial}" → cần hạ đầu lưỡi chạm răng cho "${tPart.initial}"`;
  } else if (tPart.final !== sPart.final) {
    mouthNote += `; giữ đúng vần "${tPart.final}" (tránh trượt sang "${sPart.final}")`;
  }

  const fixParts = [];
  if (toneDiff) fixParts.push(`chỉnh về ${TONE_DESC[tPart.tone]}`);
  if (aspPair) fixParts.push(ASPIRATED.has(tPart.initial) ? `bật hơi mạnh âm "${tPart.initial}"` : `giữ hơi nhẹ ở "${tPart.initial}"`);
  if (retroVsDental || tPart.initial !== sPart.initial || tPart.final !== sPart.final) {
    fixParts.push(mouthNote.toLowerCase());
  }

  return {
    char: tPart.char,
    expectedPinyin: tPart.toned,
    actualChar: sPart.char,
    actualPinyin: sPart.toned,
    toneNote,
    aspirationNote,
    mouthNote,
    fixTip: fixParts.length
      ? `Sửa "${tPart.char}" (${tPart.toned}): ${fixParts.join(', ')}.`
      : `Đồng âm khác chữ ("${sPart.char}" → "${tPart.char}"), kiểm tra ngữ cảnh.`,
  };
}

function syllableSimilarity(a, b) {
  if (a.char === b.char) return 1;
  if (!a.plain || !b.plain) return 0;

  // Exact normalized Pinyin match (e.g. "ting" vs "听")
  if (a.plain === b.plain && (a.tone === null || b.tone === null)) {
    return 0.92;
  }

  let initialScore = 0;
  if (a.initial === b.initial && a.initial !== '') {
    initialScore = 0.34;
  } else if (a.initial === '' && b.initial === '') {
    initialScore = 0.20;
  } else if (ASPIRATION_PAIRS.get(a.initial) === b.initial) {
    initialScore = 0.16;
  } else if (
    (RETROFLEX.has(a.initial) && DENTAL.has(b.initial)) ||
    (DENTAL.has(a.initial) && RETROFLEX.has(b.initial))
  ) {
    initialScore = 0.14;
  }

  let finalScore = 0;
  if (a.final === b.final) {
    finalScore = 0.38;
  } else if (a.final && b.final && (initialScore > 0 || (a.final.length >= 2 && b.final.length >= 2))) {
    const overlap = [...a.final].filter((c) => b.final.includes(c)).length;
    const maxF = Math.max(a.final.length, b.final.length);
    if (overlap / maxF >= 0.5) {
      finalScore = 0.22 * (overlap / maxF);
    }
  }

  // Require at least a valid initial or final similarity before awarding tone similarity
  if (initialScore === 0 && finalScore < 0.18) {
    return 0;
  }

  let toneScore = 0;
  if (a.tone !== null && b.tone !== null) {
    if (a.tone === b.tone) {
      toneScore = 0.22;
    } else if ((a.tone === 2 && b.tone === 3) || (a.tone === 3 && b.tone === 2)) {
      toneScore = 0.08;
    }
  } else {
    toneScore = 0.14;
  }

  const total = initialScore + finalScore + toneScore;
  return total >= 0.32 ? Math.min(0.94, total) : 0;
}

function alignSyllables(targetParts, spokenParts) {
  const m = targetParts.length;
  const n = spokenParts.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const sim = syllableSimilarity(targetParts[i - 1], spokenParts[j - 1]);
      const isExactOrPinyinMatch =
        targetParts[i - 1].char === spokenParts[j - 1].char ||
        (spokenParts[j - 1].isPinyinToken && targetParts[i - 1].plain === spokenParts[j - 1].plain);
      const subCost = isExactOrPinyinMatch ? 0 : 1 - sim * 0.72;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + subCost);
    }
  }

  const tokens = [];
  let i = m;
  let j = n;
  let simSum = 0;
  let matchedCount = 0;

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const t = targetParts[i - 1];
      const s = spokenParts[j - 1];
      const sim = syllableSimilarity(t, s);
      const isExactOrPinyinMatch =
        t.char === s.char || (s.isPinyinToken && t.plain === s.plain);
      const subCost = isExactOrPinyinMatch ? 0 : 1 - sim * 0.72;

      if (Math.abs(dp[i][j] - (dp[i - 1][j - 1] + subCost)) < 1e-6) {
        const contrib = t.char === s.char ? 1 : sim;
        if (contrib > 0) {
          simSum += contrib;
          matchedCount++;
        }
        tokens.push({
          type: isExactOrPinyinMatch ? 'ok' : 'wrong',
          char: isExactOrPinyinMatch ? t.char : s.char,
          expected: t.char,
          tPart: t,
          sPart: s,
        });
        i--;
        j--;
        continue;
      }
    }
    if (i > 0 && Math.abs(dp[i][j] - (dp[i - 1][j] + 1)) < 1e-6) {
      tokens.push({ type: 'missing', char: targetParts[i - 1].char, expected: targetParts[i - 1].char, tPart: targetParts[i - 1] });
      i--;
    } else {
      tokens.push({ type: 'extra', char: spokenParts[j - 1].char, sPart: spokenParts[j - 1] });
      j--;
    }
  }

  return { tokens: tokens.reverse(), simSum, matchedCount };
}

const NEGATIONS = ['没有', '没', '不是', '不', '别'];

export function analyzeSpeechLocal(targetRaw, spokenRaw, sttProvider = 'webspeech') {
  const targetParts = extractNormalizedUnits(targetRaw);
  const spokenParts = extractNormalizedUnits(spokenRaw);
  const spokenPinyin = toPinyin(spokenRaw);
  const isWebSpeech = sttProvider === 'webspeech';

  if (!spokenParts.length) {
    return {
      mode: 'local',
      isWebSpeechEstimate: isWebSpeech,
      spokenRaw,
      spokenPinyin: '',
      phoneticScore: 0,
      tier: { label: 'Chưa ổn', tone: 'low' },
      grammarScore: null,
      meaningLabel: 'Chưa nhận diện được lời nói',
      meaningTone: 'low',
      diffTokens: targetParts.map((p) => ({ type: 'missing', char: p.char, expected: p.char })),
      syllableDiagnostics: [],
      issues: ['Chưa thu được giọng nói tiếng Trung. Hãy thử nói rõ và gần micro hơn.'],
      mistakeItems: [],
      suggestion: targetRaw.trim(),
      suggestionPinyin: toPinyin(targetRaw),
    };
  }

  if (!targetParts.length) {
    return {
      mode: 'local',
      isWebSpeechEstimate: isWebSpeech,
      spokenRaw,
      spokenPinyin,
      phoneticScore: 100,
      tier: getScoreTier(100),
      grammarScore: null,
      meaningLabel: 'Nói tự do (cần API để chấm ngữ pháp)',
      meaningTone: 'good',
      diffTokens: spokenParts.map((p) => ({ type: 'ok', char: p.char })),
      syllableDiagnostics: [],
      issues: [],
      mistakeItems: [],
      suggestion: '',
      suggestionPinyin: '',
    };
  }

  const { tokens, simSum, matchedCount } = alignSyllables(targetParts, spokenParts);
  const maxLen = Math.max(targetParts.length, spokenParts.length, 1);
  const lengthRatio = Math.min(targetParts.length, spokenParts.length) / maxLen;
  const rawScore =
    matchedCount === 0 || simSum === 0
      ? 0
      : (simSum / maxLen) * 85 + lengthRatio * 15 * (simSum / Math.max(targetParts.length, 1));
  const phoneticScore = Math.max(0, Math.min(100, Math.round(rawScore)));
  const tier = getScoreTier(phoneticScore);

  const issues = [];
  const mistakeItems = [];
  const syllableDiagnostics = [];
  const missingChars = [];
  const extraChars = [];

  for (const tok of tokens) {
    if (tok.type === 'wrong') {
      const diag = buildSyllableDiagnostic(tok.tPart, tok.sPart, 'wrong');
      syllableDiagnostics.push(diag);
      // Guard: only save valid Hanzi characters to mistakeItems (block stray ASCII)
      if (CJK_CHAR_REGEX.test(tok.tPart.char)) {
        mistakeItems.push({
          id: `syllable_${tok.tPart.char}_${tok.sPart.char}`,
          kind: 'mistake',
          hanzi: tok.tPart.char,
          pinyin: tok.tPart.toned,
          note: diag.fixTip,
        });
      }
    } else if (tok.type === 'missing') {
      missingChars.push(tok.char);
      const diag = buildSyllableDiagnostic(tok.tPart, null, 'missing');
      syllableDiagnostics.push(diag);
      if (CJK_CHAR_REGEX.test(tok.tPart.char)) {
        mistakeItems.push({
          id: `miss_${tok.char}`,
          kind: 'mistake',
          hanzi: tok.char,
          pinyin: tok.tPart?.toned || toPinyin(tok.char),
          note: diag.fixTip,
        });
      }
    } else if (tok.type === 'extra') {
      if (CJK_CHAR_REGEX.test(tok.char)) {
        extraChars.push(tok.char);
      }
    }
  }

  if (missingChars.length) {
    issues.push(`Thiếu âm tiết: ${missingChars.slice(0, 5).map((c) => `"${c}"`).join(', ')}.`);
  }
  if (extraChars.length) {
    issues.push(`Dư âm tiết: "${extraChars.slice(0, 5).join('')}${extraChars.length > 5 ? '...' : ''}".`);
  }

  const targetClean = stripPunctuation(targetRaw);
  const spokenClean = stripPunctuation(spokenRaw);
  const targetHasNeg = NEGATIONS.some((n) => targetClean.includes(n));
  const spokenHasNeg = NEGATIONS.some((n) => spokenClean.includes(n));
  if (targetHasNeg !== spokenHasNeg) {
    issues.push('Đảo ngược nghĩa khẳng định / phủ định (不 / 没) so với câu mẫu.');
  }

  const meaningLabel =
    phoneticScore >= 91 ? 'Phát âm ok · Sát câu mẫu'
      : phoneticScore >= 76 ? 'Tạm ổn · Gần khớp câu mẫu'
        : phoneticScore >= 51 ? 'Hơi bập bẹ · Cần chỉnh thêm âm tiết'
          : 'Chưa ổn · Lệch nhiều so với câu mẫu';

  const uniqueMistakes = [];
  const seenMistakeIds = new Set();
  for (const m of mistakeItems) {
    if (!seenMistakeIds.has(m.id)) {
      seenMistakeIds.add(m.id);
      uniqueMistakes.push(m);
    }
  }

  const hasSandhiContext = targetParts.some((p, idx) =>
    p.char === '不' || p.char === '一' || (idx > 0 && p.tone === 3 && targetParts[idx - 1].tone === 3)
  );
  const webSpeechNote =
    isWebSpeech && matchedCount > 0
      ? hasSandhiContext
        ? 'Nhắc nhanh: Từ khớp do Web Speech tự chuẩn hóa theo ngữ cảnh (biến điệu/đồng âm) — hãy tự đối chiếu lại thanh điệu khi đọc.'
        : 'Nhắc nhanh: Từ khớp do Web Speech tự chuẩn hóa theo ngữ cảnh (đồng âm) — hãy tự đối chiếu thanh điệu thực tế.'
      : '';

  return {
    mode: 'local',
    isWebSpeechEstimate: isWebSpeech,
    webSpeechNote,
    spokenRaw,
    spokenPinyin,
    phoneticScore,
    tier,
    grammarScore: null,
    meaningLabel,
    meaningTone: tier.tone,
    diffTokens: tokens,
    syllableDiagnostics,
    issues,
    mistakeItems: uniqueMistakes,
    suggestion: phoneticScore < 100 || issues.length > 0 ? targetRaw.trim() : '',
    suggestionPinyin: phoneticScore < 100 || issues.length > 0 ? toPinyin(targetRaw) : '',
  };
}

export async function analyzeSpeechWithApi({ endpointUrl, targetRaw, spokenRaw, audioBlob = null, sttProvider = 'webspeech' }) {
  const localFallback = analyzeSpeechLocal(targetRaw, spokenRaw, sttProvider);
  if (!endpointUrl) return localFallback;

  let audioBase64 = null;
  if (audioBlob) {
    audioBase64 = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(audioBlob);
    });
  }

  const res = await fetch(endpointUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      target: targetRaw,
      targetPinyin: toPinyin(targetRaw),
      spoken: spokenRaw,
      spokenPinyin: toPinyin(spokenRaw),
      audioBase64,
    }),
  });

  if (!res.ok) throw new Error(`Grading API HTTP ${res.status}`);

  const data = await res.json();
  const phoneticScore = typeof data.phoneticScore === 'number' ? Math.round(data.phoneticScore) : localFallback.phoneticScore;
  const tier = getScoreTier(phoneticScore);
  const suggestion = (data.suggestion ?? localFallback.suggestion).trim();

  return {
    mode: 'api',
    isWebSpeechEstimate: false,
    spokenRaw,
    spokenPinyin: localFallback.spokenPinyin,
    phoneticScore,
    tier,
    grammarScore: typeof data.grammarScore === 'number' ? Math.round(data.grammarScore) : null,
    meaningLabel: data.meaningLabel || localFallback.meaningLabel,
    meaningTone: data.meaningTone || tier.tone,
    diffTokens: localFallback.diffTokens,
    syllableDiagnostics: localFallback.syllableDiagnostics,
    issues: Array.isArray(data.issues) && data.issues.length ? data.issues : localFallback.issues,
    mistakeItems: localFallback.mistakeItems,
    suggestion,
    suggestionPinyin: suggestion ? toPinyin(suggestion) : '',
  };
}
