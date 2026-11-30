/**
 * Speaker detection for quote Scenes (scenebeat-scene-visuals Requirement 3,
 * criteria 3.3 to 3.8). Pure, no I/O.
 */
import type { QuoteMatch } from './assignTemplate';

/** English `<V>` (criterion 3.3). */
const VERBS_EN = ['said', 'says', 'asked', 'asks', 'told us', 'wrote', 'writes', 'explained', 'added', 'replied'];
/** Chinese `<V>` (criterion 3.6), longest first so `说道` wins over `说`. */
const VERBS_ZH = ['说道', '问道', '写道', '表示', '指出', '强调', '提到', '回答', '感叹', '说', '问', '讲'];
/** Fixed Chinese `<M>` (criterion 3.6), longest first. */
const MODIFIERS_ZH = ['曾经', '也', '还', '又', '曾', '就', '便'];
const PRONOUNS_EN = new Set(['He', 'She', 'They', 'I', 'We', 'You', 'It']);
const PRONOUNS_ZH = new Set(['他', '她', '它', '我', '你', '他们', '她们', '我们', '你们', '大家']);

const EN_NAME_RE = /^[A-Z][\p{L}'’.-]*(?: [A-Z][\p{L}'’.-]*){0,3}$/u;
const EN_ROLE_RE = /^(?:the|The|our|Our|my|My)(?: [a-z]+){1,2}$/;
const ZH_SPEAKER_RE = /^[\p{Script=Han}A-Za-z ·]{1,8}$/u;
const HAN_MODIFIER_RE = /\p{Script=Han}{1,3}[着地]$/u;
const VERB_EN_ALT = VERBS_EN.map((v) => v.replace(' ', '\\s+')).join('|');
const TERMINATOR = '[.!?。！？…]';

/** A detected Speaker and the span of its attribution in the text (UTF-16, end exclusive). */
export interface SpeakerMatch {
  speaker: string;
  start: number;
  end: number;
}

function acceptEnglish(s: string): boolean {
  if (PRONOUNS_EN.has(s)) return false;
  return EN_NAME_RE.test(s) || EN_ROLE_RE.test(s);
}

function acceptChinese(s: string): boolean {
  return ZH_SPEAKER_RE.test(s) && s.trim() === s && !PRONOUNS_ZH.has(s);
}

/** The clause before the quotation: trimmed, without a trailing mark, after the last separator. */
function leadClause(text: string, quoteStart: number, trailing: RegExp): { clause: string; start: number } {
  const before = text.slice(0, quoteStart);
  const trimmedEnd = before.replace(/\s+$/u, '').replace(trailing, '').replace(/\s+$/u, '');
  const cut = Math.max(
    trimmedEnd.lastIndexOf('，'),
    trimmedEnd.lastIndexOf(','),
    trimmedEnd.lastIndexOf(';'),
    trimmedEnd.lastIndexOf('；'),
  );
  const raw = trimmedEnd.slice(cut + 1);
  const lead = raw.length - raw.trimStart().length;
  return { clause: raw.trim(), start: cut + 1 + lead };
}

function englishBefore(text: string, q: QuoteMatch): SpeakerMatch | null {
  const { clause, start } = leadClause(text, q.start, /[,:]$/);
  const m = new RegExp(`^(.+?)\\s+(?:${VERB_EN_ALT})$`).exec(clause);
  if (!m || !acceptEnglish(m[1])) return null;
  return { speaker: m[1], start, end: q.start };
}

function englishAfter(text: string, q: QuoteMatch): SpeakerMatch | null {
  const after = text.slice(q.end);
  const skip = after.length - after.replace(/^[,，\s]+/u, '').length;
  const rest = after.slice(skip);
  const sFirst = new RegExp(`^(.+?)\\s+(?:${VERB_EN_ALT})(?=${TERMINATOR}|$)`, 'u').exec(rest);
  if (sFirst && acceptEnglish(sFirst[1])) {
    return { speaker: sFirst[1], start: q.end, end: q.end + skip + sFirst[0].length };
  }
  const vFirst = new RegExp(`^(?:${VERB_EN_ALT})\\s+([^.!?。！？…]+?)\\s*(?=${TERMINATOR}|$)`, 'u').exec(rest);
  if (vFirst && acceptEnglish(vFirst[1])) {
    return { speaker: vFirst[1], start: q.end, end: q.end + skip + vFirst[0].length };
  }
  return null;
}

function chineseBefore(text: string, q: QuoteMatch): SpeakerMatch | null {
  const { clause, start } = leadClause(text, q.start, /[：:，,]$/);
  for (const verb of VERBS_ZH) {
    if (!clause.endsWith(verb)) continue;
    const head = clause.slice(0, clause.length - verb.length);
    // Modifier candidates in order: one to three Han plus 着/地, the fixed list, then none.
    const candidates: string[] = [];
    for (let n = 1; n <= 3; n += 1) {
      const m = new RegExp(`\\p{Script=Han}{${n}}[着地]$`, 'u').exec(head);
      if (m && HAN_MODIFIER_RE.test(m[0])) candidates.push(m[0]);
    }
    for (const mod of MODIFIERS_ZH) if (head.endsWith(mod)) candidates.push(mod);
    candidates.push('');
    for (const mod of candidates) {
      const s = head.slice(0, head.length - mod.length);
      if (s === '' || !ZH_SPEAKER_RE.test(s) || s.trim() !== s) continue;
      // The first valid split decides; a pronoun there means no Speaker.
      return acceptChinese(s) ? { speaker: s, start, end: q.start } : null;
    }
  }
  return null;
}

/**
 * Finds the Speaker of the quotation `q` in `text`, or null. The Speaker is
 * always a substring of the text outside the quotation (criterion 3.8).
 */
export function findSpeakerMatch(text: string, q: QuoteMatch): SpeakerMatch | null {
  return englishBefore(text, q) ?? englishAfter(text, q) ?? chineseBefore(text, q);
}

/** The Speaker name of the quotation `q`, or null. */
export function findSpeaker(text: string, q: QuoteMatch): string | null {
  return findSpeakerMatch(text, q)?.speaker ?? null;
}
