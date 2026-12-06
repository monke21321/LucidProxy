import type { Answer, CategoryId, Question, QuestionDef, TierId } from './types';
import { TIER_ORDER } from './tiers';

function splitList(src: string): string[] {
  return src
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseAnswer(entry: string, tier: TierId): Answer {
  const [canonical, ...aliases] = entry
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!canonical) throw new Error(`Empty answer entry in tier ${tier}`);
  return { canonical, aliases, tier };
}

export function defineQuestions(category: CategoryId, defs: QuestionDef[]): Question[] {
  return defs.map((def) => {
    const answers: Answer[] = [];
    for (const tier of TIER_ORDER) {
      for (const entry of splitList(def[tier])) answers.push(parseAnswer(entry, tier));
    }
    const traps = Object.entries(def.traps ?? {}).map(([keys, message]) => ({
      keys: keys
        .split('|')
        .map((k) => k.trim())
        .filter(Boolean),
      message,
    }));
    return {
      id: def.id,
      category,
      prompt: def.prompt,
      hint: def.hint,
      note: def.note,
      answers,
      traps,
      stripWords: def.stripWords ?? [],
      beforeOf: def.beforeOf ?? false,
    };
  });
}
