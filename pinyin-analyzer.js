/**
 * Pinyin conversion + Phonetic (Initial/Final/Tone) & LLM/API Speech Analyzer
 */

const PUNCT_REGEX = /[\s\p{P}\p{S}]/gu;

// Ordered longest-first so zh/ch/sh match before z/c/s
const INITIALS = [
  'zh', 'ch', 'sh',
  'b', 'p', 'm', 'f', 'd', 't', 'n', 'l',
  'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's', 'y', 'w',
];

export function stripPunctuation(text) {
  return (text || '').replace(PUNCT_REGEX, '').trim();
}

export function toPinyin(text) {
  if (!text || !text.trim()) return '';
  if (window.pinyinPro?.pinyin) {
    return window.pinyinPro.pinyin(text, { toneType: 'symbol', type: 'string', nonZh: 'consecutive' });
  }
  return '';
}

function getSyllableParts(chars) {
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
      return {
        char: ch,
        toned: toned[idx] || '',
        plain: p,
        initial,
        final,
        tone,
      };
    });
  }

  return chars.map((ch) => ({
    char: ch,
    toned: '',
    plain: '',
    initial: '',
    final: '',
    tone: 5,
  }));
}

/**
 * Compute phonetic similarity between two syllables (0..1)
 * Weights: initial (0.35), final (0.40), tone (0.25)
 */
function syllableSimilarity(a, b) {
  if (a.char === b.char) return 1;
  if (!a.plain || !b.plain) return 0;

  let score = 0;
  if (a.initial === b.initial) score += 0.35;
  if (a.final === b.final) {
    score += 0.40;
  } else if (a.final && b.final && (a.final.includes(b.final) || b.final.includes(a.final))) {
    score += 0.20;
  }
  if (a.tone === b.tone) score += 0.25;
  return score;
}

/**
 * DP alignment using phonetic+character cost so homophones & near-sounds align accurately.
 */
function alignSyllables(targetParts, spokenParts) {
  const m = targetParts.length;
  const n = spokenParts.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const sim = syllableSimilarity(targetParts[i - 1], spokenParts[j - 1]);
      // Exact char = 0 cost; same sound = 0.2 cost; different = 1 - sim * 0.6
      const subCost = targetParts[i - 1].char === spokenParts[j - 1].char ? 0 : 1 - sim * 0.65;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + subCost
      );
    }
  }

  const tokens = [];
  let i = m;
  let j = n;
  let simSum = 0;

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const t = targetParts[i - 1];
      const s = spokenParts[j - 1];
      const sim = syllableSimilarity(t, s);
      const subCost = t.char === s.char ? 0 : 1 - sim * 0.65;

      if (Math.abs(dp[i][j] - (dp[i - 1][j - 1] + subCost)) < 1e-6) {
        simSum += t.char === s.char ? 1 : sim * 0.85;
        tokens.push({
          type: t.char === s.char ? 'ok' : 'wrong',
          char: s.char,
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

  return {
    tokens: tokens.reverse(),
    simSum,
  };
}

const NEGATIONS = ['没有', '没', '不是', '不', '别'];

/**
 * Local offline heuristic evaluation:
 * - Calculates phoneticScore (Pinyin initial/final/tone + Hanzi)
 * - Does NOT fabricate a fixed grammar % for divergent/off-topic sentences (returns grammarScore: null)
 */
export function analyzeSpeechLocal(targetRaw, spokenRaw) {
  const targetClean = stripPunctuation(targetRaw);
  const spokenClean = stripPunctuation(spokenRaw);

  const targetChars = [...targetClean];
  const spokenChars = [...spokenClean];
  const spokenPinyin = toPinyin(spokenRaw);

  if (!spokenChars.length) {
    return {
      mode: 'local',
      spokenRaw,
      spokenPinyin: '',
      phoneticScore: 0,
      grammarScore: null,
      meaningLabel: 'Chưa nhận diện được lời nói',
      meaningTone: 'low',
      diffTokens: targetChars.map((c) => ({ type: 'missing', char: c, expected: c })),
      issues: ['Chưa thu được giọng nói tiếng Trung. Hãy thử nói rõ và gần micro hơn.'],
      suggestion: targetRaw.trim(),
      suggestionPinyin: toPinyin(targetRaw),
    };
  }

  if (!targetChars.length) {
    return {
      mode: 'local',
      spokenRaw,
      spokenPinyin,
      phoneticScore: 100,
      grammarScore: null,
      meaningLabel: 'Nói tự do (cần API để chấm ngữ pháp)',
      meaningTone: 'good',
      diffTokens: spokenChars.map((c) => ({ type: 'ok', char: c })),
      issues: [],
      suggestion: '',
      suggestionPinyin: '',
    };
  }

  const targetParts = getSyllableParts(targetChars);
  const spokenParts = getSyllableParts(spokenChars);
  const { tokens, simSum } = alignSyllables(targetParts, spokenParts);

  const maxLen = Math.max(targetChars.length, spokenChars.length, 1);
  const phoneticScore = Math.max(0, Math.min(100, Math.round((simSum / maxLen) * 100)));

  const issues = [];
  const mistakeItems = [];
  const missingChars = [];
  const extraChars = [];
  const toneErrors = [];
  const soundErrors = [];
  const homophones = [];

  for (const tok of tokens) {
    if (tok.type === 'wrong') {
      const { tPart, sPart } = tok;
      if (tPart.plain && sPart.plain && tPart.plain === sPart.plain) {
        if (tPart.tone === sPart.tone) {
          homophones.push(`"${sPart.char}" (${sPart.toned}) → "${tPart.char}" (${tPart.toned}) [đồng âm khác chữ]`);
          mistakeItems.push({
            id: `wrong_${tPart.char}_${sPart.char}`,
            kind: 'mistake',
            hanzi: tPart.char,
            pinyin: tPart.toned,
            note: `Đồng âm khác chữ: nói "${sPart.char}" (${sPart.toned}) thay vì "${tPart.char}"`,
          });
        } else {
          toneErrors.push(`"${sPart.char}" (thanh ${sPart.tone}: ${sPart.toned}) → "${tPart.char}" (thanh ${tPart.tone}: ${tPart.toned})`);
          mistakeItems.push({
            id: `tone_${tPart.char}`,
            kind: 'mistake',
            hanzi: tPart.char,
            pinyin: tPart.toned,
            note: `Lệch thanh điệu: đọc thành thanh ${sPart.tone} (${sPart.toned}), đúng là thanh ${tPart.tone}`,
          });
        }
      } else {
        soundErrors.push(`"${sPart.char}" (${sPart.toned || '?'}) → "${tPart.char}" (${tPart.toned || '?'})`);
        mistakeItems.push({
          id: `sound_${tPart.char}`,
          kind: 'mistake',
          hanzi: tPart.char,
          pinyin: tPart.toned,
          note: `Lệch âm: nói "${sPart.char}" (${sPart.toned || '?'}) thay vì "${tPart.char}"`,
        });
      }
    } else if (tok.type === 'missing') {
      missingChars.push(tok.char);
      mistakeItems.push({
        id: `miss_${tok.char}`,
        kind: 'mistake',
        hanzi: tok.char,
        pinyin: tok.tPart?.toned || toPinyin(tok.char),
        note: `Nói thiếu chữ "${tok.char}"`,
      });
    } else if (tok.type === 'extra') {
      extraChars.push(tok.char);
    }
  }

  if (toneErrors.length) {
    issues.push(`Lệch thanh điệu: ${toneErrors.slice(0, 3).join('; ')}.`);
  }
  if (homophones.length) {
    issues.push(`Đồng âm khác chữ (STT chọn nhầm): ${homophones.slice(0, 3).join('; ')}.`);
  }
  if (soundErrors.length) {
    issues.push(`Lệch âm (thanh mẫu/vận mẫu): ${soundErrors.slice(0, 3).join('; ')}.`);
  }
  if (missingChars.length) {
    issues.push(`Thiếu chữ: ${missingChars.slice(0, 5).map((c) => `"${c}"`).join(', ')}.`);
  }
  if (extraChars.length) {
    issues.push(`Dư chữ: "${extraChars.slice(0, 5).join('')}${extraChars.length > 5 ? '...' : ''}".`);
  }

  const targetHasNeg = NEGATIONS.some((n) => targetClean.includes(n));
  const spokenHasNeg = NEGATIONS.some((n) => spokenClean.includes(n));
  if (targetHasNeg !== spokenHasNeg) {
    issues.push('Đảo ngược nghĩa khẳng định / phủ định (不 / 没) so với câu mẫu.');
  }

  // Meaning alignment (local estimate)
  let meaningLabel = 'Khớp tốt với câu mẫu';
  let meaningTone = 'good';
  if (phoneticScore < 45 || targetHasNeg !== spokenHasNeg) {
    meaningLabel = 'Lạc nghĩa hoặc sai lệch nhiều';
    meaningTone = 'low';
  } else if (phoneticScore < 82) {
    meaningLabel = 'Gần khớp âm, cần chỉnh lại vài từ';
    meaningTone = 'mid';
  }

  const needsSuggestion = phoneticScore < 100 || issues.length > 0;

  const uniqueMistakes = [];
  const seenMistakeIds = new Set();
  for (const m of mistakeItems) {
    if (!seenMistakeIds.has(m.id)) {
      seenMistakeIds.add(m.id);
      uniqueMistakes.push(m);
    }
  }

  return {
    mode: 'local',
    spokenRaw,
    spokenPinyin,
    phoneticScore,
    grammarScore: null, // Do not fabricate fixed grammar % offline
    meaningLabel,
    meaningTone,
    diffTokens: tokens,
    issues,
    mistakeItems: uniqueMistakes,
    suggestion: needsSuggestion ? targetRaw.trim() : '',
    suggestionPinyin: needsSuggestion ? toPinyin(targetRaw) : '',
  };
}

/**
 * Real LLM/API grading mode:
 * POSTs { target, spoken, targetPinyin, spokenPinyin, audioBase64? } to endpointUrl
 * Expected JSON: { phoneticScore, grammarScore, meaningLabel, meaningTone?, issues[], suggestion }
 */
export async function analyzeSpeechWithApi({ endpointUrl, targetRaw, spokenRaw, audioBlob = null }) {
  const localFallback = analyzeSpeechLocal(targetRaw, spokenRaw);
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

  if (!res.ok) {
    throw new Error(`Grading API HTTP ${res.status}`);
  }

  const data = await res.json();
  const suggestion = (data.suggestion ?? localFallback.suggestion).trim();

  return {
    mode: 'api',
    spokenRaw,
    spokenPinyin: localFallback.spokenPinyin,
    phoneticScore: typeof data.phoneticScore === 'number' ? Math.round(data.phoneticScore) : localFallback.phoneticScore,
    grammarScore: typeof data.grammarScore === 'number' ? Math.round(data.grammarScore) : null,
    meaningLabel: data.meaningLabel || localFallback.meaningLabel,
    meaningTone: data.meaningTone || localFallback.meaningTone,
    diffTokens: localFallback.diffTokens,
    issues: Array.isArray(data.issues) && data.issues.length ? data.issues : localFallback.issues,
    mistakeItems: localFallback.mistakeItems,
    suggestion,
    suggestionPinyin: suggestion ? toPinyin(suggestion) : '',
  };
}
