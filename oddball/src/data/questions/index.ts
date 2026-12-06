import type { CategoryId, Question } from '@/lib/game/types';
import { geography } from './geography';
import { science } from './science';
import { nature } from './nature';
import { food } from './food';
import { sport } from './sport';
import { words } from './words';
import { history } from './history';
import { arts } from './arts';
import { tech } from './tech';
import { everyday } from './everyday';

export const QUESTIONS: Question[] = [
  ...geography,
  ...science,
  ...nature,
  ...food,
  ...sport,
  ...words,
  ...history,
  ...arts,
  ...tech,
  ...everyday,
];

const byId = new Map(QUESTIONS.map((q) => [q.id, q]));

export function getQuestion(id: string): Question | undefined {
  return byId.get(id);
}

export function questionsInCategory(category: CategoryId | 'mixed'): Question[] {
  return category === 'mixed' ? QUESTIONS : QUESTIONS.filter((q) => q.category === category);
}

export const TOTAL_ANSWERS = QUESTIONS.reduce((n, q) => n + q.answers.length, 0);
