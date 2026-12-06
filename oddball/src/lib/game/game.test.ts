import { describe, expect, it } from 'vitest';
import { QUESTIONS, getQuestion } from '@/data/questions';
import { buildIndex, editDistance, matchAnswer, normalizeKey } from './match';
import { dailyQuestionIds, dateForDay, dayNumberFor, formatCountdown, msUntilNextDay } from './daily';
import { shareText, totalScore } from './scoring';
import { CATEGORY_IDS, type QuestionOutcome } from './types';

function q(id: string) {
  const found = getQuestion(id);
  if (!found) throw new Error(`missing question ${id}`);
  return found;
}

function expectValid(id: string, input: string, canonical: string) {
  const r = matchAnswer(q(id), input);
  expect(r.kind, `${input} → ${JSON.stringify(r)}`).toBe('valid');
  if (r.kind === 'valid') expect(r.answer.canonical).toBe(canonical);
}

describe('normalisation', () => {
  it('strips accents, punctuation, case and leading articles', () => {
    expect(normalizeKey('  The Côte d’Ivoire! ')).toBe('cotedivoire');
    expect(normalizeKey('St. Paul')).toBe('saintpaul');
    expect(normalizeKey('G&T')).toBe('gandt');
    expect(normalizeKey('C++')).toBe('c++');
  });

  it('computes edit distance with transpositions', () => {
    expect(editDistance('kitten', 'sitting')).toBe(3);
    expect(editDistance('zambia', 'zabmia')).toBe(1);
    expect(editDistance('abc', 'abc')).toBe(0);
  });
});

describe('matching', () => {
  it('accepts exact answers and aliases', () => {
    expectValid('geo-germany-neighbours', 'Czechia', 'Czech Republic');
    expectValid('geo-germany-neighbours', 'the netherlands', 'Netherlands');
    expectValid('geo-us-capitals', 'St Paul', 'Saint Paul');
    expectValid('sci-elements', 'aluminum', 'Aluminium');
  });

  it('forgives small typos on longer words', () => {
    expectValid('geo-africa', 'Mozambiqe', 'Mozambique');
    expectValid('sci-elements', 'praseodymum', 'Praseodymium');
  });

  it('does not fuzzy-match very short inputs', () => {
    expect(matchAnswer(q('words-greek-letters'), 'Pie').kind).toBe('invalid');
    expect(matchAnswer(q('words-greek-letters'), 'Pi').kind).toBe('valid');
  });

  it('handles plurals and stripped trailing words', () => {
    expectValid('nat-sharks', 'Great white shark', 'Great white');
    expectValid('food-cheese', 'cream cheese', 'Cream');
    expectValid('sci-organs', 'kidneys', 'Kidney');
    expectValid('ev-knots', 'bowline knot', 'Bowline');
  });

  it('takes the noun before "of" for collective nouns', () => {
    expectValid('words-collective-nouns', 'a murder of crows', 'Murder');
    expectValid('words-collective-nouns', 'Parliament', 'Parliament');
  });

  it('explains trap answers', () => {
    const r = matchAnswer(q('sci-planets'), 'Pluto');
    expect(r.kind).toBe('trap');
    const g = matchAnswer(q('hist-greek-gods'), 'Jupiter');
    expect(g.kind).toBe('trap');
  });

  it('reports ambiguous surnames', () => {
    const r = matchAnswer(q('hist-us-presidents'), 'Roosevelt');
    expect(r.kind).toBe('ambiguous');
    expectValid('hist-us-presidents', 'FDR', 'Franklin D. Roosevelt');
  });

  it('rejects nonsense and empty input', () => {
    expect(matchAnswer(q('geo-oceans'), 'Lake Placid').kind).toBe('invalid');
    expect(matchAnswer(q('geo-oceans'), '   ').kind).toBe('empty');
    expect(matchAnswer(q('geo-oceans'), '!!!').kind).toBe('empty');
  });
});

describe('question bank integrity', () => {
  it('has unique ids and valid categories', () => {
    const ids = new Set<string>();
    for (const question of QUESTIONS) {
      expect(ids.has(question.id), question.id).toBe(false);
      ids.add(question.id);
      expect(CATEGORY_IDS).toContain(question.category);
    }
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(60);
  });

  it('every category has at least four prompts', () => {
    for (const c of CATEGORY_IDS) {
      expect(QUESTIONS.filter((x) => x.category === c).length, c).toBeGreaterThanOrEqual(4);
    }
  });

  it('every prompt has an answer in every tier', () => {
    for (const question of QUESTIONS) {
      for (const tier of ['obvious', 'offbeat', 'obscure', 'oddball'] as const) {
        expect(
          question.answers.some((a) => a.tier === tier),
          `${question.id} is missing ${tier}`,
        ).toBe(true);
      }
    }
  });

  it('has no stray punctuation placeholders or empty names', () => {
    for (const question of QUESTIONS) {
      for (const a of question.answers) {
        expect(a.canonical, question.id).not.toMatch(/[?]/);
        expect(normalizeKey(a.canonical).length, `${question.id}: ${a.canonical}`).toBeGreaterThan(0);
      }
    }
  });

  it('canonical answers are not duplicated within a prompt', () => {
    for (const question of QUESTIONS) {
      const seen = new Map<string, string>();
      for (const a of question.answers) {
        const key = normalizeKey(a.canonical);
        expect(seen.has(key), `${question.id}: "${a.canonical}" duplicates "${seen.get(key)}"`).toBe(false);
        seen.set(key, a.canonical);
      }
    }
  });

  it('every canonical answer matches itself', () => {
    for (const question of QUESTIONS) {
      buildIndex(question);
      for (const a of question.answers) {
        const r = matchAnswer(question, a.canonical);
        expect(r.kind === 'valid' && r.answer === a, `${question.id}: ${a.canonical} → ${JSON.stringify(r)}`).toBe(
          true,
        );
      }
    }
  });

  it('no trap key shadows a valid answer', () => {
    for (const question of QUESTIONS) {
      const answerKeys = new Set(
        question.answers.flatMap((a) => [a.canonical, ...a.aliases].map((s) => normalizeKey(s))),
      );
      for (const t of question.traps) {
        for (const k of t.keys) {
          expect(answerKeys.has(normalizeKey(k)), `${question.id}: trap "${k}" is also an answer`).toBe(false);
        }
      }
    }
  });

  it('the element prompt lists all 118 elements', () => {
    expect(q('sci-elements').answers.length).toBe(118);
    expect(q('geo-africa').answers.length).toBe(54);
    expect(q('geo-us-capitals').answers.length).toBe(50);
    expect(q('hist-us-presidents').answers.length).toBe(45);
    expect(q('words-greek-letters').answers.length).toBe(24);
    expect(q('words-nato-alphabet').answers.length).toBe(26);
  });
});

describe('daily sets', () => {
  it('numbers days from launch in local time', () => {
    expect(dayNumberFor(new Date(2026, 9, 1, 0, 0, 1))).toBe(1);
    expect(dayNumberFor(new Date(2026, 9, 1, 23, 59, 59))).toBe(1);
    expect(dayNumberFor(new Date(2026, 11, 6, 12))).toBe(67);
    const d = dateForDay(67);
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 11, 6]);
  });

  it('is deterministic and never repeats within a set', () => {
    for (let day = 1; day < 200; day++) {
      const ids = dailyQuestionIds(day);
      expect(ids).toHaveLength(6);
      expect(new Set(ids).size).toBe(6);
      expect(dailyQuestionIds(day)).toEqual(ids);
    }
  });

  it('cycles through the whole bank before repeating', () => {
    const perCycle = Math.floor(QUESTIONS.length / 6);
    const seen = new Set<string>();
    for (let day = 1; day <= perCycle; day++) dailyQuestionIds(day).forEach((id) => seen.add(id));
    expect(seen.size).toBe(perCycle * 6);
  });

  it('formats a countdown to midnight', () => {
    const now = new Date(2026, 11, 6, 23, 59, 0);
    expect(msUntilNextDay(now)).toBe(60_000);
    expect(formatCountdown(3_723_000)).toBe('01:02:03');
  });
});

describe('scoring and sharing', () => {
  const outcomes: QuestionOutcome[] = [
    { questionId: 'a', result: 'valid', answer: 'X', input: 'x', tier: 'oddball', points: 100, strikes: 0, ms: 1 },
    { questionId: 'b', result: 'valid', answer: 'Y', input: 'y', tier: 'obvious', points: 25, strikes: 1, ms: 1 },
    { questionId: 'c', result: 'timeout', answer: null, input: null, tier: null, points: 0, strikes: 0, ms: 1 },
  ];

  it('totals points', () => {
    expect(totalScore(outcomes)).toBe(125);
  });

  it('builds share text', () => {
    expect(shareText({ label: 'Oddball #5', outcomes })).toBe('Oddball #5 · 125/300\n🟠⚪⚫');
  });
});
