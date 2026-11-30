/** Big-number Direction from Up_Words and Down_Words (Requirement 2). Pure, no I/O. */

export type Direction = 'up' | 'down' | 'none';

/** Chinese substrings (criteria 2.2, 2.3). */
const UP_ZH = ['增长', '增加', '上涨', '上升', '提升', '提高', '翻倍', '翻番', '涨', '多了'];
const DOWN_ZH = ['下降', '减少', '下跌', '降低', '跌', '缩减', '缩水', '少了'];

/** English whole words, lowercase (criteria 2.2, 2.3). */
const UP_EN = new Set([
  'up', 'rise', 'rises', 'rose', 'risen', 'rising', 'grow', 'grows', 'grew', 'grown', 'growth',
  'increase', 'increases', 'increased', 'gain', 'gained', 'jump', 'jumped', 'surge', 'surged',
  'double', 'doubled', 'triple', 'tripled',
]);
const DOWN_EN = new Set([
  'down', 'fall', 'falls', 'fell', 'fallen', 'drop', 'drops', 'dropped', 'decrease', 'decreases',
  'decreased', 'decline', 'declined', 'cut', 'shrink', 'shrank',
]);

/** Comparatives that count only when the next word is not `than` (criterion 2.4). */
const UP_COMPARATIVES = new Set(['more', 'higher']);
const DOWN_COMPARATIVES = new Set(['fewer', 'less', 'lower']);

export function detectDirection(text: string): Direction {
  let up = UP_ZH.some((w) => text.includes(w));
  let down = DOWN_ZH.some((w) => text.includes(w));
  const words = text.toLowerCase().match(/[A-Za-z]+/g) ?? [];
  words.forEach((word, i) => {
    const comparative = words[i + 1] !== 'than';
    if (UP_EN.has(word) || (comparative && UP_COMPARATIVES.has(word))) up = true;
    if (DOWN_EN.has(word) || (comparative && DOWN_COMPARATIVES.has(word))) down = true;
  });
  return up === down ? 'none' : up ? 'up' : 'down';
}
