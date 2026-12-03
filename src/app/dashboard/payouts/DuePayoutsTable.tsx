"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/Badge";
import { disbursePayoutsAction } from "@/lib/actions/payouts";
import { formatMoney } from "@/lib/format";
import type { Payout, PayoutDisburseResult } from "@/lib/types";

export function DuePayoutsTable({
  payouts,
  decentroEnabled = false,
}: {
  payouts: Payout[];
  // decentroEnabled shows "Pay via Decentro" (the decentroPayoutsEnabled flag).
  decentroEnabled?: boolean;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [downloading, setDownloading] = useState(false);
  const [sending, setSending] = useState(false);
  const [results, setResults] = useState<PayoutDisburseResult[] | null>(null);
  const [error, setError] = useState("");

  const selectedTotal = useMemo(
    () => payouts.filter((p) => selected.has(p.id)).reduce((sum, p) => sum + p.amount, 0),
    [payouts, selected],
  );

  const payViaDecentro = async () => {
    const count = selected.size;
    const total = formatMoney(Math.round(selectedTotal * 100), "INR");
    if (!window.confirm(`Send ${count} payout${count === 1 ? "" : "s"} (${total}) now via Decentro? This moves real money.`)) return;
    setError("");
    setResults(null);
    setSending(true);
    try {
      const res = await disbursePayoutsAction(Array.from(selected));
      if (res.error) throw new Error(res.error);
      setResults(res.results || []);
      setSelected(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the selected payouts.");
    } finally {
      setSending(false);
    }
  };

  const exportable = useMemo(() => payouts.filter((p) => p.bankReady), [payouts]);
  const allExportableSelected = exportable.length > 0 && exportable.every((p) => selected.has(p.id));

  const toggle = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelected(allExportableSelected ? new Set() : new Set(exportable.map((p) => p.id)));
  };

  const download = async () => {
    setError("");
    setDownloading(true);
    try {
      const res = await fetch("/api/payouts/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: Array.from(selected) }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.message || `Export failed (${res.status})`);
      }
      const disposition = res.headers.get("content-disposition") || "";
      const match = disposition.match(/filename="?([^"]+)"?/);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = match?.[1] || "trickle-payouts.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      // A full page reload (not router.refresh) so the exported rows drop
      // out of the Due tab on the next server fetch, same as any other
      // dashboard mutation followed by a revalidatePath elsewhere.
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not export the selected payouts.");
    } finally {
      setDownloading(false);
    }
  };

  if (payouts.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-surface px-4 py-8 text-center font-body text-sm text-muted">
        No payouts due right now.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="font-body text-sm text-muted">
          {selected.size} of {exportable.length} exportable selected
          {exportable.length < payouts.length ? ` · ${payouts.length - exportable.length} missing bank details` : ""}
        </span>
        <div className="flex items-center gap-2">
          {decentroEnabled ? (
            <button
              type="button"
              onClick={payViaDecentro}
              disabled={selected.size === 0 || sending || downloading}
              className="rounded-lg bg-accent px-4 py-2 font-body text-sm font-medium text-accent-ink hover:brightness-95 disabled:opacity-60"
            >
              {sending ? "Sending..." : "Pay via Decentro"}
            </button>
          ) : null}
          <button
            type="button"
            onClick={download}
            disabled={selected.size === 0 || downloading || sending}
            className={
              decentroEnabled
                ? "rounded-lg border border-border px-4 py-2 font-body text-sm font-medium text-ink hover:bg-surface-muted disabled:opacity-60"
                : "rounded-lg bg-accent px-4 py-2 font-body text-sm font-medium text-accent-ink hover:brightness-95 disabled:opacity-60"
            }
          >
            {downloading ? "Preparing file..." : "Download payout file"}
          </button>
        </div>
      </div>
      {decentroEnabled && selected.size > 0 ? (
        <p className="font-body text-xs text-muted">
          Selected total: <span className="text-ink">{formatMoney(Math.round(selectedTotal * 100), "INR")}</span> — make sure the
          Decentro account has enough balance; a payout it refuses for low balance goes back to Due.
        </p>
      ) : null}
      {error ? <p className="font-body text-sm text-danger">{error}</p> : null}
      {results ? (
        <div className="rounded-xl border border-border bg-surface p-3">
          <div className="flex items-center justify-between">
            <span className="font-body text-sm font-medium text-ink">Decentro results</span>
            <button type="button" onClick={() => window.location.reload()} className="font-body text-xs text-accent hover:underline">
              Refresh list
            </button>
          </div>
          <ul className="mt-2 space-y-1">
            {results.map((r) => {
              const name = payouts.find((p) => p.id === r.id)?.travelerName || r.id;
              const tone = r.status === "paid" ? "success" : r.status === "exported" ? "accent" : r.sent ? "danger" : "neutral";
              return (
                <li key={r.id} className="flex items-center gap-2 font-body text-xs text-muted">
                  <Badge tone={tone}>{r.status === "exported" ? "in transit" : r.status || "not sent"}</Badge>
                  <span className="text-ink">{name}</span>
                  <span>{r.message}</span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border font-label text-xs uppercase tracking-wide text-muted">
              <th className="px-4 py-3 font-medium">
                <input type="checkbox" checked={allExportableSelected} onChange={toggleAll} className="h-4 w-4 accent-[var(--color-accent)]" />
              </th>
              <th className="px-4 py-3 font-medium">Traveler</th>
              <th className="px-4 py-3 font-medium">Route</th>
              <th className="px-4 py-3 font-medium">Amount</th>
              <th className="px-4 py-3 font-medium">Bank account</th>
            </tr>
          </thead>
          <tbody>
            {payouts.map((payout) => (
              <tr key={payout.id} className="border-b border-border last:border-0 hover:bg-surface-muted">
                <td className="px-4 py-3">
                  <input
                    type="checkbox"
                    checked={selected.has(payout.id)}
                    disabled={!payout.bankReady}
                    onChange={() => toggle(payout.id)}
                    className="h-4 w-4 accent-[var(--color-accent)]"
                  />
                </td>
                <td className="px-4 py-3 font-body text-sm text-ink">{payout.travelerName || payout.travelerUserId}</td>
                <td className="px-4 py-3 font-body text-xs text-muted">{payout.route || "—"}</td>
                <td className="px-4 py-3 font-body text-sm text-ink">{formatMoney(Math.round(payout.amount * 100), "INR")}</td>
                <td className="px-4 py-3">
                  {payout.bankReady ? <Badge tone="success">Ready</Badge> : <Badge tone="danger">Missing details</Badge>}
                  {payout.status === "failed" ? (
                    <span className="mt-1 block font-body text-xs text-danger">Last attempt failed: {payout.failureReason || "—"}</span>
                  ) : payout.providerMessage ? (
                    <span className="mt-1 block font-body text-xs text-muted">Decentro: {payout.providerMessage}</span>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
