# BeerBrawl Sprecheranzeige

OBS-Browserquelle, die für jede Person im Discord-Sprachkanal einen Kronkorken zeigt. Wer spricht, ist farbig und etwas größer, wer schweigt, ist grau. Wer in Discord stumm oder taub geschaltet ist, bekommt ein Symbol über dem Korken. Korken ploppen beim Kommen herein und fliegen beim Gehen weg. Dazu zählt das Programm die Redezeit und zeigt auf Tastendruck die Rangliste „Labertasche des Abends“. Spielt jemand einen Soundboard-Ton, steigt dessen Emoji über seinem Korken auf (Emotes).

Ein lokaler Prozess verbindet sich über Discords lokale RPC-Schnittstelle mit der Desktop-App und liefert unter `http://127.0.0.1:4747/` die Overlay-Seite aus. Für die Emotes sitzt zusätzlich ein eigener Discord-Bot stumm und taub im selben Sprachkanal, denn Soundboard-Effekte meldet Discord nur Teilnehmern des Kanals. Ohne Bot-Token läuft alles andere wie gehabt. Hintergrund und Entscheidungen stehen in [PLAN.md](PLAN.md).

## Stand

| Teil | Stand |
|---|---|
| Zustandslogik, Server, Overlay, Demo-Modus | fertig, mit Tests und im Demo-Modus angesehen |
| Korken-Grafiken | erzeugt und angesehen |
| Anbindung an Discord | läuft seit 2026-11-13 mit dem echten Discord (Anmeldung, Mitglieder, Sprech-Events mit einer Person). Test mit mehreren Personen am 2026-11-23 bestanden. |
| Symbole für stumm und taub, Plopp-Animation, Redezeit-Rangliste | seit 2026-12-01, mit Tests und im Demo-Modus angesehen. Mit dem echten Discord noch nicht ausprobiert. |
| Emotes (Emoji der Soundboard-Töne über dem Korken) | seit 2026-12-18 auf Branch `feature/emotes`, mit Tests. Empfang der Effekte am 2026-12-18 mit dem echten Discord geprüft. |

## Einrichtung auf einem neuen PC

Voraussetzungen: Windows, Discord-Desktop-App, [Node.js](https://nodejs.org) ab Version 22.12 (die Sprachverbindung des Bots braucht das).

1. Repo klonen.
2. `.env.example` nach `.env` kopieren, Client-ID und Client-Secret der Discord-App „BeerBrawl Sprecheranzeige“ eintragen. Die Werte stehen im Discord Developer Portal des BeerBrawl-Kontos.
3. Das Discord-Konto, das auf diesem PC angemeldet ist, muss im Developer Portal unter „App Testers“ eingetragen sein und die Einladung angenommen haben. Sonst lehnt Discord die Anmeldung ab.
4. Im Developer Portal muss unter OAuth2 die Redirect-URI `http://localhost` stehen. Steht dort etwas anderes, denselben Wert als `DISCORD_REDIRECT_URI` in die `.env` schreiben. Beide müssen Zeichen für Zeichen gleich sein.
5. `Sprecheranzeige starten.bat` doppelklicken. Der erste Start installiert die Abhängigkeiten, legt `config.json` aus der Vorlage an und fragt in Discord einmal nach der Freigabe.
6. Nutzer-IDs eintragen, siehe unten.
7. Für Emotes: Bot einrichten, siehe „Emotes“.

`.env`, `.token-cache.json` und `config.json` bleiben lokal und stehen in `.gitignore`.

## Befehle

| Befehl | Zweck |
|---|---|
| `Sprecheranzeige starten.bat` | Normalbetrieb |
| `Sprecheranzeige starten.bat --demo 10` | Demo-Modus mit 10 Korken, ohne Discord |
| `npm run who` | listet alle im aktuellen Sprachkanal mit Nutzer-ID und Anzeigename |
| `npm run probe` | Machbarkeitstest: schreibt Mitglieder und Sprech-Events ins Terminal |
| `npm run probe -- --channel <Kanal-ID>` | dasselbe für eine feste Kanal-ID |
| `npm start` | Normalbetrieb aus dem Terminal |
| `npm run demo -- 10` | Demo-Modus aus dem Terminal |
| `npm test` | Tests |
| `npm run korken` | Korken-Bilder neu erzeugen |

In PowerShell braucht die Startdatei den Aufruf-Operator: `& ".\Sprecheranzeige starten.bat" --demo 10`.

`npm run probe` und `npm run who` schreiben nur ins Terminal und liefern keine Seite für OBS aus.

## Während des Streams

Im Programmfenster (das Fenster muss den Fokus haben):

| Taste | Wirkung |
|---|---|
| `L` | blendet die Rangliste „Labertasche des Abends“ ein (Redeanteil und Redezeit, Standard 12 Sekunden) |
| `R` | setzt die Redezeit auf null |
| `Strg+C` | beendet das Programm |

Dasselbe geht per Adresse, zum Beispiel für eine Stream-Deck-Taste „Website öffnen“ (nur von diesem PC aus erreichbar):

| Adresse | Wirkung |
|---|---|
| `http://127.0.0.1:4747/labertasche` | Rangliste einblenden |
| `http://127.0.0.1:4747/redezeit/reset` | Redezeit zurücksetzen |
| `http://127.0.0.1:4747/redezeit` | Redezeit als JSON, zum Nachsehen |

Die Redezeit zählt ab dem Programmstart, vom Beginn bis zum Ende des Sprechens (ohne Nachleuchten). Sie bleibt erhalten, wenn jemand den Kanal verlässt oder der Kanal wechselt, und ist nach einem Neustart weg. Bots und Ignorierte zählen nicht.

## Emotes

Spielt jemand im Sprachkanal einen Soundboard-Ton, steigt das Emoji des Tons etwa 2,5 Sekunden lang über seinem Korken auf. Das gilt für alle Töne mit Emoji: die eigenen BeerBrawl-Töne („Daumen hoch“ 👍, „Daumen runter“ 👎, „Bier“ 🍻) genauso wie Standardtöne wie „Cricket“ 🦗. Eigene Server-Emojis erscheinen als Bild von `cdn.discordapp.com`. Töne ohne Emoji zeigen nichts. Pro Korken sind höchstens drei Emotes gleichzeitig zu sehen.

Einrichtung (einmalig):

1. Im [Discord Developer Portal](https://discord.com/developers/applications) eine Anwendung für den Bot anlegen (bei uns „BeerBrawl Korken“), unter „Bot“ den Token erzeugen.
2. Den Token in die `.env` schreiben: `DISCORD_BOT_TOKEN=...`. Er gehört nie ins Repo und nie in einen Chat.
3. Den Bot auf den Server einladen: OAuth2 → URL Generator, Scope `bot`, Rechte „View Channels“ und „Connect“. Privilegierte Intents braucht er nicht.
4. Die Sprecheranzeige neu starten. In der Konsole steht „Emote-Bot angemeldet“ und „Emote-Bot geht in …“.

Der Bot folgt dem Sprachkanal, in dem die Discord-App auf diesem PC sitzt. Ist die App nicht verbunden, nimmt er den Kanal der ersten Person aus `people`, die gerade in einem Sprachkanal ist. Er bekommt nie einen Korken.

Eigene Töne mit Emoji legt man in Discord unter Servereinstellungen → Soundboard an.

## Konfiguration (`config.json`)

| Feld | Bedeutung |
|---|---|
| `people` | Bekannte Personen in Anzeigereihenfolge: `name`, `discordId`, `image` (PNG in `overlay/korken`), `color`, `source` (SVG für das Korken-Skript) |
| `ignore` | Nutzer-IDs, die nie erscheinen, zum Beispiel das BeerBrawl-Konto |
| `channel` | `"auto"` = Kanal, in dem die Discord-App gerade sitzt, oder eine feste Kanal-ID |
| `lingerMs` | Nachleuchten nach dem Sprechen in ms, Standard 250 |
| `scale` | Vergrößerung beim Sprechen, Standard 1.15 |
| `showGuestNames` | Discord-Name unter Gast-Korken an oder aus |
| `showStatus` | Symbol über dem Korken, wenn jemand in Discord stumm (Mikro) oder taub (Kopfhörer) geschaltet ist, Standard an |
| `animations` | Korken ploppen herein und fliegen weg, Standard an. Aus = nur ein- und ausblenden |
| `emotes` | Emotes: `enabled` (an/aus, Standard an), `ms` (Dauer in Millisekunden, Standard 2500), `max` (gleichzeitig pro Korken, Standard 3). Fehlt der Eintrag, gelten die Standardwerte. |
| `ranking` | Rangliste der Redezeit: `title` (Überschrift), `seconds` (Dauer der Einblendung), `max` (Höchstzahl Personen) |
| `layout` | `x`, `y`, `size`, `step` (Abstand von Korken zu Korken), `max`, `nameSize`, `nameLift` |
| `port` | Port der lokalen Seite, Standard 4747 |
| `korken` | `sourceDir` (SVG-Ordner), `copyTo` (zweite Ablage), `width` |

Nutzer-IDs eintragen: mit allen im Sprachkanal sitzen, `npm run who` ausführen und die IDs bei den Personen in `config.json` eintragen. Wer keine ID hat, erscheint als Gast mit weißem Korken. Bots erscheinen nie. Änderungen gelten nach einem Neustart.

## OBS

Browserquelle mit URL `http://127.0.0.1:4747/`, Breite 1920, Höhe 1080, an Position 0/0. Die Seite ist durchsichtig und setzt die Korken selbst unten links hin. Position und Größe stellst du über `layout` ein, nicht in OBS.

Reihenfolge beim Start: erst die Sprecheranzeige, dann OBS. War OBS zuerst da, die Browserquelle einmal aktualisieren. Danach übersteht die Seite Neustarts der Sprecheranzeige und von Discord von selbst.

Zum Ansehen im Browser gibt es `http://127.0.0.1:4747/?hintergrund` mit dunklem Hintergrund.

## Korken-Bilder

`npm run korken` liest die SVGs aus `korken.sourceDir`, färbt sie auf die Farben aus `config.json` um und schreibt je ein PNG (400 px breit) nach `overlay/korken` und nach `korken.copyTo`. Die SVGs werden nur gelesen.

- Welche Farben einer Vorlage ersetzt werden, steht in `scripts/korken-quellen.json`.
- Der Schatten ist die Zielfarbe mal 0,77. Weicht die Zielfarbe höchstens minimal von der Vorlage ab (Andy, Jan, Tobi, Lauch), bleiben Schatten und Randtöne der Vorlage stehen.
- Der Gast-Korken ist der Lauch-Korken ohne die Gruppe `schriftzug`, in Weiß.
- Neue Person: SVG ablegen, Eintrag in `korken-quellen.json` und in `people`, Skript laufen lassen, Bild ansehen.

Die PNGs liegen im Repo, damit ein neuer PC ohne die SVGs auskommt.

## Typische Fehlerbilder

| Meldung oder Bild | Ursache und Abhilfe |
|---|---|
| „Discord nicht erreichbar“ | Die Desktop-App läuft nicht. Starten, die Brücke verbindet sich innerhalb weniger Sekunden von selbst. |
| „Token-Endpunkt antwortet 401: invalid_client“ | In der `.env` steht ein falsches Client-Secret, oft der Public Key. Im Developer Portal unter OAuth2 „Reset Secret“ und den neuen Wert eintragen. |
| „Anmeldung bei Discord gescheitert“ | Freigabe abgelehnt, Konto kein Tester, Redirect-URI oder Scopes passen nicht. Die Meldung nennt den Fehler von Discord. Das Programm endet dann und fragt nicht in Schleife nach. |
| Freigabe-Abfrage erscheint erneut | Der Token ist abgelaufen und ließ sich nicht erneuern, oder `.token-cache.json` fehlt. Einmal bestätigen. |
| „Port 4747 ist belegt“ | Die Sprecheranzeige läuft schon, oder ein anderes Programm nutzt den Port. Dann `port` ändern und die URL in OBS anpassen. |
| Overlay leer | Kein Sprachkanal, Discord aus, oder die Sprecheranzeige läuft nicht. So gewollt. |
| Alle erscheinen als weiße Gäste | In `config.json` fehlen die Nutzer-IDs. |
| „Kein DISCORD_BOT_TOKEN in der .env, Emotes sind aus“ | Bot-Token fehlt. Siehe „Emotes“. |
| „Emote-Bot: Anmeldung gescheitert“ | Token falsch oder zurückgesetzt. Im Developer Portal neu erzeugen und in die `.env` schreiben. |
| Bot sitzt im Kanal, Emotes erscheinen nicht | Nur Personen mit Korken bekommen Emotes, und nur Töne mit Emoji. Reaktionen im Text-Chat zählen nicht. |
| Jemand bleibt grau, obwohl er redet | Die Person ist in Discord stumm, oder Discord erkennt die Sprache nicht (Empfindlichkeit, Push-to-Talk). Es gilt allein, was Discord meldet. |

## Offene Punkte aus dem Machbarkeitstest (AP1)

Geklärt am 2026-11-13:

- [x] Die Anmeldung klappt für ein Konto, das als App-Tester eingetragen ist, mit den Scopes `rpc rpc.voice.read identify`.
- [x] `AUTHORIZE` muss **ohne** Redirect-URI geschickt werden, sonst antwortet Discord mit Fehler 5000 („Redirect URI cannot be used in the RPC OAuth2 Authorization flow“). Beim Token-Tausch wird sie mitgeschickt.
- [x] In die `.env` gehört das Client-Secret von der Seite OAuth2 (32 Zeichen), nicht der Public Key (64 Hex-Zeichen). Mit dem falschen Wert antwortet der Token-Endpunkt mit 401 `invalid_client`.
- [x] Mitglieder und Sprech-Events kommen für den Kanal an, in dem die Discord-App sitzt (geprüft mit einer Person).

Noch zu klären, Ergebnis hier eintragen:

- [ ] Start und Stopp erscheinen für zwei Personen mit richtigem Namen (`npm run probe`).
- [ ] Ein zweiter Start kommt ohne Freigabe-Abfrage aus.
- [ ] Feste Kanal-ID, während der Stream-PC nicht in diesem Kanal sitzt (`npm run probe -- --channel <ID>`): Kommen Mitglieder an? Kommen Sprech-Events an? Vermutung: Mitglieder ja, Sprech-Events nein. Laut der Referenz kommen Beitritte und Abgänge auch für fremde Kanäle an, zu Sprech-Events sagt sie nichts.
- [ ] Liefert Discord in den Mitgliedsdaten einen globalen Anzeigenamen? Die Doku zeigt nur `nick` und `username`. Der Code nimmt den Server-Spitznamen, dann den globalen Namen, dann den Kontonamen.

## Aufbau

```
src/state.ts            Zustand: wer ist im Kanal, wer spricht, Nachleuchten, Reihenfolge
src/discord/ipc.ts      Named Pipe, Rahmung, Befehle und Events
src/discord/auth.ts     Freigabe, Token speichern und erneuern
src/discord/session.ts  Abos, Kanalwechsel, Neuverbindung
src/discord/bot.ts      Emote-Bot: sitzt im Sprachkanal, empfängt Soundboard-Effekte
src/emotes.ts           Welche Effekte als Emote erscheinen (Kanal, Emoji, Begrenzung)
src/server.ts           HTTP und Server-Sent Events
src/demo.ts             Demo-Modus
src/probe.ts            Machbarkeitstest und "who"
overlay/index.html      Die Seite für OBS
scripts/korken.mjs      Korken-Bilder erzeugen
test/                   Tests für Zustand, Discord-Anbindung und Emotes
```
