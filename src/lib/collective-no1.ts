/**
 * Collective No. 01 Studio Gift (founder, 2026-12-13): the unlisted page at `/collectiveno1` hands a verified Crown
 * Keeper two Pro Tools vocal-chain templates, built from stock plugins only. The page is never linked from the public
 * navigation or the Sound Packs page, and these two files are the only free items on the site.
 *
 * The text lives here and the ZIPs are assembled in `vc-templates.ts`, so a change to a spec moves the card and the
 * download together.
 */
export const COLLECTIVE_NO1_PATH = "/collectiveno1";
export const COLLECTIVE_NO1_NAME = "COLLECTIVE NO. 01";
export const COLLECTIVE_NO1_IG_CHANNEL = "https://www.instagram.com/channel/AbZVjm7yTOv7TTsI/";
export const COLLECTIVE_NO1_IG = "@camethroughaudio";

export type VocalChainFile = {
  id: "male" | "female";
  title: string;
  subtitle: string;
  specs: string[];
  /** The shared download name: `<AUTHOR> - Male Rap Pop Vocal Chain (Pro Tools).zip`. */
  fileName: string;
  /** Glowing silhouette tone: the male card is electric cobalt, the female card is gold. */
  tone: "cobalt" | "gold";
};

export const VOCAL_CHAINS: VocalChainFile[] = [
  {
    id: "male",
    title: "MALE VOCAL CHAIN",
    subtitle: "Clean Forward Rap / Pop Template",
    specs: [
      "Clean Forward Presence & Vocal Tuck",
      "Custom Pre-configured Vocal Bus & Aux Delays/Reverbs",
      "100% Pro Tools Stock Plugins • Ready to Record",
      "Included: Male Lead, Dubs, Ad-libs & Parallel Compression",
    ],
    fileName: "Karma Came - Male Rap Pop Vocal Chain (Pro Tools).zip",
    tone: "cobalt",
  },
  {
    id: "female",
    title: "FEMALE VOCAL CHAIN",
    subtitle: "Clean Forward Rap / Pop Template",
    specs: [
      "Airy, Modern Forward Presence & Dynamic EQ curve",
      "Pre-configured Harmonies, Air Bus & Spatial Effects",
      "100% Pro Tools Stock Plugins • Zero Latency",
      "Included: Female Lead, Harmonies, Ad-libs & Shimmer Aux",
    ],
    fileName: "Karma Came - Female Rap Pop Vocal Chain (Pro Tools).zip",
    tone: "gold",
  },
];
