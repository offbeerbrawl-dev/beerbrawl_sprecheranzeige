import assert from "node:assert/strict";
import { test } from "node:test";
import { loadConfig } from "../src/config.js";
import { EmoteGate, emojiOf, type RawEffect } from "../src/emotes.js";

const fx = (extra: Partial<RawEffect> = {}): RawEffect => ({
  channel_id: "kanal",
  user_id: "3",
  sound_id: "123",
  name: "Daumen hoch",
  emoji: { name: "👍", id: null, animated: false },
  ...extra,
});

function gate(visible = (id: string) => id === "3" || id === "4") {
  let now = 0;
  const g = new EmoteGate({ max: 3, ms: 2500, visible, now: () => now });
  return { g, advance: (ms: number) => (now += ms) };
}

test("Effekt aus dem verfolgten Kanal wird der Person zugeordnet", () => {
  const { g } = gate();
  assert.deepEqual(g.accept(fx(), "kanal"), {
    userId: "3",
    emoji: { name: "👍", id: null, animated: false },
  });
});

test("Effekte aus anderen Kanälen oder ohne verfolgten Kanal zählen nicht", () => {
  const { g } = gate();
  assert.equal(g.accept(fx({ channel_id: "anderer" }), "kanal"), null);
  assert.equal(g.accept(fx(), null), null);
});

test("Effekt ohne Emoji wird ignoriert", () => {
  const { g } = gate();
  assert.equal(g.accept(fx({ emoji: null }), "kanal"), null);
  assert.equal(g.accept(fx({ emoji: { name: null, id: null } }), "kanal"), null);
});

test("Wer keinen Korken hat, bekommt kein Emote", () => {
  const { g } = gate();
  assert.equal(g.accept(fx({ user_id: "77" }), "kanal"), null);
  assert.equal(g.accept(fx({ user_id: null }), "kanal"), null);
});

test("Höchstens drei gleichzeitig pro Korken, danach wieder frei", () => {
  const { g, advance } = gate();
  for (let i = 0; i < 3; i++) assert.ok(g.accept(fx(), "kanal"));
  assert.equal(g.accept(fx(), "kanal"), null);
  // Andere Personen sind davon nicht betroffen.
  assert.ok(g.accept(fx({ user_id: "4" }), "kanal"));
  advance(2500);
  assert.ok(g.accept(fx(), "kanal"));
});

test("Eigene Server-Emojis behalten ID und Animation", () => {
  assert.deepEqual(emojiOf(fx({ emoji: { name: "prost", id: "1583443181008191589", animated: true } })), {
    name: "prost",
    id: "1583443181008191589",
    animated: true,
  });
  // Eine ID, die keine Zahl ist, wird verworfen (sie landet sonst in einer Bild-URL).
  assert.deepEqual(emojiOf(fx({ emoji: { name: "x", id: "../böse", animated: false } })), {
    name: "x",
    id: null,
    animated: false,
  });
});

test("Emotes sind ohne Eintrag in der Konfiguration an", () => {
  const cfg = loadConfig();
  assert.equal(cfg.emotes.enabled, true);
  assert.ok(cfg.emotes.ms > 0);
  assert.equal(cfg.emotes.max, 3);
});
