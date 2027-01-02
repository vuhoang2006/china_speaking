/**
 * Chinese Vocabulary Segmentation, Lexicon, Topic Taxonomy & Grammar Pattern Knowledge Base
 */
import { toPinyin, stripToneMarks } from './pinyin-analyzer.js';

export const DEFAULT_TOPICS = [
  {
    id: 'nuance_degree',
    name: 'Sắc thái / Mức độ',
    keywords: ['sắc thái', 'mức độ', 'phó từ', 'trợ từ', 'tinh thai', 'hơi', 'rất', 'quá', 'nhất', 'đã', 'lại'],
    words: ['太', '很', '非常', '真', '有点', '最', '更', '特别', '比较', '一点', '还', '挺', '极', '已经', '再', '一般', '虽然', '但是', '因为', '所以', '吧', '呢', '了', '过', '着', '的', '得', '地', '不', '没', '没有', '不是', '别'],
  },
  {
    id: 'question',
    name: 'Từ để hỏi',
    keywords: ['hỏi', 'nghi vấn', 'từ để hỏi', 'bao nhiêu', 'ở đâu', 'tại sao', 'mấy', 'ai'],
    words: ['什么', '哪', '哪里', '哪儿', '吗', '谁', '怎么', '怎么样', '多少', '几', '为什么', '多少钱', '请问'],
  },
  {
    id: 'daily_life',
    name: 'Đồ vật / Đời sống',
    keywords: ['đồ vật', 'đời sống', 'sinh hoạt', 'ăn uống', 'mua sắm', 'đi lại', 'thời gian', 'chào hỏi'],
    words: ['洗手间', '咖啡', '冰美式', '美式', '钱', '火车站', '公交车', '路', '杯', '一杯', '个', '买', '卖', '吃', '喝', '去', '坐', '便宜', '在家', '周末', '今天', '明天', '昨天', '现在', '你好', '谢谢', '对不起', '没关系', '名字', '点', '冰'],
  },
  {
    id: 'work',
    name: 'Công việc',
    keywords: ['công việc', 'văn phòng', 'email', 'tài liệu', 'liên lạc', 'bận'],
    words: ['文件', '邮箱', '邮箱里', '联系', '发', '发到', '忙', '做', '听说', '公司', '工作', '同事', '老板', '会议', '项目'],
  },
  {
    id: 'study',
    name: 'Học tập',
    keywords: ['học tập', 'tiếng trung', 'tiếng hán', 'ngôn ngữ', 'nghe', 'nói', 'đọc', 'viết'],
    words: ['汉语', '中文', '意思', '有意思', '难', '学', '学习', '说', '听', '看', '觉得', '会', '能', '可以', '想', '要'],
  },
  {
    id: 'uncategorized',
    name: 'Chưa phân loại / Khác',
    keywords: ['khác', 'chưa phân loại', 'chung'],
    words: [],
  },
];

export function suggestTopicForVocab(hanzi = '', note = '', pos = '') {
  const clean = (hanzi || '').trim();
  const meta = `${note || ''} ${pos || ''}`.toLowerCase();

  for (const topic of DEFAULT_TOPICS) {
    if (topic.id === 'uncategorized') continue;
    if (topic.words.includes(clean)) {
      return { topicId: topic.id, topicName: topic.name };
    }
  }

  for (const topic of DEFAULT_TOPICS) {
    if (topic.id === 'uncategorized') continue;
    if (topic.words.some((w) => w.length >= 1 && clean.includes(w) && clean.length <= 4)) {
      if (topic.id === 'question' || topic.id === 'nuance_degree') {
        return { topicId: topic.id, topicName: topic.name };
      }
    }
  }

  if (meta.includes('nghi vấn') || meta.includes('hỏi')) {
    return { topicId: 'question', topicName: 'Từ để hỏi' };
  }
  if (meta.includes('phó từ') || meta.includes('trợ từ') || meta.includes('liên từ')) {
    return { topicId: 'nuance_degree', topicName: 'Sắc thái / Mức độ' };
  }

  return { topicId: 'uncategorized', topicName: 'Chưa phân loại / Khác' };
}

export function normalizeSearchText(str) {
  const raw = (str || '').trim().toLowerCase();
  if (!raw) return { raw: '', plain: '', compact: '' };
  const { plain } = stripToneMarks(raw);
  const compact = plain.replace(/[\s\p{P}\p{S}]/gu, '');
  return { raw, plain, compact };
}

const LEXICON = {
  // Pronouns & Question words
  '我': { pos: 'Đại từ', meaning: 'tôi' },
  '我的': { pos: 'Đại từ sở hữu', meaning: 'của tôi' },
  '名字': { pos: 'Danh từ', meaning: 'tên' },
  '你': { pos: 'Đại từ', meaning: 'bạn' },
  '他': { pos: 'Đại từ', meaning: 'anh ấy' },
  '她': { pos: 'Đại từ', meaning: 'cô ấy' },
  '我们': { pos: 'Đại từ', meaning: 'chúng tôi' },
  '你们': { pos: 'Đại từ', meaning: 'các bạn' },
  '这': { pos: 'Đại từ', meaning: 'này' },
  '这个': { pos: 'Đại từ', meaning: 'cái này' },
  '那': { pos: 'Đại từ', meaning: 'kia, đó' },
  '那个': { pos: 'Đại từ', meaning: 'cái kia' },
  '哪里': { pos: 'Đại từ nghi vấn', meaning: 'ở đâu' },
  '哪儿': { pos: 'Đại từ nghi vấn', meaning: 'ở đâu' },
  '什么': { pos: 'Đại từ nghi vấn', meaning: 'cái gì' },
  '怎么': { pos: 'Đại từ nghi vấn', meaning: 'như thế nào' },
  '为什么': { pos: 'Đại từ nghi vấn', meaning: 'tại sao' },
  '谁': { pos: 'Đại từ nghi vấn', meaning: 'ai' },
  '多少': { pos: 'Đại từ nghi vấn', meaning: 'bao nhiêu' },
  '几': { pos: 'Đại từ nghi vấn', meaning: 'mấy' },

  // Greetings & Polite expressions
  '你好': { pos: 'Cụm chào hỏi', meaning: 'xin chào' },
  '请问': { pos: 'Động từ', meaning: 'xin hỏi' },
  '谢谢': { pos: 'Động từ', meaning: 'cảm ơn' },
  '对不起': { pos: 'Cụm cố định', meaning: 'xin lỗi' },
  '没关系': { pos: 'Cụm cố định', meaning: 'không sao đâu' },

  // Nouns & Places & Time
  '洗手间': { pos: 'Danh từ', meaning: 'nhà vệ sinh' },
  '咖啡': { pos: 'Danh từ', meaning: 'cà phê' },
  '冰美式': { pos: 'Danh từ', meaning: 'cà phê Americano đá' },
  '美式': { pos: 'Danh từ', meaning: 'cà phê Americano' },
  '钱': { pos: 'Danh từ', meaning: 'tiền' },
  '今天': { pos: 'Danh từ thời gian', meaning: 'hôm nay' },
  '明天': { pos: 'Danh từ thời gian', meaning: 'ngày mai' },
  '昨天': { pos: 'Danh từ thời gian', meaning: 'hôm qua' },
  '现在': { pos: 'Danh từ thời gian', meaning: 'bây giờ' },
  '周末': { pos: 'Danh từ thời gian', meaning: 'cuối tuần' },
  '汉语': { pos: 'Danh từ', meaning: 'tiếng Hán / tiếng Trung' },
  '中文': { pos: 'Danh từ', meaning: 'tiếng Trung' },
  '意思': { pos: 'Danh từ', meaning: 'ý nghĩa' },
  '火车站': { pos: 'Danh từ', meaning: 'ga tàu hỏa' },
  '公交车': { pos: 'Danh từ', meaning: 'xe buýt' },
  '文件': { pos: 'Danh từ', meaning: 'tài liệu, tệp tin' },
  '邮箱': { pos: 'Danh từ', meaning: 'hộp thư email' },
  '邮箱里': { pos: 'Phương vị từ', meaning: 'trong hộp thư' },
  '路': { pos: 'Lượng từ / Danh từ', meaning: 'tuyến (xe), đường' },

  // Verbs
  '听说': { pos: 'Động từ', meaning: 'nghe nói' },
  '在家': { pos: 'Cụm động từ', meaning: 'ở nhà' },
  '是': { pos: 'Động từ', meaning: 'là' },
  '在': { pos: 'Động từ / Giới từ', meaning: 'ở, đang' },
  '有': { pos: 'Động từ', meaning: 'có' },
  '没有': { pos: 'Động từ / Phó từ', meaning: 'không có, chưa' },
  '想': { pos: 'Động từ năng nguyện', meaning: 'muốn, nghĩ' },
  '要': { pos: 'Động từ năng nguyện', meaning: 'muốn, cần, phải' },
  '点': { pos: 'Động từ', meaning: 'gọi (món), đặt' },
  '可以': { pos: 'Động từ năng nguyện', meaning: 'có thể' },
  '能': { pos: 'Động từ năng nguyện', meaning: 'có thể' },
  '会': { pos: 'Động từ năng nguyện', meaning: 'biết, sẽ' },
  '联系': { pos: 'Động từ', meaning: 'liên lạc' },
  '觉得': { pos: 'Động từ', meaning: 'cảm thấy' },
  '去': { pos: 'Động từ', meaning: 'đi' },
  '坐': { pos: 'Động từ', meaning: 'ngồi, đi (xe)' },
  '发': { pos: 'Động từ', meaning: 'gửi, phát' },
  '发到': { pos: 'Động từ + Bổ ngữ', meaning: 'gửi đến' },
  '喜欢': { pos: 'Động từ', meaning: 'thích' },
  '做': { pos: 'Động từ', meaning: 'làm' },
  '买': { pos: 'Động từ', meaning: 'mua' },
  '卖': { pos: 'Động từ', meaning: 'bán' },
  '吃': { pos: 'Động từ', meaning: 'ăn' },
  '喝': { pos: 'Động từ', meaning: 'uống' },
  '看': { pos: 'Động từ', meaning: 'xem, nhìn' },
  '听': { pos: 'Động từ', meaning: 'nghe' },
  '说': { pos: 'Động từ', meaning: 'nói' },
  '学': { pos: 'Động từ', meaning: 'học' },
  '学习': { pos: 'Động từ', meaning: 'học tập' },

  // Adjectives & Adverbs & Conjunctions
  '冰': { pos: 'Tính từ / Danh từ', meaning: 'đá, lạnh' },
  '便宜': { pos: 'Tính từ', meaning: 'rẻ' },
  '忙': { pos: 'Tính từ', meaning: 'bận' },
  '难': { pos: 'Tính từ', meaning: 'khó' },
  '好': { pos: 'Tính từ', meaning: 'tốt, ngon' },
  '有意思': { pos: 'Tính từ / Cụm', meaning: 'thú vị, hay' },
  '一点': { pos: 'Số lượng từ', meaning: 'một chút' },
  '有点': { pos: 'Phó từ', meaning: 'hơi, có chút' },
  '很': { pos: 'Phó từ', meaning: 'rất' },
  '再': { pos: 'Phó từ', meaning: 'lại, thêm lần nữa' },
  '已经': { pos: 'Phó từ', meaning: 'đã' },
  '一般': { pos: 'Phó từ', meaning: 'thường, thông thường' },
  '不': { pos: 'Phó từ', meaning: 'không' },
  '没': { pos: 'Phó từ', meaning: 'chưa, không' },
  '虽然': { pos: 'Liên từ', meaning: 'tuy rằng' },
  '但是': { pos: 'Liên từ', meaning: 'nhưng mà' },
  '因为': { pos: 'Liên từ', meaning: 'bởi vì' },
  '所以': { pos: 'Liên từ', meaning: 'cho nên' },

  // Classifiers & Prepositions & Particles
  '一杯': { pos: 'Số lượng từ', meaning: 'một ly/cốc' },
  '一': { pos: 'Số từ', meaning: 'một' },
  '杯': { pos: 'Lượng từ', meaning: 'ly, cốc' },
  '个': { pos: 'Lượng từ', meaning: 'cái, chiếc' },
  '把': { pos: 'Giới từ', meaning: 'đem, lấy (câu chữ 把)' },
  '被': { pos: 'Giới từ', meaning: 'bị, được (câu bị động)' },
  '比': { pos: 'Giới từ', meaning: 'so với (câu so sánh)' },
  '的': { pos: 'Trợ từ kết cấu', meaning: 'của (sở hữu/định ngữ)' },
  '得': { pos: 'Trợ từ kết cấu', meaning: 'đến mức (bổ ngữ)' },
  '地': { pos: 'Trợ từ kết cấu', meaning: 'một cách (trạng ngữ)' },
  '了': { pos: 'Trợ từ động thái', meaning: 'rồi (hoàn thành/thay đổi)' },
  '吗': { pos: 'Trợ từ nghi vấn', meaning: 'không? (câu hỏi)' },
  '呢': { pos: 'Trợ từ ngữ khí', meaning: 'thế, còn... thì sao?' },
  '吧': { pos: 'Trợ từ ngữ khí', meaning: 'nhé, đi, nhỉ' },
  '过': { pos: 'Trợ từ động thái', meaning: 'đã từng' },
  '着': { pos: 'Trợ từ động thái', meaning: 'đang (duy trì trạng thái)' },
  '里': { pos: 'Phương vị từ', meaning: 'bên trong' },
};

const LEXICON_KEYS = Object.keys(LEXICON).sort((a, b) => b.length - a.length);
const CJK_ONLY = /^[\u4e00-\u9fff]+$/;

/**
 * Segment Chinese sentence into vocabulary items with Pinyin, POS, and Vietnamese meaning.
 */
export function segmentAndAnalyzeVocab(sentence) {
  const raw = (sentence || '').trim();
  if (!raw) return [];

  const tokens = [];
  let i = 0;

  // Greedy longest-match with LEXICON, falling back to Intl.Segmenter for unknown chunks
  const segmenter =
    typeof Intl !== 'undefined' && Intl.Segmenter
      ? new Intl.Segmenter('zh-CN', { granularity: 'word' })
      : null;

  while (i < raw.length) {
    const ch = raw[i];
    if (!CJK_ONLY.test(ch)) {
      i++;
      continue;
    }

    const matchedKey = LEXICON_KEYS.find((k) => raw.startsWith(k, i));
    if (matchedKey) {
      tokens.push(matchedKey);
      i += matchedKey.length;
      continue;
    }

    // Extract contiguous unknown CJK run until next known lexicon word or non-CJK
    let end = i + 1;
    while (end < raw.length && CJK_ONLY.test(raw[end])) {
      if (LEXICON_KEYS.some((k) => raw.startsWith(k, end))) break;
      end++;
    }
    const chunk = raw.slice(i, end);
    if (segmenter) {
      for (const seg of segmenter.segment(chunk)) {
        if (CJK_ONLY.test(seg.segment)) tokens.push(seg.segment);
      }
    } else {
      for (const c of chunk) tokens.push(c);
    }
    i = end;
  }

  // Deduplicate by hanzi while keeping order
  const seen = new Set();
  const result = [];
  for (const word of tokens) {
    if (seen.has(word)) continue;
    seen.add(word);
    const info = LEXICON[word];
    const chars = [...word];
    const parts = chars.map((ch) => {
      const chInfo = LEXICON[ch];
      return {
        char: ch,
        pinyin: toPinyin(ch),
        meaning: chInfo?.meaning || '',
      };
    });

    result.push({
      hanzi: word,
      pinyin: toPinyin(word),
      pos: info?.pos || 'Từ vựng',
      meaning: info?.meaning || 'Chưa có nghĩa sẵn (tự tra thêm)',
      type: chars.length > 1 ? 'compound' : 'single',
      parts,
    });
  }
  return result;
}

/**
 * Grammar Patterns Library with detection, explanation, progressive hints, and self-test validation.
 */
export const GRAMMAR_PATTERNS = [
  {
    key: 'ba_ziju',
    name: '把字句 (Câu chữ 把)',
    formula: 'Chủ ngữ + 把 + Tân ngữ + Động từ + Thành phần khác (了/到/在...)',
    explanation: 'Nhấn mạnh tác động làm thay đổi vị trí hoặc trạng thái của tân ngữ xác định.',
    example: '我已经把文件发到你的邮箱里了。',
    hints: [
      'Cần có "把 + [tân ngữ] + [động từ] + [kết quả/了/到/在]".',
      'Khung gợi ý: 我已经把 ______ 发到 ______ 了。',
    ],
    match: (t) => t.includes('把'),
    validate: (t) => {
      const errors = [];
      if (!t.includes('把')) {
        errors.push('Thiếu giới từ "把".');
        return { ok: false, errors };
      }
      const idx = t.indexOf('把');
      const after = t.slice(idx + 1).replace(/[。！？.!?]/g, '');
      if (after.length < 3) {
        errors.push('Sau "把" phải có tân ngữ + động từ + thành phần kết quả (ví dụ: 了, 到, 在...).');
      }
      if (!/[了到在给成完]/.test(after)) {
        errors.push('Động từ trong câu chữ 把 thường cần thành phần bổ sung phía sau (như 了, 到, 在, 完...).');
      }
      return { ok: errors.length === 0, errors };
    },
  },
  {
    key: 'suiran_danshi',
    name: '虽然…但是… (Tuy… nhưng…)',
    formula: '虽然 + Mệnh đề 1, 但是 + Mệnh đề 2',
    explanation: 'Diễn đạt quan hệ nhượng bộ – tương phản giữa hai vế câu.',
    example: '虽然汉语有点难，但是我觉得很有意思。',
    hints: [
      'Cần đủ cặp liên từ "虽然" (ở vế đầu) và "但是" (ở vế sau).',
      'Khung gợi ý: 虽然 ______ ，但是 ______ 。',
    ],
    match: (t) => t.includes('虽然') || t.includes('但是'),
    validate: (t) => {
      const errors = [];
      const sIdx = t.indexOf('虽然');
      const dIdx = t.indexOf('但是');
      if (sIdx === -1) errors.push('Thiếu liên từ "虽然" ở vế đầu.');
      if (dIdx === -1) errors.push('Thiếu liên từ "但是" ở vế sau.');
      if (sIdx !== -1 && dIdx !== -1 && sIdx > dIdx) {
        errors.push('"虽然" phải đứng trước "但是".');
      }
      if (sIdx !== -1 && dIdx !== -1 && dIdx - sIdx < 4) {
        errors.push('Giữa "虽然" và "但是" cần có nội dung vế thứ nhất.');
      }
      return { ok: errors.length === 0, errors };
    },
  },
  {
    key: 'yijing_le',
    name: '已经…了 (Đã… rồi)',
    formula: 'Chủ ngữ + 已经 + Động từ/Tính từ + 了',
    explanation: 'Diễn tả hành động hoặc trạng thái đã hoàn thành tính đến hiện tại.',
    example: '我已经把文件发到你的邮箱里了。',
    hints: [
      'Cần có "已经" trước động từ và trợ từ "了" (không dùng chung với 没).',
      'Khung gợi ý: 我已经 ______ 了。',
    ],
    match: (t) => t.includes('已经'),
    validate: (t) => {
      const errors = [];
      if (!t.includes('已经')) errors.push('Thiếu phó từ "已经".');
      if (!t.includes('了')) errors.push('Thiếu trợ từ "了" đi kèm với "已经".');
      if (t.includes('没')) errors.push('Không dùng phủ định "没" trong cấu trúc khẳng định "已经…了".');
      return { ok: errors.length === 0, errors };
    },
  },
  {
    key: 'zai_chusuo',
    name: '在 + 处所 (Ở địa điểm / Vị trí)',
    formula: 'Chủ ngữ + 在 + Địa điểm / 哪里',
    explanation: 'Chỉ vị trí tồn tại của người/vật hoặc hỏi địa điểm.',
    example: '请问洗手间在哪里？',
    hints: [
      'Dùng động từ "在" đứng trước danh từ chỉ nơi chốn hoặc "哪里/哪儿".',
      'Khung gợi ý: ______ 在 ______ ？',
    ],
    match: (t) => t.includes('在'),
    validate: (t) => {
      const errors = [];
      const idx = t.indexOf('在');
      if (idx === -1) {
        errors.push('Thiếu từ "在".');
      } else if (t.slice(idx + 1).replace(/[。！？.!?]/g, '').length < 1) {
        errors.push('Sau "在" cần có địa điểm hoặc từ để hỏi vị trí (ví dụ: 哪里, 学校...).');
      }
      return { ok: errors.length === 0, errors };
    },
  },
  {
    key: 'yiwen_daici',
    name: '疑问代词 (Đại từ nghi vấn)',
    formula: 'Chủ ngữ + Động từ + 什么 / 哪里 / 多少 / 几 / 怎么',
    explanation: 'Câu hỏi dùng đại từ nghi vấn, giữ nguyên trật tự câu trần thuật và KHÔNG thêm "吗" ở cuối.',
    example: '周末你一般喜欢做什么？',
    hints: [
      'Dùng một đại từ nghi vấn (什么, 哪里, 多少, 几, 怎么, 谁) và không thêm "吗".',
      'Khung gợi ý: 你 ______ 什么 / 哪里 / 多少？',
    ],
    match: (t) => /(哪里|哪儿|什么|怎么|为什么|谁|多少|几)/.test(t),
    validate: (t) => {
      const errors = [];
      if (!/(哪里|哪儿|什么|怎么|为什么|谁|多少|几)/.test(t)) {
        errors.push('Cần chứa ít nhất một đại từ nghi vấn (什么, 哪里, 多少, 几, 怎么, 谁...).');
      }
      if (t.includes('吗')) {
        errors.push('Câu đã có đại từ nghi vấn thì KHÔNG dùng thêm trợ từ "吗" ở cuối câu.');
      }
      return { ok: errors.length === 0, errors };
    },
  },
  {
    key: 'ma_question',
    name: '吗字疑问句 (Câu hỏi Có/Không với 吗)',
    formula: 'Câu trần thuật + 吗？',
    explanation: 'Thêm "吗" vào cuối câu trần thuật để tạo câu hỏi Có/Không.',
    example: '可以便宜一点吗？',
    hints: [
      'Đặt trợ từ "吗" ở cuối câu (không dùng chung với đại từ nghi vấn).',
      'Khung gợi ý: ______ 可以 ______ 吗？',
    ],
    match: (t) => t.includes('吗'),
    validate: (t) => {
      const errors = [];
      if (!t.includes('吗')) {
        errors.push('Thiếu trợ từ nghi vấn "吗" ở cuối câu.');
      }
      if (/(哪里|哪儿|什么|怎么|为什么|谁|多少)/.test(t)) {
        errors.push('Không dùng "吗" cùng lúc với đại từ nghi vấn (什么/哪里/多少...).');
      }
      return { ok: errors.length === 0, errors };
    },
  },
  {
    key: 'you_dian',
    name: '有点 + 形容词 (Hơi / Có chút + Tính từ)',
    formula: 'Chủ ngữ + 有点(儿) + Tính từ',
    explanation: 'Biểu thị mức độ hơi nhẹ, thường mang sắc thái không mong muốn (hơi bận, hơi khó).',
    example: '我今天有点忙。',
    hints: [
      'Đặt "有点" ngay TRƯỚC tính từ (khác với "一点" đứng sau tính từ).',
      'Khung gợi ý: 我今天有点 ______ 。',
    ],
    match: (t) => t.includes('有点'),
    validate: (t) => {
      const errors = [];
      const idx = t.indexOf('有点');
      if (idx === -1) {
        errors.push('Thiếu phó từ "有点".');
      } else if (t.slice(idx + 2).replace(/[。！？.!?]/g, '').length < 1) {
        errors.push('Sau "有点" cần có tính từ (ví dụ: 忙, 难, 贵, 累...).');
      }
      return { ok: errors.length === 0, errors };
    },
  },
  {
    key: 'adj_yidian',
    name: '形容词 + 一点 (… hơn một chút)',
    formula: 'Tính từ / Động từ + 一点(儿)',
    explanation: 'Đứng sau tính từ/động từ để giảm nhẹ mức độ hoặc đề nghị lịch sự.',
    example: '可以便宜一点吗？',
    hints: [
      'Đặt "一点" ở phía SAU tính từ hoặc động từ.',
      'Khung gợi ý: 可以 ______ 一点吗？',
    ],
    match: (t) => t.includes('一点') && !t.includes('有点'),
    validate: (t) => {
      const errors = [];
      const idx = t.indexOf('一点');
      if (idx === -1) {
        errors.push('Thiếu "一点".');
      } else if (idx === 0) {
        errors.push('"一点" cần đứng sau một tính từ hoặc động từ.');
      }
      return { ok: errors.length === 0, errors };
    },
  },
  {
    key: 'xiang_yao_nengyuan',
    name: '能愿动词 (Động từ năng nguyện: 想 / 要 / 可以)',
    formula: 'Chủ ngữ + 想 / 要 / 可以 / 能 + Động từ + Tân ngữ',
    explanation: 'Diễn tả mong muốn, nhu cầu hoặc khả năng/sự cho phép làm việc gì.',
    example: '我想点一杯冰美式咖啡。',
    hints: [
      'Dùng "想 / 要 / 可以 / 能" đứng ngay trước động từ chính.',
      'Khung gợi ý: 我想 / 可以 + [Động từ] + [Tân ngữ]。',
    ],
    match: (t) => /(想|要|可以|能)/.test(t),
    validate: (t) => {
      const errors = [];
      const m = t.match(/(想|要|可以|能)/);
      if (!m) {
        errors.push('Cần dùng ít nhất một động từ năng nguyện (想, 要, 可以, 能).');
      } else {
        const after = t.slice(m.index + m[0].length).replace(/[。！？.!?吗]/g, '');
        if (after.length < 1) {
          errors.push(`Sau "${m[0]}" cần có động từ hành động.`);
        }
      }
      return { ok: errors.length === 0, errors };
    },
  },
  {
    key: 'zai_again',
    name: '再 + 动词 (Lại / Rồi hãy… trong tương lai)',
    formula: 'Thời gian / Điều kiện + 再 + Động từ',
    explanation: 'Chỉ hành động lặp lại hoặc xảy ra sau một mốc thời gian trong tương lai.',
    example: '明天再联系你吧。',
    hints: [
      'Đặt phó từ "再" trước động từ (chỉ việc chưa xảy ra / trong tương lai).',
      'Khung gợi ý: 明天再 ______ 。',
    ],
    match: (t) => t.includes('再'),
    validate: (t) => {
      const errors = [];
      const idx = t.indexOf('再');
      if (idx === -1) {
        errors.push('Thiếu phó từ "再".');
      } else if (t.slice(idx + 1).replace(/[。！？.!?吧]/g, '').length < 1) {
        errors.push('Sau "再" cần có động từ hành động.');
      }
      return { ok: errors.length === 0, errors };
    },
  },
  {
    key: 'ba_modal',
    name: '吧 (Trợ từ ngữ khí đề nghị / phỏng đoán)',
    formula: 'Câu đề nghị / phỏng đoán + 吧',
    explanation: 'Làm mềm câu đề nghị, rủ rê ("nhé, đi") hoặc phỏng đoán nhẹ.',
    example: '明天再联系你吧。',
    hints: [
      'Đặt "吧" ở cuối câu đề nghị hoặc rủ rê.',
      'Khung gợi ý: 我们 ______ 吧。',
    ],
    match: (t) => t.includes('吧'),
    validate: (t) => {
      const errors = [];
      if (!t.includes('吧')) {
        errors.push('Thiếu trợ từ "吧" ở cuối câu.');
      } else if (t.replace(/[吧。！？.!?\s]/g, '').length < 2) {
        errors.push('Câu trước "吧" quá ngắn, cần có chủ ngữ/động từ rõ ràng.');
      }
      return { ok: errors.length === 0, errors };
    },
  },
  {
    key: 'shi_ziju',
    name: '是字句 (Câu chữ 是)',
    formula: 'Chủ ngữ + 是 + Danh từ / Định ngữ',
    explanation: 'Khẳng định hoặc giải thích danh tính, tính chất của chủ ngữ.',
    example: '这是我的汉语书。',
    hints: [
      'Dùng "是" nối giữa chủ ngữ và danh từ/cụm danh từ.',
      'Khung gợi ý: 这 / 我 是 ______ 。',
    ],
    match: (t) => t.includes('是') && !t.includes('但是'),
    validate: (t) => {
      const errors = [];
      const idx = t.indexOf('是');
      if (idx === -1) {
        errors.push('Thiếu động từ "是".');
      } else if (idx === 0 || t.slice(idx + 1).replace(/[。！？.!?吗]/g, '').length < 1) {
        errors.push('Cần có chủ ngữ trước "是" và tân ngữ sau "是".');
      }
      return { ok: errors.length === 0, errors };
    },
  },
  {
    key: 'de_particle',
    name: '的字结构 (Định ngữ + 的 + Danh từ)',
    formula: 'Định ngữ (Người / Tính chất) + 的 + Danh từ trung tâm',
    explanation: 'Biểu thị sở hữu ("của") hoặc bổ nghĩa cho danh từ phía sau.',
    example: '我已经把文件发到你的邮箱里了。',
    hints: [
      'Dùng "的" giữa định ngữ (ví dụ: 你, 我, 好) và danh từ.',
      'Khung gợi ý: 我的 / 你的 + [Danh từ]。',
    ],
    match: (t) => t.includes('的'),
    validate: (t) => {
      const errors = [];
      const idx = t.indexOf('的');
      if (idx === -1) {
        errors.push('Thiếu trợ từ "的".');
      } else if (idx === 0) {
        errors.push('Trước "的" cần có định ngữ (ví dụ: 我, 你, 很好...).');
      }
      return { ok: errors.length === 0, errors };
    },
  },
  {
    key: 'bei_ziju',
    name: '被字句 (Câu bị động với 被)',
    formula: 'Đối tượng chịu tác động + 被 + (Tác nhân) + Động từ + Thành phần khác',
    explanation: 'Diễn tả ý bị động ("bị / được ai đó làm gì").',
    example: '我的手机被他拿走了。',
    hints: [
      'Cần có "被 + (người thực hiện) + động từ + 了/bổ ngữ".',
      'Khung gợi ý: ______ 被 ______ 拿走了。',
    ],
    match: (t) => t.includes('被'),
    validate: (t) => {
      const errors = [];
      const idx = t.indexOf('被');
      if (idx === -1) errors.push('Thiếu giới từ "被".');
      else if (t.slice(idx + 1).replace(/[。！？.!?]/g, '').length < 2) {
        errors.push('Sau "被" cần có động từ và kết quả.');
      }
      return { ok: errors.length === 0, errors };
    },
  },
  {
    key: 'bi_ziju',
    name: '比字句 (Câu so sánh hơn với 比)',
    formula: 'A + 比 + B + Tính từ (+ 一点/得多)',
    explanation: 'So sánh A hơn B ở một tính chất nào đó (không dùng 很 trước tính từ).',
    example: '今天比昨天冷一点。',
    hints: [
      'Cần có "A + 比 + B + Tính từ" (không thêm 很 trước tính từ).',
      'Khung gợi ý: 今天比昨天 ______ 。',
    ],
    match: (t) => t.includes('比'),
    validate: (t) => {
      const errors = [];
      const idx = t.indexOf('比');
      if (idx === -1) errors.push('Thiếu giới từ "比".');
      else {
        if (idx === 0) errors.push('Trước "比" cần có đối tượng A.');
        if (t.slice(idx + 1).replace(/[。！？.!?]/g, '').length < 2) {
          errors.push('Sau "比" cần có đối tượng B và tính từ so sánh.');
        }
        if (/比.+很/.test(t)) {
          errors.push('Trong câu so sánh "比", không dùng phó từ mức độ "很" trước tính từ.');
        }
      }
      return { ok: errors.length === 0, errors };
    },
  },
];

export function detectGrammarPatterns(sentence) {
  const clean = (sentence || '').trim();
  if (!clean) return [];
  return GRAMMAR_PATTERNS.filter((p) => p.match(clean));
}

export function getPatternByKey(key) {
  return GRAMMAR_PATTERNS.find((p) => p.key === key) || null;
}

const TRANSLATION_CACHE = new Map();

/**
 * Translate Chinese sentence to Vietnamese (Google Translate gtx -> MyMemory -> offline gloss fallback)
 */
export async function translateChineseToVi(text) {
  const clean = (text || '').trim();
  if (!clean) return { text: '', source: 'empty' };
  if (!/[\u4e00-\u9fff]/.test(clean)) return { text: '', source: 'non-zh' };
  if (TRANSLATION_CACHE.has(clean)) return TRANSLATION_CACHE.get(clean);

  const offlineGloss = () => {
    const segs = segmentAndAnalyzeVocab(clean);
    const known = segs
      .map((s) => (s.meaning && !s.meaning.startsWith('Chưa có nghĩa') ? s.meaning : s.hanzi))
      .filter(Boolean);
    const result = known.length
      ? { text: `Dịch nhanh (offline): ${known.join(' · ')}`, source: 'offline' }
      : { text: 'Chưa dịch được (đang offline)', source: 'offline' };
    return result;
  };

  if (!navigator.onLine) {
    return offlineGloss();
  }

  // 1. Primary: translate.googleapis.com gtx endpoint
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=zh-CN&tl=vi&dt=t&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      const translated = Array.isArray(data?.[0])
        ? data[0].map((part) => part?.[0] || '').join('').trim()
        : '';
      if (translated) {
        const out = { text: translated, source: 'online' };
        TRANSLATION_CACHE.set(clean, out);
        return out;
      }
    }
  } catch {
    // Fall through to MyMemory
  }

  // 2. Fallback: MyMemory API
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean)}&langpair=zh-CN|vi`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      const translated = (data?.responseData?.translatedText || '').trim();
      if (translated && !translated.toUpperCase().includes('QUERY LENGTH LIMIT')) {
        const out = { text: translated, source: 'online' };
        TRANSLATION_CACHE.set(clean, out);
        return out;
      }
    }
  } catch {
    // Fall through to offline gloss
  }

  return offlineGloss();
}
