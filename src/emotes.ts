/** Emoji eines Soundboard-Tons, wie Discord es in VOICE_CHANNEL_EFFECT_SEND meldet. */
export interface Emoji {
  /** Unicode-Zeichen (z. B. "👍") oder Name des eigenen Server-Emojis. */
  name: string | null;
  /** Nur bei eigenen Server-Emojis: ID für das Bild auf cdn.discordapp.com. */
  id: string | null;
  animated: boolean;
}

/** Ein Emote, das über einem Korken aufsteigen soll. */
export interface Emote {
  userId: string;
  emoji: Emoji;
}

/** Rohdaten von VOICE_CHANNEL_EFFECT_SEND (nur die Felder, die wir brauchen). */
export interface RawEffect {
  channel_id?: string | null;
  user_id?: string | null;
  emoji?: { name?: string | null; id?: string | null; animated?: boolean | null } | null;
  [key: string]: unknown;
}

export interface EmoteGateOptions {
  /** Höchstzahl gleichzeitig sichtbarer Emotes pro Korken. */
  max: number;
  /** So lange ist ein Emote sichtbar (ms). */
  ms: number;
  /** Hat die Person gerade einen Korken? */
  visible: (userId: string) => boolean;
  /** Uhr, in Tests austauschbar. */
  now?: () => number;
}

/** Zieht das Emoji aus einem Effekt. Ohne brauchbares Emoji: null. */
export function emojiOf(raw: RawEffect): Emoji | null {
  const e = raw?.emoji;
  if (!e) return null;
  const id = e.id && /^\d+$/.test(String(e.id)) ? String(e.id) : null;
  const name = e.name ? String(e.name) : null;
  if (!id && !name) return null;
  return { name, id, animated: !!e.animated };
}

/**
 * Entscheidet, welche Effekte als Emote am Korken erscheinen: nur aus dem
 * verfolgten Kanal, nur mit Emoji, nur für Personen mit Korken und höchstens
 * `max` gleichzeitig pro Person.
 */
export class EmoteGate {
  private active = new Map<string, number[]>();
  private now: () => number;

  constructor(private opts: EmoteGateOptions) {
    this.now = opts.now ?? Date.now;
  }

  accept(raw: RawEffect, channelId: string | null): Emote | null {
    if (!raw || !channelId || String(raw.channel_id ?? "") !== channelId) return null;
    const userId = raw.user_id ? String(raw.user_id) : "";
    if (!userId) return null;
    const emoji = emojiOf(raw);
    if (!emoji) return null;
    if (!this.opts.visible(userId)) return null;

    const t = this.now();
    const running = (this.active.get(userId) ?? []).filter((at) => t - at < this.opts.ms);
    if (running.length >= Math.max(1, this.opts.max)) {
      this.active.set(userId, running);
      return null;
    }
    running.push(t);
    this.active.set(userId, running);
    return { userId, emoji };
  }
}
