import { EventEmitter } from "node:events";
import {
  VoiceConnectionStatus,
  entersState,
  getVoiceConnection,
  joinVoiceChannel,
  type VoiceConnection,
} from "@discordjs/voice";
import { Client, Events, GatewayIntentBits, type VoiceBasedChannel } from "discord.js";
import type { RawEffect } from "../emotes.js";

export interface EmoteBotOptions {
  token: string;
  /**
   * Nutzer-IDs aus config.json, der Reihe nach. Kennt die lokale Discord-App
   * keinen Kanal, folgt der Bot dem Kanal der ersten dieser Personen.
   */
  fallbackUserIds: string[];
  log?: (msg: string) => void;
  /** Wartezeit vor einem neuen Versuch (ms). */
  retryMs?: number;
}

/**
 * Discord-Bot, der stumm und taub im verfolgten Sprachkanal sitzt. Nur dort
 * meldet Discord die Soundboard-Effekte (VOICE_CHANNEL_EFFECT_SEND).
 *
 * Ereignisse:
 *  - "ready" (botUserId)
 *  - "effect" (RawEffect)   jeder Effekt, den Discord dem Bot schickt
 */
export class EmoteBot extends EventEmitter {
  private client: Client;
  private preferred: string | null = null;
  private joined: { guildId: string; channelId: string } | null = null;
  private retry: NodeJS.Timeout | null = null;
  private stopped = false;
  private log: (msg: string) => void;

  constructor(private opts: EmoteBotOptions) {
    super();
    this.log = opts.log ?? (() => {});
    this.client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates] });

    this.client.once(Events.ClientReady, (c) => {
      this.log(`Emote-Bot angemeldet als ${c.user.username}.`);
      this.emit("ready", c.user.id);
      this.sync();
    });
    this.client.on(Events.ShardResume, () => this.sync());
    this.client.on(Events.VoiceStateUpdate, (_old, now) => {
      if (now.id === this.client.user?.id) {
        // Aus dem Kanal geworfen oder verschoben: neu abgleichen.
        if (this.joined && now.channelId !== this.joined.channelId) this.later();
        return;
      }
      if (!this.preferred) this.sync();
    });
    this.client.on("raw", (p: { t?: string; d?: RawEffect }) => {
      if (p?.t === "VOICE_CHANNEL_EFFECT_SEND" && p.d) this.emit("effect", p.d);
    });
    this.client.on(Events.Error, (err) => this.log(`Emote-Bot: ${err.message}`));
  }

  /** Kanal, in dem der Bot gerade sitzt. Nur Effekte von dort zählen. */
  get channelId(): string | null {
    return this.joined?.channelId ?? null;
  }

  async start(): Promise<void> {
    try {
      await this.client.login(this.opts.token);
    } catch (err) {
      this.log(
        `Emote-Bot: Anmeldung gescheitert (${err instanceof Error ? err.message : String(err)}). ` +
          "Die Sprecheranzeige läuft ohne Emotes weiter. DISCORD_BOT_TOKEN in der .env prüfen.",
      );
    }
  }

  stop(): void {
    this.stopped = true;
    if (this.retry) clearTimeout(this.retry);
    this.leave();
    void this.client.destroy();
  }

  /** Kanal der lokalen Discord-App (aus der RPC-Verbindung); null = unbekannt. */
  setPreferredChannel(channelId: string | null): void {
    if (channelId === this.preferred) return;
    this.preferred = channelId;
    this.sync();
  }

  private target(): VoiceBasedChannel | null {
    if (this.preferred) {
      const ch = this.client.channels.cache.get(this.preferred);
      return ch && ch.isVoiceBased() ? ch : null;
    }
    for (const id of this.opts.fallbackUserIds) {
      for (const guild of this.client.guilds.cache.values()) {
        const ch = guild.voiceStates.cache.get(id)?.channel;
        if (ch) return ch;
      }
    }
    return null;
  }

  private sync(): void {
    if (this.stopped || !this.client.isReady()) return;
    const ch = this.target();
    if (!ch) {
      if (this.joined) this.log("Emote-Bot verlässt den Sprachkanal.");
      this.leave();
      return;
    }
    const current = getVoiceConnection(ch.guild.id);
    if (
      this.joined?.channelId === ch.id &&
      current &&
      current.state.status !== VoiceConnectionStatus.Destroyed
    ) {
      return;
    }
    if (this.joined && this.joined.guildId !== ch.guild.id) this.leave();
    this.joined = { guildId: ch.guild.id, channelId: ch.id };
    this.log(`Emote-Bot geht in „${ch.name}“.`);
    const conn = joinVoiceChannel({
      channelId: ch.id,
      guildId: ch.guild.id,
      adapterCreator: ch.guild.voiceAdapterCreator,
      selfMute: true,
      selfDeaf: true,
    });
    this.watch(conn);
  }

  /** Abbrüche abfangen: kurz auf Selbstheilung warten, sonst neu beitreten. */
  private watch(conn: VoiceConnection): void {
    if ((conn as any).__emoteWatched) return;
    (conn as any).__emoteWatched = true;
    conn.on("error", (err) => this.log(`Emote-Bot Sprachverbindung: ${err.message}`));
    conn.on(VoiceConnectionStatus.Disconnected, async () => {
      try {
        await Promise.race([
          entersState(conn, VoiceConnectionStatus.Signalling, 5_000),
          entersState(conn, VoiceConnectionStatus.Connecting, 5_000),
        ]);
      } catch {
        if (conn.state.status !== VoiceConnectionStatus.Destroyed) conn.destroy();
        this.joined = null;
        this.later();
      }
    });
  }

  private later(): void {
    if (this.stopped || this.retry) return;
    this.retry = setTimeout(() => {
      this.retry = null;
      this.joined = null;
      this.sync();
    }, this.opts.retryMs ?? 5_000);
  }

  private leave(): void {
    if (!this.joined) return;
    const conn = getVoiceConnection(this.joined.guildId);
    if (conn && conn.state.status !== VoiceConnectionStatus.Destroyed) conn.destroy();
    this.joined = null;
  }
}
