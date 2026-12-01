import type { Config } from "./config.js";
import type { VoiceState, VoiceStateStore } from "./state.js";

const GUEST_NAMES = ["Zuschauer_42", "Gast mit langem Namen", "xX_Bierkönig_Xx"];

/**
 * Demo-Modus: stellt ohne Discord einen Kanal mit `count` Personen nach und
 * lässt sie abwechselnd sprechen. Passt dafür die Nutzer-IDs in cfg an.
 */
export function startDemo(
  cfg: Config,
  store: VoiceStateStore,
  count: number,
  showRanking: () => void = () => {},
): void {
  const n = Math.max(1, Math.min(count, cfg.layout.max));
  const guests = n >= 8 ? 2 : n >= 4 ? 1 : 0;
  const known = Math.min(n - guests, cfg.people.length);

  const states: VoiceState[] = [];
  cfg.people.forEach((p, i) => {
    p.discordId = `demo-${i}`;
    if (i < known) states.push({ nick: p.name, user: { id: p.discordId, username: p.name } });
  });
  for (let i = 0; states.length < n; i++) {
    states.push({ nick: GUEST_NAMES[i % GUEST_NAMES.length]!, user: { id: `gast-${i}`, username: `gast${i}` } });
  }
  store.setChannel("demo", states);

  const talk = (vs: VoiceState) => {
    const id = vs.user.id;
    setTimeout(() => {
      // Wer stumm ist, spricht nicht (so meldet es auch Discord).
      if (vs.voice_state?.self_mute) return talk(vs);
      store.speakingStart(id);
      setTimeout(() => {
        store.speakingStop(id);
        talk(vs);
      }, 500 + Math.random() * 2500);
    }, 1000 + Math.random() * 3000 * n);
  };
  states.forEach(talk);

  // Der Zweite ist stumm, der Dritte taub, damit die Symbole zu sehen sind.
  // Beide wechseln alle 15 Sekunden zurück und wieder hin.
  const marks: [VoiceState | undefined, VoiceState["voice_state"]][] = [
    [states[1], { self_mute: true }],
    [states[2], { self_mute: true, self_deaf: true }],
  ];
  let marked = false;
  const toggleMarks = () => {
    marked = !marked;
    for (const [vs, on] of marks) {
      if (!vs) continue;
      vs.voice_state = marked ? on : {};
      store.voiceStateUpdate({ ...vs });
    }
  };
  toggleMarks();
  setInterval(toggleMarks, 15_000);

  // Rangliste der Redezeit: zum ersten Mal nach 10 Sekunden, dann alle 40.
  setTimeout(() => {
    showRanking();
    setInterval(showRanking, 40_000);
  }, 10_000);

  // Der letzte Gast geht und kommt wieder, damit Ein- und Ausblenden zu sehen sind.
  const last = states[states.length - 1]!;
  if (guests > 0) {
    setInterval(() => {
      store.voiceStateDelete(last);
      setTimeout(() => store.voiceStateCreate(last), 4000);
    }, 20_000);
  }
}
