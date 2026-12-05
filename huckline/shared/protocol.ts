// Wire protocol shared by the client and the Node server.

export interface OutfitWire {
  jacket: string;
  jacketAccent: string;
  pants: string;
  helmet: string;
  goggles: string;
  gloves: string;
  skiBase: string;
  skiAccent: string;
  skiPattern: string;
  poles: string;
}

export interface Hello {
  profileId: string;
  name: string;
  tagColor: string;
  level: number;
  outfit: OutfitWire;
}

export interface PlayerPublic extends Hello {
  sid: string;
  room: string | null;
  score: number;
}

export interface RoomSummary {
  id: string;
  name: string;
  count: number;
  max: number;
  isPrivate: boolean;
}

export interface ChatMessage {
  id: number;
  sid: string;
  name: string;
  color: string;
  text: string;
  t: number;
  system?: boolean;
}

export interface JoinResult {
  ok: boolean;
  error?: string;
  room?: RoomSummary;
  players?: PlayerPublic[];
  chat?: ChatMessage[];
}

/**
 * Packed rider state, 21 numbers:
 * [senderTimeMs, px,py,pz, qx,qy,qz,qw, crouch, lean, tuck, grabIdx, grabBlend,
 *  butter, railBal, wind, compression, braking, crash, modeIdx(+10 if switch), speed]
 */
export type StatePacket = number[];
export const STATE_LEN = 21;

export interface LeaderEntry {
  profileId: string;
  name: string;
  color: string;
  score: number;
  bestTrick: string;
  date: number;
}

export type Board = 'daily' | 'all' | 'trick';

export interface RunSubmit {
  score: number;
  bestTrick: string;
  bestTrickScore: number;
  time: number;
}

export interface DuelStart {
  duelId: string;
  startAt: number; // server time ms when the countdown ends
  duration: number; // seconds
  opponent: { sid: string; name: string; color: string };
}

export interface DuelResult {
  duelId: string;
  scores: Record<string, number>;
  names: Record<string, string>;
  winner: string | null; // sid, null = draw
  reason: string;
}

export const ROOM_MAX = 16;
export const DUEL_SECONDS = 150;
export const MAX_SCORE = 5_000_000;
