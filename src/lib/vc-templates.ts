import { COLLECTIVE_NO1_IG, COLLECTIVE_NO1_IG_CHANNEL, COLLECTIVE_NO1_NAME, VOCAL_CHAINS } from "./collective-no1";
import { makeZip, zipBytes, type ZipEntry } from "./zip";

/**
 * The two Pro Tools vocal-chain packages (founder, 2026-12-13). Each ZIP holds the chain's exact stock-plugin settings,
 * the track colour and I/O map, and Karma Came's setup notes, all made here in the browser so the download is a real
 * archive the click starts at once. Everything is plain text, so the archive needs no compression library.
 */

/** One plugin's exact setting, as the package prints it. */
type PluginSetting = { plugin: string; slot: "A" | "B" | "C" | "D" | "E"; setting: string };

/** One row of the session's I/O map. */
type TrackRow = { name: string; color: string; colorHex: string; input: string; output: string; plugins: string };

type ChainSpec = {
  chain: "male" | "female";
  title: string;
  subtitle: string;
  /** The lead's tuning, and the tone words the read-me repeats. */
  target: string;
  lead: PluginSetting[];
  doubles: PluginSetting[];
  adlibs: PluginSetting[];
  bus: PluginSetting[];
  sends: PluginSetting[];
  rows: TrackRow[];
  notes: string[];
};

const STOCK = "100% Pro Tools stock plugins (EQ3 7-Band, Dyn3 Compressor/Limiter, Dyn3 De-Esser, D-Verb, Mod Delay III).";

const MALE: ChainSpec = {
  chain: "male",
  title: "MALE VOCAL CHAIN",
  subtitle: "Clean Forward Rap / Pop Template",
  target: "clean forward presence with a tight, tucked low end",
  lead: [
    { plugin: "EQ3 7-Band", slot: "A", setting: "HPF 85 Hz (18 dB/oct) · 320 Hz −2.5 dB Q 1.0 · 2.8 kHz +3.0 dB Q 1.2 · 6.5 kHz +2.0 dB Q 0.7 · 10 kHz +1.0 dB shelf" },
    { plugin: "Dyn3 Compressor/Limiter", slot: "B", setting: "Threshold −18.0 dB · Ratio 3.5:1 · Knee 10 dB · Attack 3 ms · Release 150 ms · Makeup +3.0 dB" },
    { plugin: "Dyn3 De-Esser", slot: "C", setting: "Freq 6.5 kHz · Range −4.0 dB · Threshold −24.0 dB · Ratio 4:1" },
    { plugin: "EQ3 7-Band", slot: "D", setting: "Low shelf 90 Hz +1.0 dB · High shelf 12 kHz +1.5 dB (the forward tuck)" },
    { plugin: "Dyn3 Compressor/Limiter", slot: "E", setting: "Threshold −12.0 dB · Ratio 2.0:1 · Attack 10 ms · Release 250 ms · Makeup +2.0 dB" },
  ],
  doubles: [
    { plugin: "EQ3 7-Band", slot: "A", setting: "HPF 150 Hz · 2.8 kHz +2.0 dB · 10 kHz +1.0 dB shelf" },
    { plugin: "Dyn3 Compressor/Limiter", slot: "B", setting: "Threshold −20.0 dB · Ratio 4.0:1 · Attack 2 ms · Release 120 ms" },
  ],
  adlibs: [
    { plugin: "EQ3 7-Band", slot: "A", setting: "HPF 200 Hz · 900 Hz −1.0 dB · 5 kHz +2.5 dB" },
    { plugin: "Dyn3 Compressor/Limiter", slot: "B", setting: "Threshold −16.0 dB · Ratio 3.0:1 · Attack 1 ms · Release 100 ms" },
  ],
  bus: [
    { plugin: "Dyn3 Compressor/Limiter", slot: "A", setting: "Threshold −14.0 dB · Ratio 2.0:1 · Attack 10 ms · Release 200 ms (bus glue)" },
    { plugin: "EQ3 7-Band", slot: "B", setting: "HPF 70 Hz · 220 Hz −1.5 dB · 4 kHz +1.0 dB" },
  ],
  sends: [
    { plugin: "D-Verb (Aux 1)", slot: "A", setting: "Plate · Decay 1.6 s · Pre-delay 20 ms · Mix 100% (send −14 dB)" },
    { plugin: "Mod Delay III (Aux 2)", slot: "A", setting: "Dotted 1/8 at the session tempo · Feedback 22% · Depth 8% · Rate 0.6 Hz · Wet 100% (send −20 dB)" },
  ],
  rows: [
    { name: "MALE LEAD", color: "Azure", colorHex: "#4D8CFF", input: "Mic 1 (or Bus 1)", output: "Bus 10 · LEAD", plugins: "EQ3 7-Band · Dyn3 Compressor · Dyn3 De-Esser · EQ3 7-Band · Dyn3 Compressor out" },
    { name: "MALE DUB 1", color: "Blue", colorHex: "#2A5BA8", input: "Mic 1 (or Bus 1)", output: "Bus 10 · LEAD", plugins: "EQ3 7-Band · Dyn3 Compressor · pan L 30" },
    { name: "MALE DUB 2", color: "Purple", colorHex: "#8A6BC7", input: "Mic 1 (or Bus 1)", output: "Bus 10 · LEAD", plugins: "EQ3 7-Band · Dyn3 Compressor · pan R 30" },
    { name: "AD-LIBS", color: "Gold", colorHex: "#FFD700", input: "Mic 1", output: "Bus 10 · LEAD (−6 dB)", plugins: "EQ3 7-Band · Dyn3 Compressor · pan centre" },
    { name: "PARALLEL COMP", color: "Crimson", colorHex: "#B8323A", input: "Mic 1", output: "Bus 10 · LEAD (blend −12 dB)", plugins: "Dyn3 Compressor crushed: −35 dB · 10:1 · attack 0 ms · release 50 ms" },
    { name: "LEAD BUS", color: "White", colorHex: "#FFFFFF", input: "Bus 10", output: "Main Out 1–2", plugins: "Dyn3 Compressor glue · EQ3 7-Band · sends A/B" },
    { name: "AUX 1 · ROOM", color: "Silver", colorHex: "#B9C1CC", input: "Bus A", output: "Main Out 1–2", plugins: "D-Verb plate" },
    { name: "AUX 2 · DELAY", color: "Orange", colorHex: "#E08A2E", input: "Bus B", output: "Main Out 1–2", plugins: "Mod Delay III dotted 1/8" },
  ],
  notes: [
    "Set the session tempo before you record: the Mod Delay III dotted 1/8 callout follows the session tempo.",
    "Every insert records its slots A–E, so a missing plugin is a slot to rebuild, not a preset to find.",
    "Keep the lead between −18 and −12 dBFS on the fader, and leave the bus compressor's gain reduction under 3 dB.",
  ],
};

const FEMALE: ChainSpec = {
  chain: "female",
  title: "FEMALE VOCAL CHAIN",
  subtitle: "Clean Forward Rap / Pop Template",
  target: "airy, modern forward presence with a gentle dynamic EQ curve",
  lead: [
    { plugin: "EQ3 7-Band", slot: "A", setting: "HPF 95 Hz (24 dB/oct) · 420 Hz −1.5 dB Q 0.9 · 3.5 kHz +2.0 dB Q 1.1 · 8 kHz +2.5 dB Q 0.7 · 12 kHz +2.0 dB high shelf" },
    { plugin: "Dyn3 Compressor/Limiter", slot: "B", setting: "Threshold −20.0 dB · Ratio 3.0:1 · Knee 12 dB · Attack 4 ms · Release 160 ms · Makeup +4.0 dB" },
    { plugin: "Dyn3 De-Esser", slot: "C", setting: "Freq 7.2 kHz · Range −5.0 dB · Threshold −26.0 dB · Ratio 4:1" },
    { plugin: "Dyn3 Compressor/Limiter", slot: "D", setting: "Air ride in place of a dynamic EQ · Threshold −30.0 dB · Ratio 2.0:1 · Attack 30 ms · Release 300 ms · side-chain HPF 2 kHz" },
    { plugin: "EQ3 7-Band", slot: "E", setting: "Low shelf 120 Hz −1.0 dB · 12 kHz +1.5 dB (air)" },
  ],
  doubles: [
    { plugin: "EQ3 7-Band", slot: "A", setting: "HPF 180 Hz · 3.5 kHz +1.5 dB · 11 kHz +1.0 dB shelf" },
    { plugin: "Dyn3 Compressor/Limiter", slot: "B", setting: "Threshold −22.0 dB · Ratio 3.0:1 · Attack 3 ms · Release 130 ms" },
  ],
  adlibs: [
    { plugin: "EQ3 7-Band", slot: "A", setting: "HPF 220 Hz · 1 kHz −1.0 dB · 8 kHz +2.0 dB" },
    { plugin: "Dyn3 Compressor/Limiter", slot: "B", setting: "Threshold −18.0 dB · Ratio 3.0:1 · Attack 1 ms · Release 100 ms" },
  ],
  bus: [
    { plugin: "Dyn3 Compressor/Limiter", slot: "A", setting: "Threshold −16.0 dB · Ratio 2.0:1 · Attack 12 ms · Release 220 ms (bus glue)" },
    { plugin: "EQ3 7-Band", slot: "B", setting: "HPF 80 Hz · 400 Hz −1.0 dB · 6 kHz +1.0 dB" },
  ],
  sends: [
    { plugin: "D-Verb (Aux 1)", slot: "A", setting: "Room · Decay 2.2 s · Pre-delay 30 ms · Mix 100% (send −12 dB)" },
    { plugin: "Mod Delay III (Aux 2)", slot: "A", setting: "1/4 at the session tempo · Feedback 18% · Depth 12% · Rate 0.4 Hz · Wet 100% (send −22 dB)" },
  ],
  rows: [
    { name: "FEMALE LEAD", color: "Gold", colorHex: "#FFD700", input: "Mic 1 (or Bus 1)", output: "Bus 20 · FEMALE", plugins: "EQ3 7-Band · Dyn3 Compressor · Dyn3 De-Esser · Dyn3 air ride · EQ3 7-Band" },
    { name: "HARMONY 1 (L)", color: "Amber", colorHex: "#C99A1A", input: "Mic 1", output: "Bus 20 · FEMALE", plugins: "pan L 45 · −3 dB to lead" },
    { name: "HARMONY 2 (R)", color: "Amber", colorHex: "#C99A1A", input: "Mic 1", output: "Bus 20 · FEMALE", plugins: "pan R 45 · −3 dB to lead" },
    { name: "AD-LIBS", color: "Purple", colorHex: "#8A6BC7", input: "Mic 1", output: "Bus 20 · FEMALE (−6 dB)", plugins: "EQ3 7-Band · Dyn3 Compressor" },
    { name: "AIR BUS", color: "Silver", colorHex: "#B9C1CC", input: "Bus 21", output: "Main Out 1–2", plugins: "EQ3 7-Band high shelf 12 kHz +3 dB · Dyn3 Compressor 2:1" },
    { name: "FEMALE BUS", color: "White", colorHex: "#FFFFFF", input: "Bus 20", output: "Main Out 1–2", plugins: "Dyn3 Compressor glue · EQ3 7-Band · sends A/B/Air" },
    { name: "AUX 1 · SPACE", color: "Blue", colorHex: "#4D8CFF", input: "Bus A", output: "Main Out 1–2", plugins: "D-Verb room" },
    { name: "AUX 2 · SHIMMER", color: "Orange", colorHex: "#E08A2E", input: "Bus B", output: "Main Out 1–2", plugins: "Mod Delay III 1/4 shimmer" },
  ],
  notes: [
    "Zero latency: every insert on the lead is a stock plugin with no look-ahead, so record with the chain armed.",
    "Set the session tempo before you record: the Mod Delay III 1/4 callout follows it.",
    "Every insert records its slots A–E, so a missing plugin is a slot to rebuild, not a preset to find.",
    "Keep the lead between −18 and −12 dBFS on the fader; the air bus rides +1 dB under the lead.",
  ],
};

function pluginText(rows: PluginSetting[]): string {
  return rows.map((row) => `  ${row.slot}. ${row.plugin} — ${row.setting}`).join("\n");
}

function readMe(spec: ChainSpec): string {
  return [
    "CAME THROUGH AUDIO (CTA) // COLLECTIVE NO. 01 VAULT",
    `${spec.title} — ${spec.subtitle}`,
    `Prepared by Karma Came for verified Crown Keepers.`,
    "",
    "WHAT THIS PACKAGE IS",
    `  A complete Pro Tools vocal chain for a ${spec.chain} vocal, tuned for ${spec.target}.`,
    `  ${STOCK}`,
    "  There are no third-party plugins, no downloads and no installer: every setting below is typed by hand once, then saved",
    "  as a session template so the next song opens on it.",
    "",
    "WHAT IS IN THIS ZIP",
    `  1. ${spec.title} - ${spec.subtitle} (Pro Tools).txt   — every plugin setting, slot by slot`,
    "  2. Track Colors & I/O Routing Guide.txt            — track names, colours, inputs, outputs and sends",
    "  3. Karma Came - Studio Setup & Read Me.txt         — this file",
    "  4. PLUGIN SETTINGS/                               — one file per plugin, easy to read on a second screen",
    "",
    "HOW TO BUILD IT (about ten minutes)",
    "  1. Open Pro Tools and make a new session. Set the session tempo to the track's own tempo.",
    `  2. Make a Mono Audio track called ${spec.rows[0]!.name}. Insert the plugins from “${spec.title} - ${spec.subtitle} (Pro Tools).txt”`,
    "     into slots A–E in the order printed.",
    "  3. Set every parameter to the value printed. A plugin with a different name is a slot to rebuild, not a preset to find.",
    `  4. Send the lead to the Stereo Aux for its bus (LEAD BUS for male, FEMALE BUS for female), then add the two Aux sends.`,
    "  5. Colour every track from the routing guide, then Save As Template in the File menu.",
    "",
    "HOW TO HEAR IT",
    "  Arm the track, set the input gain so the loudest line peaks at −12 dBFS, and record. There is zero latency on the",
    "  female lead and no look-ahead plugin on either chain, so the headphone feed matches what Pro Tools prints.",
    "",
    "NOTES FROM KARMA CAME",
    ...spec.notes.map((note) => `  - ${note}`),
    "",
    "SUPPORT",
    "  Email support@camethroughaudio.com with COLLECTIVE NO. 01 in the subject and we will answer.",
    "",
    "CAME THROUGH AUDIO © 2026 • OFFICIAL CROWN KEEPERS COLLECTIVE",
    `IG: ${COLLECTIVE_NO1_IG} • Instagram broadcast channel: ${COLLECTIVE_NO1_IG_CHANNEL}`,
  ].join("\n");
}

function chainText(spec: ChainSpec): string {
  const block = (title: string, rows: PluginSetting[]) => [`${title}`, pluginText(rows), ""].join("\n");
  return [
    `CAME THROUGH AUDIO (CTA) // ${COLLECTIVE_NO1_NAME} // ${spec.title}`,
    spec.subtitle,
    `Prepared by Karma Came. ${STOCK}`,
    "",
    block("LEAD — INSERTS A to E", spec.lead),
    block("DOUBLES — INSERTS A to B", spec.doubles),
    block("AD-LIBS — INSERTS A to B", spec.adlibs),
    block("VOCAL BUS — INSERTS A to B", spec.bus),
    block("AUX SENDS", spec.sends),
    "GAIN STAGING",
    "  Input peak −12 dBFS · lead fader −18 to −12 dBFS · bus gain reduction under 3 dB.",
    "",
    "Track colors and routing: see “Track Colors & I/O Routing Guide.txt” in this ZIP.",
  ].join("\n");
}

function routingText(spec: ChainSpec): string {
  return [
    `CAME THROUGH AUDIO (CTA) // ${COLLECTIVE_NO1_NAME} // ${spec.title}`,
    "TRACK COLORS & I/O ROUTING GUIDE",
    "",
    "In Pro Tools: Window → Color Palette, pick the swatch by name, then right-click the track name → Color.",
    "",
    ["TRACK", "COLOUR", "HEX", "INPUT", "OUTPUT", "INSERTS"].join("\t"),
    ...spec.rows.map((row) =>
      [row.name, row.color, row.colorHex, row.input, row.output, row.plugins].join("\t"),
    ),
    "",
    "SENDS",
    "  Lead → Aux 1 (room/space) −14 dB",
    "  Lead → Aux 2 (delay/shimmer) −20 dB",
    "",
    "BUSES",
    "  Lead, doubles, ad-libs → the vocal bus → Main Out 1–2.",
    "  Parallel compression (male) blends into the lead at −12 dB.",
    "",
    `CAME THROUGH AUDIO © 2026 • ${COLLECTIVE_NO1_NAME}`,
  ].join("\n");
}

const enc = (text: string) => new TextEncoder().encode(text);

/** The entries of one chain's ZIP, read-me first. */
function vocalChainEntries(chainId: "male" | "female"): ZipEntry[] {
  const spec = chainId === "male" ? MALE : FEMALE;
  const file = VOCAL_CHAINS.find((c) => c.id === chainId)!;
  const folder = file.fileName.replace(/\.zip$/i, "");
  const pluginFiles = [...spec.lead, ...spec.doubles, ...spec.adlibs, ...spec.bus, ...spec.sends];
  const seen = new Set<string>();
  const pluginEntries: ZipEntry[] = [];
  pluginFiles.forEach((row) => {
    const slug = row.plugin.replace(/\s*\(.*\)$/, "").replace(/[^A-Za-z0-9]+/g, " ").trim();
    const name = `${slug} - slot ${row.slot}.txt`;
    if (seen.has(name)) return;
    seen.add(name);
    pluginEntries.push({
      name: `${folder}/PLUGIN SETTINGS/${name}`,
      data: enc([`${row.plugin} — slot ${row.slot}`, row.setting, "", "Karma Came · Came Through Audio"].join("\n")),
    });
  });
  return [
    { name: `${folder}/${spec.title} - ${spec.subtitle} (Pro Tools).txt`, data: enc(chainText(spec)) },
    { name: `${folder}/Track Colors & I/O Routing Guide.txt`, data: enc(routingText(spec)) },
    { name: `${folder}/Karma Came - Studio Setup & Read Me.txt`, data: enc(readMe(spec)) },
    ...pluginEntries,
  ];
}

/** The full ZIP for one chain, named `<AUTHOR> - Male Rap Pop Vocal Chain (Pro Tools).zip`. */
export function vocalChainZip(chainId: "male" | "female"): Blob {
  return makeZip(vocalChainEntries(chainId));
}

/** The same archive's bytes, for a check that reads what a Crown Keeper actually gets. */
export function vocalChainZipBytes(chainId: "male" | "female"): Uint8Array {
  return zipBytes(vocalChainEntries(chainId));
}

/** Starts the download of one chain's ZIP. The file is made in the click, so the browser allows it. */
export function downloadVocalChain(chainId: "male" | "female") {
  const file = VOCAL_CHAINS.find((c) => c.id === chainId)!;
  const blob = vocalChainZip(chainId);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
