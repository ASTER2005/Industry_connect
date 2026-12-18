import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  PlusCircle,
  Clock,
  CheckCircle2,
  ClipboardList,
  ArrowRight,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch, formatCountdown, formatRelativeTime } from '../lib/api.js';
import { VerificationBadge } from '../components/TrustBadges.jsx';

export default function BuyerDashboard() {
  const { organisation } = useAuth();
  const [requests, setRequests] = useState([]);
  const [enquiries, setEnquiries] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch('/requests?scope=mine'),
      apiFetch('/enquiries?role=buyer'),
    ])
      .then(([reqData, enqData]) => {
        setRequests(reqData.requests || []);
        setEnquiries(enqData.enquiries || []);
      })
      .finally(() => setLoading(false));
  }, []);

  const activeReservations = enquiries.filter(
    (e) => e.reservation?.status === 'Active' || ['Reserved', 'Ready for Pickup/Dispatch'].includes(e.status)
  );
  const openRequests = requests.filter((r) => ['Open', 'Matched'].includes(r.status));
  const pendingResponses = enquiries.filter((e) =>
    ['Enquiry Sent', 'Supplier Responded', 'Clarification Requested'].includes(e.status)
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">Buyer &amp; Maintenance Hub</h1>
            <VerificationBadge status={organisation?.verificationStatus} verifiedAt={organisation?.verifiedAt} />
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {organisation?.displayName} · {organisation?.industrialArea} (PIN {organisation?.pinCode})
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/search"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            Search Parts
          </Link>
          <Link
            to="/requests/new"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-bold text-white hover:bg-blue-800"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            Create Urgent / Normal Request
          </Link>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold uppercase text-slate-500">Open Requests</div>
          <div className="tabular-nums mt-1 text-2xl font-extrabold text-slate-900">{openRequests.length}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold uppercase text-slate-500">Awaiting / Active Enquiries</div>
          <div className="tabular-nums mt-1 text-2xl font-extrabold text-blue-700">{pendingResponses.length}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold uppercase text-slate-500">Active Stock Reservations</div>
          <div className="tabular-nums mt-1 text-2xl font-extrabold text-emerald-700">{activeReservations.length}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold uppercase text-slate-500">Completed Transactions</div>
          <div className="tabular-nums mt-1 text-2xl font-extrabold text-slate-900">
            {enquiries.filter((e) => e.status === 'Completed').length}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading buyer activity...
        </div>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          {/* Open Requests & Top Matches */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <ClipboardList className="h-5 w-5 text-blue-700" aria-hidden="true" />
                Your Spare-Part Requests
              </h2>
              <Link to="/requests" className="text-xs font-semibold text-blue-700 hover:underline">
                View all ({requests.length})
              </Link>
            </div>

            {requests.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">No requests created yet.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {requests.slice(0, 5).map((req) => (
                  <li key={req.id} className="rounded-lg border border-slate-200 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          {(req.urgency === 'Urgent' || req.urgency === 'Critical') && (
                            <span
                              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-bold ${
                                req.urgency === 'Critical' ? 'bg-red-100 text-red-900' : 'bg-amber-100 text-amber-950'
                              }`}
                            >
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" /> {req.urgency.toUpperCase()}
                            </span>
                          )}
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                            {req.status}
                          </span>
                        </div>
                        <Link to={`/requests/${req.id}`} className="mt-1 block text-sm font-bold text-slate-900 hover:text-blue-700">
                          {req.title}
                        </Link>
                        <div className="text-xs text-slate-600">
                          Qty: {req.quantity} {req.unit} · {req.partNumber || 'No part #'} · {req.matchCount} candidate match(es)
                        </div>
                      </div>
                      <Link
                        to={`/requests/${req.id}`}
                        className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:underline"
                      >
                        Inspect <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Enquiries & Active Reservations */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <CheckCircle2 className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                Enquiries &amp; Reservations
              </h2>
              <Link to="/enquiries" className="text-xs font-semibold text-blue-700 hover:underline">
                View all ({enquiries.length})
              </Link>
            </div>

            {enquiries.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">No supplier enquiries sent yet.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {enquiries.slice(0, 6).map((enq) => (
                  <li key={enq.id} className="rounded-lg border border-slate-200 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                              ['Reserved', 'Ready for Pickup/Dispatch', 'Completed'].includes(enq.status)
                                ? 'bg-emerald-100 text-emerald-900'
                                : ['Rejected', 'Cancelled', 'Disputed', 'Reservation Expired'].includes(enq.status)
                                ? 'bg-red-100 text-red-900'
                                : 'bg-blue-100 text-blue-900'
                            }`}
                          >
                            {enq.status}
                          </span>
                          {enq.reservation?.status === 'Active' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              {formatCountdown(enq.reservation.expiresAt)}
                            </span>
                          )}
                        </div>
                        <Link
                          to={`/enquiries/${enq.id}`}
                          className="mt-1 block text-sm font-bold text-slate-900 hover:text-blue-700"
                        >
                          {enq.listing?.title}
                        </Link>
                        <div className="text-xs text-slate-600">
                          Supplier: {enq.supplierOrganisation?.displayName} · Qty: {enq.confirmedQuantity ?? enq.requestedQuantity} · Updated{' '}
                          {formatRelativeTime(enq.updatedAt)}
                        </div>
                      </div>
                      <Link
                        to={`/enquiries/${enq.id}`}
                        className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:underline"
                      >
                        Open <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
