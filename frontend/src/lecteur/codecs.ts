import { type CodecEnPlus } from "../api/types";

/** Un exemple de chaque famille, en 1080p : si celui-ci passe, le catalogue passe en copie. */
const PREUVES: readonly (readonly [CodecEnPlus, string])[] = [
  ["hevc8", "hvc1.1.6.L123.B0"],
  ["hevc10", "hvc1.2.4.L123.B0"],
  ["av1", "av01.0.08M.08"],
  ["av1_10", "av01.0.08M.10"],
];

type Source = Pick<typeof MediaSource, "isTypeSupported">;
const source = (): Source | undefined =>
  (globalThis as { MediaSource?: Source }).MediaSource ??
  (globalThis as { ManagedMediaSource?: Source }).ManagedMediaSource;

async function sait(codec: string): Promise<boolean> {
  const contentType = `video/mp4; codecs="${codec}"`;
  const s = source();
  if (!s) return document.createElement("video").canPlayType(contentType) === "probably";
  if (!s.isTypeSupported(contentType)) return false;
  // « Je sais lire » ne veut pas dire « sans saccade » : un vieux processeur décode l'AV1 à 8 i/s.
  try {
    const video = { contentType, width: 1920, height: 1080, bitrate: 8e6, framerate: 24 };
    const info = await navigator.mediaCapabilities.decodingInfo({ type: "media-source", video });
    return info.supported && info.smooth;
  } catch {
    return true;
  }
}

let connus: Promise<CodecEnPlus[]> | undefined;

/** Ce que ce navigateur lit en plus du H.264 8 bits, demandé une seule fois. */
export function codecsEnPlus(): Promise<CodecEnPlus[]> {
  connus ??= Promise.all(
    PREUVES.map(async ([nom, codec]) => ((await sait(codec)) ? nom : null)),
  ).then((l) => l.filter((x) => x !== null));
  return connus;
}
