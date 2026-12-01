import type { Config } from "./config.js";

/** Ein Eintrag aus voice_states bzw. ein VOICE_STATE_*-Event von Discord. */
export interface VoiceState {
  nick?: string | null;
  /** Stumm- und Taub-Status, wie Discord ihn meldet. */
  voice_state?: {
    mute?: boolean;
    deaf?: boolean;
    self_mute?: boolean;
    self_deaf?: boolean;
    suppress?: boolean;
  };
  user: {
    id: string;
    username?: string;
    global_name?: string | null;
    bot?: boolean;
  };
}

export interface Cork {
  id: string;
  /** Anzeigename aus Discord. */
  name: string;
  known: boolean;
  image: string;
  speaking: boolean;
  /** "muted" = Mikro aus, "deaf" = hört nichts (schließt stumm ein). */
  status: CorkStatus;
  /** Name unter dem Korken zeigen (nur Gäste, abschaltbar). */
  showName: boolean;
}

export type CorkStatus = "ok" | "muted" | "deaf";

/** Redezeit einer Person seit dem Programmstart (oder dem letzten Zurücksetzen). */
export interface TalkStat {
  id: string;
  name: string;
  known: boolean;
  image: string;
  /** Personenfarbe, Gäste in der Gastfarbe. */
  color: string;
  ms: number;
  /** Anteil an der gesamten Redezeit, 0 bis 1. */
  share: number;
}

export interface Snapshot {
  channelId: string | null;
  corks: Cork[];
}

type Cancel = () => void;
/** Zeitgeber, in Tests austauschbar. */
export type Schedule = (fn: () => void, ms: number) => Cancel;

const realSchedule: Schedule = (fn, ms) => {
  const t = setTimeout(fn, ms);
  return () => clearTimeout(t);
};

interface Member {
  state: VoiceState;
  joined: number;
}

interface Talk {
  ms: number;
  /** Zeitpunkt, seit dem die Person gerade spricht, sonst null. */
  since: number | null;
  name: string;
}

type StateConfig = Pick<Config, "people" | "ignore" | "guest" | "lingerMs" | "showGuestNames"> & {
  layout: Pick<Config["layout"], "max">;
};

/**
 * Hält fest, wer im Kanal ist und wer spricht. Kennt weder Discord noch HTTP:
 * Events rein, Momentaufnahmen raus.
 */
export class VoiceStateStore {
  private members = new Map<string, Member>();
  private speaking = new Set<string>();
  private lingering = new Map<string, Cancel>();
  private channelId: string | null = null;
  private seq = 0;
  private last = "";
  private talk = new Map<string, Talk>();

  constructor(
    private cfg: StateConfig,
    private onChange: (snap: Snapshot) => void = () => {},
    private schedule: Schedule = realSchedule,
    /** Uhr für die Redezeit, in Tests austauschbar. */
    private now: () => number = Date.now,
  ) {}

  /** Neuer Kanal (oder null = kein Kanal / keine Verbindung). Ersetzt alles. */
  setChannel(channelId: string | null, voiceStates: VoiceState[] = []): void {
    for (const cancel of this.lingering.values()) cancel();
    this.lingering.clear();
    this.speaking.clear();
    for (const id of this.talk.keys()) this.talkStop(id);
    this.members.clear();
    this.channelId = channelId;
    if (channelId) for (const vs of voiceStates) this.put(vs);
    this.emit();
  }

  reset(): void {
    this.setChannel(null);
  }

  voiceStateCreate(vs: VoiceState): void {
    this.put(vs);
    this.emit();
  }

  voiceStateUpdate(vs: VoiceState): void {
    this.put(vs);
    this.emit();
  }

  voiceStateDelete(vs: VoiceState): void {
    const id = vs?.user?.id;
    if (!id) return;
    this.members.delete(id);
    this.clearSpeaking(id);
    this.talkStop(id);
    this.emit();
  }

  speakingStart(userId: string): void {
    this.lingering.get(userId)?.();
    this.lingering.delete(userId);
    this.speaking.add(userId);
    this.talkStart(userId);
    this.emit();
  }

  speakingStop(userId: string): void {
    // Die Redezeit endet sofort, das Nachleuchten zählt nicht mit.
    this.talkStop(userId);
    if (!this.speaking.has(userId)) return;
    this.lingering.get(userId)?.();
    const done = () => {
      this.lingering.delete(userId);
      this.speaking.delete(userId);
      this.emit();
    };
    if (this.cfg.lingerMs <= 0) done();
    else this.lingering.set(userId, this.schedule(done, this.cfg.lingerMs));
  }

  snapshot(): Snapshot {
    const ignore = new Set(this.cfg.ignore);
    const order = new Map<string, number>();
    this.cfg.people.forEach((p, i) => {
      if (p.discordId && !order.has(p.discordId)) order.set(p.discordId, i);
    });

    const visible = [...this.members.entries()].filter(
      ([id, m]) => !m.state.user.bot && !ignore.has(id),
    );
    const known = visible
      .filter(([id]) => order.has(id))
      .sort((a, b) => order.get(a[0])! - order.get(b[0])!);
    const guests = visible.filter(([id]) => !order.has(id)).sort((a, b) => a[1].joined - b[1].joined);

    const corks = [...known, ...guests].slice(0, this.cfg.layout.max).map(([id, m]): Cork => {
      const person = order.has(id) ? this.cfg.people[order.get(id)!] : undefined;
      return {
        id,
        name: displayName(m.state),
        known: !!person,
        image: person ? person.image : this.cfg.guest.image,
        speaking: this.speaking.has(id),
        status: statusOf(m.state),
        showName: !person && this.cfg.showGuestNames,
      };
    });
    return { channelId: this.channelId, corks };
  }

  /**
   * Redezeit aller, die seit dem Start (oder dem letzten Zurücksetzen) gesprochen
   * haben, längste zuerst. Bleibt erhalten, wenn jemand den Kanal verlässt.
   */
  stats(): TalkStat[] {
    const ignore = new Set(this.cfg.ignore);
    const t = this.now();
    const rows = [...this.talk.entries()]
      .filter(([id]) => !ignore.has(id))
      .map(([id, e]) => ({ id, e, ms: e.ms + (e.since === null ? 0 : Math.max(0, t - e.since)) }))
      .filter((r) => r.ms > 0)
      .sort((a, b) => b.ms - a.ms);
    const total = rows.reduce((sum, r) => sum + r.ms, 0);
    return rows.map(({ id, e, ms }): TalkStat => {
      const person = this.cfg.people.find((p) => p.discordId && p.discordId === id);
      return {
        id,
        name: person ? person.name : e.name,
        known: !!person,
        image: person ? person.image : this.cfg.guest.image,
        color: person ? person.color : this.cfg.guest.color,
        ms,
        share: total > 0 ? ms / total : 0,
      };
    });
  }

  /** Redezeit auf null. Wer gerade spricht, zählt ab jetzt neu. */
  resetStats(): void {
    const t = this.now();
    for (const [id, e] of [...this.talk.entries()]) {
      if (e.since === null) this.talk.delete(id);
      else {
        e.ms = 0;
        e.since = t;
      }
    }
  }

  private put(vs: VoiceState): void {
    const id = vs?.user?.id;
    if (!id || !this.channelId) return;
    const old = this.members.get(id);
    this.members.set(id, { state: vs, joined: old ? old.joined : this.seq++ });
    const talk = this.talk.get(id);
    if (talk) talk.name = displayName(vs);
  }

  private talkStart(id: string): void {
    const member = this.members.get(id);
    // Nur Leute zählen, die im Kanal bekannt sind und gezeigt werden dürfen.
    if (!member || member.state.user.bot) return;
    const e = this.talk.get(id) ?? { ms: 0, since: null, name: displayName(member.state) };
    if (e.since === null) e.since = this.now();
    this.talk.set(id, e);
  }

  private talkStop(id: string): void {
    const e = this.talk.get(id);
    if (!e || e.since === null) return;
    e.ms += Math.max(0, this.now() - e.since);
    e.since = null;
  }

  private clearSpeaking(id: string): void {
    this.lingering.get(id)?.();
    this.lingering.delete(id);
    this.speaking.delete(id);
  }

  /** Meldet nur weiter, wenn sich die Anzeige wirklich ändert. */
  private emit(): void {
    const snap = this.snapshot();
    const key = JSON.stringify(snap);
    if (key === this.last) return;
    this.last = key;
    this.onChange(snap);
  }
}

/** Taub geht vor stumm. Die nur lokale Stummschaltung (eigener Client) zählt nicht. */
export function statusOf(vs: VoiceState): CorkStatus {
  const v = vs.voice_state;
  if (!v) return "ok";
  if (v.deaf || v.self_deaf) return "deaf";
  if (v.mute || v.self_mute) return "muted";
  return "ok";
}

export function displayName(vs: VoiceState): string {
  return vs.nick || vs.user.global_name || vs.user.username || vs.user.id;
}
