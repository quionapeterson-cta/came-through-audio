/**
 * The streaming searches people arrive with (founder, 2026-11-29).
 *
 * These are the top-of-Google questions about streaming itself — how a song reaches Spotify, what counts as a stream,
 * what a stream pays and to whom, playlists, profiles, mastering for streaming and release strategy — answered in one
 * or two plain sentences, then tied to the step Came Through Audio actually owns. Where a question has a next step in
 * the app, the answer names the plan that holds it, so the reader is offered the right tier without a price list being
 * pasted into every sentence.
 *
 * Rules for anything added here: no fixed per-stream rate and no earnings promise; no promise of a stream, a playlist,
 * a placement, verification, approval or income; no claim that we distribute or deliver to a store; no unapproved
 * number, price, fee or deadline; no legal, tax or financial advice, and no other company's price. A question about a
 * specific account goes to Support. `help-desk-streaming-faqs.test.ts` enforces all of that.
 */
import type { HelpDeskFaq, HelpDeskTopic } from "./help-desk-faqs";

/**
 * What a plan adds when a streaming question has a next step here. Every line is a fact from `plans.ts`, rotated so a
 * hundred answers do not close with the same sentence.
 */
export const STREAM_PLAN_OFFERS = {
  plus: [
    "Catalog Plus is where that starts: embed the credits and codes into the master, and keep the song, its identifiers and its artwork in My Catalog.",
    "That work lives on Catalog Plus — MP3 embedding, My Catalog, cover art, and the PDF catalog and lyric downloads.",
    "When you are ready to do it, Catalog Plus holds the embedding and the catalog that keep one song's details together.",
  ],
  collaborate: [
    "Split-sheet e-signature and the 1-click agency exports (the PRO cheat sheet, The MLC bulk file and the SoundExchange ISRC form) are on Catalog & Collaborate.",
    "If collaborators are involved, Catalog & Collaborate adds split-sheet e-signature, the agency exports and the Financial Lab's per-platform projection.",
    "Catalog & Collaborate is the tier for that next step: send the splits to sign, export to each agency, and see what a song earns where.",
  ],
  management: [
    "Catalog Management adds WAV embedding, the contract library with e-signature and signed vault, PDF Fill & Sign and your own branding on the paperwork.",
    "For the paperwork around a release, Catalog Management carries the contract templates, e-signature, the signed vault and PDF Fill & Sign.",
    "Catalog Management is the tier that finishes a release: WAV masters embedded, contracts signed and stored, and your branding on every PDF.",
  ],
} as const;

type PlanTier = keyof typeof STREAM_PLAN_OFFERS;

const turns: Record<PlanTier, number> = { plus: 0, collaborate: 0, management: 0 };

/** The next offer line for a tier, so neighbouring answers do not repeat one sentence. */
function planLine(tier: PlanTier): string {
  const lines = STREAM_PLAN_OFFERS[tier];
  const line = lines[turns[tier] % lines.length];
  if (!line) throw new Error(`No plan offer for ${tier}`);
  turns[tier] += 1;
  return line;
}

const stream = (
  id: string,
  topic: HelpDeskTopic,
  q: string,
  a: string,
  plan?: PlanTier,
): HelpDeskFaq => ({
  id,
  topic,
  q,
  a: plan ? `${a} ${planLine(plan)}` : a,
});

export const STREAMING_FAQS: HelpDeskFaq[] = [
  // Getting the song to a store
  stream(
    "stream-upload-to-spotify",
    "Catalog & releases",
    "Can I upload my music directly to Spotify?",
    "No. Spotify takes deliveries from distributors and labels, not from artists one at a time, so the upload goes through whoever delivers for you. What you control is the file that gets delivered: correct credits, codes and artwork, which is the part Came Through Audio prepares.",
    "plus",
  ),
  stream(
    "stream-how-long-to-appear",
    "Catalog & releases",
    "How long does it take for a song to appear on Spotify?",
    "That timing belongs to your distributor and the store, not to us, and it varies by release and by how far ahead you deliver. Deliver well before the release date so there is room for a store to ask a question, and check your distributor's own status page rather than guessing.",
    "plus",
  ),
  stream(
    "stream-song-not-on-spotify",
    "Catalog & releases",
    "Why isn't my song on Spotify yet?",
    "Usually one of four things: the release has not been processed yet, a store rejected the artwork or audio, the artist name or codes did not match an earlier delivery, or it was delivered to a different profile. Your distributor can see the delivery status, and the Royalty Health Check here shows what the stores and societies hold for the song.",
    "collaborate",
  ),
  stream(
    "stream-apple-music-delivery",
    "Catalog & releases",
    "How does my music get on Apple Music?",
    "Through a distributor or a label that delivers to Apple, the same route as every other store. Apple wants clean audio, correct credits and artwork that meets its spec, so the master and metadata you hand over should already be final.",
    "plus",
  ),
  stream(
    "stream-what-is-an-aggregator",
    "Catalog & releases",
    "What is a music aggregator?",
    "An aggregator is self-serve delivery: you upload, it sends the release to the stores and passes back what they report, for a fee or a percentage. The delivery job is the same as any distributor's, so the file still has to be right before it leaves.",
    "plus",
  ),
  stream(
    "stream-release-without-label",
    "Catalog & releases",
    "Can I release music without a record label?",
    "Yes. An independent release is a distributor, a finished master and your own registrations; no label is required and nothing about releasing transfers your rights. When a label or label-services offer does arrive, the template library has the agreements to read before you sign.",
    "management",
  ),
  stream(
    "stream-save-vs-stream",
    "Catalog & releases",
    "What is the difference between a save and a stream?",
    "A save puts the song in a listener's own library; a stream is one qualifying play. A save can produce streams later, which is why platforms and playlists watch saves as a sign a song is worth recommending, and why a save is not counted as a stream on the day it happens.",
  ),
  stream(
    "stream-do-pre-saves-help",
    "Catalog & releases",
    "Do pre-saves actually help?",
    "They help modestly: they get a song into libraries on day one, which can support first-week saves and algorithmic pickup, but nobody can promise a playlist or a listener count from them. Treat a pre-save as one part of a release plan, not the plan.",
  ),
  stream(
    "stream-release-date",
    "Catalog & releases",
    "What is a release date, and can I choose one?",
    "It is the day the stores make the release live, and you choose it when you deliver. Pick a date far enough out that the stores have processed the release and any pitch you send is in before it, and keep the same date on every platform's paperwork.",
    "plus",
  ),
  stream(
    "stream-waterfall-release",
    "Catalog & releases",
    "What is a waterfall release?",
    "A waterfall is a strategy where each new single is released together with the previous ones, so the older tracks keep their existing streams and playlists instead of starting again. It only works if the same recordings and codes go back out, which is why the codes belong in your own catalog.",
  ),
  stream(
    "stream-single-then-album",
    "Catalog & releases",
    "Can I release a single before the album?",
    "Yes, and it is the usual route: singles build an audience, then the album collects them. Keep the recording's ISRC and the release title identical when the song moves onto the album, so the stores treat it as the same recording rather than a second one.",
    "plus",
  ),
  stream(
    "stream-rerelease",
    "Catalog & releases",
    "Can I re-release a song that is already out?",
    "Sometimes, but a second delivery of the same recording needs care: the same ISRC keeps the streams and playlist placements together, while a new ISRC makes the stores treat it as a new recording with no history. Decide which one you want before the re-delivery goes out.",
    "plus",
  ),
  stream(
    "stream-two-versions",
    "Catalog & releases",
    "Can I release a clean version and the explicit version together?",
    "Yes, and each version is its own recording, so each needs its own ISRC and its own entry in your catalog. My Catalog can duplicate an entry for a clean, radio or instrumental version, which keeps the release fields matched and the files separate.",
    "plus",
  ),
  stream(
    "stream-release-rejected",
    "Catalog & releases",
    "Why did my release get rejected?",
    "The common causes are artwork that breaks the store's rules, audio that is not the master, a missing or duplicated ISRC, a title that does not match the audio, or credits naming a brand or another artist. Your distributor lists the reason, and the release health check here flags the parts the stores and societies hold differently.",
    "collaborate",
  ),
  stream(
    "stream-label-services",
    "Contracts & blueprints",
    "What is a label services deal?",
    "A label-services deal sells you the jobs a label does — delivery, marketing, administration — without buying your masters or publishing. It is a service agreement with a term and a fee, so read what is licensed, for how long, and what you keep; the Label Services Agreement template covers that shape.",
    "management",
  ),

  // What counts, and why the numbers move
  stream(
    "stream-what-counts-as-a-stream",
    "Registrations & royalties",
    "What counts as a stream?",
    "Each platform sets its own rule; on Spotify a song stream counts once a listener plays it for 30 seconds, and video streams work the same way. Skips before that mark are not a stream, which is why a play and a stream are not the same number.",
  ),
  stream(
    "stream-skip-count",
    "Registrations & royalties",
    "Do skipped songs count as streams?",
    "Not usually. A skip before the platform's threshold is a play but not a stream, so a song that gets skipped early shows plays without earning. It is one reason a high skip rate reads as a weak release even when the play count looks healthy.",
  ),
  stream(
    "stream-own-streams",
    "Registrations & royalties",
    "Do my own streams count?",
    "They can appear in the count, but platforms filter what looks like manipulation and can remove or withhold royalties on those streams. Do not build a release on your own plays; the stores' anti-fraud rules are aimed at exactly that.",
  ),
  stream(
    "stream-artificial-streaming",
    "Registrations & royalties",
    "What is artificial streaming?",
    "Streams generated by bots, paid farms or coordinated loops rather than real listening. Platforms detect them, remove the streams and can withhold the royalties on the affected tracks, and repeated reports can cost you access to a store's tools — so no service that offers streams is safe to use.",
  ),
  stream(
    "stream-buying-streams",
    "Registrations & royalties",
    "Can I buy streams?",
    "No, and nothing legitimate sells them: paid stream services are either bots or resold ad traffic, both of which the platforms filter out. Buying streams risks removed counts, withheld royalties and a strike on the release, while spending the same money on a video or a show does not.",
  ),
  stream(
    "stream-count-dropped",
    "Registrations & royalties",
    "Why did my stream count go down?",
    "Platforms recalculate: filtered or fraudulent plays are removed, duplicate deliveries are merged, and a takedown takes its streams with it. Your distributor's statement is the accurate record, and the platform's public count can lag behind it.",
  ),
  stream(
    "stream-monthly-listeners",
    "Registrations & royalties",
    "What is a monthly listener?",
    "A unique listener who played your music in the last 28 days, counted once however many songs they played. It measures reach rather than income, so a big listener number with few streams per listener tells a different story than a small, repeated audience.",
  ),
  stream(
    "stream-numbers-disagree",
    "Registrations & royalties",
    "Why do Spotify and my distributor show different stream numbers?",
    "The platform's dashboard is a near-live activity count, while the distributor's statement is the reported, reconciled figure that pays. They also count slightly different things — territory, free versus premium, filtered plays — so a small gap is normal and the statement is the one that matters.",
  ),
  stream(
    "stream-free-vs-premium",
    "Registrations & royalties",
    "Do streams from free accounts pay less?",
    "Generally yes, because a free listener's play is funded by advertising while a subscriber's is funded by a subscription. It is not a fixed rate either way: the platform pools its revenue and divides it by share of streams, so the mix of listeners on a service moves the value of a stream.",
  ),
  stream(
    "stream-what-is-streamshare",
    "Registrations & royalties",
    "What is streamshare?",
    "The proportion of a platform's total streams that yours account for in a period. Platforms pool their revenue, take their costs and pay out by that share rather than by a per-play price, which is why two songs with equal streams can pay differently in different months.",
  ),
  stream(
    "stream-stream-threshold",
    "Registrations & royalties",
    "Is there a minimum number of streams before a song earns?",
    "Platforms can set their own eligibility rules, and Spotify's policy counts a track toward its recorded-music royalty pool only after a threshold of streams in a rolling period. Treat any threshold as the platform's rule, not ours, and check the store's current policy before planning around it.",
  ),
  stream(
    "stream-downloads-vs-streams",
    "Registrations & royalties",
    "Do downloads count as streams?",
    "No. A download is a sale and a stream is a play; they are reported and paid separately, and most platforms now report a download as a download even when the listener plays it offline. Keep the two apart when you read a statement.",
  ),
  stream(
    "stream-apple-play-count",
    "Registrations & royalties",
    "What is a play on Apple Music?",
    "Apple counts a play when a song is played, and reports it in its own dashboards and in the statements your distributor receives. Its numbers will not match Spotify's exactly, because each service counts, filters and reports on its own schedule.",
  ),

  // What a stream pays, and who it pays
  stream(
    "stream-per-stream-rate",
    "Registrations & royalties",
    "How much does Spotify pay per stream?",
    "There is no fixed per-stream rate: Spotify pools its revenue, subtracts its costs and divides the rest by share of streams, so the value of a play moves with the listener's country and plan and with how much everyone streamed that month. Anyone quoting one rate is giving you an average, not a rule.",
  ),
  stream(
    "stream-million-streams",
    "Registrations & royalties",
    "How much is a million streams worth?",
    "It depends on where the listeners are, whether they are subscribers, and what the platform's pool was that month, so no honest answer is one figure. What you can do is model it: the Financial Lab turns your own splits and a stream estimate into a range you can plan around, and labels it an estimate.",
    "collaborate",
  ),
  stream(
    "stream-when-paid",
    "Registrations & royalties",
    "When do streaming royalties get paid?",
    "Platforms report to distributors and societies on their own monthly or quarterly cycle, and each payer then releases the money on its own schedule. Your distributor's statement shows the period it covers, so read the dates on the statement rather than expecting a fixed day.",
  ),
  stream(
    "stream-who-pays",
    "Registrations & royalties",
    "Who actually pays streaming royalties?",
    "The platform collects the money — subscriptions and ads — and pays the rights holders it has deals with, which for most independent releases means your distributor for the recording and your PRO, publisher, The MLC and SoundExchange for the composition and the digital performance. Nothing pays you automatically unless you are registered.",
    "collaborate",
  ),
  stream(
    "stream-mechanical-vs-performance",
    "Registrations & royalties",
    "What is the difference between a mechanical and a performance royalty on a stream?",
    "A stream produces both. The mechanical is for the reproduction of the composition and is collected in the US by The MLC; the performance is for the public performance of the song and is collected by your PRO, while the recording's digital performance is SoundExchange's. They are separate registrations and separate payments.",
    "collaborate",
  ),
  stream(
    "stream-need-publisher",
    "Registrations & royalties",
    "Do I need a publisher to collect streaming money?",
    "No. A self-published writer registers directly with a PRO, The MLC and SoundExchange and keeps the publisher share as well as the writer share. A publisher or administrator takes a cut in exchange for collecting and pitching, which can be worth it later but is not a requirement.",
    "collaborate",
  ),
  stream(
    "stream-mlc-streaming",
    "Registrations & royalties",
    "Do I need The MLC for streaming?",
    "If you write the song and want the US mechanical royalties from streams, yes — The MLC is where those are registered and paid. It works from the composition, so it wants the writers, their IPI numbers, a publisher or the self-published choice, and the recording's ISRC.",
    "collaborate",
  ),
  stream(
    "stream-pro-streaming",
    "Registrations & royalties",
    "Do I need a PRO to get paid for streams?",
    "Yes, for the performance half: your PRO collects the royalties for the public performance of the song, which is part of what a stream generates. You join one as a writer, and you can only belong to one, so pick one and register the song there before it starts earning.",
    "collaborate",
  ),
  stream(
    "stream-soundexchange-streaming",
    "Registrations & royalties",
    "Does SoundExchange pay for Spotify streams?",
    "SoundExchange collects digital and non-interactive performance royalties for the recording, not on-demand streaming, which your distributor reports. Register the master there anyway: the same recording earns from digital radio, webcasts and satellite, and unclaimed money is the most common thing a new artist leaves behind.",
    "collaborate",
  ),
  stream(
    "stream-statement-low",
    "Registrations & royalties",
    "Why is my streaming statement so low?",
    "Three usual reasons: the streams are concentrated in low-value territories or free tiers, the split with a collaborator or label takes a share first, or part of the money belongs to registrations you have not made — the mechanical, the performance or the neighbouring right. The statement shows the first two; the Royalty Health Check shows the third.",
    "collaborate",
  ),
  stream(
    "stream-royalty-advance",
    "Contracts & blueprints",
    "What is a royalty advance?",
    "A payment up front against royalties you have not earned yet, recouped from your future income before you are paid again. It is a loan in effect, so read the recoupment terms and the term of the deal; the recording and label templates cover the shape a label or distributor might offer.",
    "management",
  ),
  stream(
    "stream-taxes",
    "Registrations & royalties",
    "Do I owe taxes on streaming income?",
    "Streaming income is generally income, and the rules depend on where you live and how you are set up — we are not tax advisers and cannot tell you what you owe. Keep the statements, record the expenses, and ask an accountant who works with musicians.",
  ),
  stream(
    "stream-split-royalties",
    "Split sheets",
    "How do I split streaming royalties with a collaborator?",
    "Agree the writer and publisher shares, put them on a split sheet, and have everyone sign before the release. The platforms pay the rights holders your registrations name, so an unsigned split becomes a dispute after the money arrives; the split sheet is what makes the split real.",
    "collaborate",
  ),
  stream(
    "stream-royalties-after-switching",
    "Registrations & royalties",
    "What happens to my royalties if I change distributors?",
    "The new delivery reports from the date it goes live, and the old one should be taken down or transferred so the stores do not hold two copies. Keep the same ISRC and UPC and your history and playlists follow the recording; claim anything unrecouped with the old distributor before you leave.",
    "plus",
  ),
  stream(
    "stream-distributor-cut",
    "Plans & billing",
    "Why does my distributor take a percentage?",
    "It is how a self-serve distributor is paid when it charges no yearly fee, and it usually comes out before you see the statement. Compare the percentage against a flat fee over a year of your own streams rather than against another artist's, and keep your own record of what each release earned.",
  ),
  stream(
    "stream-catalogue-sale",
    "Contracts & blueprints",
    "What is a catalogue sale?",
    "Selling the rights to a body of work for a lump sum instead of collecting the royalties yourself. The buyer then earns the streaming income, so the price has to be judged against years of statements, not a single good month; have a lawyer and an accountant read it before signing.",
    "management",
  ),
  stream(
    "stream-unclaimed-royalties",
    "Registrations & royalties",
    "How do I find unclaimed streaming royalties?",
    "Check each society that would hold money for your songs — your PRO for performances, The MLC for US mechanicals, SoundExchange for digital and non-interactive plays — and search your writer name and IPI, not only your artist name. The Royalty Health Check here lists the registrations that are missing or unmatched for each song.",
    "collaborate",
  ),

  // Playlists and discovery
  stream(
    "stream-pitch-editorial",
    "Catalog & releases",
    "How do I pitch my song to Spotify's editorial playlists?",
    "Through Spotify for Artists, on a release that has been delivered but is not out yet: fill in the pitch with the story, the genre and the markets, and make sure the metadata arriving from your distributor is right. Nobody can promise a placement, and a pitch is read, not answered.",
    "plus",
  ),
  stream(
    "stream-when-to-pitch",
    "Catalog & releases",
    "When should I pitch to Spotify playlists?",
    "Before the release date, not on it: the pitch tool takes a release that is scheduled, and editors need time to hear it. Deliver early, pitch as soon as the release appears in Spotify for Artists, and keep the same release date everywhere.",
  ),
  stream(
    "stream-playlist-plugger",
    "Catalog & releases",
    "Do I need a playlist plugger?",
    "No, and be careful: paying for placement is against most platforms' rules, and the placements that are sold are usually low-quality playlists that can be removed. A pitch you write yourself, a real audience and a release plan cost less and carry no risk.",
  ),
  stream(
    "stream-algorithmic-playlist",
    "Catalog & releases",
    "What is an algorithmic playlist?",
    "One the platform builds from listening behaviour rather than editors — a radio station, a mix or a recommendation row. You cannot pitch into it; it responds to real engagement such as saves, complete plays and listeners returning, which is why the first weeks of a release matter.",
  ),
  stream(
    "stream-release-radar",
    "Catalog & releases",
    "How do I get on Release Radar?",
    "Release Radar is built for each listener from artists they already follow, so the practical answer is to have followers before the release goes out and to deliver it to the same profile they follow. There is no pitch or purchase that puts a song in it.",
  ),
  stream(
    "stream-discover-weekly",
    "Catalog & releases",
    "How do I get on Discover Weekly?",
    "There is no submission: Discover Weekly is a personal recommendation, built from listening and from what similar listeners play. Songs reach it through genuine engagement over time, so the honest answer is that nobody can place a song there.",
  ),
  stream(
    "stream-pay-for-placement",
    "Plans & billing",
    "Can I pay for playlist placement?",
    "Not safely. Platforms prohibit paid placement on their own editorial lists, and a service selling a certain slot is usually selling bot traffic that gets filtered. Spend on the release instead — a finished master, a video, a show — and keep your streams real.",
  ),
  stream(
    "stream-what-is-a-curator",
    "Catalog & releases",
    "What is a playlist curator?",
    "Someone who runs an independent playlist and decides what goes on it. A legitimate curator adds songs they like and does not charge for a slot; if money is being asked for placement, treat it as advertising at best and a scam at worst.",
  ),
  stream(
    "stream-playlist-streams-pay",
    "Registrations & royalties",
    "Do playlist streams pay more?",
    "No. A stream pays what the platform's pool and your share of it produce, whatever brought the listener there. A playlist can bring volume and saves, which is worth having, but the rate per stream does not change because of where it was played.",
  ),
  stream(
    "stream-spotify-for-artists",
    "Catalog & releases",
    "What is Spotify for Artists?",
    "The free dashboard where an artist claims their profile, sees streams and listeners, pitches unreleased music and edits the bio and images. Claiming it is the first thing to do after a first release, because the profile is what the pitch and the follower base attach to.",
    "plus",
  ),
  stream(
    "stream-need-spotify-for-artists",
    "Catalog & releases",
    "Do I need Spotify for Artists to release music?",
    "Not to release it — the release comes from your distributor — but without the profile you cannot pitch a song, see your own streams or set the image and bio listeners see. Claiming it costs nothing and is the first thing to do after a first delivery.",
    "plus",
  ),
  stream(
    "stream-artist-pick",
    "Catalog & releases",
    "What is an artist pick?",
    "A slot at the top of your Spotify profile where you choose what a visitor sees first — a release, a playlist or a note. It is a free profile tool, useful when you want an older song or an announcement in front of new listeners.",
  ),
  stream(
    "stream-editorial-vs-algorithmic",
    "Catalog & releases",
    "What is the difference between editorial and algorithmic playlists?",
    "An editorial playlist is curated by a platform's team and can be pitched; an algorithmic one is generated from listening and cannot. Editorial placements are decided by the platform's editors, so no service and no fee can promise one.",
  ),

  // Profiles, credits and the store's copy of the song
  stream(
    "stream-verified",
    "Catalog & releases",
    "How do I get verified on Spotify?",
    "Verification is the platform's decision, usually through claiming your profile in Spotify for Artists and having a real presence behind it. Nobody can sell it to you, and no distributor controls it, so be sceptical of any service offering a blue check for a fee.",
    "plus",
  ),
  stream(
    "stream-pitch-apple",
    "Catalog & releases",
    "Can I pitch my song to Apple Music?",
    "Apple takes pitches through its own artist dashboard rather than a public form, and its editors decide. Nobody can promise a placement, so the useful work is the same either way: a finished master, correct credits and artwork that meets the store's spec.",
    "plus",
  ),
  stream(
    "stream-artist-name-change",
    "Catalog & releases",
    "How do I change my artist name on Spotify?",
    "The name comes from the delivery, so it is changed at the distributor and then corrected across the catalog, not typed into the platform. Changing it on one release and not the others splits your profile, so plan the rename as one pass through every song.",
    "plus",
  ),
  stream(
    "stream-merge-profiles",
    "Catalog & releases",
    "Can two artist profiles be merged?",
    "Sometimes, through the platform's support or your distributor, and it usually needs matching artist identifiers on both. It is slow and not certain, so the cheaper fix is to get the artist name and codes right before the first delivery.",
    "plus",
  ),
  stream(
    "stream-wrong-credits",
    "Catalog & releases",
    "How do I fix wrong credits on Spotify?",
    "Correct them at the source: fix the metadata in your catalog, have the distributor re-deliver or request a metadata update, and use the platform's own report form for a credit that is wrong on its page. The store copies what it was sent, so a fix that never reaches the delivery does not appear.",
    "plus",
  ),
  stream(
    "stream-wrong-artist",
    "Catalog & releases",
    "Why is my song showing under the wrong artist?",
    "Usually a name collision — two artists with the same or a similar name — or a delivery that carried a slightly different spelling. Your distributor can correct the artist metadata, and the platform can move the release once it is confirmed.",
    "plus",
  ),
  stream(
    "stream-discovery-mode",
    "Catalog & releases",
    "What is Spotify's Discovery Mode?",
    "A promotional setting a rights holder can switch on for a track, which asks the platform to favour it in radio and autoplay in exchange for a lower royalty on the streams it brings. It is a trade rather than a boost, so read the terms and decide whether the extra plays are worth the rate.",
  ),
  stream(
    "stream-album-vs-single",
    "Catalog & releases",
    "What is the difference between a single, an EP and an album?",
    "The stores and the charts define them by track count and playing time, and each platform publishes its own limits. The practical rule is to name the release the same way in your catalog, your delivery and your registrations, so the societies and the stores agree on what it is.",
    "plus",
  ),
  stream(
    "stream-change-track-order",
    "Catalog & releases",
    "Can I change the track order after release?",
    "Only by having the release's metadata corrected through your distributor; the stores copy the order they were sent. Changing it does not restart the songs' streams, because each track keeps its own ISRC, but expect a delay while the stores update their copy.",
    "plus",
  ),
  stream(
    "stream-lyrics",
    "Catalog & releases",
    "How do I get lyrics on Spotify?",
    "Spotify shows lyrics through its lyrics provider, which matches the song and its writers, so the credits have to be right and the song has to be live. Lyrics are also something you can keep and download with their credits as a PDF from My Catalog.",
    "plus",
  ),
  stream(
    "stream-artist-image",
    "Catalog & releases",
    "How do I change my artist photo on Spotify?",
    "In Spotify for Artists: open the profile, upload the image and save. The platform reviews it, and a photo that breaks its content rules is rejected, so use a clear picture you own the rights to.",
  ),
  stream(
    "stream-two-profiles",
    "Catalog & releases",
    "Can I have two artist profiles?",
    "You can release under more than one name, but each name is its own profile with its own followers and its own pitch history. Decide deliberately: a side project is fine, while a typo in one delivery creates a duplicate profile you then have to fix.",
    "plus",
  ),

  // The master, the metadata and the store's spec
  stream(
    "stream-format",
    "Embedding & files",
    "What audio format do streaming services want?",
    "Distributors usually accept WAV or a high-quality lossless file and encode for the stores themselves, so send the best master you have rather than an MP3. Give the platform a file with headroom and no clipping, and keep the original master archived.",
    "management",
  ),
  stream(
    "stream-wav-or-mp3",
    "Embedding & files",
    "Should I send a WAV or an MP3 to my distributor?",
    "Send the WAV. Lossless gives the store's encoder everything it needs, while an MP3 has already thrown information away. Keep the WAV master in your own catalog too, so you can deliver it again without going back to the session.",
    "management",
  ),
  stream(
    "stream-loudness",
    "Embedding & files",
    "What loudness should I master for streaming?",
    "Master for the song, then check it against the platform's normalisation: a very loud master gets turned down and can sound flatter than a dynamic one. There is no single target that suits every platform, so judge the master on how it sounds after normalisation, not on the meter alone.",
    "management",
  ),
  stream(
    "stream-sample-rate",
    "Embedding & files",
    "What sample rate should I deliver for streaming?",
    "Deliver the master you mixed at — commonly 44.1 or 48 kHz, 24-bit — and let the store encode it. Upsampling to a bigger number adds no detail, and the store will not keep the extra data anyway.",
    "management",
  ),
  stream(
    "stream-sounds-quieter",
    "Embedding & files",
    "Why does my song sound quieter on Spotify?",
    "Normalisation turns every track toward a common loudness, so a heavily limited master loses its edge against a more dynamic one. It is a reason to master for the music rather than for the meter, and it happens to every release, not just yours.",
  ),
  stream(
    "stream-normalisation",
    "Embedding & files",
    "What is loudness normalisation?",
    "The platform measures a track's loudness and turns it up or down so plays sit at a similar level. It means a louder master is not a louder stream — it is the same level with less dynamic range, which is why a clean mix matters more than a hot one.",
  ),
  stream(
    "stream-mastering-engineer",
    "Embedding & files",
    "Do I need a mastering engineer?",
    "Not always, but a fresh pair of ears on the final EQ, level and spacing is what makes a release sound finished next to everything else in a playlist. If you master it yourself, compare it on the same speakers and headphones a listener will use.",
    "management",
  ),
  stream(
    "stream-clean-version",
    "Catalog & releases",
    "What is a clean version, and why does it matter for streaming?",
    "A version with the explicit words removed or replaced, delivered as its own recording with its own ISRC, so a store or a playlist can carry it without a content warning. My Catalog can duplicate an entry for it, which keeps the release fields matched and the files separate.",
    "plus",
  ),
  stream(
    "stream-isrc-streaming",
    "Embedding & files",
    "Do I need an ISRC to stream my music?",
    "Your distributor will usually assign or expect one, and the stores use it to identify the recording across deliveries. Keep the same ISRC for the same recording forever, and store it with the song here so a re-delivery or a distributor change stays the same recording.",
    "plus",
  ),
  stream(
    "stream-upc-streaming",
    "Embedding & files",
    "Do I need a UPC for streaming?",
    "A UPC identifies the release, and your distributor normally supplies one when it delivers; you only need your own when you are the label delivering it. Either way, record which code belongs to which release, so a re-delivery is not mistaken for a new product.",
    "plus",
  ),
  stream(
    "stream-artwork-size",
    "Embedding & files",
    "What size should my cover art be?",
    "Square, at least 3000 by 3000 pixels, RGB, with no logos of other companies, no URLs and no text that promises something. Each store publishes its own rules, and artwork is one of the most common reasons a delivery is rejected.",
    "plus",
  ),
  stream(
    "stream-blurry-artwork",
    "Embedding & files",
    "Why does my artwork look blurry on Spotify?",
    "The store is showing an image smaller than it needs, usually because the upload was a compressed copy or a screenshot. Deliver a square lossless file at the store's minimum size and the blurred version stops being what listeners see.",
    "plus",
  ),

  // Release strategy and promotion
  stream(
    "stream-release-on-friday",
    "Branding & business",
    "Should I release on a Friday?",
    "Many stores refresh on Fridays, which is why it became the industry's usual release day, but any day works if the delivery is processed and the date is the same everywhere. What matters more than the weekday is delivering far enough ahead that nothing is still pending on the day.",
    "management",
  ),
  stream(
    "stream-more-music-more-streams",
    "Branding & business",
    "Does releasing more music get me more streams?",
    "More songs give the platform more chances to recommend you, but the stream comes from listeners, not from the count of releases. A large catalog with no audience is still no audience, so balance new music with the work that brings people to it.",
  ),
  stream(
    "stream-rollout",
    "Branding & business",
    "What is a release rollout?",
    "The plan between finishing a song and release day: the master and artwork, the delivery date, the pitch, the content, the pre-save and the follow-up. Written down as a checklist with dates, it stops the last week becoming the whole plan.",
    "management",
  ),
  stream(
    "stream-album-or-singles",
    "Branding & business",
    "Should I release an album or singles?",
    "Singles suit building an audience and testing which song connects; an album suits an audience that already wants the body of work. Either way the songs need their own codes, credits and splits, and the release title has to be the same everywhere.",
    "plus",
  ),
  stream(
    "stream-promote-no-budget",
    "Branding & business",
    "How do I promote a release with no budget?",
    "Make one thing worth sharing, tell the people who already listen, and give them a link that works: a video, a live take, a story about the song. Free promotion is mostly repetition and a clear ask, not a trick.",
    "plus",
  ),
  stream(
    "stream-social-media",
    "Branding & business",
    "Do I need social media to get streams?",
    "Not strictly, but streaming is passive discovery and social is where a listener meets you first. Pick one platform you will actually keep up, and use it to send people to a link rather than to chase a number.",
  ),
  stream(
    "stream-press-kit",
    "Branding & business",
    "What is an artist press kit?",
    "One document with your bio, photos, links, credits and the story of the release, sent to a playlist curator, a venue or a journalist so they do not have to hunt for it. A one sheet and your branding on the PDF are what make it look like a business rather than a folder.",
    "management",
  ),
  stream(
    "stream-ads",
    "Plans & billing",
    "Should I run ads for my music?",
    "Only once the song and the link are ready to be heard, because an ad buys attention rather than streams. A small test on one platform tells you whether the song holds people; spending more before that just buys the same skip.",
  ),
  stream(
    "stream-pre-order",
    "Catalog & releases",
    "What is a pre-order?",
    "A purchase of an unreleased release, usually for a download or a physical copy, that the store fulfils on release day. It is a sales tool rather than a streaming one, and it needs the release date to be settled before it opens.",
  ),
  stream(
    "stream-countdown",
    "Catalog & releases",
    "What is a countdown page?",
    "A page that counts down to a release, often with a pre-save or a pre-order on it. It gives a campaign somewhere to point; the release still has to be delivered and scheduled for the countdown to land on anything.",
  ),
  stream(
    "stream-tiktok-sound-missing",
    "Catalog & releases",
    "Why can't I find my song in TikTok's sounds?",
    "The sound appears only once your distributor has delivered the release to TikTok's commercial music library and the platform has processed it, and availability can differ by market. If the release is live elsewhere and missing there, ask your distributor whether it was delivered for that use.",
    "plus",
  ),
  stream(
    "stream-sync-licence",
    "Contracts & blueprints",
    "Does a streaming release cover film or TV use?",
    "No. Streaming is a licence to play the recording on a service, while a sync licence is a separate permission for a picture, an advert or a game, and it usually needs both the composition and the master. The sync and licence templates cover the shape of that deal.",
    "management",
  ),
  stream(
    "stream-livestream",
    "Registrations & royalties",
    "Do livestreams pay streaming royalties?",
    "A livestream is its own performance, not a stream of your recording, and what it pays depends on the platform's terms and the licences it holds. Register the songs with your PRO anyway, because the performance side is where a broadcast royalty is collected.",
    "collaborate",
  ),
  stream(
    "stream-cover-songs",
    "Registrations & royalties",
    "Do cover songs earn streaming royalties?",
    "Yes, but the money splits differently: the composition's writers are paid mechanical royalties, while your recording earns the recording share. A cover needs a mechanical licence for the song, and you cannot claim the writer share of a song you did not write.",
    "collaborate",
  ),
  stream(
    "stream-takedown",
    "Catalog & releases",
    "What happens to my streams if I take a song down?",
    "The recording leaves the stores and stops earning, and its history usually goes with the delivery; a re-delivery with the same ISRC can restore the link but not the lost period. Take a song down deliberately, and keep the master and metadata here so the return is a re-delivery.",
    "plus",
  ),
  stream(
    "stream-metadata-before-delivery",
    "Embedding & files",
    "What metadata do the stores need with a release?",
    "Title, artist, writers, ISRC, UPC, release date, genre, artwork and the track order, all matching what your registrations say. The stores copy what they are sent, so the file and the catalog should agree before the delivery leaves — that is what embedding here is for.",
    "plus",
  ),
  stream(
    "stream-embedding-help-streaming",
    "Embedding & files",
    "Does embedding metadata help my streaming numbers?",
    "Embedding does not buy streams, and nothing honest does. What it does is keep the song's credits and codes inside the file itself, so a copy that travels is still identifiable and the metadata you deliver matches the metadata you registered.",
    "plus",
  ),
  stream(
    "stream-know-if-working",
    "Registrations & royalties",
    "How do I know if streaming is working for me?",
    "Compare saves, complete plays and returning listeners against the last release, not against another artist, and check that every registration that should be paying is matched. A song with modest streams and clean registrations is healthier than a big number with the money going nowhere.",
    "collaborate",
  ),
];
