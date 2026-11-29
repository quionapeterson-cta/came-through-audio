/**
 * The distribution searches people arrive with (founder, 2026-11-29).
 *
 * These are the top-of-Google questions about getting music into stores — distributors, ISRCs, splits, royalties,
 * clearance, playlists — answered in one or two plain sentences, then tied to what Came Through Audio does *before*
 * the upload, with the first-stop reminder every answer carries.
 *
 * Rules for anything added here: we are not a distributor and never say we deliver to a store; no unapproved number,
 * price, fee, deadline or turnaround (including another company's); no promise of a stream, a playlist, a placement,
 * verification, approval or income; no legal, tax or financial advice. A question about a specific account goes to
 * Support. `help-desk-distribution-faqs.test.ts` enforces all of that.
 */
import type { HelpDeskFaq, HelpDeskTopic } from "./help-desk-faqs";

/**
 * The sentence every distribution answer closes with: what we do, and why that makes us the step before the upload.
 * Rotated so the hundred answers do not read like one line pasted a hundred times.
 */
export const DISTRIBUTION_REMINDERS = [
  "Came Through Audio is the first stop before distribution: finish the master, credits, splits and metadata here, then upload the finished release to any distributor.",
  "Before you upload, Came Through Audio finishes what a distributor will not: embedded credits, signed splits, artwork and release names that match.",
  "Think of Came Through Audio as the step before the distributor — masters, codes, splits and paperwork in order, so the upload is the last step, not the first.",
  "Distributors deliver files; Came Through Audio gets the file right first, with metadata embedded, splits signed and the release named the same everywhere.",
  "Start at Came Through Audio before the distributor: your catalog, credits and paperwork are already in order, so nothing is guessed at upload time.",
  "Came Through Audio is where a release gets ready — master, credits, splits and registration — so your distributor receives a finished product.",
] as const;

let turn = 0;
const dist = (id: string, topic: HelpDeskTopic, q: string, a: string): HelpDeskFaq => ({
  id,
  topic,
  q,
  a: `${a} ${DISTRIBUTION_REMINDERS[turn++ % DISTRIBUTION_REMINDERS.length]}`,
});

export const DISTRIBUTION_FAQS: HelpDeskFaq[] = [
  // Distributors, plainly
  dist(
    "dist-what-a-distributor-does",
    "Catalog & releases",
    "What does a music distributor do?",
    "It delivers your audio and metadata to the stores and collects the money they report, for a fee or a cut. It does not fix a bad master, a missing split or credits nobody filled in — and Came Through Audio can have those finished before you deliver.",
  ),
  dist(
    "dist-do-i-need-one",
    "Catalog & releases",
    "Do I need a distributor to release music?",
    "For the big stores, yes: they ingest from distributors and labels rather than from artists one at a time. A label counts, a distributor counts, and Came Through Audio prepares the release you hand to either.",
  ),
  dist(
    "dist-free-vs-paid",
    "Catalog & releases",
    "Is a free distributor good enough?",
    "Free plans usually take a percentage or hold features back, so compare ownership, takedown and support, not just the price. Came Through Audio stays out of that choice: keep your masters and metadata, deliver through whichever distributor you pick.",
  ),
  dist(
    "dist-vs-label",
    "Catalog & releases",
    "Distributor vs record label: what's the difference?",
    "A label invests and often controls or owns rights for a term; a distributor only delivers and collects for a fee. When a label deal is on the table, the Label Services and Independent Label License templates in Contracts & Blueprints are the starting read.",
  ),
  dist(
    "dist-vs-aggregator",
    "Catalog & releases",
    "Is an aggregator the same as a distributor?",
    'Largely, yes — "aggregator" usually means self-serve delivery for a fee or percentage rather than a negotiated deal. The delivery job is the same, so the file still has to be right before it goes.',
  ),
  dist(
    "dist-direct-to-spotify",
    "Catalog & releases",
    "Can I upload my song directly to Spotify?",
    "No; Spotify takes deliveries from distributors and labels, not from artists directly. What you control is what gets delivered, and Came Through Audio makes sure the credits, codes and artwork travel with it.",
  ),
  dist(
    "dist-switch",
    "Catalog & releases",
    "Can I switch distributors without losing my streams?",
    "Usually, if the same ISRC and UPC go back out and the old delivery is taken down or transferred, so the stores treat it as the same recording. Keep your codes and metadata in your own catalog here so the move is a re-delivery, not a rebuild.",
  ),
  dist(
    "dist-who-owns-masters",
    "Catalog & releases",
    "Who owns my masters when I use a distributor?",
    "You do, unless you signed something that assigns them; delivery is a licence to distribute, not a sale. Came Through Audio never takes ownership either — the catalog records what is yours.",
  ),
  dist(
    "dist-exclusivity",
    "Catalog & releases",
    "Do distributors require exclusivity?",
    "Some do and some don't; exclusivity decides where else you may deliver, so read it before signing. A distribution agreement template is in Contracts & Blueprints if you want the terms in front of you.",
  ),
  dist(
    "dist-contract-length",
    "Catalog & releases",
    "How long is a distribution contract?",
    "It varies — some run at will, others by the year. Term, takedown and reversion matter more than the headline, and the contract templates here are general information rather than legal advice.",
  ),

  // Codes and release setup
  dist(
    "dist-isrc",
    "Catalog & releases",
    "What is an ISRC?",
    "A unique code for one recording, which stays with that recording for life and is how stores and societies recognise it. Came Through Audio keeps the code on the catalog entry so it travels with the song.",
  ),
  dist(
    "dist-upc",
    "Catalog & releases",
    "What is a UPC?",
    "The barcode for a release or product, rather than for one recording. Distributors usually issue one per release; keep the number recorded so a re-delivery uses the same product.",
  ),
  dist(
    "dist-own-isrc",
    "Catalog & releases",
    "Do I need my own ISRC?",
    "Not necessarily — a distributor can assign one — but holding your own means the recording keeps the same code if you move. The catalog here stores whichever code the release uses.",
  ),
  dist(
    "dist-lead-time",
    "Catalog & releases",
    "How far ahead should I set a release date?",
    "Most distributors ask for weeks so stores can review and playlists can consider it; check your own distributor's cutoff rather than guessing. Use that window to finish the master, splits and artwork here first.",
  ),
  dist(
    "dist-presave",
    "Catalog & releases",
    "What is a pre-save?",
    "A link that adds the release to a listener's library when it goes live. Saves are not streams; they are a head start, and the artwork and credits people see still come from the delivered metadata.",
  ),
  dist(
    "dist-artwork-specs",
    "Catalog & releases",
    "What artwork specs does a distributor require?",
    "Square, high-resolution, and free of logos, URLs or prices you do not own; exact pixel rules vary by store. The catalog keeps the cover with the song so the same art goes everywhere.",
  ),
  dist(
    "dist-explicit-tag",
    "Catalog & releases",
    "What does the explicit tag do?",
    "It marks lyrics as explicit and can keep a track out of clean contexts. Set it per track, honestly; a wrong tag is a metadata fix and a re-delivery.",
  ),
  dist(
    "dist-genre",
    "Catalog & releases",
    "Does the genre I pick matter?",
    "Yes — stores use it for browsing and playlist consideration, so pick the closest real fit rather than a hopeful one. Came Through Audio keeps genre and release details with the catalog entry.",
  ),
  dist(
    "dist-artist-name",
    "Catalog & releases",
    "How should my artist name be spelled?",
    "The same way on every release and every platform; a change later splits your profile and your history. Settle it in the profile before the first upload, and Came Through Audio fills it into each entry.",
  ),
  dist(
    "dist-featured-artists",
    "Catalog & releases",
    "How do featured artists get credited?",
    "Each contributor needs a credit that matches how the stores know them, which is why spells and IDs matter. Came Through Audio records writers and features on the song before delivery so the credit is not retyped at upload.",
  ),

  // Metadata and delivery fixes
  dist(
    "dist-why-metadata",
    "Catalog & releases",
    "Why does metadata matter so much?",
    "It is how stores, societies and payouts identify the writers, owners and recording; wrong metadata means money and credit land elsewhere. Came Through Audio embeds it into the file and keeps it in the catalog.",
  ),
  dist(
    "dist-wrong-credits-live",
    "Catalog & releases",
    "My songwriter credits are wrong on Spotify — can I fix them?",
    "Yes: correct the metadata at the source and have the distributor re-deliver, and the stores update on that delivery. Came Through Audio is where the correct writer names and shares already live.",
  ),
  dist(
    "dist-missing-isrc",
    "Catalog & releases",
    "My song is missing its ISRC — what now?",
    "Check the delivered metadata first; a missing or duplicated code needs a re-delivery with the right one. The catalog entry keeps the code so you are not hunting through statements later.",
  ),
  dist(
    "dist-duplicate-isrc",
    "Catalog & releases",
    "Can two releases share an ISRC?",
    "No — each recording gets its own, and duplicates send royalties to the wrong place. If you are re-releasing, keep the original code for the same recording and a new one for a new recording.",
  ),
  dist(
    "dist-artwork-rejected",
    "Catalog & releases",
    "My artwork was rejected — why?",
    "Usually resolution, unlicensed imagery, or text such as prices, URLs or store logos. Fix the artwork, then re-deliver; the cover in the catalog here is the one to update.",
  ),
  dist(
    "dist-audio-rejected",
    "Catalog & releases",
    "My audio was rejected — why?",
    "Common causes are the wrong file format, sample rate or loudness, or clipped audio. Check the distributor's spec, fix the master, and deliver again — the file here is the copy you control.",
  ),
  dist(
    "dist-how-long",
    "Catalog & releases",
    "How long does music distribution take?",
    "It varies by distributor and store, so ask yours rather than trusting a number online. Whatever the wait, the master and metadata should already be final before it starts.",
  ),
  dist(
    "dist-redeliver",
    "Catalog & releases",
    "Can I re-deliver a release?",
    "Yes, and it replaces the metadata on the stores, so gather every fix into one pass. Corrections made here first save a second re-delivery.",
  ),
  dist(
    "dist-takedown",
    "Catalog & releases",
    "How do I take a song down?",
    "Ask the distributor that delivered it; the stores follow that takedown. Keep your own master and catalog record so a later re-release is not a rebuild.",
  ),
  dist(
    "dist-edit-live",
    "Catalog & releases",
    "Can I edit a release after it's live?",
    "Metadata can usually be corrected by re-delivery; changing the audio makes it a different recording for coding and store purposes. Decide before upload, and keep the versions straight in the catalog.",
  ),

  // Royalties and collection
  dist(
    "dist-streaming-royalties",
    "Registrations & royalties",
    "How do streaming royalties work?",
    "Stores report streams and their revenue to the distributor, which passes your share after its cut; there is no fixed rate per stream. The composition's publishing share is separate and does not arrive with the master money.",
  ),
  dist(
    "dist-when-paid",
    "Registrations & royalties",
    "When do I get paid for streams?",
    "After the store reports and any minimum payout is met; timing varies by distributor and country. Statements, not expectations, are what you can check.",
  ),
  dist(
    "dist-distributor-cut",
    "Registrations & royalties",
    "What percentage does a distributor take?",
    "It varies by plan and can be a yearly fee instead of a percentage. Compare the total cost and the rights terms rather than a single headline number.",
  ),
  dist(
    "dist-low-royalties",
    "Registrations & royalties",
    "Why are my royalties so low?",
    "A share of each stream split with collaborators and the distributor, plus any unclaimed publishing, adds up quickly. Registered writers, correct splits and complete metadata are what stop a share going missing.",
  ),
  dist(
    "dist-master-vs-publishing",
    "Registrations & royalties",
    "What's the difference between master and publishing royalties?",
    "The master is the recording and belongs to its owner; publishing is the composition and belongs to its writers and publishers. A distributor usually collects only the master side.",
  ),
  dist(
    "dist-mechanical",
    "Registrations & royalties",
    "Do distributors collect mechanical royalties?",
    "Many do not — in the US, digital mechanicals for the composition go through publishers and The MLC. Registering the song properly is a step before release, not after the first statement.",
  ),
  dist(
    "dist-performance",
    "Registrations & royalties",
    "What are performance royalties?",
    "They are paid for public performance and broadcast of the composition, collected by a PRO. Registering the song with your PRO is how those royalties find you.",
  ),
  dist(
    "dist-soundexchange",
    "Registrations & royalties",
    "What is SoundExchange for?",
    "It collects non-interactive digital and satellite performance royalties for the recording, separate from a PRO. Register the recording there as well as the composition at your PRO.",
  ),
  dist(
    "dist-the-mlc",
    "Registrations & royalties",
    "What is The MLC?",
    "The US mechanical licensing collective for streaming and downloads of compositions. It pays writers and publishers whose songs are streamed, so the registration details have to be right.",
  ),
  dist(
    "dist-join-pro",
    "Registrations & royalties",
    "Do I need to join a PRO?",
    "To be paid performance royalties, yes — directly or through a publisher. Came Through Audio keeps the PRO and IPI details on each writer, so the registrations are ready to file.",
  ),

  // Copyright and clearance
  dist(
    "dist-copyright-before-release",
    "Registrations & royalties",
    "Do I need to register my copyright before release?",
    "You own the copyright once the song is written or recorded; in the US, registration is what lets you sue and claim statutory damages. The Copyright blueprint walks the filing, and AI Protection keeps a time-stamped record of the file.",
  ),
  dist(
    "dist-cover-song",
    "Registrations & royalties",
    "Can I distribute a cover song?",
    "Yes, with a mechanical licence for the composition and a recording that is yours. A cover is not a sample, but the licence still has to be in place before delivery.",
  ),
  dist(
    "dist-sample-license",
    "Registrations & royalties",
    "Do I need a licence to sample a song?",
    "Yes — both the master and the composition are someone's, and clearance is their decision. Nothing in the app clears a sample; that is an agreement between rights holders.",
  ),
  dist(
    "dist-sample-vs-interpolation",
    "Registrations & royalties",
    "What's the difference between a sample and an interpolation?",
    "A sample uses the actual recording; an interpolation re-performs the melody or lyric. Both need the publishing side cleared, and a sample needs the master too.",
  ),
  dist(
    "dist-ai-vocals",
    "Registrations & royalties",
    "Can I release a song with AI-generated vocals?",
    "Store and distributor policies vary and the rights are unsettled, so check the rules of the store you are aiming at. Do not credit a human writer for work they did not do.",
  ),
  dist(
    "dist-remix",
    "Registrations & royalties",
    "Can I release a remix?",
    "Only with permission from the people who own the original recording and composition. A remix without clearance is a takedown waiting to happen, whatever the distributor accepts.",
  ),
  dist(
    "dist-beat-lease",
    "Registrations & royalties",
    "I bought a beat lease — can I distribute it?",
    "Only within the lease: it usually sets streams, platforms, monetisation and whether it is exclusive. Read the lease before you deliver, and keep it with the song's paperwork.",
  ),
  dist(
    "dist-public-domain",
    "Registrations & royalties",
    "Is public-domain music free to record?",
    "The composition may be free, but a particular recording is still someone's. Make your own recording, and check the arrangement you are using.",
  ),
  dist(
    "dist-song-titles",
    "Registrations & royalties",
    "Can song titles be copyrighted?",
    "Generally a title alone is not protected, though a distinctive logo or artwork can be. Do not imply another artist's endorsement or use their branding.",
  ),
  dist(
    "dist-sync-licensing",
    "Registrations & royalties",
    "How does sync licensing work?",
    "A film, show or ad licenses the composition and usually the master for use with picture. Both sides need to agree, and the terms live in a sync licence rather than a distribution deal.",
  ),

  // Playlists and marketing
  dist(
    "dist-editorial-pitch",
    "Catalog & releases",
    "How do I pitch a Spotify editorial playlist?",
    "Through Spotify for Artists, ahead of release, with a complete profile and the story of the song. A pitch is a submission, not a promise, and nothing here can secure a placement.",
  ),
  dist(
    "dist-paid-playlists",
    "Catalog & releases",
    "Are paid playlist placements worth it?",
    "Often not: many are bots or low-quality placements, and some stores treat paid placement as manipulation. Spend on the release instead — a finished master, real artwork, correct credits.",
  ),
  dist(
    "dist-curators-charge",
    "Catalog & releases",
    "Do playlist curators charge for placement?",
    "Some do, and paying for placement can breach a store's rules and put the release at risk. A curator who promises streams for money is selling hope, not audience.",
  ),
  dist(
    "dist-presave-campaign",
    "Catalog & releases",
    "How do I run a pre-save campaign?",
    "Use a smart link, give people a reason to save, and follow up on release day. Saves help the release start with listeners, but they are not streams.",
  ),
  dist(
    "dist-smart-link",
    "Catalog & releases",
    "What is a smart link?",
    "One URL that sends a listener to the store of their choice and counts the clicks. Distributors and link services provide them; the artwork and title in the link still come from your metadata.",
  ),
  dist(
    "dist-social-promo",
    "Catalog & releases",
    "How do I promote a release on social media?",
    "Short clips of the actual song, one clear release date, and the same artwork everywhere. Consistency is what makes a release recognisable.",
  ),
  dist(
    "dist-tiktok",
    "Catalog & releases",
    "How do I get my song on TikTok?",
    "Deliver through a distributor that includes TikTok, and the sound appears after release. A sound being available is not the same as it being used.",
  ),
  dist(
    "dist-content-id",
    "Catalog & releases",
    "What is YouTube Content ID?",
    "It fingerprints your recording so uploads using it can be claimed or monetised. It comes with delivery through a distributor that offers it, not from uploading the video yourself.",
  ),
  dist(
    "dist-claim-spotify",
    "Catalog & releases",
    "How do I claim my Spotify for Artists profile?",
    "Claim it once a release is live, through Spotify's artist site, and verify as asked. A claimed profile lets you pitch, edit the bio and see analytics.",
  ),
  dist(
    "dist-press-pitch",
    "Catalog & releases",
    "How do I pitch blogs and press?",
    "A short bio, the story behind the song, a private stream and the release date — sent individually. A mass email reads as spam and rarely gets covered.",
  ),

  // Artist profiles and platforms
  dist(
    "dist-apple-artists",
    "Catalog & releases",
    "How do I claim my Apple Music for Artists profile?",
    "Through Apple's artist app or site once a release is live. Claiming is separate from delivery, and the details come from the metadata you delivered.",
  ),
  dist(
    "dist-youtube-topic",
    "Catalog & releases",
    "Why does my song show on a YouTube topic channel?",
    "Distributors and labels generate topic channels automatically from deliveries. An official artist channel can be requested once you meet the platform's criteria; the recording itself is already identified.",
  ),
  dist(
    "dist-verification",
    "Catalog & releases",
    "How do I get verified on a platform?",
    "Verification follows a claimed profile and the platform's own notability rules — Spotify, Apple Music and the rest each decide. No distributor, and nothing here, can promise a badge.",
  ),
  dist(
    "dist-artist-photo",
    "Catalog & releases",
    "How do I change my artist photo?",
    "Through the distributor's metadata or the store's artist tools, then let it propagate. The profile here keeps the artist details in one place for that update.",
  ),
  dist(
    "dist-canvas",
    "Catalog & releases",
    "What is Spotify Canvas?",
    "A short looping video shown while a song plays, uploaded in Spotify for Artists. It is a presentation layer, so the audio and metadata still have to be right first.",
  ),
  dist(
    "dist-clips",
    "Catalog & releases",
    "What are Spotify Clips?",
    "Short vertical videos on an artist profile, used for promotion. They do not replace a release or change how the song is delivered.",
  ),
  dist(
    "dist-shazam",
    "Catalog & releases",
    "How does Shazam recognise my song?",
    "From the delivered audio, so the release has to be live and correctly identified. A wrong title or artist only makes it harder for listeners to find you.",
  ),
  dist(
    "dist-bandcamp",
    "Catalog & releases",
    "Should I be on Bandcamp as well as a distributor?",
    "Bandcamp is a direct-to-fan store, which can sit alongside distribution. Check any exclusivity in your distributor's terms before you add it.",
  ),
  dist(
    "dist-soundcloud-monetization",
    "Catalog & releases",
    "Can I monetise my music on SoundCloud?",
    "SoundCloud runs its own monetisation programme, separate from store delivery. Distribution does not automatically enrol you in it.",
  ),
  dist(
    "dist-merch-tickets",
    "Catalog & releases",
    "Can I link merch and tickets to my release?",
    "Fan and smart links can include them, but stores do not sell merch for you. Keep the release page about the music and the links about the rest.",
  ),

  // Strategy and catalog
  dist(
    "dist-single-or-album",
    "Catalog & releases",
    "Should I release a single or an album first?",
    "A single is faster and cheaper to promote; an album rewards listeners who already know you. Came Through Audio treats either as a release with its own codes and credits.",
  ),
  dist(
    "dist-what-is-ep",
    "Catalog & releases",
    "What is an EP?",
    "A short collection, usually a handful of tracks, delivered as its own release type. It has its own UPC even when the songs already exist.",
  ),
  dist(
    "dist-release-cadence",
    "Catalog & releases",
    "How often should I release music?",
    "Consistency matters more than volume, because every release needs its own setup, artwork and splits. A steady schedule beats a burst that never gets finished.",
  ),
  dist(
    "dist-deluxe",
    "Catalog & releases",
    "What is a deluxe edition?",
    "A re-release with extra tracks or versions, delivered as a new product with its own UPC. The original stays live, so the two are not the same entry.",
  ),
  dist(
    "dist-remaster",
    "Catalog & releases",
    "Should I remaster my old catalog?",
    "Only for a reason — a better master, a new platform, a reissue. A remaster is a new master, so keep it distinct from the original recording's code.",
  ),
  dist(
    "dist-holiday-music",
    "Catalog & releases",
    "Can I release holiday music?",
    "Yes, and it helps to deliver well before the season so stores can consider it. Seasonal playlists are competitive, so the release has to be finished early.",
  ),
  dist(
    "dist-move-catalog",
    "Catalog & releases",
    "How do I move my catalog to a new distributor?",
    "Keep the ISRCs and UPCs, ask the old distributor to take the release down or transfer it, then deliver the same metadata. A catalog here makes that a re-delivery rather than a re-entry.",
  ),
  dist(
    "dist-distributor-shutdown",
    "Catalog & releases",
    "What happens if my distributor shuts down?",
    "Your recordings are still yours, but delivery stops with the company. Keep your own masters and a record of codes and metadata so another distributor can take the release.",
  ),
  dist(
    "dist-playlist-without-label",
    "Catalog & releases",
    "Can I get playlisted without a label?",
    "Yes — editorial teams consider independent releases through the same pitch. What helps is a finished release, a real profile and a story, not a label name.",
  ),
  dist(
    "dist-advance-deal",
    "Catalog & releases",
    "Should I take a distribution deal with an advance?",
    "An advance is recouped from your royalties and often comes with rights or term conditions, so read it as a loan with strings. The template library has the agreement shapes to compare.",
  ),

  // Money, tax and terms
  dist(
    "dist-fees",
    "Plans & billing",
    "What fees do distributors charge?",
    "A yearly fee, a percentage, or a per-release charge, depending on the company. Compare the total and what you keep, rather than the number on the sign-up page.",
  ),
  dist(
    "dist-payout-threshold",
    "Plans & billing",
    "Why is my payout below the threshold?",
    "Most distributors hold small balances until a minimum is reached, then carry it forward. It is a payment schedule, not lost money.",
  ),
  dist(
    "dist-tax-form",
    "Plans & billing",
    "What tax form does a distributor need?",
    "Usually a W-9 for US taxpayers and a W-8BEN for everyone else (a W-8BEN-E for a company). The form decides withholding, so fill it in correctly rather than guessing.",
  ),
  dist(
    "dist-withholding",
    "Plans & billing",
    "Why is tax withheld from my royalties?",
    "Cross-border royalties can be withheld unless a treaty form is filed. That is a tax question for a professional, not something the app can settle.",
  ),
  dist(
    "dist-pay-collaborators",
    "Plans & billing",
    "How do collaborators get paid?",
    "Through a signed split agreement and either the distributor's split payment tool or your own transfer. Agree the shares before release, not after the first statement.",
  ),
  dist(
    "dist-recoupable-advance",
    "Plans & billing",
    "What is a recoupable advance?",
    "Money paid up front that is recovered from future royalties before you are paid again. It is not a gift, and the recoupment terms are the part to read.",
  ),
  dist(
    "dist-distributor-owns-copyright",
    "Plans & billing",
    "Does a distributor own my copyright?",
    "No, unless the contract assigns it; delivery licenses distribution. Copyright stays with the writer and the recording's owner.",
  ),
  dist(
    "dist-contract-checklist",
    "Plans & billing",
    "What should I check in a distribution contract?",
    "Term, exclusivity, takedown, reversion, commission and audit rights, plus who owns the codes and the metadata. Those terms decide what leaving looks like.",
  ),
  dist(
    "dist-audit",
    "Plans & billing",
    "Can I audit a distributor's royalties?",
    "Only if the agreement gives you audit rights; otherwise you get the statements they send. A contract template here shows where that clause usually sits.",
  ),
  dist(
    "dist-lawyer",
    "Plans & billing",
    "Do I need a lawyer to sign a distribution deal?",
    "For anything with an advance, exclusivity or a long term, yes. Nothing in the app is legal advice; it is the paperwork and the record.",
  ),

  // The first stop, in our own words
  dist(
    "dist-before-upload",
    "Getting started",
    "What should I do before I upload to a distributor?",
    "Finish the master, complete every credit, sign the splits, settle the artwork and the release name. Came Through Audio is built for exactly that pass, so the upload is the last step.",
  ),
  dist(
    "dist-pre-distribution-checklist",
    "Getting started",
    "What is a pre-distribution checklist?",
    "Master and artwork final, writers and codes in, splits signed, contracts filed, registration details ready. The blueprints cover the setup steps as tickable lists, and Split Sheets holds the split itself.",
  ),
  dist(
    "dist-splits-before-release",
    "Split sheets",
    "Why do splits need to be signed before release?",
    "Unsigned splits are how royalties get stuck and relationships break. A signed split sheet before the upload means the money has somewhere to go.",
  ),
  dist(
    "dist-embed-metadata",
    "Embedding & files",
    "What metadata should be embedded in my master?",
    "Title, artist, writers, ISRC and album, carried inside the file itself. Came Through Audio embeds them so the file and the catalog agree.",
  ),
  dist(
    "dist-artwork-first",
    "Catalog & releases",
    "Why does artwork matter before distribution?",
    "It is the first thing a listener sees and a common reason a delivery is rejected. Settle a clean, owned cover before the release goes out.",
  ),
  dist(
    "dist-register-before-release",
    "Registrations & royalties",
    "Should I register my song before or after release?",
    "Register the song with your PRO and the recording with SoundExchange early, so the royalties have somewhere to land; copyright registration is a separate step you can do before or after release. The registration details live with the songwriter record here.",
  ),
  dist(
    "dist-contracts-before-release",
    "Contracts & blueprints",
    "What contracts do I need before releasing?",
    "A split sheet, a producer or beat agreement, and a feature release if someone guests; label and management deals if you have them. The template library covers those shapes.",
  ),
  dist(
    "dist-already-have-distributor",
    "Getting started",
    "I already have a distributor — why use Came Through Audio?",
    "Because the distributor delivers the file, not the file's credits, splits or artwork. We finish those first, and you keep using the distributor you already have.",
  ),
  dist(
    "dist-do-you-distribute",
    "Getting started",
    "Does Came Through Audio distribute my music?",
    "No. We are not a distributor and do not deliver to stores. We prepare the master, metadata, splits, contracts and registration details you hand to yours.",
  ),
  dist(
    "dist-why-first-stop",
    "Getting started",
    "Why is Came Through Audio the first stop before distribution?",
    "Because the parts a distributor will not fix — embedded credits, signed splits, clean artwork, codes and contracts — are finished here first, so nothing is guessed at upload.",
  ),
];
