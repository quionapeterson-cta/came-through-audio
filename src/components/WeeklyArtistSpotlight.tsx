import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Headphones, Music } from "lucide-react";
import { getWeeklySpotlight } from "@/lib/soundcloud.functions";

/**
 * The homepage's Weekly Artist Spotlight (founder, 2026-12-07). It is absent until an admin publishes a week's pick, so
 * the homepage never shows an empty stage. The audio is the artist's submitted MP3, played from a signed link.
 */
export function WeeklyArtistSpotlight() {
  const load = useServerFn(getWeeklySpotlight);
  const { data } = useQuery({
    queryKey: ["weekly-spotlight"],
    queryFn: () => load(),
    staleTime: 5 * 60 * 1000,
  });
  if (!data) return null;
  return (
    <section className="border-t border-ink-border bg-ink py-16 text-ink-foreground">
      <div className="mx-auto max-w-5xl px-6">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[3px] text-electric">
          <Headphones className="h-4 w-4" /> Weekly Artist Spotlight
        </p>
        <div className="mt-5 grid gap-8 md:grid-cols-[1.05fr_1fr] md:gap-10">
          <div>
            <h2 className="text-3xl font-extrabold leading-tight sm:text-4xl">{data.trackTitle}</h2>
            <p className="mt-2 flex items-center gap-2 text-lg text-ink-muted">
              <Music className="h-4 w-4" /> {data.artistName} · {data.genre}
            </p>
            {data.audioUrl ? (
              <audio controls preload="metadata" src={data.audioUrl} className="mt-5 w-full">
                Your browser can&apos;t play this MP3.
              </audio>
            ) : null}
            {data.playlistUrl ? (
              <a
                href={data.playlistUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-4 inline-block font-semibold text-electric underline underline-offset-4"
              >
                Hear the full playlist on SoundCloud →
              </a>
            ) : (
              <p className="mt-4 text-sm text-ink-muted">
                The official playlist link is coming soon.
              </p>
            )}
          </div>
          <div className="rounded-2xl border border-ink-border bg-white/5 p-6">
            <p className="text-xs font-bold uppercase tracking-[2px] text-ink-muted">
              Why we picked it
            </p>
            <p className="mt-3 text-lg leading-relaxed">{data.blurb}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
