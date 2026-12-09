/**
 * The admin split ledger, read as a person reads it (founder, 2026-12-09).
 *
 * `listSplitLedger` already returns every `order_splits` row for whoever is staff. This file is the table's own rules: which
 * rows count toward a total (an adjustment subtracts, a normal row adds), how each payout mode is labelled, and how the
 * cents are written. The screen draws totals from here, so two ways of reading the ledger can never disagree.
 */
import type { LedgerRow } from "./sync.functions";

export const PAYOUT_MODE_LABEL: Record<string, string> = {
  settled_direct: "Direct to producer",
  settled_connect_split: "Split at Stripe",
  owner_retained: "CTA keeps it",
  owed_to_producer: "Owed to producer",
  paid: "Paid to producer",
};

export const LEDGER_MODES = [
  "settled_direct",
  "settled_connect_split",
  "owner_retained",
  "owed_to_producer",
  "paid",
] as const;

export function payoutModeLabel(mode: string | null | undefined): string {
  return PAYOUT_MODE_LABEL[mode ?? ""] ?? (mode || "—");
}

export function ledgerCents(value: number | string | null | undefined): number {
  const n = typeof value === "string" ? Number(value) : value;
  return Number.isFinite(n ?? NaN) ? Math.round((n as number) ?? 0) : 0;
}

/** A row's own money, with a refund or a chargeback taken off rather than added. */
export function rowTotals(row: LedgerRow) {
  const sign = row.is_adjustment ? -1 : 1;
  return {
    gross: sign * ledgerCents(row.gross_amount),
    ctaCut: sign * ledgerCents(row.cta_cut),
    producerNet: sign * ledgerCents(row.producer_net),
  };
}

export type LedgerTotals = {
  rows: number;
  adjustments: number;
  gross: number;
  ctaCut: number;
  producerNet: number;
  /** The producer's money still to be sent: the sync halves marked owed, less anything already paid. */
  owed: number;
};

export function ledgerTotals(rows: LedgerRow[]): LedgerTotals {
  const totals: LedgerTotals = {
    rows: rows.length,
    adjustments: 0,
    gross: 0,
    ctaCut: 0,
    producerNet: 0,
    owed: 0,
  };
  for (const row of rows) {
    const money = rowTotals(row);
    totals.gross += money.gross;
    totals.ctaCut += money.ctaCut;
    totals.producerNet += money.producerNet;
    if (row.is_adjustment) totals.adjustments += 1;
    if (row.payout_mode === "owed_to_producer") totals.owed += money.producerNet;
    if (row.payout_mode === "paid") totals.owed -= money.producerNet;
  }
  return totals;
}
