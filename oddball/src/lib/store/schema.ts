import { z } from 'zod';
import { CATEGORY_IDS, TIER_IDS } from '@/lib/game/types';

export const STORE_VERSION = 1;

const tier = z.enum(TIER_IDS);
const category = z.union([z.enum(CATEGORY_IDS), z.literal('mixed')]);

export const outcomeSchema = z.object({
  questionId: z.string(),
  result: z.enum(['valid', 'miss', 'timeout']),
  answer: z.string().nullable(),
  input: z.string().nullable(),
  tier: tier.nullable(),
  points: z.number().int().min(0).max(100),
  strikes: z.number().int().min(0),
  ms: z.number().min(0),
});

export const recordSchema = z.object({
  id: z.string(),
  mode: z.enum(['daily', 'archive', 'free']),
  day: z.number().int().nullable(),
  category,
  hard: z.boolean(),
  startedAt: z.number(),
  finishedAt: z.number(),
  outcomes: z.array(outcomeSchema),
  score: z.number().int().min(0),
  max: z.number().int().min(0),
});

export const settingsSchema = z.object({
  theme: z.enum(['system', 'light', 'dark']),
  motion: z.enum(['system', 'reduce', 'full']),
  sound: z.boolean(),
  volume: z.number().min(0).max(1),
  haptics: z.boolean(),
  showBoard: z.boolean(),
  hardMode: z.boolean(),
  freeTimer: z.union([z.literal(0), z.literal(20), z.literal(30), z.literal(45)]),
  freeStrikes: z.union([z.literal(1), z.literal(3), z.literal(99)]),
  freeLength: z.union([z.literal(5), z.literal(10), z.literal(15)]),
  freeCategory: category,
});

export const partyRecordSchema = z.object({
  id: z.string(),
  finishedAt: z.number(),
  rounds: z.number().int(),
  standings: z.array(z.object({ name: z.string(), color: z.string(), score: z.number().int() })),
});

/** Shape of an exported save file. In-progress games are not exported. */
export const exportSchema = z.object({
  app: z.literal('oddball'),
  version: z.number().int(),
  exportedAt: z.number(),
  data: z.object({
    settings: settingsSchema,
    history: z.array(recordSchema),
    collection: z.record(z.string(), z.array(z.string())),
    partyHistory: z.array(partyRecordSchema),
    roster: z.array(z.string()),
    onboarded: z.boolean(),
  }),
});

export type ExportFile = z.infer<typeof exportSchema>;
