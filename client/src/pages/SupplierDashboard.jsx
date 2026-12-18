import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Package,
  AlertTriangle,
  Clock,
  CheckCircle2,
  ArrowRight,
  RefreshCw,
  FileSpreadsheet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch, formatCountdown, formatRelativeTime } from '../lib/api.js';
import { VerificationBadge } from '../components/TrustBadges.jsx';

export default function SupplierDashboard() {
  const { organisation, announce } = useAuth();
  const [listings, setListings] = useState([]);
  const [enquiries, setEnquiries] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [listData, enqData, reqData] = await Promise.all([
        apiFetch('/listings/mine'),
        apiFetch('/enquiries?role=supplier'),
        apiFetch('/requests?scope=open_opportunities'),
      ]);
      setListings(listData.listings || []);
      setEnquiries(enqData.enquiries || []);
      setOpportunities(reqData.requests || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleConfirmStock = async (id) => {
    try {
      await apiFetch(`/listings/${id}/confirm-stock`, { method: 'POST', body: {} });
      announce('Stock confirmation timestamp updated.', 'success');
      load();
    } catch (err) {
      announce(err.message, 'error');
    }
  };

  const staleListings = listings.filter((l) => l.isStale || l.status === 'Needs Reconfirmation');
  const pendingEnquiries = enquiries.filter((e) =>
    ['Enquiry Sent', 'Clarification Requested', 'Supplier Responded'].includes(e.status)
  );
  const activeReservations = enquiries.filter((e) => e.reservation?.status === 'Active');

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">Supplier Operations Hub</h1>
            <VerificationBadge status={organisation?.verificationStatus} verifiedAt={organisation?.verifiedAt} />
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {organisation?.displayName} ({organisation?.businessType}) · Avg response:{' '}
            {organisation?.avgResponseMinutes ? `~${Math.round(organisation.avgResponseMinutes)} min` : 'No responses yet'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/inventory?tab=import"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            Import CSV / XLSX
          </Link>
          <Link
            to="/inventory"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-bold text-white hover:bg-blue-800"
          >
            <Package className="h-4 w-4" aria-hidden="true" />
            Manage Inventory
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold uppercase text-slate-500">Active Listings</div>
          <div className="tabular-nums mt-1 text-2xl font-extrabold text-slate-900">
            {listings.filter((l) => l.status === 'Active').length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold uppercase text-slate-500">Incoming Enquiries</div>
          <div className="tabular-nums mt-1 text-2xl font-extrabold text-blue-700">{pendingEnquiries.length}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold uppercase text-slate-500">Active Stock Holds</div>
          <div className="tabular-nums mt-1 text-2xl font-extrabold text-emerald-700">{activeReservations.length}</div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs">
          <div className="text-xs font-semibold uppercase text-amber-900">Stock Needing Reconfirmation</div>
          <div className="tabular-nums mt-1 text-2xl font-extrabold text-amber-950">{staleListings.length}</div>
        </div>
      </div>

      {loading ? (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading supplier hub...
        </div>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          {/* Incoming Enquiries */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Incoming Buyer Enquiries</h2>
              <Link to="/enquiries" className="text-xs font-semibold text-blue-700 hover:underline">
                View all ({enquiries.length})
              </Link>
            </div>
            {enquiries.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">No incoming enquiries yet.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {enquiries.slice(0, 6).map((enq) => (
                  <li key={enq.id} className="rounded-lg border border-slate-200 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(enq.urgency === 'Urgent' || enq.urgency === 'Critical') && (
                            <span
                              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-bold ${
                                enq.urgency === 'Critical' ? 'bg-red-100 text-red-900' : 'bg-amber-100 text-amber-950'
                              }`}
                            >
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" /> {enq.urgency.toUpperCase()}
                            </span>
                          )}
                          <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-900">
                            {enq.status}
                          </span>
                          {enq.reservation?.status === 'Active' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              {formatCountdown(enq.reservation.expiresAt)}
                            </span>
                          )}
                        </div>
                        <Link
                          to={`/enquiries/${enq.id}`}
                          className="mt-1 block text-sm font-bold text-slate-900 hover:text-blue-700"
                        >
                          {enq.listing?.title} — {enq.requestedQuantity} {enq.listing?.unit}
                        </Link>
                        <div className="text-xs text-slate-600">
                          From: {enq.buyerOrganisation?.displayName} ({enq.buyerOrganisation?.industrialArea}) ·{' '}
                          {formatRelativeTime(enq.createdAt)}
                        </div>
                      </div>
                      <Link
                        to={`/enquiries/${enq.id}`}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                      >
                        Respond <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Stale Stock + Open Buyer Requests */}
          <div className="space-y-6">
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-base font-bold text-slate-900">Stock Needing Reconfirmation</h2>
              {staleListings.length === 0 ? (
                <div className="mt-3 flex items-center gap-2 text-sm text-emerald-800">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  All active listings have recent stock confirmations.
                </div>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {staleListings.map((l) => (
                    <li
                      key={l.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3"
                    >
                      <div>
                        <div className="text-sm font-bold text-slate-900">{l.title}</div>
                        <div className="text-xs text-amber-950">
                          Last confirmed {formatRelativeTime(l.stockConfirmedAt)} · Qty: {l.quantity} {l.unit}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleConfirmStock(l.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Confirm Stock Now
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-base font-bold text-slate-900">Nearby Open Buyer Requests</h2>
              {opportunities.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">No open buyer requests from other organisations right now.</p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {opportunities.slice(0, 4).map((op) => (
                    <li key={op.id} className="rounded-lg border border-slate-200 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900">{op.title}</span>
                        {op.urgency === 'Urgent' && (
                          <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-950">
                            URGENT
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-600">
                        {op.buyerName} ({op.buyerArea}) · Qty: {op.quantity} {op.unit} · Part #: {op.partNumber || 'Unknown'}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
