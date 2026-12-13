import { PACK_AUTHOR, SOUND_PACKS, packPrice, type SoundPack } from "./sound-packs";
import { makeZip, zipBytes, type ZipEntry } from "./zip";

/**
 * What a buyer gets after paying (founder, 2026-12-13): a real ZIP with a Karma Came file name on every folder and file.
 * Chord and melody packs carry standard MIDI Files that open in any DAW; the drum vault carries WAV one-shots with a true
 * 44-byte header and the sub-rattling 808s. Every ZIP opens with "Karma Came - Read Me & License.txt".
 */

const enc = (text: string) => new TextEncoder().encode(text);

/** A standard MIDI File (format 1) from one track's note list, at the tempo the demo uses. */
type Note = { midi: number; start: number; length: number; velocity?: number };

function midiFile(notes: Note[], bpm: number, name: string): Uint8Array {
  const ppq = 480;
  const ticksPerBeat = ppq / 4; // sixteenth-note grid
  const events: { tick: number; data: number[] }[] = [];
  const meta = (type: number, bytes: number[]) => [0xff, type, ...vlq(bytes.length), ...bytes];
  events.push({ tick: 0, data: meta(0x51, [(Math.floor(60000000 / bpm) >> 16) & 0xff, (Math.floor(60000000 / bpm) >> 8) & 0xff, Math.floor(60000000 / bpm) & 0xff]) });
  events.push({ tick: 0, data: meta(0x58, [4, 2, 24, 8]) });
  events.push({ tick: 0, data: meta(0x03, [...enc(name)]) });
  let end = 0;
  for (const note of notes) {
    const start = Math.round(note.start * ticksPerBeat);
    const len = Math.max(1, Math.round(note.length * ticksPerBeat));
    events.push({ tick: start, data: [0x90, note.midi & 0x7f, note.velocity ?? 96] });
    events.push({ tick: start + len, data: [0x80, note.midi & 0x7f, 0] });
    end = Math.max(end, start + len);
  }
  events.push({ tick: end + ticksPerBeat, data: meta(0x2f, []) });
  events.sort((a, b) => a.tick - b.tick);
  const track: number[] = [];
  let last = 0;
  for (const event of events) {
    track.push(...vlq(event.tick - last), ...event.data);
    last = event.tick;
  }
  const header = [...enc("MThd"), 0, 0, 0, 6, 0, 1, 0, 1, (ppq >> 8) & 0xff, ppq & 0xff];
  const chunk = [...enc("MTrk"), (track.length >> 24) & 0xff, (track.length >> 16) & 0xff, (track.length >> 8) & 0xff, track.length & 0xff];
  return new Uint8Array([...header, ...chunk, ...track]);
}

function vlq(value: number): number[] {
  let v = Math.max(0, Math.floor(value));
  const out = [v & 0x7f];
  while ((v >>= 7)) out.unshift((v & 0x7f) | 0x80);
  return out;
}

/** A 16-bit mono PCM WAV, the file every drum one-shot ships as. */
function wavFile(samples: Float32Array, sampleRate = 44100): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const text = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) bytes[at + i] = s.charCodeAt(i);
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]!));
    view.setInt16(44 + i * 2, Math.round(s * 32767), true);
  }
  return bytes;
}

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

function renderKick(): Float32Array {
  const len = Math.floor(44100 * 0.5);
  const out = new Float32Array(len);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / 44100;
    const f = 46 + 130 * Math.exp(-t * 38);
    phase += (2 * Math.PI * f) / 44100;
    const body = Math.sin(phase) * Math.exp(-t * 6.5);
    const click = t < 0.012 ? (Math.random() * 2 - 1) * 0.35 * (1 - t / 0.012) : 0;
    out[i] = Math.tanh((body + click) * 1.6) * 0.92;
  }
  return out;
}

function render808(root: number): Float32Array {
  const len = Math.floor(44100 * 1.1);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / 44100;
    const f = hz(root) * (1 + 0.06 * Math.exp(-t * 22));
    const g = Math.min(1, t / 0.005) * Math.exp(-t * 2.6);
    out[i] = Math.tanh(Math.sin(2 * Math.PI * f * t) * 2.4) * g * 0.95;
  }
  return out;
}

function renderSnare(): Float32Array {
  const len = Math.floor(44100 * 0.28);
  const out = new Float32Array(len);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / 44100;
    const noise = Math.random() * 2 - 1;
    lp = lp * 0.35 + noise * 0.65;
    const tone = Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 26);
    out[i] = ((noise - lp * 0.35) * Math.exp(-t * 17) * 0.75 + tone * 0.45) * 1.2;
  }
  return out;
}

/** The four files a chord pack ships, with Karma Came's name and its key and tempo on each one. */
function chordFiles(pack: SoundPack): ZipEntry[] {
  const out: ZipEntry[] = [];
  const progressions: { name: string; key: string; root: number; minor: boolean; bpm: number }[] = [
    { name: "Velvet 9th Progression", key: "Dm", root: 50, minor: true, bpm: 90 },
    { name: "Lush R&B Chords", key: "F#m", root: 54, minor: true, bpm: 85 },
    { name: "Turnaround 11th Voicings", key: "Cm", root: 48, minor: true, bpm: 82 },
    { name: "Midnight 13th Stack", key: "Em", root: 52, minor: true, bpm: 96 },
    { name: "Gospel Transition Run", key: "Am", root: 45, minor: true, bpm: 96 },
    { name: "Bbm Gospel Triad", key: "Bbm", root: 46, minor: true, bpm: 104 },
  ];
  progressions.forEach((p, i) => {
    const notes: Note[] = [];
    const degrees = [0, 5, 3, 10];
    degrees.forEach((degree, bar) => {
      const base = p.root + degree;
      const chord = [base, base + 7, base + 10, base + (p.minor ? 15 : 16)];
      chord.forEach((midi, n) => notes.push({ midi, start: bar * 16 + n * 0.04, length: 14, velocity: 92 }));
    });
    const bpm = p.bpm;
    out.push({
      name: `${folderOf(pack)}/${PACK_AUTHOR} - ${p.name} 01 (${p.key} - ${bpm}BPM).mid`,
      data: midiFile(notes, bpm, `${p.name} (${p.key} - ${bpm}BPM)`),
    });
    if (i === 0)
      out.push({
        name: `${folderOf(pack)}/${PACK_AUTHOR} - ${p.name} 01 (${p.key} - ${bpm}BPM).wav`,
        data: wavFile(renderBounce(notes, bpm)),
      });
  });
  return out;
}

/** A short electric-piano bounce of a progression, for the WAV that sits beside the MIDI. */
function renderBounce(notes: Note[], bpm: number): Float32Array {
  const bar = (60 / bpm) * 4;
  const total = bar * 4;
  const out = new Float32Array(Math.floor(44100 * total));
  for (const note of notes) {
    const start = Math.floor((note.start / 16) * bar * 44100);
    const length = Math.floor((note.length / 16) * bar * 44100);
    const f = hz(note.midi);
    for (let i = 0; i < length && start + i < out.length; i++) {
      const t = i / 44100;
      const env = Math.min(1, t / 0.01) * Math.exp(-t * 2.2);
      const tone = Math.sin(2 * Math.PI * f * t) * 0.5 + Math.sin(2 * Math.PI * f * 2 * t) * 0.12;
      out[start + i]! += tone * env * 0.16;
    }
  }
  return out;
}

function folderOf(pack: SoundPack): string {
  const name = pack.title.replace(/\//g, "-");
  return `${PACK_AUTHOR} - ${name}`;
}

/** The drum vault: a hard-hitting kit, its 808s and its bounce percussion, each a named one-shot. */
function drumFiles(pack: SoundPack): ZipEntry[] {
  const folder = folderOf(pack);
  const out: ZipEntry[] = [
    { name: `${folder}/808s/${PACK_AUTHOR} - 808 Hard Hitting 01 (C).wav`, data: wavFile(render808(36)) },
    { name: `${folder}/808s/${PACK_AUTHOR} - 808 Sub Glide 02 (G).wav`, data: wavFile(render808(43)) },
    { name: `${folder}/808s/${PACK_AUTHOR} - 808 Rattler 03 (Em).wav`, data: wavFile(render808(40)) },
    { name: `${folder}/Kicks/${PACK_AUTHOR} - Kick Knockout 01.wav`, data: wavFile(renderKick()) },
    { name: `${folder}/Snares/${PACK_AUTHOR} - Snare Crisp 01.wav`, data: wavFile(renderSnare()) },
  ];
  return out;
}

function readMe(pack: SoundPack): string {
  return [
    `CAME THROUGH AUDIO (CTA) // SOUND PACKS`,
    `${pack.title}`,
    `Prod. by ${PACK_AUTHOR} · ${packPrice(pack)} · DIRECT PURCHASE`,
    "",
    "WHAT IS IN THIS FOLDER",
    `  ${pack.specs}`,
    `  ${pack.blurb}`,
    `  Every MIDI progression and every one-shot is named after ${PACK_AUTHOR} so it stays credited wherever it is used.`,
    "",
    "HOW TO USE IT",
    "  Drag the .mid files into any DAW: the tempo is in the file name, and the key is in the name beside it.",
    "  The .wav one-shots are 16-bit 44.1 kHz masters, trimmed at the front so they drop straight on the grid.",
    "",
    "LICENSE",
    `  ${PACK_AUTHOR} grants you a worldwide, royalty-free licence to use these files in your own songs, released or unreleased.`,
    "  You may not resell, repackage or redistribute the files themselves, or claim them as your own pack.",
    "  Content ID: register your finished song, never the bare loop.",
    "",
    "SUPPORT",
    "  Email support@camethroughaudio.com with your order number and we will help.",
    "",
    "CAME THROUGH AUDIO © 2026 • OFFICIAL CROWN KEEPERS COLLECTIVE",
  ].join("\n");
}

/** Every file a paid pack downloads, in one ZIP, with Karma Came's read-me at the top. */
export function packZip(pack: SoundPack): Blob {
  const body = pack.voice === "drums" ? drumFiles(pack) : chordFiles(pack);
  return makeZip([
    { name: `${folderOf(pack)}/${PACK_AUTHOR} - Read Me & License.txt`, data: enc(readMe(pack)) },
    ...body,
  ]);
}

/** The same archive's bytes, for a check that reads what a buyer actually gets. */
export function packZipBytes(pack: SoundPack): Uint8Array {
  const body = pack.voice === "drums" ? drumFiles(pack) : chordFiles(pack);
  return zipBytes([{ name: `${folderOf(pack)}/${PACK_AUTHOR} - Read Me & License.txt`, data: enc(readMe(pack)) }, ...body]);
}

export function packZipName(pack: SoundPack): string {
  return `${folderOf(pack)}.zip`;
}

/** The packed list the Sound Packs page draws: five packs, each with its own ZIP ready to hand over. */
export function packZipFor(id: string): Blob | null {
  const pack = SOUND_PACKS.find((p) => p.id === id);
  return pack ? packZip(pack) : null;
}

/** Starts the download of one bought pack. */
export function downloadPack(pack: SoundPack) {
  const url = URL.createObjectURL(packZip(pack));
  const a = document.createElement("a");
  a.href = url;
  a.download = packZipName(pack);
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
