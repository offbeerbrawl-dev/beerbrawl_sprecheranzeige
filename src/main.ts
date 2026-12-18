import { join } from "node:path";
import { ROOT, loadConfig, loadCredentials, loadEnv } from "./config.js";
import { startDemo } from "./demo.js";
import { EmoteBot } from "./discord/bot.js";
import { EmoteGate, type RawEffect } from "./emotes.js";
import { DiscordSession, type ChannelInfo } from "./discord/session.js";
import { OverlayServer } from "./server.js";
import { VoiceStateStore, type VoiceState } from "./state.js";

const log = (msg: string) => console.log(`[${new Date().toLocaleTimeString("de-DE")}] ${msg}`);

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const demoAt = args.indexOf("--demo");
  const cfg = loadConfig();
  const server = new OverlayServer(cfg);
  const store = new VoiceStateStore(cfg, (snap) => server.broadcast(snap));
  server.setTalkHooks({ stats: () => store.stats(), reset: () => store.resetStats() });

  await server.listen();
  log(`Overlay: http://127.0.0.1:${cfg.port}/  (als Browserquelle 1920 x 1080 in OBS)`);
  watchKeys(server, store);

  if (demoAt >= 0) {
    const count = Number(args[demoAt + 1]) || 5;
    startDemo(cfg, store, count, () => server.showRanking(), (e) => server.emote(e));
    log(`Demo-Modus mit ${count} Korken, ohne Discord. Beenden mit Strg+C.`);
    return;
  }

  const session = new DiscordSession({
    creds: loadCredentials(),
    channel: cfg.channel,
    tokenFile: join(ROOT, ".token-cache.json"),
    log,
  });
  session.on("channel", (ch: ChannelInfo | null) => store.setChannel(ch?.id ?? null, ch?.voiceStates));
  session.on("voice", (kind: "create" | "update" | "delete", vs: VoiceState) => {
    if (kind === "create") store.voiceStateCreate(vs);
    else if (kind === "update") store.voiceStateUpdate(vs);
    else store.voiceStateDelete(vs);
  });
  session.on("speaking", (on: boolean, id: string) =>
    on ? store.speakingStart(id) : store.speakingStop(id),
  );
  const bot = startEmoteBot(cfg, store, server);
  session.on("channel", (ch: ChannelInfo | null) => bot?.setPreferredChannel(ch?.id ?? null));
  session.on("fatal", (err: Error) => {
    console.error(`\n${err.message}\n`);
    process.exit(1);
  });
  if (!cfg.people.some((p) => p.discordId)) {
    log('Hinweis: In der Konfiguration steht noch keine Nutzer-ID, alle erscheinen als Gäste. IDs zeigt "npm run who".');
  }
  await session.start();
}

/** Startet den Emote-Bot, wenn ein Bot-Token in der .env steht. */
function startEmoteBot(
  cfg: ReturnType<typeof loadConfig>,
  store: VoiceStateStore,
  server: OverlayServer,
): EmoteBot | null {
  if (!cfg.emotes.enabled) return null;
  const token = loadEnv().DISCORD_BOT_TOKEN;
  if (!token) {
    log("Hinweis: Kein DISCORD_BOT_TOKEN in der .env, Emotes sind aus. Anleitung im README.");
    return null;
  }
  const bot = new EmoteBot({
    token,
    fallbackUserIds: cfg.people.map((p) => p.discordId).filter(Boolean),
    log,
  });
  const gate = new EmoteGate({
    max: cfg.emotes.max,
    ms: cfg.emotes.ms,
    visible: (id) => store.snapshot().corks.some((c) => c.id === id),
  });
  // Der eigene Bot bekommt nie einen Korken.
  bot.on("ready", (id: string) => {
    if (!cfg.ignore.includes(id)) cfg.ignore.push(id);
  });
  bot.on("effect", (raw: RawEffect) => {
    const e = gate.accept(raw, bot.channelId);
    if (e) server.emote(e);
  });
  void bot.start();
  return bot;
}

/** Tasten im Programmfenster: L zeigt die Rangliste, R setzt die Redezeit zurück. */
function watchKeys(server: OverlayServer, store: VoiceStateStore): void {
  const input = process.stdin;
  if (!input.isTTY) return;
  input.setRawMode(true);
  input.resume();
  input.setEncoding("utf8");
  input.on("data", (key: string) => {
    if (key === "\u0003") process.exit(0); // Strg+C
    const k = key.toLowerCase();
    if (k === "l") {
      const rows = server.showRanking();
      log(
        rows.length
          ? `Rangliste gezeigt: ${rows.map((r) => `${r.name} ${Math.round(r.share * 100)} %`).join(", ")}`
          : "Rangliste gezeigt, bisher hat niemand gesprochen.",
      );
    } else if (k === "r") {
      store.resetStats();
      log("Redezeit zurückgesetzt.");
    }
  });
  log("Tasten in diesem Fenster: L = Labertasche des Abends zeigen, R = Redezeit zurücksetzen, Strg+C = beenden.");
}

main().catch((err) => {
  console.error(`\n${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
