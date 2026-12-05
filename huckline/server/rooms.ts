import { ROOM_MAX, type ChatMessage, type RoomSummary } from '../shared/protocol';

interface Room {
  id: string;
  name: string;
  code: string | null;
  members: Set<string>;
  chat: ChatMessage[];
  permanent: boolean;
}

const PUBLIC_NAMES = ['Summit Session', 'Park Laps', 'Pow Day', 'Golden Hour', 'Night Shift', 'Bluebird'];

export class Rooms {
  private rooms = new Map<string, Room>();
  private nextPublic = 0;

  constructor() {
    this.addPublic();
    this.addPublic();
  }

  private addPublic(): string {
    const name = PUBLIC_NAMES[this.nextPublic % PUBLIC_NAMES.length] + (this.nextPublic >= PUBLIC_NAMES.length ? ` ${Math.floor(this.nextPublic / PUBLIC_NAMES.length) + 1}` : '');
    const id = `pub-${++this.nextPublic}`;
    this.rooms.set(id, { id, name, code: null, members: new Set(), chat: [], permanent: this.nextPublic <= 2 });
    return id;
  }

  createPrivate(): string {
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    do {
      code = Array.from({ length: 5 }, () => letters[Math.floor(Math.random() * letters.length)]).join('');
    } while (this.byCode(code));
    const id = `prv-${code}`;
    this.rooms.set(id, { id, name: `Private ${code}`, code, members: new Set(), chat: [], permanent: false });
    return id;
  }

  byCode(code: string): string | null {
    for (const r of this.rooms.values()) if (r.code === code) return r.id;
    return null;
  }

  has(id: string) {
    return this.rooms.has(id);
  }

  quickJoin(): string {
    let best: Room | null = null;
    for (const r of this.rooms.values()) {
      if (r.code || r.members.size >= ROOM_MAX - 2) continue;
      if (!best || r.members.size > best.members.size) best = r;
    }
    return best ? best.id : this.addPublic();
  }

  add(id: string, sid: string) {
    this.rooms.get(id)?.members.add(sid);
  }

  remove(id: string, sid: string) {
    const r = this.rooms.get(id);
    if (!r) return;
    r.members.delete(sid);
    if (r.members.size === 0 && !r.permanent) this.rooms.delete(id);
  }

  count(id: string) {
    return this.rooms.get(id)?.members.size ?? 0;
  }

  members(id: string): string[] {
    return Array.from(this.rooms.get(id)?.members ?? []);
  }

  summary(id: string): RoomSummary | undefined {
    const r = this.rooms.get(id);
    return r ? { id: r.id, name: r.name, count: r.members.size, max: ROOM_MAX, isPrivate: !!r.code } : undefined;
  }

  list(): RoomSummary[] {
    return Array.from(this.rooms.values())
      .filter((r) => !r.code)
      .map((r) => this.summary(r.id)!);
  }

  pushChat(id: string, m: ChatMessage) {
    const r = this.rooms.get(id);
    if (!r) return;
    r.chat.push(m);
    if (r.chat.length > 40) r.chat.shift();
  }

  chat(id: string): ChatMessage[] {
    return this.rooms.get(id)?.chat.slice() ?? [];
  }
}
