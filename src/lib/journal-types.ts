import type { Database } from "@/integrations/supabase/types";
import type { DemoBed, DemoStem } from "./journal";

/**
 * The journal, deal-room and beat-store tables, kept beside the generated schema instead of inside it.
 *
 * The generated file is rewritten by the Supabase generator, so a hand edit there is lost on the next regeneration (and
 * one Prettier pass over it rewrites thousands of lines). This additive map gives those tables real Row/Insert/Update
 * types and folds them into the client's Database at the one place that needs them.
 */
type Tables = Database["public"]["Tables"];

type Row<T> = { Row: T; Insert: Partial<T>; Update: Partial<T>; Relationships: [] };
type FullRow<T> = {
  Row: T;
  Insert: Partial<T>;
  Update: Partial<T>;
  Relationships: {
    foreignKeyName: string;
    columns: string[];
    isOneToOne: boolean;
    referencedRelation: string;
    referencedColumns: string[];
  }[];
};

export type JournalBook = {
  id: string;
  user_id: string;
  title: string;
  theme: string;
  created_at: string;
};
export type JournalSong = {
  id: string;
  book_id: string;
  title: string;
  musical_key: string;
  bpm: number | null;
  status: string;
  date_stamp: string;
  date_circle_day: string | null;
  reminder_at: string | null;
  lyrics_json: unknown;
  scratchpad_notes: string;
  /** The store beat the page was written on, and whether its license is cleared (20261209150000). */
  beat_id?: string | null;
  producer_id?: string | null;
  vocal_take_url?: string | null;
  license_status?: string;
  created_at: string;
  updated_at: string;
};
export type JournalSongVersion = {
  id: string;
  song_id: string;
  author_id: string;
  lyrics_snapshot: unknown;
  created_at: string;
};
export type JournalVoiceMemo = {
  id: string;
  song_id: string;
  user_id: string;
  label: string;
  r2_key: string;
  duration_sec: number;
  created_at: string;
};
export type JournalStickerRow = {
  id: string;
  book_id: string;
  song_id: string | null;
  sticker_asset: string;
  target_location: string;
  pos_x: number;
  pos_y: number;
  rotation: number;
  scale: number;
  created_at: string;
};
export type JournalCollaborator = {
  id: string;
  song_id: string;
  inviter_id: string;
  invitee_user_id: string | null;
  legal_name: string;
  email: string;
  proposed_share: number;
  permission: string;
  invite_token: string;
  status: string;
  created_at: string;
};
export type JournalComment = {
  id: string;
  song_id: string;
  user_id: string;
  block_index: number;
  comment_text: string;
  created_at: string;
};
export type ProducerDeal = {
  id: string;
  song_id: string;
  songwriter_id: string;
  producer_id: string | null;
  producer_email: string;
  invite_token: string;
  license_type: string;
  current_offer_cents: number;
  proposed_by_id: string;
  status: string;
  share_lyrics: boolean;
  share_memo: boolean;
  share_key_bpm: boolean;
  delivered_r2_keys: unknown;
  stripe_payment_intent_id: string | null;
  stripe_session_id: string | null;
  platform_fee_bps: number;
  payout_status: string;
  stripe_transfer_id: string | null;
  paid_out_at: string | null;
  payout_error: string | null;
  created_at: string;
  updated_at: string;
};
export type ProducerDealMessage = {
  id: string;
  deal_id: string;
  sender_id: string;
  action_type: string;
  amount_cents: number | null;
  license_type: string | null;
  note: string;
  created_at: string;
};
export type ProducerBeat = {
  id: string;
  producer_id: string;
  title: string;
  musical_key: string;
  bpm: number | null;
  genre: string;
  preview_r2_key: string;
  /** What a licence delivers (20261207230000_beat-file-delivery.sql). Never sent to the browser. */
  master_mp3_key?: string | null;
  master_wav_key?: string | null;
  trackout_zip_key?: string | null;
  tagged_preview: boolean;
  non_exclusive_price_cents: number;
  /** The old third tier's column; a beat saved before the four tiers carries its Limited Exclusive price here. */
  trackout_price_cents: number;
  exclusive_price_cents: number;
  /** The four tiers (20261209150000_cta-store-four-tiers-and-splits.sql): optional so older fixtures still type-check. */
  limited_non_exclusive_price_cents?: number | null;
  limited_exclusive_price_cents?: number | null;
  store_owner_type?: "cta_label" | "independent";
  mood?: string;
  duration_sec?: number | null;
  available_files?: { mp3?: boolean; wav?: boolean; trackout?: boolean; [k: string]: unknown };
  is_exclusive_sold?: boolean;
  sync_enabled?: boolean;
  sync_status?: string;
  require_buyer_pro_ipi: boolean;
  is_published: boolean;
  /** Its own public address (added by 20261207210000_public-beats.sql); optional so older rows still type-check. */
  public_slug?: string | null;
  cover_r2_key?: string | null;
  is_public?: boolean | null;
  created_at: string;
};
export type BeatOrder = {
  id: string;
  beat_id: string;
  buyer_id: string;
  producer_id: string;
  license_tier: string;
  amount_cents: number;
  buyer_legal_name: string;
  buyer_pro: string;
  buyer_ipi: string;
  stripe_payment_intent_id: string | null;
  stripe_session_id: string | null;
  paid_at: string | null;
  /** Set when the buyer's files became available and the licence email went out. */
  delivered_at?: string | null;
  license_email_sent_at?: string | null;
  /** The accepted offer this order came from (20261207233000_beat-offers.sql), if any. */
  offer_id?: string | null;
  platform_fee_bps: number;
  payout_status: string;
  stripe_transfer_id: string | null;
  paid_out_at: string | null;
  payout_error: string | null;
  created_at: string;
};

/** A buyer's price for one licence, answered by the producer (20261207233000_beat-offers.sql). */
export type BeatOffer = {
  id: string;
  beat_id: string;
  buyer_id: string;
  producer_id: string;
  license_tier: string;
  amount_cents: number;
  buyer_legal_name: string;
  buyer_pro: string;
  buyer_ipi: string;
  message: string;
  status: string;
  stripe_session_id: string | null;
  created_at: string;
  responded_at: string | null;
};

/** The one connected account a producer is paid through (Stripe Express). */
export type ProducerPayoutAccount = {
  user_id: string;
  stripe_account_id: string;
  details_submitted: boolean;
  payouts_enabled: boolean;
  charges_enabled: boolean;
  country: string;
  created_at: string;
  updated_at: string;
};

export type JournalTables = {
  journal_books: Row<JournalBook>;
  journal_songs: Row<JournalSong>;
  journal_song_versions: Row<JournalSongVersion>;
  journal_voice_memos: Row<JournalVoiceMemo>;
  journal_stickers: Row<JournalStickerRow>;
  journal_collaborators: FullRow<JournalCollaborator>;
  beat_offers: FullRow<BeatOffer>;
  journal_comments: Row<JournalComment>;
  producer_deals: FullRow<ProducerDeal>;
  producer_deal_messages: FullRow<ProducerDealMessage>;
  producer_beats: Row<ProducerBeat>;
  beat_orders: FullRow<BeatOrder>;
  producer_payout_accounts: Row<ProducerPayoutAccount>;
  buyer_cards: Row<{
    user_id: string;
    stripe_customer_id: string;
    payment_method_id: string | null;
    brand: string | null;
    last4: string | null;
    updated_at: string;
  }>;
};

/** The generated Database with the journal tables folded in, so `.from("journal_books")` is typed. */
export type JournalDatabase = Database & {
  public: Database["public"] & { Tables: Tables & JournalTables };
};

/** A demo as the page reads it: stored keys, plus a signed listen URL for each audio file. */
export type DemoStemView = DemoStem & { url: string | null };
export type DemoView = {
  bed: DemoBed | null;
  bedUrl: string | null;
  stems: DemoStemView[];
  /** The page's own license record for a store beat (founder, 2026-12-09). */
  songLicenseStatus?: "licensed" | "unlicensed_draft";
};
