export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      account_deletions: {
        Row: {
          deleted_at: string
          email: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          deleted_at?: string
          email: string
          user_id: string
        }
        Update: {
          deleted_at?: string
          email?: string
          user_id?: string
        }
        Relationships: []
      }
      account_inactivity: {
        Row: {
          created_at: string
          delete_on: string
          deleted_at: string | null
          last_active_at: string
          reminders: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delete_on: string
          deleted_at?: string | null
          last_active_at: string
          reminders?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          delete_on?: string
          deleted_at?: string | null
          last_active_at?: string
          reminders?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      account_pauses: {
        Row: {
          created_at: string
          ended_at: string | null
          ends_at: string | null
          environment: string
          id: string
          kind: string
          months: number | null
          purchase_id: string | null
          starts_at: string
          stripe_subscription_id: string | null
          user_id: string
          vault_subscription_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ended_at?: string | null
          ends_at?: string | null
          environment?: string
          id?: string
          kind: string
          months?: number | null
          purchase_id?: string | null
          starts_at: string
          stripe_subscription_id?: string | null
          user_id: string
          vault_subscription_id?: string | null
        }
        Update: {
          created_at?: string
          ended_at?: string | null
          ends_at?: string | null
          environment?: string
          id?: string
          kind?: string
          months?: number | null
          purchase_id?: string | null
          starts_at?: string
          stripe_subscription_id?: string | null
          user_id?: string
          vault_subscription_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "account_pauses_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_board_reads: {
        Row: {
          read_at: string
          thread_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          read_at?: string
          thread_id: string
          user_id: string
        }
        Update: {
          read_at?: string
          thread_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_board_reads_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "admin_board_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_board_replies: {
        Row: {
          author_id: string | null
          author_name: string | null
          body: string
          created_at: string
          id: string
          mentions: string[]
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          author_name?: string | null
          body: string
          created_at?: string
          id?: string
          mentions?: string[]
          thread_id: string
        }
        Update: {
          author_id?: string | null
          author_name?: string | null
          body?: string
          created_at?: string
          id?: string
          mentions?: string[]
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_board_replies_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "admin_board_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_board_threads: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          created_name: string | null
          id: string
          issue_id: string | null
          last_reply_at: string
          priority: string
          purchase_id: string | null
          song_id: string | null
          status: string
          title: string
          updated_at: string
          user_email: string | null
          user_name: string | null
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          created_by?: string | null
          created_name?: string | null
          id?: string
          issue_id?: string | null
          last_reply_at?: string
          priority?: string
          purchase_id?: string | null
          song_id?: string | null
          status?: string
          title: string
          updated_at?: string
          user_email?: string | null
          user_name?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          created_name?: string | null
          id?: string
          issue_id?: string | null
          last_reply_at?: string
          priority?: string
          purchase_id?: string | null
          song_id?: string | null
          status?: string
          title?: string
          updated_at?: string
          user_email?: string | null
          user_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "admin_board_threads_issue_fk"
            columns: ["issue_id"]
            isOneToOne: false
            referencedRelation: "registration_issues"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_inbox_messages: {
        Row: {
          attachments: NonNullable<Json>
          body_html: string | null
          body_text: string | null
          created_at: string
          created_by: string | null
          direction: string
          from_email: string
          from_name: string | null
          id: string
          in_reply_to: string | null
          mailbox: string
          message_id: string | null
          read_at: string | null
          received_at: string
          resend_id: string | null
          send_status: string | null
          subject: string
          thread_id: string
          to_emails: string[]
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          body_html?: string | null
          body_text?: string | null
          created_at?: string
          created_by?: string | null
          direction: string
          from_email: string
          from_name?: string | null
          id?: string
          in_reply_to?: string | null
          mailbox: string
          message_id?: string | null
          read_at?: string | null
          received_at?: string
          resend_id?: string | null
          send_status?: string | null
          subject?: string
          thread_id: string
          to_emails?: string[]
        }
        Update: {
          attachments?: NonNullable<Json>
          body_html?: string | null
          body_text?: string | null
          created_at?: string
          created_by?: string | null
          direction?: string
          from_email?: string
          from_name?: string | null
          id?: string
          in_reply_to?: string | null
          mailbox?: string
          message_id?: string | null
          read_at?: string | null
          received_at?: string
          resend_id?: string | null
          send_status?: string | null
          subject?: string
          thread_id?: string
          to_emails?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "admin_inbox_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "admin_inbox_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_inbox_threads: {
        Row: {
          counterpart_email: string
          counterpart_name: string | null
          created_at: string
          id: string
          last_message_at: string
          mailbox: string
          subject: string
          subject_key: string
        }
        ComputedFields: never
        Insert: {
          counterpart_email: string
          counterpart_name?: string | null
          created_at?: string
          id?: string
          last_message_at?: string
          mailbox: string
          subject?: string
          subject_key?: string
        }
        Update: {
          counterpart_email?: string
          counterpart_name?: string | null
          created_at?: string
          id?: string
          last_message_at?: string
          mailbox?: string
          subject?: string
          subject_key?: string
        }
        Relationships: []
      }
      admin_whitelist: {
        Row: {
          assigned_role: Database["public"]["Enums"]["user_role"] | null
          created_at: string | null
          email: string
          id: string
        }
        ComputedFields: never
        Insert: {
          assigned_role?: Database["public"]["Enums"]["user_role"] | null
          created_at?: string | null
          email: string
          id?: string
        }
        Update: {
          assigned_role?: Database["public"]["Enums"]["user_role"] | null
          created_at?: string | null
          email?: string
          id?: string
        }
        Relationships: []
      }
      agency_exports: {
        Row: {
          agency: string
          exported_at: string
          track_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agency: string
          exported_at?: string
          track_id: string
          user_id?: string
        }
        Update: {
          agency?: string
          exported_at?: string
          track_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_exports_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "catalogs"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_invites: {
        Row: {
          account_name: string | null
          agency: string
          created_at: string
          handled_at: string | null
          handled_by: string | null
          id: string
          inbox_message_id: string | null
          kind: string
          mailbox: string
          message_id: string | null
          note: string | null
          received_at: string
          sender_domain: string
          sender_email: string
          status: string
          subject: string
          updated_at: string
          user_email: string | null
          verify_url: string | null
        }
        ComputedFields: never
        Insert: {
          account_name?: string | null
          agency: string
          created_at?: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          inbox_message_id?: string | null
          kind?: string
          mailbox?: string
          message_id?: string | null
          note?: string | null
          received_at?: string
          sender_domain?: string
          sender_email: string
          status?: string
          subject?: string
          updated_at?: string
          user_email?: string | null
          verify_url?: string | null
        }
        Update: {
          account_name?: string | null
          agency?: string
          created_at?: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          inbox_message_id?: string | null
          kind?: string
          mailbox?: string
          message_id?: string | null
          note?: string | null
          received_at?: string
          sender_domain?: string
          sender_email?: string
          status?: string
          subject?: string
          updated_at?: string
          user_email?: string | null
          verify_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agency_invites_inbox_message_id_fkey"
            columns: ["inbox_message_id"]
            isOneToOne: false
            referencedRelation: "admin_inbox_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_registrations: {
        Row: {
          assigned_employee_id: string | null
          authorization_text_snapshot: string | null
          catalog_id: string | null
          created_at: string | null
          has_signed_authorization: boolean | null
          id: string
          status: Database["public"]["Enums"]["registration_status"] | null
          target_agency: Database["public"]["Enums"]["agency_name"]
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_employee_id?: string | null
          authorization_text_snapshot?: string | null
          catalog_id?: string | null
          created_at?: string | null
          has_signed_authorization?: boolean | null
          id?: string
          status?: Database["public"]["Enums"]["registration_status"] | null
          target_agency: Database["public"]["Enums"]["agency_name"]
          user_id?: string | null
        }
        Update: {
          assigned_employee_id?: string | null
          authorization_text_snapshot?: string | null
          catalog_id?: string | null
          created_at?: string | null
          has_signed_authorization?: boolean | null
          id?: string
          status?: Database["public"]["Enums"]["registration_status"] | null
          target_agency?: Database["public"]["Enums"]["agency_name"]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agency_registrations_assigned_employee_id_fkey"
            columns: ["assigned_employee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_registrations_catalog_id_fkey"
            columns: ["catalog_id"]
            isOneToOne: false
            referencedRelation: "catalogs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_registrations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_protection_certificates: {
        Row: {
          artist_name: string | null
          attested: boolean
          blockchain_status: string
          catalog_id: string | null
          chain_strength: string | null
          format_type: Database["public"]["Enums"]["content_format"]
          id: string
          is_verified: boolean | null
          isrc: string | null
          issued_at: string | null
          iswc: string | null
          legal_credits: NonNullable<Json>
          manifest: string | null
          notes_hash: string | null
          notes_proof_url: string
          ots_calendar: string | null
          ots_receipt: string | null
          proof_digest: string | null
          session_hash: string | null
          session_video_url: string
          track_title: string | null
          upc: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          artist_name?: string | null
          attested?: boolean
          blockchain_status?: string
          catalog_id?: string | null
          chain_strength?: string | null
          format_type: Database["public"]["Enums"]["content_format"]
          id?: string
          is_verified?: boolean | null
          isrc?: string | null
          issued_at?: string | null
          iswc?: string | null
          legal_credits?: NonNullable<Json>
          manifest?: string | null
          notes_hash?: string | null
          notes_proof_url?: string
          ots_calendar?: string | null
          ots_receipt?: string | null
          proof_digest?: string | null
          session_hash?: string | null
          session_video_url?: string
          track_title?: string | null
          upc?: string | null
          user_id?: string | null
        }
        Update: {
          artist_name?: string | null
          attested?: boolean
          blockchain_status?: string
          catalog_id?: string | null
          chain_strength?: string | null
          format_type?: Database["public"]["Enums"]["content_format"]
          id?: string
          is_verified?: boolean | null
          isrc?: string | null
          issued_at?: string | null
          iswc?: string | null
          legal_credits?: NonNullable<Json>
          manifest?: string | null
          notes_hash?: string | null
          notes_proof_url?: string
          ots_calendar?: string | null
          ots_receipt?: string | null
          proof_digest?: string | null
          session_hash?: string | null
          session_video_url?: string
          track_title?: string | null
          upc?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_protection_certificates_catalog_id_fkey"
            columns: ["catalog_id"]
            isOneToOne: false
            referencedRelation: "catalogs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_protection_certificates_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      artist_name_changes: {
        Row: {
          changed_at: string
          counted: boolean
          id: string
          new_name: string
          old_name: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          counted?: boolean
          id?: string
          new_name: string
          old_name?: string | null
          user_id: string
        }
        Update: {
          changed_at?: string
          counted?: boolean
          id?: string
          new_name?: string
          old_name?: string | null
          user_id?: string
        }
        Relationships: []
      }
      artist_seats: {
        Row: {
          accepted_at: string | null
          artist_name: string
          created_at: string
          current_period_end: string | null
          environment: string
          handed_off_at: string | null
          handoff_offered_at: string | null
          id: string
          invite_email: string | null
          invited_at: string | null
          member_user_id: string | null
          owner_id: string
          seat_index: number
          status: string
          stripe_subscription_id: string | null
          tier: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          artist_name?: string
          created_at?: string
          current_period_end?: string | null
          environment: string
          handed_off_at?: string | null
          handoff_offered_at?: string | null
          id?: string
          invite_email?: string | null
          invited_at?: string | null
          member_user_id?: string | null
          owner_id: string
          seat_index?: number
          status?: string
          stripe_subscription_id?: string | null
          tier: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          artist_name?: string
          created_at?: string
          current_period_end?: string | null
          environment?: string
          handed_off_at?: string | null
          handoff_offered_at?: string | null
          id?: string
          invite_email?: string | null
          invited_at?: string | null
          member_user_id?: string | null
          owner_id?: string
          seat_index?: number
          status?: string
          stripe_subscription_id?: string | null
          tier?: string
          updated_at?: string
        }
        Relationships: []
      }
      badge_art: {
        Row: {
          badge_id: string
          src: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          badge_id: string
          src: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          badge_id?: string
          src?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      badge_drops: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          note: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          note: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string
        }
        Relationships: []
      }
      badge_events: {
        Row: {
          created_at: string
          id: string
          kind: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          user_id?: string
        }
        Relationships: []
      }
      badge_grants: {
        Row: {
          badge_id: string
          created_at: string
          granted_by: string | null
          id: string
          reason: string
          ticket_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          badge_id: string
          created_at?: string
          granted_by?: string | null
          id?: string
          reason: string
          ticket_id?: string | null
          user_id: string
        }
        Update: {
          badge_id?: string
          created_at?: string
          granted_by?: string | null
          id?: string
          reason?: string
          ticket_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "badge_grants_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      badge_settings: {
        Row: {
          badge_id: string
          enabled: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          badge_id: string
          enabled?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          badge_id?: string
          enabled?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      badge_submissions: {
        Row: {
          action: string
          art_mime: string | null
          art_name: string | null
          art_path: string | null
          collection: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          description: string
          id: string
          master_mime: string | null
          master_name: string | null
          master_path: string | null
          milestone: string
          popup: string
          scope: string
          set_folder: string | null
          slug: string
          status: string
          submitted_by: string
          tier: string
          title: string
          uploaded_at: string | null
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          action?: string
          art_mime?: string | null
          art_name?: string | null
          art_path?: string | null
          collection: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          description?: string
          id?: string
          master_mime?: string | null
          master_name?: string | null
          master_path?: string | null
          milestone?: string
          popup?: string
          scope?: string
          set_folder?: string | null
          slug: string
          status?: string
          submitted_by: string
          tier?: string
          title: string
          uploaded_at?: string | null
          uploaded_by?: string | null
        }
        Update: {
          action?: string
          art_mime?: string | null
          art_name?: string | null
          art_path?: string | null
          collection?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          description?: string
          id?: string
          master_mime?: string | null
          master_name?: string | null
          master_path?: string | null
          milestone?: string
          popup?: string
          scope?: string
          set_folder?: string | null
          slug?: string
          status?: string
          submitted_by?: string
          tier?: string
          title?: string
          uploaded_at?: string | null
          uploaded_by?: string | null
        }
        Relationships: []
      }
      beat_offers: {
        Row: {
          amount_cents: number
          beat_id: string
          buyer_id: string
          buyer_ipi: string
          buyer_legal_name: string
          buyer_pro: string
          created_at: string
          id: string
          license_tier: string
          message: string
          producer_id: string
          responded_at: string | null
          status: string
          stripe_session_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          beat_id: string
          buyer_id: string
          buyer_ipi?: string
          buyer_legal_name: string
          buyer_pro?: string
          created_at?: string
          id?: string
          license_tier: string
          message?: string
          producer_id: string
          responded_at?: string | null
          status?: string
          stripe_session_id?: string | null
        }
        Update: {
          amount_cents?: number
          beat_id?: string
          buyer_id?: string
          buyer_ipi?: string
          buyer_legal_name?: string
          buyer_pro?: string
          created_at?: string
          id?: string
          license_tier?: string
          message?: string
          producer_id?: string
          responded_at?: string | null
          status?: string
          stripe_session_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "beat_offers_beat_id_fkey"
            columns: ["beat_id"]
            isOneToOne: false
            referencedRelation: "producer_beats"
            referencedColumns: ["id"]
          },
        ]
      }
      beat_orders: {
        Row: {
          amount_cents: number
          beat_id: string
          buyer_id: string
          buyer_ipi: string
          buyer_legal_name: string
          buyer_pro: string
          charge_mode: string
          created_at: string
          delivered_at: string | null
          id: string
          license_email_sent_at: string | null
          license_tier: string
          offer_id: string | null
          paid_at: string | null
          paid_out_at: string | null
          payout_error: string | null
          payout_status: string
          platform_fee_bps: number
          producer_id: string
          stripe_account_id: string | null
          stripe_payment_intent_id: string | null
          stripe_session_id: string | null
          stripe_transfer_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          beat_id: string
          buyer_id: string
          buyer_ipi?: string
          buyer_legal_name: string
          buyer_pro?: string
          charge_mode?: string
          created_at?: string
          delivered_at?: string | null
          id?: string
          license_email_sent_at?: string | null
          license_tier: string
          offer_id?: string | null
          paid_at?: string | null
          paid_out_at?: string | null
          payout_error?: string | null
          payout_status?: string
          platform_fee_bps?: number
          producer_id: string
          stripe_account_id?: string | null
          stripe_payment_intent_id?: string | null
          stripe_session_id?: string | null
          stripe_transfer_id?: string | null
        }
        Update: {
          amount_cents?: number
          beat_id?: string
          buyer_id?: string
          buyer_ipi?: string
          buyer_legal_name?: string
          buyer_pro?: string
          charge_mode?: string
          created_at?: string
          delivered_at?: string | null
          id?: string
          license_email_sent_at?: string | null
          license_tier?: string
          offer_id?: string | null
          paid_at?: string | null
          paid_out_at?: string | null
          payout_error?: string | null
          payout_status?: string
          platform_fee_bps?: number
          producer_id?: string
          stripe_account_id?: string | null
          stripe_payment_intent_id?: string | null
          stripe_session_id?: string | null
          stripe_transfer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "beat_orders_beat_id_fkey"
            columns: ["beat_id"]
            isOneToOne: false
            referencedRelation: "producer_beats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beat_orders_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: true
            referencedRelation: "beat_offers"
            referencedColumns: ["id"]
          },
        ]
      }
      beta_feedback: {
        Row: {
          item_id: string
          note: string
          result: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          item_id: string
          note?: string
          result?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          item_id?: string
          note?: string
          result?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      billing_actions: {
        Row: {
          action: string
          actor_email: string
          actor_id: string
          amount_cents: number | null
          created_at: string
          currency: string | null
          environment: string
          error: string | null
          id: string
          reason: string
          request_id: string | null
          status: string
          stripe_object: string | null
          target: string
          target_email: string
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_email?: string
          actor_id: string
          amount_cents?: number | null
          created_at?: string
          currency?: string | null
          environment?: string
          error?: string | null
          id?: string
          reason?: string
          request_id?: string | null
          status?: string
          stripe_object?: string | null
          target?: string
          target_email?: string
          target_user_id?: string | null
        }
        Update: {
          action?: string
          actor_email?: string
          actor_id?: string
          amount_cents?: number | null
          created_at?: string
          currency?: string | null
          environment?: string
          error?: string | null
          id?: string
          reason?: string
          request_id?: string | null
          status?: string
          stripe_object?: string | null
          target?: string
          target_email?: string
          target_user_id?: string | null
        }
        Relationships: []
      }
      brand_kits: {
        Row: {
          color_sets: NonNullable<Json>
          colors: string[]
          created_at: string
          font: string
          header_color: string | null
          id: string
          logo_path: string | null
          logo_paths: string[]
          name: string
          options: NonNullable<Json>
          paid_key: string | null
          show_footer: boolean
          style: string
          tagline: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color_sets?: NonNullable<Json>
          colors?: string[]
          created_at?: string
          font?: string
          header_color?: string | null
          id?: string
          logo_path?: string | null
          logo_paths?: string[]
          name?: string
          options?: NonNullable<Json>
          paid_key?: string | null
          show_footer?: boolean
          style?: string
          tagline?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          color_sets?: NonNullable<Json>
          colors?: string[]
          created_at?: string
          font?: string
          header_color?: string | null
          id?: string
          logo_path?: string | null
          logo_paths?: string[]
          name?: string
          options?: NonNullable<Json>
          paid_key?: string | null
          show_footer?: boolean
          style?: string
          tagline?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      buyer_cards: {
        Row: {
          brand: string | null
          last4: string | null
          payment_method_id: string | null
          stripe_account_id: string
          stripe_customer_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          last4?: string | null
          payment_method_id?: string | null
          stripe_account_id?: string
          stripe_customer_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          brand?: string | null
          last4?: string | null
          payment_method_id?: string | null
          stripe_account_id?: string
          stripe_customer_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      calendar_events: {
        Row: {
          all_day: boolean
          all_day_on: string | null
          created_at: string
          department: string | null
          ends_at: string | null
          id: string
          notes: string
          owner_id: string
          starts_at: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          all_day?: boolean
          all_day_on?: string | null
          created_at?: string
          department?: string | null
          ends_at?: string | null
          id?: string
          notes?: string
          owner_id?: string
          starts_at: string
          title: string
          updated_at?: string
        }
        Update: {
          all_day?: boolean
          all_day_on?: string | null
          created_at?: string
          department?: string | null
          ends_at?: string | null
          id?: string
          notes?: string
          owner_id?: string
          starts_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      calendar_feed_tokens: {
        Row: {
          created_at: string
          last_read_at: string | null
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          last_read_at?: string | null
          token: string
          user_id?: string
        }
        Update: {
          created_at?: string
          last_read_at?: string | null
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      catalog_lapses: {
        Row: {
          created_at: string
          emptied_at: string | null
          empty_after: string
          kept_free_at: string | null
          plan_ended_at: string
          reminders: string[]
          songs_emptied: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emptied_at?: string | null
          empty_after: string
          kept_free_at?: string | null
          plan_ended_at: string
          reminders?: string[]
          songs_emptied?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          emptied_at?: string | null
          empty_after?: string
          kept_free_at?: string | null
          plan_ended_at?: string
          reminders?: string[]
          songs_emptied?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      catalogs: {
        Row: {
          album_title: string | null
          art_url: string | null
          artist_name: string
          audio_url: string | null
          created_at: string | null
          details: NonNullable<Json>
          duration: string | null
          featured_artists: string[] | null
          id: string
          is_complete: boolean | null
          isrc: string | null
          iswc: string | null
          publisher_identities: string[] | null
          publisher_percentages: number[] | null
          publisher_pro_affiliations: string[] | null
          release_date: string | null
          track_title: string
          upc: string | null
          updated_at: string
          user_id: string | null
          writer_names: string[] | null
          writer_percentages: number[] | null
          writer_pro_affiliations: string[] | null
        }
        ComputedFields: never
        Insert: {
          album_title?: string | null
          art_url?: string | null
          artist_name: string
          audio_url?: string | null
          created_at?: string | null
          details?: NonNullable<Json>
          duration?: string | null
          featured_artists?: string[] | null
          id?: string
          is_complete?: boolean | null
          isrc?: string | null
          iswc?: string | null
          publisher_identities?: string[] | null
          publisher_percentages?: number[] | null
          publisher_pro_affiliations?: string[] | null
          release_date?: string | null
          track_title: string
          upc?: string | null
          updated_at?: string
          user_id?: string | null
          writer_names?: string[] | null
          writer_percentages?: number[] | null
          writer_pro_affiliations?: string[] | null
        }
        Update: {
          album_title?: string | null
          art_url?: string | null
          artist_name?: string
          audio_url?: string | null
          created_at?: string | null
          details?: NonNullable<Json>
          duration?: string | null
          featured_artists?: string[] | null
          id?: string
          is_complete?: boolean | null
          isrc?: string | null
          iswc?: string | null
          publisher_identities?: string[] | null
          publisher_percentages?: number[] | null
          publisher_pro_affiliations?: string[] | null
          release_date?: string | null
          track_title?: string
          upc?: string | null
          updated_at?: string
          user_id?: string | null
          writer_names?: string[] | null
          writer_percentages?: number[] | null
          writer_pro_affiliations?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "catalogs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      company_plans: {
        Row: {
          body: string
          slug: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          slug: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          slug?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      contract_deletions: {
        Row: {
          contract_id: string
          deleted_at: string
          deleted_by: string
          deleted_by_email: string | null
          files: string[]
          id: string
          parties: NonNullable<Json>
          sent_at: string | null
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          deleted_at?: string
          deleted_by?: string
          deleted_by_email?: string | null
          files?: string[]
          id?: string
          parties?: NonNullable<Json>
          sent_at?: string | null
          status: string
          title: string
        }
        Update: {
          contract_id?: string
          deleted_at?: string
          deleted_by?: string
          deleted_by_email?: string | null
          files?: string[]
          id?: string
          parties?: NonNullable<Json>
          sent_at?: string | null
          status?: string
          title?: string
        }
        Relationships: []
      }
      contract_files: {
        Row: {
          bytes: number
          contract_id: string
          created_at: string
          id: string
          name: string
          path: string
          type: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          bytes: number
          contract_id: string
          created_at?: string
          id?: string
          name: string
          path: string
          type?: string
          uploaded_by?: string
        }
        Update: {
          bytes?: number
          contract_id?: string
          created_at?: string
          id?: string
          name?: string
          path?: string
          type?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_files_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_generations: {
        Row: {
          blueprint_id: string | null
          company: boolean
          contract_id: string | null
          created_at: string
          draft: Json | null
          id: string
          purchase_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          blueprint_id?: string | null
          company?: boolean
          contract_id?: string | null
          created_at?: string
          draft?: Json | null
          id?: string
          purchase_id?: string | null
          user_id: string
        }
        Update: {
          blueprint_id?: string | null
          company?: boolean
          contract_id?: string | null
          created_at?: string
          draft?: Json | null
          id?: string
          purchase_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      contract_parties: {
        Row: {
          consent_at: string | null
          contract_id: string
          created_at: string
          email: string
          id: string
          invited_at: string | null
          ip_hash: string | null
          is_owner: boolean
          legal_name: string
          position: number
          role: string
          signature_hash: string | null
          signature_name: string | null
          signed_at: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          consent_at?: string | null
          contract_id: string
          created_at?: string
          email?: string
          id?: string
          invited_at?: string | null
          ip_hash?: string | null
          is_owner?: boolean
          legal_name?: string
          position?: number
          role: string
          signature_hash?: string | null
          signature_name?: string | null
          signed_at?: string | null
          user_agent?: string | null
        }
        Update: {
          consent_at?: string | null
          contract_id?: string
          created_at?: string
          email?: string
          id?: string
          invited_at?: string | null
          ip_hash?: string | null
          is_owner?: boolean
          legal_name?: string
          position?: number
          role?: string
          signature_hash?: string | null
          signature_name?: string | null
          signed_at?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contract_parties_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_sign_codes: {
        Row: {
          attempts: number
          code_hash: string
          expires_at: string
          party_id: string
          sent_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          code_hash: string
          expires_at: string
          party_id: string
          sent_at?: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          expires_at?: string
          party_id?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_sign_codes_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "contract_parties"
            referencedColumns: ["id"]
          },
        ]
      }
      contracts: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          block_values: NonNullable<Json>
          blocks: Json | null
          blueprint: string
          body: string
          body_hash: string | null
          brand_kit_id: string | null
          catalog_id: string | null
          completed_at: string | null
          created_at: string
          fields: NonNullable<Json>
          id: string
          is_company: boolean
          needs_owner_signature: boolean
          paid_purchase_id: string | null
          reviewer_note: string | null
          sent_at: string | null
          status: string
          submitted_at: string | null
          submitted_by: string | null
          template_id: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          block_values?: NonNullable<Json>
          blocks?: Json | null
          blueprint: string
          body?: string
          body_hash?: string | null
          brand_kit_id?: string | null
          catalog_id?: string | null
          completed_at?: string | null
          created_at?: string
          fields?: NonNullable<Json>
          id?: string
          is_company?: boolean
          needs_owner_signature?: boolean
          paid_purchase_id?: string | null
          reviewer_note?: string | null
          sent_at?: string | null
          status?: string
          submitted_at?: string | null
          submitted_by?: string | null
          template_id?: string | null
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          block_values?: NonNullable<Json>
          blocks?: Json | null
          blueprint?: string
          body?: string
          body_hash?: string | null
          brand_kit_id?: string | null
          catalog_id?: string | null
          completed_at?: string | null
          created_at?: string
          fields?: NonNullable<Json>
          id?: string
          is_company?: boolean
          needs_owner_signature?: boolean
          paid_purchase_id?: string | null
          reviewer_note?: string | null
          sent_at?: string | null
          status?: string
          submitted_at?: string | null
          submitted_by?: string | null
          template_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contracts_brand_kit_id_fkey"
            columns: ["brand_kit_id"]
            isOneToOne: false
            referencedRelation: "brand_kits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_catalog_id_fkey"
            columns: ["catalog_id"]
            isOneToOne: false
            referencedRelation: "catalogs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "pdf_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      contributors: {
        Row: {
          created_at: string
          email: string | null
          id: string
          ipi: string | null
          kind: string
          label: string | null
          name: string
          pro: string | null
          publisher: string | null
          role: string | null
          share: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          ipi?: string | null
          kind?: string
          label?: string | null
          name: string
          pro?: string | null
          publisher?: string | null
          role?: string | null
          share?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          ipi?: string | null
          kind?: string
          label?: string | null
          name?: string
          pro?: string | null
          publisher?: string | null
          role?: string | null
          share?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      department_plans: {
        Row: {
          created_at: string
          created_by: string | null
          department: string
          goals: NonNullable<Json>
          id: string
          period_end: string
          period_start: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          department: string
          goals?: NonNullable<Json>
          id?: string
          period_end: string
          period_start: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          department?: string
          goals?: NonNullable<Json>
          id?: string
          period_end?: string
          period_start?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      department_tasks: {
        Row: {
          body: string
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string | null
          department: string
          due_at: string | null
          id: string
          importance: string
          owner_id: string | null
          plan_id: string | null
          remind_weekly_from: string | null
          reminders_sent: string[]
          repeat: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          department: string
          due_at?: string | null
          id?: string
          importance?: string
          owner_id?: string | null
          plan_id?: string | null
          remind_weekly_from?: string | null
          reminders_sent?: string[]
          repeat?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          department?: string
          due_at?: string | null
          id?: string
          importance?: string
          owner_id?: string | null
          plan_id?: string | null
          remind_weekly_from?: string | null
          reminders_sent?: string[]
          repeat?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "department_tasks_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "department_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_gateways: {
        Row: {
          agencies: string[]
          id: string
          purchase_id: string
          signature_name: string
          signed_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agencies?: string[]
          id?: string
          purchase_id: string
          signature_name: string
          signed_at?: string
          user_id: string
        }
        Update: {
          agencies?: string[]
          id?: string
          purchase_id?: string
          signature_name?: string
          signed_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_gateways_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: true
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_interest: {
        Row: {
          created_at: string
          feature: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          feature: string
          user_id?: string
        }
        Update: {
          created_at?: string
          feature?: string
          user_id?: string
        }
        Relationships: []
      }
      fill_releases: {
        Row: {
          created_at: string
          id: string
          kind: string
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          name: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      founder_access: {
        Row: {
          claimed_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string
          user_id: string
        }
        Update: {
          claimed_at?: string
          user_id?: string
        }
        Relationships: []
      }
      founding_upgrades: {
        Row: {
          ended_at: string | null
          environment: string
          granted_at: string
          granted_tier: string
          id: string
          paid_tier: string
          seat: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ended_at?: string | null
          environment: string
          granted_at?: string
          granted_tier: string
          id?: string
          paid_tier: string
          seat: number
          user_id: string
        }
        Update: {
          ended_at?: string | null
          environment?: string
          granted_at?: string
          granted_tier?: string
          id?: string
          paid_tier?: string
          seat?: number
          user_id?: string
        }
        Relationships: []
      }
      health_song_status: {
        Row: {
          list: string
          note: string
          remind_on: string | null
          song_ref: string
          steps: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          list?: string
          note?: string
          remind_on?: string | null
          song_ref: string
          steps?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Update: {
          list?: string
          note?: string
          remind_on?: string | null
          song_ref?: string
          steps?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      health_songs: {
        Row: {
          artist: string
          created_at: string
          id: string
          metadata: NonNullable<Json>
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          artist?: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          artist?: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      invite_blocklist: {
        Row: {
          created_at: string
          email: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
        }
        Update: {
          created_at?: string
          email?: string
        }
        Relationships: []
      }
      invite_sends: {
        Row: {
          id: string
          ipi_request_id: string | null
          journal_collaborator_id: string | null
          journal_deal_id: string | null
          recipient_email: string
          sender_id: string
          sent_at: string
          split_row_id: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          ipi_request_id?: string | null
          journal_collaborator_id?: string | null
          journal_deal_id?: string | null
          recipient_email: string
          sender_id: string
          sent_at?: string
          split_row_id?: string | null
        }
        Update: {
          id?: string
          ipi_request_id?: string | null
          journal_collaborator_id?: string | null
          journal_deal_id?: string | null
          recipient_email?: string
          sender_id?: string
          sent_at?: string
          split_row_id?: string | null
        }
        Relationships: []
      }
      ipi_requests: {
        Row: {
          answer: Json | null
          answered_at: string | null
          artist_name: string
          created_at: string
          email: string
          expires_at: string
          id: string
          owner_id: string
          role: string
          sent_at: string | null
          songs: NonNullable<Json>
          status: string
          writer_name: string
        }
        ComputedFields: never
        Insert: {
          answer?: Json | null
          answered_at?: string | null
          artist_name?: string
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          owner_id?: string
          role?: string
          sent_at?: string | null
          songs?: NonNullable<Json>
          status?: string
          writer_name: string
        }
        Update: {
          answer?: Json | null
          answered_at?: string | null
          artist_name?: string
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          owner_id?: string
          role?: string
          sent_at?: string | null
          songs?: NonNullable<Json>
          status?: string
          writer_name?: string
        }
        Relationships: []
      }
      journal_books: {
        Row: {
          created_at: string
          id: string
          theme: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          theme?: string
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          theme?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      journal_collaborators: {
        Row: {
          created_at: string
          email: string
          id: string
          invite_token: string
          invitee_user_id: string | null
          inviter_id: string
          legal_name: string
          permission: string
          proposed_share: number
          song_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          invite_token: string
          invitee_user_id?: string | null
          inviter_id: string
          legal_name: string
          permission?: string
          proposed_share?: number
          song_id: string
          status?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          invite_token?: string
          invitee_user_id?: string | null
          inviter_id?: string
          legal_name?: string
          permission?: string
          proposed_share?: number
          song_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "journal_collaborators_song_id_fkey"
            columns: ["song_id"]
            isOneToOne: false
            referencedRelation: "journal_songs"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_comments: {
        Row: {
          block_index: number
          comment_text: string
          created_at: string
          id: string
          song_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          block_index?: number
          comment_text: string
          created_at?: string
          id?: string
          song_id: string
          user_id: string
        }
        Update: {
          block_index?: number
          comment_text?: string
          created_at?: string
          id?: string
          song_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "journal_comments_song_id_fkey"
            columns: ["song_id"]
            isOneToOne: false
            referencedRelation: "journal_songs"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_song_versions: {
        Row: {
          author_id: string
          created_at: string
          id: string
          lyrics_snapshot: NonNullable<Json>
          song_id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          created_at?: string
          id?: string
          lyrics_snapshot: NonNullable<Json>
          song_id: string
        }
        Update: {
          author_id?: string
          created_at?: string
          id?: string
          lyrics_snapshot?: NonNullable<Json>
          song_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "journal_song_versions_song_id_fkey"
            columns: ["song_id"]
            isOneToOne: false
            referencedRelation: "journal_songs"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_songs: {
        Row: {
          beat_id: string | null
          book_id: string
          bpm: number | null
          created_at: string
          date_circle_day: string | null
          date_stamp: string
          id: string
          license_status: string
          lyrics_json: NonNullable<Json>
          musical_key: string
          producer_id: string | null
          reminder_at: string | null
          scratchpad_notes: string
          status: string
          title: string
          updated_at: string
          vocal_take_url: string | null
        }
        ComputedFields: never
        Insert: {
          beat_id?: string | null
          book_id: string
          bpm?: number | null
          created_at?: string
          date_circle_day?: string | null
          date_stamp?: string
          id?: string
          license_status?: string
          lyrics_json?: NonNullable<Json>
          musical_key?: string
          producer_id?: string | null
          reminder_at?: string | null
          scratchpad_notes?: string
          status?: string
          title?: string
          updated_at?: string
          vocal_take_url?: string | null
        }
        Update: {
          beat_id?: string | null
          book_id?: string
          bpm?: number | null
          created_at?: string
          date_circle_day?: string | null
          date_stamp?: string
          id?: string
          license_status?: string
          lyrics_json?: NonNullable<Json>
          musical_key?: string
          producer_id?: string | null
          reminder_at?: string | null
          scratchpad_notes?: string
          status?: string
          title?: string
          updated_at?: string
          vocal_take_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "journal_songs_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "journal_books"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_stickers: {
        Row: {
          book_id: string
          created_at: string
          id: string
          pos_x: number
          pos_y: number
          rotation: number
          scale: number
          song_id: string | null
          sticker_asset: string
          target_location: string
        }
        ComputedFields: never
        Insert: {
          book_id: string
          created_at?: string
          id?: string
          pos_x?: number
          pos_y?: number
          rotation?: number
          scale?: number
          song_id?: string | null
          sticker_asset: string
          target_location?: string
        }
        Update: {
          book_id?: string
          created_at?: string
          id?: string
          pos_x?: number
          pos_y?: number
          rotation?: number
          scale?: number
          song_id?: string | null
          sticker_asset?: string
          target_location?: string
        }
        Relationships: [
          {
            foreignKeyName: "journal_stickers_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "journal_books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_stickers_song_id_fkey"
            columns: ["song_id"]
            isOneToOne: false
            referencedRelation: "journal_songs"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_voice_memos: {
        Row: {
          created_at: string
          duration_sec: number
          id: string
          label: string
          r2_key: string
          song_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_sec?: number
          id?: string
          label: string
          r2_key: string
          song_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          duration_sec?: number
          id?: string
          label?: string
          r2_key?: string
          song_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "journal_voice_memos_song_id_fkey"
            columns: ["song_id"]
            isOneToOne: false
            referencedRelation: "journal_songs"
            referencedColumns: ["id"]
          },
        ]
      }
      launch_backup_20261130: {
        Row: {
          backed_up_at: string | null
          rows: Json | null
          tbl: string
        }
        ComputedFields: never
        Insert: {
          backed_up_at?: string | null
          rows?: Json | null
          tbl: string
        }
        Update: {
          backed_up_at?: string | null
          rows?: Json | null
          tbl?: string
        }
        Relationships: []
      }
      launch_gift_emails: {
        Row: {
          party_id: string
          sent_at: string
          sent_by: string | null
          sent_by_email: string | null
        }
        ComputedFields: never
        Insert: {
          party_id: string
          sent_at?: string
          sent_by?: string | null
          sent_by_email?: string | null
        }
        Update: {
          party_id?: string
          sent_at?: string
          sent_by?: string | null
          sent_by_email?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "launch_gift_emails_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "contract_parties"
            referencedColumns: ["id"]
          },
        ]
      }
      legal_override_history: {
        Row: {
          body: string
          doc: string
          id: string
          removed: boolean
          replaced_at: string
          replaced_by: string | null
          section: string
          written_at: string
          written_by: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          doc: string
          id?: string
          removed?: boolean
          replaced_at?: string
          replaced_by?: string | null
          section: string
          written_at: string
          written_by?: string | null
        }
        Update: {
          body?: string
          doc?: string
          id?: string
          removed?: boolean
          replaced_at?: string
          replaced_by?: string | null
          section?: string
          written_at?: string
          written_by?: string | null
        }
        Relationships: []
      }
      legal_overrides: {
        Row: {
          body: string
          doc: string
          section: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          doc: string
          section: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body?: string
          doc?: string
          section?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      lifetime_memberships: {
        Row: {
          email: string
          granted_at: string
          granted_by: string | null
          granted_by_email: string | null
          id: string
          note: string | null
          revoked_at: string | null
          revoked_by: string | null
          tier: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          email: string
          granted_at?: string
          granted_by?: string | null
          granted_by_email?: string | null
          id?: string
          note?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          tier: string
          user_id: string
        }
        Update: {
          email?: string
          granted_at?: string
          granted_by?: string | null
          granted_by_email?: string | null
          id?: string
          note?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          tier?: string
          user_id?: string
        }
        Relationships: []
      }
      order_splits: {
        Row: {
          beat_id: string | null
          created_at: string
          cta_cut: number
          gross_amount: number
          id: string
          is_adjustment: boolean
          kind: string
          license_tier: string | null
          note: string
          order_id: string | null
          payout_mode: string
          payout_reference: string | null
          producer_id: string | null
          producer_net: number
          store_owner_type: string
          stripe_account_id: string | null
          stripe_fee: number
        }
        ComputedFields: never
        Insert: {
          beat_id?: string | null
          created_at?: string
          cta_cut?: number
          gross_amount: number
          id?: string
          is_adjustment?: boolean
          kind?: string
          license_tier?: string | null
          note?: string
          order_id?: string | null
          payout_mode: string
          payout_reference?: string | null
          producer_id?: string | null
          producer_net?: number
          store_owner_type?: string
          stripe_account_id?: string | null
          stripe_fee?: number
        }
        Update: {
          beat_id?: string | null
          created_at?: string
          cta_cut?: number
          gross_amount?: number
          id?: string
          is_adjustment?: boolean
          kind?: string
          license_tier?: string | null
          note?: string
          order_id?: string | null
          payout_mode?: string
          payout_reference?: string | null
          producer_id?: string | null
          producer_net?: number
          store_owner_type?: string
          stripe_account_id?: string | null
          stripe_fee?: number
        }
        Relationships: []
      }
      outreach_emails: {
        Row: {
          company: string
          from_email: string
          id: string
          kind: string
          mailbox: string
          sent_at: string
          sent_by: string | null
          subject: string
          to_email: string
          to_name: string
        }
        ComputedFields: never
        Insert: {
          company?: string
          from_email?: string
          id?: string
          kind: string
          mailbox?: string
          sent_at?: string
          sent_by?: string | null
          subject: string
          to_email: string
          to_name?: string
        }
        Update: {
          company?: string
          from_email?: string
          id?: string
          kind?: string
          mailbox?: string
          sent_at?: string
          sent_by?: string | null
          subject?: string
          to_email?: string
          to_name?: string
        }
        Relationships: []
      }
      pdf_email_sends: {
        Row: {
          bounce_message: string | null
          bounce_type: string | null
          created_at: string
          file_name: string
          id: string
          mailbox: string
          packet_id: string | null
          recipients: string[]
          resend_id: string | null
          sent_by: string
          status: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bounce_message?: string | null
          bounce_type?: string | null
          created_at?: string
          file_name: string
          id?: string
          mailbox: string
          packet_id?: string | null
          recipients: string[]
          resend_id?: string | null
          sent_by: string
          status?: string
          subject: string
          updated_at?: string
        }
        Update: {
          bounce_message?: string | null
          bounce_type?: string | null
          created_at?: string
          file_name?: string
          id?: string
          mailbox?: string
          packet_id?: string | null
          recipients?: string[]
          resend_id?: string | null
          sent_by?: string
          status?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdf_email_sends_packet_id_fkey"
            columns: ["packet_id"]
            isOneToOne: false
            referencedRelation: "pdf_packets"
            referencedColumns: ["id"]
          },
        ]
      }
      pdf_folders: {
        Row: {
          created_at: string
          created_by: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      pdf_packets: {
        Row: {
          admin_ip: string | null
          admin_signature: Json | null
          admin_signed_at: string | null
          admin_user_agent: string | null
          admin_values: NonNullable<Json>
          audit: NonNullable<Json>
          completed_at: string | null
          created_by: string
          enabled_forms: string[]
          id: string
          recipient_email: string
          recipient_ip: string | null
          recipient_name: string
          recipient_signature: Json | null
          recipient_signed_at: string | null
          recipient_user_agent: string | null
          sent_at: string
          snapshot: NonNullable<Json>
          status: string
          template_id: string | null
          title: string
          values: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          admin_ip?: string | null
          admin_signature?: Json | null
          admin_signed_at?: string | null
          admin_user_agent?: string | null
          admin_values?: NonNullable<Json>
          audit?: NonNullable<Json>
          completed_at?: string | null
          created_by: string
          enabled_forms?: string[]
          id?: string
          recipient_email: string
          recipient_ip?: string | null
          recipient_name: string
          recipient_signature?: Json | null
          recipient_signed_at?: string | null
          recipient_user_agent?: string | null
          sent_at?: string
          snapshot: NonNullable<Json>
          status?: string
          template_id?: string | null
          title: string
          values?: NonNullable<Json>
        }
        Update: {
          admin_ip?: string | null
          admin_signature?: Json | null
          admin_signed_at?: string | null
          admin_user_agent?: string | null
          admin_values?: NonNullable<Json>
          audit?: NonNullable<Json>
          completed_at?: string | null
          created_by?: string
          enabled_forms?: string[]
          id?: string
          recipient_email?: string
          recipient_ip?: string | null
          recipient_name?: string
          recipient_signature?: Json | null
          recipient_signed_at?: string | null
          recipient_user_agent?: string | null
          sent_at?: string
          snapshot?: NonNullable<Json>
          status?: string
          template_id?: string | null
          title?: string
          values?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "pdf_packets_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "pdf_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      pdf_templates: {
        Row: {
          blocks: NonNullable<Json>
          contract_description: string | null
          created_at: string
          created_by: string
          id: string
          name: string
          show_in_contracts: boolean
          source: string
          tier: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          blocks?: NonNullable<Json>
          contract_description?: string | null
          created_at?: string
          created_by?: string
          id?: string
          name: string
          show_in_contracts?: boolean
          source?: string
          tier?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          blocks?: NonNullable<Json>
          contract_description?: string | null
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          show_in_contracts?: boolean
          source?: string
          tier?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      platform_activity: {
        Row: {
          created_at: string
          device_type: string | null
          event_type: string
          id: string
          module_name: string | null
          page_path: string | null
          product: string | null
          referrer: string | null
          session_id: string | null
          source: string | null
          tier: string | null
          user_id: string | null
          user_role: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_type?: string | null
          event_type: string
          id?: string
          module_name?: string | null
          page_path?: string | null
          product?: string | null
          referrer?: string | null
          session_id?: string | null
          source?: string | null
          tier?: string | null
          user_id?: string | null
          user_role?: string | null
        }
        Update: {
          created_at?: string
          device_type?: string | null
          event_type?: string
          id?: string
          module_name?: string | null
          page_path?: string | null
          product?: string | null
          referrer?: string | null
          session_id?: string | null
          source?: string | null
          tier?: string | null
          user_id?: string | null
          user_role?: string | null
        }
        Relationships: []
      }
      producer_beats: {
        Row: {
          available_files: NonNullable<Json>
          bpm: number | null
          cover_r2_key: string
          created_at: string
          duration_sec: number | null
          exclusive_price_cents: number
          genre: string
          id: string
          is_exclusive_sold: boolean
          is_public: boolean
          is_published: boolean
          item_type: string
          limited_exclusive_price_cents: number
          limited_non_exclusive_price_cents: number
          master_mp3_key: string
          master_wav_key: string
          mood: string
          musical_key: string
          non_exclusive_price_cents: number
          preview_r2_key: string
          producer_id: string
          public_slug: string
          require_buyer_pro_ipi: boolean
          store_owner_type: string
          sync_enabled: boolean
          sync_status: string
          tagged_preview: boolean
          title: string
          trackout_price_cents: number
          trackout_zip_key: string
        }
        ComputedFields: never
        Insert: {
          available_files?: NonNullable<Json>
          bpm?: number | null
          cover_r2_key?: string
          created_at?: string
          duration_sec?: number | null
          exclusive_price_cents?: number
          genre?: string
          id?: string
          is_exclusive_sold?: boolean
          is_public?: boolean
          is_published?: boolean
          item_type?: string
          limited_exclusive_price_cents?: number
          limited_non_exclusive_price_cents?: number
          master_mp3_key?: string
          master_wav_key?: string
          mood?: string
          musical_key?: string
          non_exclusive_price_cents?: number
          preview_r2_key?: string
          producer_id: string
          public_slug: string
          require_buyer_pro_ipi?: boolean
          store_owner_type?: string
          sync_enabled?: boolean
          sync_status?: string
          tagged_preview?: boolean
          title: string
          trackout_price_cents?: number
          trackout_zip_key?: string
        }
        Update: {
          available_files?: NonNullable<Json>
          bpm?: number | null
          cover_r2_key?: string
          created_at?: string
          duration_sec?: number | null
          exclusive_price_cents?: number
          genre?: string
          id?: string
          is_exclusive_sold?: boolean
          is_public?: boolean
          is_published?: boolean
          item_type?: string
          limited_exclusive_price_cents?: number
          limited_non_exclusive_price_cents?: number
          master_mp3_key?: string
          master_wav_key?: string
          mood?: string
          musical_key?: string
          non_exclusive_price_cents?: number
          preview_r2_key?: string
          producer_id?: string
          public_slug?: string
          require_buyer_pro_ipi?: boolean
          store_owner_type?: string
          sync_enabled?: boolean
          sync_status?: string
          tagged_preview?: boolean
          title?: string
          trackout_price_cents?: number
          trackout_zip_key?: string
        }
        Relationships: []
      }
      producer_deal_messages: {
        Row: {
          action_type: string
          amount_cents: number | null
          created_at: string
          deal_id: string
          id: string
          license_type: string | null
          note: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          action_type: string
          amount_cents?: number | null
          created_at?: string
          deal_id: string
          id?: string
          license_type?: string | null
          note?: string
          sender_id: string
        }
        Update: {
          action_type?: string
          amount_cents?: number | null
          created_at?: string
          deal_id?: string
          id?: string
          license_type?: string | null
          note?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "producer_deal_messages_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "producer_deals"
            referencedColumns: ["id"]
          },
        ]
      }
      producer_deals: {
        Row: {
          created_at: string
          current_offer_cents: number
          delivered_r2_keys: NonNullable<Json>
          id: string
          invite_token: string
          license_type: string
          paid_out_at: string | null
          payout_error: string | null
          payout_status: string
          platform_fee_bps: number
          producer_email: string
          producer_id: string | null
          proposed_by_id: string
          share_key_bpm: boolean
          share_lyrics: boolean
          share_memo: boolean
          song_id: string
          songwriter_id: string
          status: string
          stripe_payment_intent_id: string | null
          stripe_session_id: string | null
          stripe_transfer_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_offer_cents?: number
          delivered_r2_keys?: NonNullable<Json>
          id?: string
          invite_token: string
          license_type?: string
          paid_out_at?: string | null
          payout_error?: string | null
          payout_status?: string
          platform_fee_bps?: number
          producer_email: string
          producer_id?: string | null
          proposed_by_id: string
          share_key_bpm?: boolean
          share_lyrics?: boolean
          share_memo?: boolean
          song_id: string
          songwriter_id: string
          status?: string
          stripe_payment_intent_id?: string | null
          stripe_session_id?: string | null
          stripe_transfer_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          current_offer_cents?: number
          delivered_r2_keys?: NonNullable<Json>
          id?: string
          invite_token?: string
          license_type?: string
          paid_out_at?: string | null
          payout_error?: string | null
          payout_status?: string
          platform_fee_bps?: number
          producer_email?: string
          producer_id?: string | null
          proposed_by_id?: string
          share_key_bpm?: boolean
          share_lyrics?: boolean
          share_memo?: boolean
          song_id?: string
          songwriter_id?: string
          status?: string
          stripe_payment_intent_id?: string | null
          stripe_session_id?: string | null
          stripe_transfer_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "producer_deals_song_id_fkey"
            columns: ["song_id"]
            isOneToOne: false
            referencedRelation: "journal_songs"
            referencedColumns: ["id"]
          },
        ]
      }
      producer_payout_accounts: {
        Row: {
          charges_enabled: boolean
          country: string
          created_at: string
          details_submitted: boolean
          payouts_enabled: boolean
          stripe_account_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          charges_enabled?: boolean
          country?: string
          created_at?: string
          details_submitted?: boolean
          payouts_enabled?: boolean
          stripe_account_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          charges_enabled?: boolean
          country?: string
          created_at?: string
          details_submitted?: boolean
          payouts_enabled?: boolean
          stripe_account_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      producer_stores: {
        Row: {
          created_at: string
          is_house_owner: boolean
          producer_type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          is_house_owner?: boolean
          producer_type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          is_house_owner?: boolean
          producer_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          artist_defaults: Json | null
          id: string
          legal_name: string | null
          onboarding: Json | null
          role: Database["public"]["Enums"]["user_role"] | null
          stage_name: string | null
          tier: Database["public"]["Enums"]["subscription_tier"] | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          artist_defaults?: Json | null
          id: string
          legal_name?: string | null
          onboarding?: Json | null
          role?: Database["public"]["Enums"]["user_role"] | null
          stage_name?: string | null
          tier?: Database["public"]["Enums"]["subscription_tier"] | null
          updated_at?: string | null
        }
        Update: {
          artist_defaults?: Json | null
          id?: string
          legal_name?: string | null
          onboarding?: Json | null
          role?: Database["public"]["Enums"]["user_role"] | null
          stage_name?: string | null
          tier?: Database["public"]["Enums"]["subscription_tier"] | null
          updated_at?: string | null
        }
        Relationships: []
      }
      purchases: {
        Row: {
          created_at: string | null
          details: NonNullable<Json>
          environment: string
          id: string
          kind: string
          paddle_transaction_id: string | null
          price_ids: string[]
          stripe_session_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          details?: NonNullable<Json>
          environment?: string
          id?: string
          kind: string
          paddle_transaction_id?: string | null
          price_ids?: string[]
          stripe_session_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          details?: NonNullable<Json>
          environment?: string
          id?: string
          kind?: string
          paddle_transaction_id?: string | null
          price_ids?: string[]
          stripe_session_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      registration_issues: {
        Row: {
          agency: string
          created_at: string
          detail: string
          id: string
          purchase_id: string
          reported_by: string | null
          reported_name: string | null
          resolved_at: string | null
          resolved_by: string | null
          song_id: string
          status: string
          thread_id: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          agency: string
          created_at?: string
          detail: string
          id?: string
          purchase_id: string
          reported_by?: string | null
          reported_name?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          song_id: string
          status?: string
          thread_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          agency?: string
          created_at?: string
          detail?: string
          id?: string
          purchase_id?: string
          reported_by?: string | null
          reported_name?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          song_id?: string
          status?: string
          thread_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "registration_issues_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "registration_orders"
            referencedColumns: ["purchase_id"]
          },
          {
            foreignKeyName: "registration_issues_song_id_fkey"
            columns: ["song_id"]
            isOneToOne: false
            referencedRelation: "registration_songs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registration_issues_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "admin_board_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      registration_orders: {
        Row: {
          access_confirmed: NonNullable<Json>
          agencies: string[]
          agreement_body: string | null
          agreement_hash: string | null
          agreement_name: string | null
          agreement_signed_at: string | null
          alerted_at: string | null
          batch_registered_at: string | null
          batch_registered_by: string | null
          created_at: string
          purchase_id: string
          reminded_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_confirmed?: NonNullable<Json>
          agencies?: string[]
          agreement_body?: string | null
          agreement_hash?: string | null
          agreement_name?: string | null
          agreement_signed_at?: string | null
          alerted_at?: string | null
          batch_registered_at?: string | null
          batch_registered_by?: string | null
          created_at?: string
          purchase_id: string
          reminded_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          access_confirmed?: NonNullable<Json>
          agencies?: string[]
          agreement_body?: string | null
          agreement_hash?: string | null
          agreement_name?: string | null
          agreement_signed_at?: string | null
          alerted_at?: string | null
          batch_registered_at?: string | null
          batch_registered_by?: string | null
          created_at?: string
          purchase_id?: string
          reminded_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "registration_orders_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: true
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
        ]
      }
      registration_songs: {
        Row: {
          created_at: string
          id: string
          pending_artist: string | null
          pending_title: string | null
          position: number
          purchase_id: string
          snapshot: Json | null
          status: NonNullable<Json>
          submitted_at: string | null
          track_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          pending_artist?: string | null
          pending_title?: string | null
          position?: number
          purchase_id: string
          snapshot?: Json | null
          status?: NonNullable<Json>
          submitted_at?: string | null
          track_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          pending_artist?: string | null
          pending_title?: string | null
          position?: number
          purchase_id?: string
          snapshot?: Json | null
          status?: NonNullable<Json>
          submitted_at?: string | null
          track_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "registration_songs_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "registration_orders"
            referencedColumns: ["purchase_id"]
          },
          {
            foreignKeyName: "registration_songs_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "catalogs"
            referencedColumns: ["id"]
          },
        ]
      }
      repertoire_checks: {
        Row: {
          checked_at: string
          details: NonNullable<Json>
          id: string
          society: string
          source: string
          status: string
          track_id: string
          user_id: string
          work_id: string | null
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          details?: NonNullable<Json>
          id?: string
          society: string
          source?: string
          status: string
          track_id: string
          user_id?: string
          work_id?: string | null
        }
        Update: {
          checked_at?: string
          details?: NonNullable<Json>
          id?: string
          society?: string
          source?: string
          status?: string
          track_id?: string
          user_id?: string
          work_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "repertoire_checks_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "catalogs"
            referencedColumns: ["id"]
          },
        ]
      }
      room_participants: {
        Row: {
          id: string
          joined_at: string | null
          room_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          joined_at?: string | null
          room_id?: string | null
          user_id?: string | null
        }
        Update: {
          id?: string
          joined_at?: string | null
          room_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "room_participants_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "video_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      royalty_health_checks: {
        Row: {
          ascap_compliance: Database["public"]["Enums"]["check_status"] | null
          bmi_compliance: Database["public"]["Enums"]["check_status"] | null
          catalog_id: string | null
          evaluated_at: string | null
          id: string
          ppl_uk_compliance: Database["public"]["Enums"]["check_status"] | null
          soundexchange_compliance:
            | Database["public"]["Enums"]["check_status"]
            | null
          splits_total_percentage: number
        }
        ComputedFields: never
        Insert: {
          ascap_compliance?: Database["public"]["Enums"]["check_status"] | null
          bmi_compliance?: Database["public"]["Enums"]["check_status"] | null
          catalog_id?: string | null
          evaluated_at?: string | null
          id?: string
          ppl_uk_compliance?: Database["public"]["Enums"]["check_status"] | null
          soundexchange_compliance?:
            | Database["public"]["Enums"]["check_status"]
            | null
          splits_total_percentage: number
        }
        Update: {
          ascap_compliance?: Database["public"]["Enums"]["check_status"] | null
          bmi_compliance?: Database["public"]["Enums"]["check_status"] | null
          catalog_id?: string | null
          evaluated_at?: string | null
          id?: string
          ppl_uk_compliance?: Database["public"]["Enums"]["check_status"] | null
          soundexchange_compliance?:
            | Database["public"]["Enums"]["check_status"]
            | null
          splits_total_percentage?: number
        }
        Relationships: [
          {
            foreignKeyName: "royalty_health_checks_catalog_id_fkey"
            columns: ["catalog_id"]
            isOneToOne: false
            referencedRelation: "catalogs"
            referencedColumns: ["id"]
          },
        ]
      }
      royalty_health_report_snapshots: {
        Row: {
          artist: string
          checkup: NonNullable<Json>
          country: string
          created_at: string
          report_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          artist?: string
          checkup: NonNullable<Json>
          country?: string
          created_at?: string
          report_id: string
          user_id?: string
        }
        Update: {
          artist?: string
          checkup?: NonNullable<Json>
          country?: string
          created_at?: string
          report_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "royalty_health_report_snapshots_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: true
            referencedRelation: "royalty_health_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      royalty_health_reports: {
        Row: {
          created_at: string
          id: string
          label: string
          scope: string
          score: number
          song_refs: string[]
          summary: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label?: string
          scope?: string
          score: number
          song_refs?: string[]
          summary: NonNullable<Json>
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          scope?: string
          score?: number
          song_refs?: string[]
          summary?: NonNullable<Json>
          user_id?: string
        }
        Relationships: []
      }
      saved_pdfs: {
        Row: {
          created_at: string
          folder_id: string
          id: string
          name: string
          saved_by: string
          size_bytes: number
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          folder_id: string
          id?: string
          name: string
          saved_by?: string
          size_bytes: number
          storage_path: string
        }
        Update: {
          created_at?: string
          folder_id?: string
          id?: string
          name?: string
          saved_by?: string
          size_bytes?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_pdfs_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "pdf_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      scheduled_events: {
        Row: {
          created_at: string | null
          description: string | null
          end_time: string
          event_date: string
          id: string
          meeting_room_id: string | null
          start_time: string
          title: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          end_time: string
          event_date: string
          id?: string
          meeting_room_id?: string | null
          start_time: string
          title: string
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          end_time?: string
          event_date?: string
          id?: string
          meeting_room_id?: string | null
          start_time?: string
          title?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_events_meeting_room_id_fkey"
            columns: ["meeting_room_id"]
            isOneToOne: false
            referencedRelation: "video_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      site_settings: {
        Row: {
          content: NonNullable<Json>
          id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          content: NonNullable<Json>
          id: string
          updated_at?: string | null
        }
        Update: {
          content?: NonNullable<Json>
          id?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      sound_packs: {
        Row: {
          blurb: string
          bpm: string
          category: string
          checkout_link: string
          cover_badge: boolean
          cover_path: string
          cover_text: string
          created_at: string
          deliverable_name: string
          deliverable_path: string
          deliverable_size: number | null
          demos: NonNullable<Json>
          filters: string[]
          formats: string
          id: string
          is_builtin: boolean
          key_label: string
          price_cents: number
          producer_credit: string
          secret_slug: string
          sort_order: number
          specs: string
          stripe_price_id: string
          title: string
          updated_at: string
          updated_by: string | null
          visibility: string
          voice: string
        }
        ComputedFields: never
        Insert: {
          blurb?: string
          bpm?: string
          category?: string
          checkout_link?: string
          cover_badge?: boolean
          cover_path?: string
          cover_text?: string
          created_at?: string
          deliverable_name?: string
          deliverable_path?: string
          deliverable_size?: number | null
          demos?: NonNullable<Json>
          filters?: string[]
          formats?: string
          id: string
          is_builtin?: boolean
          key_label?: string
          price_cents?: number
          producer_credit?: string
          secret_slug?: string
          sort_order?: number
          specs?: string
          stripe_price_id?: string
          title: string
          updated_at?: string
          updated_by?: string | null
          visibility?: string
          voice?: string
        }
        Update: {
          blurb?: string
          bpm?: string
          category?: string
          checkout_link?: string
          cover_badge?: boolean
          cover_path?: string
          cover_text?: string
          created_at?: string
          deliverable_name?: string
          deliverable_path?: string
          deliverable_size?: number | null
          demos?: NonNullable<Json>
          filters?: string[]
          formats?: string
          id?: string
          is_builtin?: boolean
          key_label?: string
          price_cents?: number
          producer_credit?: string
          secret_slug?: string
          sort_order?: number
          specs?: string
          stripe_price_id?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
          visibility?: string
          voice?: string
        }
        Relationships: []
      }
      soundcloud_spotlights: {
        Row: {
          editorial_blurb: string
          id: string
          playlist_url: string | null
          published_at: string
          published_by: string | null
          submission_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          editorial_blurb: string
          id?: string
          playlist_url?: string | null
          published_at?: string
          published_by?: string | null
          submission_id: string
          week_start: string
        }
        Update: {
          editorial_blurb?: string
          id?: string
          playlist_url?: string | null
          published_at?: string
          published_by?: string | null
          submission_id?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "soundcloud_spotlights_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "soundcloud_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      soundcloud_submissions: {
        Row: {
          approved_at: string | null
          artist_name: string
          created_at: string
          genre: string
          id: string
          mp3_path: string
          perpetual_playlist_agreement: boolean
          track_title: string
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          artist_name: string
          created_at?: string
          genre: string
          id?: string
          mp3_path: string
          perpetual_playlist_agreement?: boolean
          track_title: string
          user_id: string
          week_start: string
        }
        Update: {
          approved_at?: string | null
          artist_name?: string
          created_at?: string
          genre?: string
          id?: string
          mp3_path?: string
          perpetual_playlist_agreement?: boolean
          track_title?: string
          user_id?: string
          week_start?: string
        }
        Relationships: []
      }
      soundcloud_votes: {
        Row: {
          created_at: string
          id: string
          round: number
          submission_id: string
          vote: string
          voter_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          round: number
          submission_id: string
          vote: string
          voter_id: string
        }
        Update: {
          created_at?: string
          id?: string
          round?: number
          submission_id?: string
          vote?: string
          voter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "soundcloud_votes_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "soundcloud_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      split_sheets: {
        Row: {
          artist_name: string | null
          assigned_percentage: number
          catalog_id: string | null
          collaborator_email: string
          id: string
          invited_at: string | null
          ipi_number: string | null
          is_owner: boolean
          isrc: string | null
          legal_name: string | null
          notes: string | null
          owner_id: string | null
          performer_name: string | null
          pro_affiliation: string | null
          publisher_ipi: string | null
          publisher_name: string | null
          publisher_percentage: number | null
          publisher_pro: string | null
          role: string
          signature_hash: string | null
          signature_name: string | null
          signed_at: string | null
          track_title: string | null
        }
        ComputedFields: never
        Insert: {
          artist_name?: string | null
          assigned_percentage: number
          catalog_id?: string | null
          collaborator_email: string
          id?: string
          invited_at?: string | null
          ipi_number?: string | null
          is_owner?: boolean
          isrc?: string | null
          legal_name?: string | null
          notes?: string | null
          owner_id?: string | null
          performer_name?: string | null
          pro_affiliation?: string | null
          publisher_ipi?: string | null
          publisher_name?: string | null
          publisher_percentage?: number | null
          publisher_pro?: string | null
          role?: string
          signature_hash?: string | null
          signature_name?: string | null
          signed_at?: string | null
          track_title?: string | null
        }
        Update: {
          artist_name?: string | null
          assigned_percentage?: number
          catalog_id?: string | null
          collaborator_email?: string
          id?: string
          invited_at?: string | null
          ipi_number?: string | null
          is_owner?: boolean
          isrc?: string | null
          legal_name?: string | null
          notes?: string | null
          owner_id?: string | null
          performer_name?: string | null
          pro_affiliation?: string | null
          publisher_ipi?: string | null
          publisher_name?: string | null
          publisher_percentage?: number | null
          publisher_pro?: string | null
          role?: string
          signature_hash?: string | null
          signature_name?: string | null
          signed_at?: string | null
          track_title?: string | null
        }
        Relationships: []
      }
      staff_departures: {
        Row: {
          access_ended_at: string
          cancelled_at: string | null
          created_at: string
          delete_on: string | null
          deleted_at: string | null
          first_day: string
          id: string
          last_day: string
          member_email: string
          recorded_by: string | null
          reminders: string[]
          updated_at: string
          user_id: string | null
          within_probation: boolean
        }
        ComputedFields: never
        Insert: {
          access_ended_at: string
          cancelled_at?: string | null
          created_at?: string
          delete_on?: string | null
          deleted_at?: string | null
          first_day: string
          id?: string
          last_day: string
          member_email: string
          recorded_by?: string | null
          reminders?: string[]
          updated_at?: string
          user_id?: string | null
          within_probation: boolean
        }
        Update: {
          access_ended_at?: string
          cancelled_at?: string | null
          created_at?: string
          delete_on?: string | null
          deleted_at?: string | null
          first_day?: string
          id?: string
          last_day?: string
          member_email?: string
          recorded_by?: string | null
          reminders?: string[]
          updated_at?: string
          user_id?: string | null
          within_probation?: boolean
        }
        Relationships: []
      }
      staff_plan_grants: {
        Row: {
          created_at: string
          ended_at: string | null
          ends_at: string | null
          granted_at: string | null
          granted_by: string | null
          id: string
          member_email: string
          reported_by: string | null
          starts_at: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ended_at?: string | null
          ends_at?: string | null
          granted_at?: string | null
          granted_by?: string | null
          id?: string
          member_email: string
          reported_by?: string | null
          starts_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          ended_at?: string | null
          ends_at?: string | null
          granted_at?: string | null
          granted_by?: string | null
          id?: string
          member_email?: string
          reported_by?: string | null
          starts_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      staff_submissions: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          details: string
          file_mime: string | null
          file_name: string | null
          file_path: string | null
          file_size: number | null
          id: string
          kind: string
          link: string | null
          note: string
          status: string
          submitted_by: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          details?: string
          file_mime?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          id?: string
          kind?: string
          link?: string | null
          note?: string
          status?: string
          submitted_by: string
          title: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          details?: string
          file_mime?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          id?: string
          kind?: string
          link?: string | null
          note?: string
          status?: string
          submitted_by?: string
          title?: string
        }
        Relationships: []
      }
      staff_wins: {
        Row: {
          actor_name: string
          created_at: string
          id: string
          item_ref: string | null
          kind: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_name: string
          created_at?: string
          id?: string
          item_ref?: string | null
          kind?: string
          title: string
          user_id: string
        }
        Update: {
          actor_name?: string
          created_at?: string
          id?: string
          item_ref?: string | null
          kind?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      step_change_requests: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          proposed_title: string | null
          reason: string
          requested_by: string
          status: string
          step_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          proposed_title?: string | null
          reason?: string
          requested_by: string
          status?: string
          step_id: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          proposed_title?: string | null
          reason?: string
          requested_by?: string
          status?: string
          step_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "step_change_requests_step_id_fkey"
            columns: ["step_id"]
            isOneToOne: false
            referencedRelation: "task_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          cancel_at_period_end: boolean | null
          created_at: string | null
          current_period_end: string | null
          current_period_start: string | null
          environment: string
          id: string
          paddle_customer_id: string | null
          paddle_subscription_id: string | null
          price_id: string
          product_id: string
          renewal_reminders: string[]
          renewal_reminders_for: string | null
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancel_at_period_end?: boolean | null
          created_at?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          environment?: string
          id?: string
          paddle_customer_id?: string | null
          paddle_subscription_id?: string | null
          price_id: string
          product_id: string
          renewal_reminders?: string[]
          renewal_reminders_for?: string | null
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          cancel_at_period_end?: boolean | null
          created_at?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          environment?: string
          id?: string
          paddle_customer_id?: string | null
          paddle_subscription_id?: string | null
          price_id?: string
          product_id?: string
          renewal_reminders?: string[]
          renewal_reminders_for?: string | null
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      support_ticket_escalations: {
        Row: {
          by_id: string | null
          by_name: string
          created_at: string
          id: string
          note: string
          read_at: string | null
          read_by: string | null
          tag: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          by_id?: string | null
          by_name?: string
          created_at?: string
          id?: string
          note?: string
          read_at?: string | null
          read_by?: string | null
          tag: string
          ticket_id: string
        }
        Update: {
          by_id?: string | null
          by_name?: string
          created_at?: string
          id?: string
          note?: string
          read_at?: string | null
          read_by?: string | null
          tag?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_ticket_escalations_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_ticket_messages: {
        Row: {
          author_id: string | null
          author_kind: string
          author_name: string
          body: string
          created_at: string
          emailed_at: string | null
          id: string
          internal: boolean
          request_id: string | null
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          author_kind: string
          author_name: string
          body: string
          created_at?: string
          emailed_at?: string | null
          id?: string
          internal?: boolean
          request_id?: string | null
          ticket_id: string
        }
        Update: {
          author_id?: string | null
          author_kind?: string
          author_name?: string
          body?: string
          created_at?: string
          emailed_at?: string | null
          id?: string
          internal?: boolean
          request_id?: string | null
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_ticket_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_ticket_viewers: {
        Row: {
          name: string
          seen_at: string
          ticket_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          name?: string
          seen_at?: string
          ticket_id: string
          user_id: string
        }
        Update: {
          name?: string
          seen_at?: string
          ticket_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_ticket_viewers_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          category: string
          channel: string
          company: string | null
          created_at: string
          email: string
          escalated_founder: boolean
          escalated_marketing: boolean
          first_reply_at: string | null
          id: string
          kind: string
          member_read_at: string | null
          message: string
          name: string
          source_message_id: string | null
          status: string
          subject: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          channel?: string
          company?: string | null
          created_at?: string
          email: string
          escalated_founder?: boolean
          escalated_marketing?: boolean
          first_reply_at?: string | null
          id?: string
          kind?: string
          member_read_at?: string | null
          message: string
          name: string
          source_message_id?: string | null
          status?: string
          subject: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          category?: string
          channel?: string
          company?: string | null
          created_at?: string
          email?: string
          escalated_founder?: boolean
          escalated_marketing?: boolean
          first_reply_at?: string | null
          id?: string
          kind?: string
          member_read_at?: string | null
          message?: string
          name?: string
          source_message_id?: string | null
          status?: string
          subject?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      sync_inquiries: {
        Row: {
          beat_id: string
          company: string
          created_at: string
          email: string
          id: string
          name: string
          producer_id: string
          project: string
          requester_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          beat_id: string
          company?: string
          created_at?: string
          email: string
          id?: string
          name: string
          producer_id: string
          project?: string
          requester_id?: string | null
          status?: string
        }
        Update: {
          beat_id?: string
          company?: string
          created_at?: string
          email?: string
          id?: string
          name?: string
          producer_id?: string
          project?: string
          requester_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "sync_inquiries_beat_id_fkey"
            columns: ["beat_id"]
            isOneToOne: false
            referencedRelation: "producer_beats"
            referencedColumns: ["id"]
          },
        ]
      }
      sync_submissions: {
        Row: {
          beat_id: string
          co_producers: NonNullable<Json>
          created_at: string
          id: string
          ipi: string
          mood: string
          no_uncleared_samples: boolean
          note: string
          producer_id: string
          staff_note: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          beat_id: string
          co_producers?: NonNullable<Json>
          created_at?: string
          id?: string
          ipi?: string
          mood?: string
          no_uncleared_samples?: boolean
          note?: string
          producer_id: string
          staff_note?: string
          status?: string
          updated_at?: string
        }
        Update: {
          beat_id?: string
          co_producers?: NonNullable<Json>
          created_at?: string
          id?: string
          ipi?: string
          mood?: string
          no_uncleared_samples?: boolean
          note?: string
          producer_id?: string
          staff_note?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sync_submissions_beat_id_fkey"
            columns: ["beat_id"]
            isOneToOne: true
            referencedRelation: "producer_beats"
            referencedColumns: ["id"]
          },
        ]
      }
      sync_terms: {
        Row: {
          beat_id: string
          created_at: string
          cta_signed_at: string | null
          cta_signed_name: string
          id: string
          pdf_r2_key: string
          producer_id: string
          producer_signed_at: string | null
          producer_signed_name: string
          terms_version: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          beat_id: string
          created_at?: string
          cta_signed_at?: string | null
          cta_signed_name?: string
          id?: string
          pdf_r2_key?: string
          producer_id: string
          producer_signed_at?: string | null
          producer_signed_name?: string
          terms_version?: string
          updated_at?: string
        }
        Update: {
          beat_id?: string
          created_at?: string
          cta_signed_at?: string | null
          cta_signed_name?: string
          id?: string
          pdf_r2_key?: string
          producer_id?: string
          producer_signed_at?: string | null
          producer_signed_name?: string
          terms_version?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sync_terms_beat_id_fkey"
            columns: ["beat_id"]
            isOneToOne: true
            referencedRelation: "producer_beats"
            referencedColumns: ["id"]
          },
        ]
      }
      task_steps: {
        Row: {
          created_at: string
          created_by: string | null
          done_at: string | null
          id: string
          item_ref: string
          lock_mode: string
          locked_by: string | null
          position: number
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          id?: string
          item_ref: string
          lock_mode?: string
          locked_by?: string | null
          position?: number
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          id?: string
          item_ref?: string
          lock_mode?: string
          locked_by?: string | null
          position?: number
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      team_notices: {
        Row: {
          author_id: string
          author_name: string
          body: string
          created_at: string
          department: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          author_name: string
          body: string
          created_at?: string
          department?: string | null
          id?: string
        }
        Update: {
          author_id?: string
          author_name?: string
          body?: string
          created_at?: string
          department?: string | null
          id?: string
        }
        Relationships: []
      }
      trial_grants: {
        Row: {
          created_at: string
          email_domain: string | null
          email_hash: string | null
          id: string
          inviter_id: string | null
          ip_hash: string | null
          source: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_domain?: string | null
          email_hash?: string | null
          id?: string
          inviter_id?: string | null
          ip_hash?: string | null
          source: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email_domain?: string | null
          email_hash?: string | null
          id?: string
          inviter_id?: string | null
          ip_hash?: string | null
          source?: string
          user_id?: string | null
        }
        Relationships: []
      }
      user_badges: {
        Row: {
          badge_id: string
          earned_at: string
          log: NonNullable<Json>
          seen_at: string | null
          times: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          badge_id: string
          earned_at?: string
          log?: NonNullable<Json>
          seen_at?: string | null
          times?: number
          user_id: string
        }
        Update: {
          badge_id?: string
          earned_at?: string
          log?: NonNullable<Json>
          seen_at?: string | null
          times?: number
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          departments: string[] | null
          id: string
          role: Database["public"]["Enums"]["user_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          departments?: string[] | null
          id?: string
          role: Database["public"]["Enums"]["user_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          departments?: string[] | null
          id?: string
          role?: Database["public"]["Enums"]["user_role"]
          user_id?: string
        }
        Relationships: []
      }
      video_rooms: {
        Row: {
          created_at: string | null
          current_presenter_id: string | null
          description: string | null
          host_id: string | null
          id: string
          scheduled_at: string
          status: Database["public"]["Enums"]["room_status"] | null
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          current_presenter_id?: string | null
          description?: string | null
          host_id?: string | null
          id?: string
          scheduled_at: string
          status?: Database["public"]["Enums"]["room_status"] | null
          title: string
        }
        Update: {
          created_at?: string | null
          current_presenter_id?: string | null
          description?: string | null
          host_id?: string | null
          id?: string
          scheduled_at?: string
          status?: Database["public"]["Enums"]["room_status"] | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "video_rooms_current_presenter_id_fkey"
            columns: ["current_presenter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "video_rooms_host_id_fkey"
            columns: ["host_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      webrtc_signals: {
        Row: {
          created_at: string | null
          id: string
          payload: NonNullable<Json>
          receiver_id: string | null
          room_id: string | null
          sender_id: string | null
          signal_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          payload: NonNullable<Json>
          receiver_id?: string | null
          room_id?: string | null
          sender_id?: string | null
          signal_type: string
        }
        Update: {
          created_at?: string | null
          id?: string
          payload?: NonNullable<Json>
          receiver_id?: string | null
          room_id?: string | null
          sender_id?: string | null
          signal_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "webrtc_signals_receiver_id_fkey"
            columns: ["receiver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "webrtc_signals_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "video_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "webrtc_signals_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      work_queue: {
        Row: {
          item_ref: string
          kind: string
          note: string
          state: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          item_ref: string
          kind: string
          note?: string
          state: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          item_ref?: string
          kind?: string
          note?: string
          state?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      workbench_items: {
        Row: {
          checked: string[]
          item_id: string
          item_meta: NonNullable<Json>
          kind: string
          pinned: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          checked?: string[]
          item_id: string
          item_meta?: NonNullable<Json>
          kind: string
          pinned?: boolean
          updated_at?: string
          user_id?: string
        }
        Update: {
          checked?: string[]
          item_id?: string
          item_meta?: NonNullable<Json>
          kind?: string
          pinned?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _confirmed_email: { Args: Record<PropertyKey, never>; Returns: string }
      _founder_raw: { Args: { _user_id: string }; Returns: boolean }
      _invite_email_ok: { Args: { _email: string }; Returns: boolean }
      _may_probe: { Args: { _uid: string }; Returns: boolean }
      _paused_raw: { Args: { _uid: string }; Returns: boolean }
      _seat_is_live_raw: {
        Args: { _member: string; _owner: string }
        Returns: boolean
      }
      _staff_plan_active_raw: { Args: { _uid: string }; Returns: boolean }
      _tier_at_least: {
        Args: { _needed: string; _uid: string }
        Returns: boolean
      }
      _user_tier_raw: { Args: { _uid: string }; Returns: string }
      accept_artist_seat: { Args: { _seat_id: string }; Returns: Json }
      answer_ipi_request: {
        Args: {
          _id: string
          _ipi: string
          _legal_name: string
          _no_pro: boolean
          _pro: string
        }
        Returns: undefined
      }
      approve_contract: {
        Args: {
          _contract_id: string
          _note?: string
          _owner_signature?: string
        }
        Returns: string
      }
      artist_name_status: { Args: { uid?: string }; Returns: Json }
      badge_earned_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          badge_id: string
          users: number
        }[]
      }
      billing_find_user: { Args: { _email: string }; Returns: string }
      can_edit_legal: { Args: { _user_id: string }; Returns: boolean }
      can_issue_ai_certificate: { Args: { _user_id: string }; Returns: boolean }
      can_manage_badges: { Args: { _user_id: string }; Returns: boolean }
      can_manage_staff: { Args: { _user_id: string }; Returns: boolean }
      can_read_contract_file: {
        Args: { _contract_id: string }
        Returns: boolean
      }
      can_see_billing: { Args: { _user_id: string }; Returns: boolean }
      can_send_contract_file: {
        Args: { _contract_id: string }
        Returns: boolean
      }
      catalog_lapse_candidates: {
        Args: Record<PropertyKey, never>
        Returns: {
          plan_ended_at: string
          user_id: string
        }[]
      }
      contract_is_complete: { Args: { _contract_id: string }; Returns: boolean }
      deal_party: { Args: { deal: string; member: string }; Returns: boolean }
      delete_contract: { Args: { _contract_id: string }; Returns: undefined }
      fix_contract_party_email: {
        Args: { _email: string; _party_id: string }
        Returns: Json
      }
      founding_spots: {
        Args: { _env: string }
        Returns: {
          paid_tier: string
          spots_left: number
          taken: number
        }[]
      }
      get_artist_seat_invite: { Args: { _seat_id: string }; Returns: Json }
      get_contract_invite: { Args: { _party_id: string }; Returns: Json }
      get_ipi_request: { Args: { _id: string }; Returns: Json }
      get_split_invite: { Args: { _row_id: string }; Returns: Json }
      has_active_subscription: {
        Args: { check_env?: string; user_uuid: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["user_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_tier: { Args: { _needed: string; _uid: string }; Returns: boolean }
      in_department: {
        Args: { _dept: string; _user_id: string }
        Returns: boolean
      }
      inactivity_candidates: {
        Args: Record<PropertyKey, never>
        Returns: {
          last_active_at: string
          user_id: string
        }[]
      }
      is_department_lead: { Args: { _user_id: string }; Returns: boolean }
      is_founder: { Args: { _user_id: string }; Returns: boolean }
      is_paused: { Args: { _uid: string }; Returns: boolean }
      is_room_host: {
        Args: { _room_id: string; _user_id: string }
        Returns: boolean
      }
      is_room_member: {
        Args: { _room_id: string; _user_id: string }
        Returns: boolean
      }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      journal_book_access: {
        Args: { book: string; member: string }
        Returns: string
      }
      journal_book_owner: { Args: { book: string }; Returns: string }
      journal_song_access: {
        Args: { member: string; song: string }
        Returns: string
      }
      my_contract_invites: {
        Args: Record<PropertyKey, never>
        Returns: {
          completed_at: string
          party_id: string
          role: string
          sent_at: string
          signed_at: string
          status: string
          title: string
        }[]
      }
      norm_artist_name: { Args: { v: string }; Returns: string }
      paid_tier: { Args: { _env?: string; _uid: string }; Returns: string }
      pdf_packet_signing: { Args: { _id: string }; Returns: Json }
      pdf_packet_submit: {
        Args: {
          _id: string
          _ip?: string
          _signature: Json
          _user_agent?: string
          _values: Json
        }
        Returns: Json
      }
      platform_insights: { Args: { _days?: number }; Returns: Json }
      reopen_contract: { Args: { _contract_id: string }; Returns: undefined }
      request_contract_changes: {
        Args: { _contract_id: string; _note: string }
        Returns: undefined
      }
      resume_changed_contract: {
        Args: { _contract_id: string }
        Returns: undefined
      }
      seat_is_live: {
        Args: { _member: string; _owner: string }
        Returns: boolean
      }
      sees_all_teams: { Args: { _user_id: string }; Returns: boolean }
      send_contract: { Args: { _contract_id: string }; Returns: string }
      set_seat_artist_defaults: {
        Args: { _artist_defaults: Json; _member: string; _onboarding: Json }
        Returns: boolean
      }
      sign_contract: {
        Args: { _party_id: string; _signature_name: string }
        Returns: undefined
      }
      sign_contract_by_link: {
        Args: {
          _ip_hash: string
          _party_id: string
          _signature_name: string
          _user_agent: string
          _values?: Json
        }
        Returns: Json
      }
      sign_split_invite: {
        Args: {
          _hash: string
          _ipi: string
          _pro: string
          _row_id: string
          _signature_name: string
        }
        Returns: undefined
      }
      staff_offboarded: { Args: { _uid: string }; Returns: boolean }
      staff_plan_active: { Args: { _uid: string }; Returns: boolean }
      submit_contract_for_approval: {
        Args: { _contract_id: string }
        Returns: undefined
      }
      user_id_by_email: { Args: { _email: string }; Returns: string }
      user_tier: { Args: { _uid: string }; Returns: string }
    }
    Enums: {
      agency_name: "MLC" | "SoundExchange" | "ASCAP" | "BMI"
      check_status: "Pass" | "Incomplete" | "Mismatch"
      content_format: "Single" | "EP" | "Album" | "Plus"
      registration_status:
        | "pending_review"
        | "assigned"
        | "submitted"
        | "completed"
      room_status: "scheduled" | "live" | "completed"
      subscription_tier: "free" | "paid"
      user_role:
        | "super_admin"
        | "employee"
        | "user"
        | "department_lead"
        | "hr_admin"
        | "project_manager"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      agency_name: ["MLC", "SoundExchange", "ASCAP", "BMI"],
      check_status: ["Pass", "Incomplete", "Mismatch"],
      content_format: ["Single", "EP", "Album", "Plus"],
      registration_status: [
        "pending_review",
        "assigned",
        "submitted",
        "completed",
      ],
      room_status: ["scheduled", "live", "completed"],
      subscription_tier: ["free", "paid"],
      user_role: [
        "super_admin",
        "employee",
        "user",
        "department_lead",
        "hr_admin",
        "project_manager",
      ],
    },
  },
} as const
