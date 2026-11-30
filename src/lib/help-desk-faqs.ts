/**
 * The Help Desk's googled product questions (founder, 2026-11-29).
 *
 * People arrive at the chat having searched the web first, so they ask the things the wider internet answers badly for
 * our product: what a split sheet is for, whether we distribute, who pays the royalties, why an export held a song back.
 * These are the desk's own answers, written from the facts the codebase owns (plans.ts, proof.ts, faq.ts, the billing
 * policy and the terms). They are handed to the model as context for the question it was asked — never as a second body
 * of copy the site quotes — so the desk answers in our words instead of inventing a policy.
 *
 * Rules for anything added here: no unapproved number, price or deadline; no promise of a stream, a playlist, a
 * turnaround or an outcome; no legal, tax or financial advice. A question about a specific account goes to Support.
 */
import { LIBRARY_COUNTS } from "./library-counts";

export const HELP_DESK_TOPICS = [
  "Getting started",
  "Plans & billing",
  "Privacy & data",
  "Embedding & files",
  "Catalog & releases",
  "Registrations & royalties",
  "Split sheets",
  "Contracts & blueprints",
  "AI Protection",
  "PDF & documents",
  "Account & seats",
  "Branding & business",
  "Support",
] as const;

export type HelpDeskTopic = (typeof HELP_DESK_TOPICS)[number];

export type HelpDeskFaq = { id: string; topic: HelpDeskTopic; q: string; a: string };

const f = (id: string, topic: HelpDeskTopic, q: string, a: string): HelpDeskFaq => ({
  id,
  topic,
  q,
  a,
});

export const HELP_DESK_FAQS: HelpDeskFaq[] = [
  // Getting started
  f(
    "desk-copyright",
    "Getting started",
    "How do I copyright my song?",
    "Copyright exists as soon as the song is written down or recorded; registering it with the US Copyright Office is a separate step, and it is not something we file for you. The Copyright and IP Protection blueprint walks the steps, and the AI Protection Hub gives you a time-stamped record of the file itself.",
  ),
  f(
    "desk-c-vs-p",
    "Getting started",
    "What is the difference between © and ℗?",
    "The © is the composition — the words and music as written. The ℗ is the sound recording, the specific audio, also called the master. They are two separate copyrights, which is why a cover can be released without the original writer's master and why a sample needs both sides cleared. The composition is registered with a PRO and The MLC and carries an ISWC; each recording of it needs its own ISRC. My Catalog keeps both sides together, and the PRO numbers, IPI numbers, splits and the ℗ line stay private there rather than being written into the file.",
  ),
  f(
    "desk-spotify",
    "Getting started",
    "How do I get my song on Spotify?",
    "You deliver through your own distributor or label — we are not a distributor. What we do is get the file ready first: credits and codes embedded, artwork attached, splits signed and the release named the same on every track, so the stores and the societies can find and pay it.",
  ),
  f(
    "desk-need-label",
    "Getting started",
    "Do I need a record label to release music?",
    "No. You can release independently and keep your masters and publishing. A label or label-services deal is optional, and when one is on the table the Label Services Agreement and Independent Label License Agreement templates are in Contracts & Blueprints.",
  ),
  f(
    "desk-protect-song",
    "Getting started",
    "How do I stop someone stealing my song?",
    "Keep dated proof: the original session files, the AI Protection Hub's fingerprinted and time-stamped record, and your registrations. None of that physically stops a copy, but it is what you would show if you ever had to prove the song was yours and when it existed.",
  ),
  f(
    "desk-who-owns-master",
    "Getting started",
    "Who owns the master recording?",
    "Whoever the recording agreement says. If you paid for the session and no deal says otherwise that is normally you, and a label or producer deal can share or assign it. We never take ownership of a master by default.",
  ),
  f(
    "desk-publishing-deal",
    "Getting started",
    "Do I need a publishing deal?",
    "No. Plenty of writers stay self-published and register directly with their PRO, The MLC and SoundExchange. A publisher or administration deal helps with collecting and pitching; the Publishing Administration and Catalog Administration templates are there if you are offered one, and an attorney should read it.",
  ),
  f(
    "desk-sell-beats",
    "Getting started",
    "Can I sell beats on Came Through Audio?",
    "There is no beat store: we do not host sales or take a cut of one. The beat licences (Exclusive, Non-Exclusive/Lease and Beat Buyout & Rights Assignment) are contract templates you use with a buyer, and the split sheet records any writer share you keep.",
  ),
  f(
    "desk-split-with-producer",
    "Getting started",
    "How do I split a song with my producer?",
    "Separate the two things. If the producer wrote part of the song, add them as a writer with their share on a split sheet and have everyone sign it; if they only produced the recording, the deal is a producer agreement for a fee and/or points on the master, which is not a writer share.",
  ),
  f(
    "desk-producer-percentage",
    "Getting started",
    "What percentage should a producer get?",
    "That is a negotiation, not a rule — a flat fee, master points, a writer share or some combination are all normal. Whatever you agree, write it into the Producer Agreement and put any writer share on the split sheet, because an unsigned verbal split is the thing disputes are made of.",
  ),
  f(
    "desk-need-lawyer",
    "Getting started",
    "Do I need a music lawyer?",
    "For a routine split or a small licence, our plain-language templates and guides usually do the job. For a label deal, a publishing sale, a dispute or anything you do not fully understand, have an attorney read it: everything we provide is general information, not legal advice.",
  ),

  // Plans & billing
  f(
    "desk-cancel-vs-refund",
    "Plans & billing",
    "What is the difference between cancelling and a refund?",
    "Cancelling turns off renewal of the subscription and lets the year you paid for run to its end; the account then moves to Free. A refund returns money and ends the plan at once. Never cancel expecting money back, and never expect a refund to leave the plan running.",
  ),
  f(
    "desk-refund-window",
    "Plans & billing",
    "How long do I have to ask for a refund?",
    "30 days from the payment is a full refund on a plan, a branding kit or a generated contract, and on Expert Registration until our team starts the work. AI Protection is refundable only before its certificate, QR code or timestamp exists. Past 30 days a plan still refunds the unused part of the year — what was paid × days left ÷ 365 — and Billing works that out with you.",
  ),
  f(
    "desk-charged-twice",
    "Plans & billing",
    "Why was I charged twice?",
    "Often one of the two is a temporary bank hold rather than a second charge, and holds clear themselves in about a week. Two settled payments for the same thing is a real duplicate: send both to billing@camethroughaudio.com and Billing verifies them before refunding the right one.",
  ),
  f(
    "desk-discount",
    "Plans & billing",
    "Is there a discount code or coupon?",
    "There is no discount code, sale price or coupon, and nobody can generate one. The only two reductions that exist are the Pause and one year at the artist-seat price for your tier, and a person on the team applies either to the account.",
  ),
  f(
    "desk-free-limits",
    "Plans & billing",
    "What can't I do on the Free plan?",
    "Free does not include catalog uploads, embedding, master downloads or any of the paid tools. What it does include is unlimited Royalty Health Checks, the Royalty Inspector, signing split sheets you are invited to, and Support.",
  ),
  f(
    "desk-plus-vs-collaborate",
    "Plans & billing",
    "What is the difference between Catalog Plus and Catalog & Collaborate?",
    "Plus ($24.99 a year) is MP3 embedding, My Catalog with the master, artwork, lyrics and catalog PDF downloads, and split sheet generation. Collaborate ($44.99) adds collaborator e-signatures, 1-Click Agency Exports with the Neighbouring Rights Pack, and The Financial Lab.",
  ),
  f(
    "desk-catalog-management",
    "Plans & billing",
    "What do I get with Catalog Management?",
    `$89.99 a year buys the whole workspace: WAV embedding, PDF Fill & Sign, contracts with e-signing, ${LIBRARY_COUNTS.contracts}+ contract templates, ${LIBRARY_COUNTS.blueprints}+ blueprints and ${LIBRARY_COUNTS.cheatSheets}+ cheat sheets, the Signed Contract Vault and one Personal Branding kit.`,
  ),
  f(
    "desk-upgrade",
    "Plans & billing",
    "How does upgrading mid-year work?",
    "You pay only the difference for the rest of the year you are in, so upgrading early costs less than waiting. The new plan then renews at its own price.",
  ),
  f(
    "desk-downgrade",
    "Plans & billing",
    "Can I downgrade my plan?",
    "Turn off renewal and the current plan runs to the end of the year; then the account moves to Free or you start a smaller plan. A downgrade is not a refund, so no money comes back for the unused time.",
  ),
  f(
    "desk-stop-paying",
    "Plans & billing",
    "What happens if I stop paying?",
    "The plan runs out at the end of the year already paid for and the account moves to Free, read-only, with the catalog kept and still downloadable. Nothing is emptied or deleted by a plan ending.",
  ),
  f(
    "desk-pause-cost",
    "Plans & billing",
    "How does the pause work and what does it cost?",
    "Pause for as long as you need at $1.99 a month, charged monthly with no end date and stopped the moment you resume. The catalog stays read-only and downloadable while you are paused; embedding, uploads, new songs and the other paid tools wait until you resume, and resuming starts a fresh year.",
  ),

  // Privacy & data
  f(
    "desk-who-sees-catalog",
    "Privacy & data",
    "Can my manager or label see my catalog?",
    "Only if that account pays for your artist seat: while the seat is live it can see your catalog, split sheets and contracts, because it is paying for the plan. Otherwise your catalog, masters, splits, PRO and IPI numbers are visible only to you, except what you choose to share.",
  ),

  // Embedding & files
  f(
    "desk-upload-failed",
    "Embedding & files",
    "Why did my upload fail?",
    "Usually the file rather than the account: an MP3 is accepted on every paid plan and a WAV with Catalog Management, and artwork has to be a real square image rather than a renamed PDF or a HEIC. A very large WAV can also run out of memory on a phone, so try a desktop browser, or embed the high-quality MP3 and keep the WAV for delivery.",
  ),
  f(
    "desk-wav-vs-mp3",
    "Embedding & files",
    "Should I embed an MP3 or a WAV?",
    "Embed the high-quality MP3 you will send around, and keep the WAV as the distribution master. WAV embedding is available with Catalog Management when you want the tags in the master itself.",
  ),
  f(
    "desk-embed-lyrics",
    "Embedding & files",
    "How do I embed lyrics into my song?",
    "Paste the lyrics into the lyrics field on Embed Metadata before you embed; they are written into the file's tags and saved with the catalog entry, which also offers a lyrics PDF.",
  ),
  f(
    "desk-add-artwork",
    "Embedding & files",
    "How do I add cover art?",
    "Attach the artwork on Embed Metadata before embedding, and it goes into the file and the catalog entry. Use a square image, ideally 3000px or larger, rather than a screenshot or a cropped phone photo.",
  ),
  f(
    "desk-artwork-missing",
    "Embedding & files",
    "Why isn't my artwork showing?",
    "Check that the file is a real image — not a renamed PDF or a HEIC — and square, then attach it again. If the catalog tile still shows a placeholder, the upload did not finish and needs a second try.",
  ),
  f(
    "desk-fix-metadata",
    "Embedding & files",
    "How do I fix wrong metadata in a file?",
    "Correct the details on the catalog entry and download the tagged master again, because embedding reads from the entry. A copy already delivered to a store has to be replaced through your distributor.",
  ),
  f(
    "desk-what-to-embed",
    "Embedding & files",
    "What information should I put in my file?",
    "Title, artist, release, year, genre and the codes you have (ISRC, UPC, ISWC), plus lyrics and artwork. PRO, IPI numbers, split percentages, publishers, the ℗ line and language are deliberately kept out of the file and stay private in the catalog.",
  ),
  f(
    "desk-embed-timing",
    "Embedding & files",
    "Do I embed before or after mastering?",
    "Embed the final master: a new mix or master means a new file and a fresh embed. Many people lock the splits first, master second, embed third, then save it to My Catalog.",
  ),

  // Catalog & releases
  f(
    "desk-catalog-entry",
    "Catalog & releases",
    "What is one entry in My Catalog?",
    "One song or version, with its master, artwork, lyrics, credits, codes and release details. Album tracks sit inside their release, and every version — radio edit, clean, instrumental — is its own entry with its own ISRC.",
  ),
  f(
    "desk-radio-edit",
    "Catalog & releases",
    "How do I add a radio edit or an instrumental?",
    "Open the song and duplicate it into a version: the details and release fields are copied so it lands on the same album, the ISRC is cleared because a new version is a new recording, and the master and artwork are copied so deleting one never takes the other's files.",
  ),
  f(
    "desk-organize-releases",
    "Catalog & releases",
    "How do I keep my releases organized?",
    "The album title decides the release: songs that name the same album group together, and a song with no album is a single. Type the album exactly the same on every track and the project never shows up as a pile of loose singles.",
  ),
  f(
    "desk-what-is-release",
    "Catalog & releases",
    "What counts as a release?",
    "A single, EP or album as it goes out: one release date, one cover, one set of tracks. Grouping by release is what keeps a project together in the catalog, in Royalties and Registrations, and in a release ZIP.",
  ),
  f(
    "desk-single-not-album",
    "Catalog & releases",
    "Why does my album track show as a single?",
    "Because its album title is missing or spelled differently from the other tracks — a track tagged 'Single' still belongs to the album it names. Make the album title identical on every track and the release regroups itself.",
  ),
  f(
    "desk-release-zip",
    "Catalog & releases",
    "Can I download a whole release at once?",
    "Yes: a release ZIP gathers the release's songs with their masters and artwork, and a catalog ZIP does the same for the whole catalog. Both download from My Catalog.",
  ),
  f(
    "desk-listen-master",
    "Catalog & releases",
    "Can I listen to my song in the app?",
    "My Catalog has a preview button on each song, so you can check it is the right version and the file is whole — not cut off, wrong mix or silent at the end. It is a check-the-version preview, not a streaming player, so there is no queue or background playback.",
  ),
  f(
    "desk-delete-song",
    "Catalog & releases",
    "How do I delete a song from my catalog?",
    "Open the entry and delete it; the master and artwork stored for it go with it. A song already delivered to a store keeps playing until your distributor takes the release down, and its registrations stay with the societies until you tell them.",
  ),

  // Registrations & royalties
  f(
    "desk-register-song",
    "Registrations & royalties",
    "How do I register a song?",
    "Usually three places: your PRO for performance, The MLC for US streaming mechanicals and SoundExchange for digital-radio master royalties. Royalties and Registrations exports the file for each on Catalog & Collaborate, or Expert Registration files them for you.",
  ),
  f(
    "desk-register-unreleased",
    "Registrations & royalties",
    "Can I register a song before it comes out?",
    "Yes, and it is the safer way round: the societies want the song on file before the money starts. Our score waits on SoundExchange until the release date, so its share only counts once the release is out.",
  ),
  f(
    "desk-expert-price",
    "Registrations & royalties",
    "How much does Expert Registration cost?",
    "$14.99 setup for a single or EP (up to 6 songs), $29.99 for an album (up to 20 songs), plus $4.99 per song for each agency: ASCAP or BMI (never both), The MLC and SoundExchange. It is refundable for 30 days, until the team starts work.",
  ),
  f(
    "desk-registration-time",
    "Registrations & royalties",
    "How long does registration take?",
    "The self-serve exports are immediate. Expert Registration is scheduled with the team after the order and the agencies set their own processing time, so the team confirms timing with you rather than us quoting a date.",
  ),
  f(
    "desk-low-health",
    "Registrations & royalties",
    "Why is my Royalty Health score low?",
    "The score is half details and half registrations. A missing ISRC, UPC or ISWC, a writer without a legal name or IPI, or a song that is not registered with an agency will pull it down — the report names which one to fix first, and also flags splits that must be settled before registration.",
  ),
  f(
    "desk-fix-health",
    "Registrations & royalties",
    "How do I get my Royalty Health to 100%?",
    "Work the report top to bottom: fill the codes and credits the agencies match on, settle the splits, then register with each agency and mark it confirmed. 100% means every applicable agency has what it needs and your song is on file.",
  ),
  f(
    "desk-inspector-vs-health",
    "Registrations & royalties",
    "What is the Royalty Inspector, and how is it different?",
    "The Inspector checks a song that is not in your catalog yet, asking only for the details it needs, so you can see what is missing before you commit. The Royalty Health Check runs on a catalogued song and scores every agency that applies.",
  ),
  f(
    "desk-ascap-file",
    "Registrations & royalties",
    "Which file do I send ASCAP or BMI?",
    "The agency export from Royalties and Registrations, which carries the writers, IPI numbers, shares and codes in the layout the society expects. Upload it where the society asks for a bulk file; it is not something you email to us.",
  ),
  f(
    "desk-export-missing-song",
    "Registrations & royalties",
    "Why was a song left out of my export?",
    "It is missing something the agency's own file requires, usually a writer's legal name or role, and the export names exactly what is missing and links you to the field. Unsettled splits do not leave a song out — they come with a warning naming the songs to fix, because splits must be settled before registration assistance starts.",
  ),
  f(
    "desk-who-collects",
    "Registrations & royalties",
    "Who actually collects and pays my royalties?",
    "The societies do: your PRO pays performance, The MLC pays US streaming mechanicals and SoundExchange pays digital-radio master royalties. We get the song registered with the right details so they can find you, and we never take a percentage.",
  ),
  f(
    "desk-join-pro",
    "Registrations & royalties",
    "How do I join ASCAP or BMI?",
    "Apply on the society's own site, pay its fee if it has one, and note the IPI number it gives you. In the US you join one as a writer, and the Registration guide walks the same steps with the details to have ready.",
  ),
  f(
    "desk-mlc-register",
    "Registrations & royalties",
    "How do I register with The MLC?",
    "Create a writer or publisher account on The MLC's site, then register each song with its writers, shares and ISRC — or upload the bulk file our export produces. A writer with no publisher lists themselves as the publisher, and the placeholder IPI in a bulk file is replaced in The MLC Portal afterwards.",
  ),
  f(
    "desk-soundexchange-register",
    "Registrations & royalties",
    "How do I register with SoundExchange?",
    "SoundExchange registers the recording, not the composition, so it wants the ISRC, the master share and the UPC. The split check is skipped there because it is not a writer registration.",
  ),
  f(
    "desk-find-ipi",
    "Registrations & royalties",
    "Where do I find my IPI number?",
    "Your PRO gives you one when you join, and it appears in its member portal and on your registration confirmations. Add it to your profile so exports and registrations can match you by name and number.",
  ),
  f(
    "desk-isrc-source",
    "Registrations & royalties",
    "Where does my ISRC come from?",
    "Your distributor, or the ISRC agency for your country, usually when the release is scheduled. Nothing we sell issues, requests or assigns one — we store the code and write it into the file and the catalog.",
  ),
  f(
    "desk-self-published",
    "Registrations & royalties",
    "What does self-published mean?",
    "It means you are your own publisher: you keep the publisher share as well as the writer share and register directly with the societies. If a publisher is listed on a song, its shares have to total 100% of the publisher half, entered as that half rather than of the whole song.",
  ),

  // Split sheets
  f(
    "desk-when-split-sheet",
    "Split sheets",
    "When should I make a split sheet?",
    "Before the song goes anywhere: before the master is delivered, before a sync pitch, before anyone's memory of the session gets fuzzy. A split sheet is easy to sign in the room and very hard to fix a year later.",
  ),
  f(
    "desk-splits-total",
    "Split sheets",
    "My splits don't add up to 100% — what now?",
    "Writer shares must total exactly 100%, and if a publisher is listed its shares must total 100% of the publisher half. Fix the numbers on the sheet before sending; the workspace will not send one that does not add up.",
  ),
  f(
    "desk-publisher-share",
    "Split sheets",
    "What is the difference between writer and publisher share?",
    "The writer share belongs to the songwriter; the publisher share belongs to the publishing side. A writer with no publisher keeps both halves, which is why a self-published writer's share can read as 100% writer and 100% publisher at once.",
  ),
  f(
    "desk-collaborators-pay",
    "Split sheets",
    "Do my collaborators need a paid plan to sign?",
    "No. Signing a split sheet someone sends you is free on every plan, and an invited collaborator also gets a 30-day Catalog & Collaborate trial to see the rest.",
  ),
  f(
    "desk-invite-collaborator",
    "Split sheets",
    "How do I invite someone to sign a split sheet?",
    "Split Sheets → pick the song → Generate, add each collaborator's legal name, email, role and share, sign as the owner, then send. They get an email to review and sign, and the signed sheet is stored with the song.",
  ),
  f(
    "desk-change-split",
    "Split sheets",
    "Can I change a split after everyone signed?",
    "A signed sheet is an agreement, so the honest way is a new version that everyone signs again. Do not edit around a signature: it is the record of what everybody agreed to.",
  ),
  f(
    "desk-split-sheet-contract",
    "Split sheets",
    "Is a split sheet a legal contract?",
    "It is a signed record of who wrote what and who gets which share, and e-signatures are time-stamped and hashed. Whether a particular sheet would hold up in a dispute is a question for an attorney, not for us.",
  ),
  f(
    "desk-no-agreement",
    "Split sheets",
    "We never signed anything — who owns the song?",
    "Everyone who contributed authorship has a claim, which is exactly the situation a split sheet exists to prevent. Agree the shares now and sign a sheet while everyone is still friendly; if it has already gone wrong, take advice before you release.",
  ),
  f(
    "desk-clear-sample",
    "Split sheets",
    "Do I have to clear a sample?",
    "If you use a recording or a recognisable part of someone else's song, yes — both the master side and the publishing side have to agree. The Sample Clearance template is in Contracts & Blueprints, and the clearance conversation comes before release, not after.",
  ),

  // Contracts & blueprints
  f(
    "desk-contract-templates",
    "Contracts & blueprints",
    "What contracts does Came Through Audio have?",
    `${LIBRARY_COUNTS.contracts}+ templates in the library's ten groups: Music Production (Producer Agreement, beat licences, Songwriter Collaboration & Split, Mixing & Mastering), Management (Artist Management, Booking Agent, NDA), Rights & Distribution (Distribution, Synchronization (Sync) License, Master Use), Visual Production (Video Director, Photography, Cover Artwork), Fashion & Beauty (Wardrobe Stylist, Makeup Artist), Influencers & Brands (Influencer Collaboration, Brand Sponsorship), Podcasting (Co-Host, Guest Release), Live Performance (Booking, Technical Rider, Tour Manager), Business (Label Services, Independent Label License) and Events (Venue Rental, DJ Performance).`,
  ),
  f(
    "desk-contract-vs-blueprint",
    "Contracts & blueprints",
    "What is the difference between a contract and a blueprint?",
    "A contract is an agreement you fill in and sign. A blueprint is a step-by-step checklist for a job — copyright, release, registration, branding — that you tick through, with a pamphlet behind it for the detail. Both live in Contracts & Blueprints, and neither is legal advice.",
  ),
  f(
    "desk-send-signature",
    "Contracts & blueprints",
    "How do I send a contract to someone to sign?",
    "Describe the deal or pick a template, generate the draft, then send it for e-signature from the same tab — contract signing requests come with Catalog Management. Signers get an email link, and signed copies land in the Signed Contract Vault.",
  ),
  f(
    "desk-edit-after-sending",
    "Contracts & blueprints",
    "Can I edit a contract after I sent it?",
    "Not the copy that is out for signature. Send a corrected version and let the old one lapse, so nobody ends up signing two different documents.",
  ),
  f(
    "desk-producer-agreement",
    "Contracts & blueprints",
    "Do you have a producer agreement?",
    "Yes: Producer Agreement, plus Exclusive and Non-Exclusive Beat Licenses, Beat Buyout & Rights Assignment, and a Mixing & Mastering agreement. The library is included with Catalog Management, and elsewhere a generated contract is $3.99.",
  ),
  f(
    "desk-sync-license",
    "Contracts & blueprints",
    "Do you have a sync licence template?",
    "Yes: Sync License (the composition) and Master Use License (the recording), for a film, TV show, ad or game that wants the song. A sync usually needs both sides, and a publisher administering the song signs the sync side.",
  ),
  f(
    "desk-license-for-film",
    "Contracts & blueprints",
    "How do I licence my song for a film or advert?",
    "Agree the fee, term, territory and media with the music supervisor or production company, then paper it with the Sync License and Master Use License. If someone administers your publishing, they sign the sync side — loop them in before you promise anything.",
  ),
  f(
    "desk-nda",
    "Contracts & blueprints",
    "Do you have an NDA?",
    "Yes, in the management and team group. It is useful before you play unreleased music for a label, a sync agent or a collaborator — fill it in, sign it, and keep the signed copy in the Vault.",
  ),
  f(
    "desk-blueprint-pdf",
    "Contracts & blueprints",
    "Can I print a blueprint and tick it by hand?",
    "Yes. A downloaded blueprint is a PDF with real, tickable checkboxes over the drawn squares, so it works on paper or in a PDF reader. Notes and due dates stay in the app on Working On.",
  ),
  f(
    "desk-working-on",
    "Contracts & blueprints",
    "What is Working On?",
    "The folder where saved blueprints and contracts live, with notes and due dates, split into In progress and Finished. It always offers one next step, and the same blueprint can be worked again without overwriting the run you finished.",
  ),
  f(
    "desk-signed-vault",
    "Contracts & blueprints",
    "Where are my signed contracts kept?",
    "In the Signed Contract Vault, part of Catalog Management. It stores the signed copy with who signed and when, so you are not hunting through email for the version that counts.",
  ),
  f(
    "desk-contract-price",
    "Contracts & blueprints",
    "How much is a contract?",
    `$3.99 to open a generated draft as your contract on any plan, and included with Catalog Management, which also brings the whole ${LIBRARY_COUNTS.contracts}+ template library. The generator drafts the agreement from our blueprints; sending it for e-signature with the Signed Contract Vault comes with Catalog Management.`,
  ),

  // AI Protection
  f(
    "desk-ai-protection",
    "AI Protection",
    "What is AI Protection?",
    "You record a short session, sign a sworn attestation that you made the work, and the file is fingerprinted (SHA-256) and time-stamped on the Bitcoin blockchain. The certificate carries a QR code and a verification link: it is evidence the file existed by a date, not a court ruling and not proof of ownership on its own.",
  ),
  f(
    "desk-ai-protection-price",
    "AI Protection",
    "How much is AI Protection?",
    "One-time per release: Single $2.99 per song for up to 3 songs, EP $9.99 for up to 6, Album $16.99 for up to 12, Album+ $24.99 for up to 20. It is not refundable once the certificate, QR code or timestamp has been produced.",
  ),
  f(
    "desk-timestamp",
    "AI Protection",
    "How does a blockchain timestamp prove anything?",
    "The fingerprint of your file is written into a Bitcoin transaction, so the record of that file existing on that date cannot be quietly backdated or edited. Anyone can check the certificate's link; it shows the file existed, not who wrote it.",
  ),
  f(
    "desk-ai-protection-refund",
    "AI Protection",
    "Can I get a refund on AI Protection?",
    "Before the certificate, QR code or timestamp exists, yes — within the 30-day refund window. Once it has been produced it is not refundable, because the proof has already been created.",
  ),
  f(
    "desk-ai-protection-copyright",
    "AI Protection",
    "Does AI Protection register my copyright?",
    "No. It gives you time-stamped evidence of the file; copyright registration is a separate filing with the US Copyright Office. The two work together, and neither replaces the other.",
  ),
  f(
    "desk-proof-video",
    "AI Protection",
    "How long should my AI Protection video be?",
    "Five to sixty seconds is the window: play or perform enough for the fingerprint to identify the work, sign the attestation, and finish. There is no prize for length, and a long file is storage you have to keep.",
  ),

  // PDF & documents
  f(
    "desk-pdf-fill-sign",
    "PDF & documents",
    "What is PDF Fill & Sign?",
    "A tab that opens a PDF, lets you fill its fields, sign it and download the finished file. It is part of Catalog Management, and it signs in the same hand as our contracts and split sheets.",
  ),
  f(
    "desk-pdf-upload",
    "PDF & documents",
    "Does my PDF get uploaded when I sign it?",
    "No. The file is opened and signed in your browser and never leaves it, so a private agreement stays private. Download the signed copy when you are done.",
  ),
  f(
    "desk-sign-pdf-phone",
    "PDF & documents",
    "Can I sign a PDF on my phone?",
    "Yes — the tab works in a phone browser and a finger or stylus draws the signature. Save the finished file and it downloads to the phone.",
  ),

  // Account & seats
  f(
    "desk-locked-out",
    "Account & seats",
    "I'm locked out of my account — what do I do?",
    "Use Forgot password? on the sign-in form and follow the link we email you; passwords need at least 12 characters. If the address itself has changed or the email never arrives, open a Support ticket and a person will help.",
  ),
  f(
    "desk-seat-count",
    "Account & seats",
    "How many artists can I add?",
    "Up to 10 seats in one purchase, and each is its own yearly subscription at the artist-seat price for its tier. Every seat gets its own login and its own catalog.",
  ),
  f(
    "desk-seat-price",
    "Account & seats",
    "How much is an extra artist seat?",
    "Per added artist per year: $16.99 on Catalog Plus, $34.99 on Catalog & Collaborate and $69.99 on Catalog Management. The owner pays for the seat, and the artist works at the seat's own tier.",
  ),
  f(
    "desk-seat-ends",
    "Account & seats",
    "What happens when an artist leaves my roster?",
    "The seat ends and that artist's workspace stays theirs to continue or let lapse; your own catalog and documents are untouched. Nothing an artist built is deleted by a seat ending.",
  ),
  f(
    "desk-change-name",
    "Account & seats",
    "Can I change the name on my account?",
    "Support can correct a stage name and a legal name for you, because credits and registrations depend on them. Plans come from payments and roles from Admin → Staff, so those are not something an account edits itself.",
  ),

  // Branding & business
  f(
    "desk-branding-price",
    "Branding & business",
    "How much is a Personal Branding kit?",
    "$13.99 a year per kit, and Catalog Management includes one. It puts your logo, colours, name and tagline on the documents you hand out, and you can have a kit for each business.",
  ),
  f(
    "desk-logo-contracts",
    "Branding & business",
    "Will my logo appear on my contracts?",
    "Yes — that is what the branding kit does: your logo and colours replace ours on the contracts, split sheets, lyric sheets and catalog downloads you generate. Split sheets still show your artist name, because they record who owns the song.",
  ),
  f(
    "desk-branding-session",
    "Branding & business",
    "What is a Branding Power Session?",
    "A guided working session with our team that builds a brand guide, a branding bible (voice, visuals, do's and don'ts), a One Sheet and an Artist Menu. Bring your logo files, colours, name, tagline, bio, photos and links, and the team confirms scheduling and revisions at booking.",
  ),
  f(
    "desk-start-label",
    "Branding & business",
    "How do I start a record label?",
    "The Start and Operate an Independent Record Label blueprint is the checklist, alongside the Label Services, Independent Label License and Artist Collaboration & Joint Release templates. Each artist you sign gets their own seat with their own login and catalog.",
  ),
  f(
    "desk-distribute",
    "Branding & business",
    "Do you distribute music to Spotify and Apple Music?",
    "No. You release through your own distributor or label; we prepare the file, metadata, splits and registrations so the delivery is clean. We are not a distributor, PRO, publisher, collection society or law firm.",
  ),
  f(
    "desk-playlist",
    "Branding & business",
    "Can you get my song on a playlist?",
    "No, and nobody honestly can. A playlist add, a chart position or a viral moment is not something we sell or promise — what we can do is make sure the metadata, splits and registrations are right so an add actually pays.",
  ),
  f(
    "desk-signing",
    "Branding & business",
    "Are you signing me as an artist?",
    "We sign producers, not artists. Came Through Audio is a record label, and Karma Came is the only producer signed right now; slots for more producers will be announced on the homepage. For independent artists we offer label services, and using the tools creates no recording, publishing, management or distribution deal — that is a separate conversation with the team, and nothing is promised in chat.",
  ),
  f(
    "desk-cut",
    "Branding & business",
    "Do you take a percentage of my royalties?",
    "No. You pay for a plan or a one-time service, and the societies pay you; we never take a cut of your royalties and never claim ownership of your music.",
  ),

  // Support
  f(
    "desk-contact",
    "Support",
    "How do I contact support?",
    "Open a ticket in the Support tab or from the Help Center's ticket form and pick the topic that matches. Billing questions go to billing@camethroughaudio.com; everything else — splits, codes, contracts, branding, access — goes to Support.",
  ),
  f(
    "desk-reply-time",
    "Support",
    "How quickly will I hear back?",
    "Most replies go out in about 48 hours, and a busy week or a holiday can take longer. That is a typical wait rather than a promise.",
  ),
  f(
    "desk-bug",
    "Support",
    "How do I report a bug?",
    "Open a Support ticket and say what you were doing, what happened and what you expected, with the song or page name if it is specific. A screenshot helps; never send a password or a card number.",
  ),
];

/** The words a question is matched on. Same idea as help-search, kept small so the Worker stays light. */
const STOP = new Set(
  "a an and are as at be but by can do does for from get got have how i if in is it its me my of on or our so that the their them then there this to us was we what when where which who why will with you your im ive dont cant should would could please tell about difference between vs versus".split(
    " ",
  ),
);
const SAME: Record<string, string> = {
  refunds: "refund",
  money: "royalty",
  royalties: "royalty",
  paid: "pay",
  payment: "pay",
  splits: "split",
  contracts: "contract",
  signing: "sign",
  signature: "sign",
  esign: "sign",
  embedding: "embed",
  embedded: "embed",
  metadata: "embed",
  cancelling: "cancel",
  canceling: "cancel",
  pricing: "price",
  cost: "price",
  costs: "price",
  cheaper: "price",
  songs: "song",
  writers: "writer",
  artists: "artist",
  licenses: "license",
  licences: "license",
  licencing: "license",
  licensing: "license",
  masters: "master",
  catalogue: "catalog",
  beat: "beats",
  failed: "fail",
  fails: "fail",
  failing: "fail",
  uploaded: "upload",
  uploads: "upload",
  uploading: "upload",
  cancelled: "cancel",
  canceled: "cancel",
  cancels: "cancel",
};

const tokenise = (text: string) =>
  (
    text
      .toLowerCase()
      // The marks people type instead of the words: © and ℗ would otherwise be dropped, leaving "(c) and (p)" with
      // nothing to match, so a symbol question is searched as the words it means.
      .replace(/©|\(c\)/g, " copyright ")
      .replace(/℗|\(p\)/g, " master ")
      .replace(/[’']/g, "")
      .match(/[a-z0-9]+/g) ?? []
  )
    .filter((word) => word.length > 1 && !STOP.has(word))
    .map((word) => SAME[word] ?? word);

/**
 * The closest answers in one set, best first. Nothing comes back when the question shares too little with them, so the
 * desk falls back to its ordinary instructions instead of being handed an unrelated policy.
 *
 * The set is a parameter because the site's own desk (`matchingFaqs`, below) reads only the product's own answers:
 * this module is in the browser bundle through `help-search.ts`, and the distribution answers are Worker context that
 * the site's fallback never reads. `help-desk-context.ts` is where the two sets are joined, so the text stays out of
 * every visitor's download.
 */
export function rankFaqs(faqs: HelpDeskFaq[], question: string, limit = 3): HelpDeskFaq[] {
  const asked = [...new Set(tokenise(question))];
  if (!asked.length) return [];
  return (
    faqs
      .map((faq) => {
        const title = new Set(tokenise(faq.q));
        const body = new Set(tokenise(faq.a));
        let score = 0;
        let hits = 0;
        for (const word of asked) {
          const inTitle = title.has(word);
          const inBody = body.has(word);
          if (!inTitle && !inBody) continue;
          hits += 1;
          score += inTitle ? 2 : 1;
        }
        return { faq, score, coverage: hits / asked.length, titleTerms: title.size };
      })
      // Half the question has to be answered here, or the desk is handed an off-topic policy and repeats it.
      .filter((scored) => scored.coverage >= 0.5 && scored.score >= 2)
      // A title that spends its words on the question beats one that only mentions them in passing.
      .sort(
        (a, b) =>
          b.score - a.score ||
          b.coverage - a.coverage ||
          a.titleTerms - b.titleTerms ||
          a.faq.id.localeCompare(b.faq.id),
      )
      .slice(0, limit)
      .map((scored) => scored.faq)
  );
}

/**
 * The most the answers may add to a prompt. Groq's free plan counts every prompt token against 8,000 a minute, so the
 * closest answer always travels and a second one only when it still fits (founder, 2026-11-30).
 */
export const ANSWER_CONTEXT_MAX_CHARS = 1200;

const ANSWER_CONTEXT_HEADER =
  "COMPANY ANSWERS THAT MAY HELP — use these facts and wording where they answer the question. If they do not cover it, follow your own instructions; never contradict them and never add a policy they do not contain.";

/**
 * The block handed to the model before the question: our own answers, so it repeats a policy we have rather than
 * inventing one. Empty when nothing matches, which leaves the prompt exactly as it was.
 */
export function answerContext(
  faqs: HelpDeskFaq[],
  question: string,
  limit = 2,
  maxChars = ANSWER_CONTEXT_MAX_CHARS,
): string {
  const matches = rankFaqs(faqs, question, limit);
  if (!matches.length) return "";
  const lines = [ANSWER_CONTEXT_HEADER];
  let used = ANSWER_CONTEXT_HEADER.length;
  for (const faq of matches) {
    const block = `Q: ${faq.q}\nA: ${faq.a}`;
    // The best answer is never dropped for budget; the ones after it only travel while they fit.
    if (lines.length > 1 && used + block.length > maxChars) break;
    lines.push(block);
    used += block.length + 2;
  }
  return lines.join("\n\n");
}

/** The product's own answers, for anything that only knows this module (the site's help search). */
export function matchingFaqs(question: string, limit = 3): HelpDeskFaq[] {
  return rankFaqs(HELP_DESK_FAQS, question, limit);
}

export function faqContext(question: string, limit = 2): string {
  return answerContext(HELP_DESK_FAQS, question, limit);
}
