import React, { useCallback, useEffect, useState } from 'react';
import { Shield, CheckCircle2, AlertTriangle, Play, FileText, History } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch, formatRelativeTime } from '../lib/api.js';
import { VerificationBadge } from '../components/TrustBadges.jsx';

export default function AdminConsolePage() {
  const { announce } = useAuth();
  const [tab, setTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [verifications, setVerifications] = useState([]);
  const [reports, setReports] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [listings, setListings] = useState([]);
  const [supportTickets, setSupportTickets] = useState([]);
  const [auditEvents, setAuditEvents] = useState([]);
  const [auditEntityFilter, setAuditEntityFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, ver, rep, acc, lst, tkt, aud] = await Promise.all([
        apiFetch('/admin/overview'),
        apiFetch('/admin/verifications'),
        apiFetch('/admin/reports'),
        apiFetch('/admin/accounts'),
        apiFetch('/admin/listings'),
        apiFetch('/admin/support-tickets'),
        apiFetch(`/admin/audit-events${auditEntityFilter ? `?entityType=${auditEntityFilter}` : ''}`),
      ]);
      setOverview(ov);
      setVerifications(ver.organisations || []);
      setReports(rep.reports || []);
      setAccounts(acc.accounts || []);
      setListings(lst.listings || []);
      setSupportTickets(tkt.tickets || []);
      setAuditEvents(aud.events || []);
    } finally {
      setLoading(false);
    }
  }, [auditEntityFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleVerifyOrg = async (orgId, verificationStatus, scope) => {
    try {
      await apiFetch(`/admin/verifications/${orgId}`, {
        method: 'POST',
        body: {
          verificationStatus,
          verificationScope: scope || 'Business Registration & Contact Reviewed',
          verificationNotes: `Updated to ${verificationStatus} by Platform Admin`,
        },
      });
      announce(`Organisation marked ${verificationStatus}.`, 'success');
      loadAll();
    } catch (err) {
      announce(err.message, 'error');
    }
  };

  const handleResolveReport = async (reportId, status, moderateListing = false, suspendOrg = false) => {
    try {
      await apiFetch(`/admin/reports/${reportId}/resolve`, {
        method: 'POST',
        body: {
          status,
          resolutionNotes: `Reviewed and marked ${status}`,
          moderateListing,
          suspendOrg,
        },
      });
      announce(`Report marked ${status}.`, 'success');
      loadAll();
    } catch (err) {
      announce(err.message, 'error');
    }
  };

  const handleAccountStatus = async (orgId, accountStatus) => {
    try {
      await apiFetch(`/admin/accounts/${orgId}/status`, {
        method: 'PATCH',
        body: { accountStatus },
      });
      announce(`Account status changed to ${accountStatus}.`, 'info');
      loadAll();
    } catch (err) {
      announce(err.message, 'error');
    }
  };

  const handleListingModerate = async (listingId, status) => {
    try {
      await apiFetch(`/admin/listings/${listingId}/moderate`, {
        method: 'PATCH',
        body: { status },
      });
      announce(`Listing status set to ${status}.`, 'info');
      loadAll();
    } catch (err) {
      announce(err.message, 'error');
    }
  };

  const handleRunAutomations = async () => {
    try {
      const res = await apiFetch('/admin/run-automations', { method: 'POST' });
      announce(
        `Automations ran: ${res.expiredReservations} expired reservations released, ${res.remindersSent} reminders sent, ${res.staleMarked} stale listings flagged.`,
        'info'
      );
      loadAll();
    } catch (err) {
      announce(err.message, 'error');
    }
  };

  const handleUpdateTicket = async (ticketId, status, adminNotes) => {
    try {
      await apiFetch(`/admin/support-tickets/${ticketId}`, {
        method: 'PATCH',
        body: { status, adminNotes },
      });
      announce(`Support ticket updated to ${status}.`, 'success');
      loadAll();
    } catch (err) {
      announce(err.message, 'error');
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <Shield className="h-6 w-6 text-amber-600" aria-hidden="true" />
            Platform Admin Console
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage business verification, reported listings &amp; disputes, account moderation, pilot metrics, and audit logs.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRunAutomations}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
        >
          <Play className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
          Run Background Automations Now
        </button>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          ['overview', 'Overview & Pilot Metrics'],
          ['verifications', `Verification Queue (${overview?.counts?.pendingVerifications ?? 0})`],
          ['reports', `Reports & Disputes (${overview?.counts?.openReports ?? 0})`],
          ['support', `Support Queue (${overview?.counts?.openSupportTickets ?? 0})`],
          ['accounts', 'Accounts & Listings'],
          ['audit', 'Immutable Audit Trail'],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-lg px-3.5 py-2 text-xs font-bold ${
              tab === key ? 'bg-[#0f2942] text-white' : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading admin console...
        </div>
      ) : tab === 'overview' && overview ? (
        <div className="mt-6 space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold uppercase text-slate-500">Verified Businesses</div>
              <div className="tabular-nums mt-1 text-2xl font-extrabold text-emerald-700">
                {overview.counts.verifiedOrgs} / {overview.counts.totalOrgs}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold uppercase text-slate-500">Active / Stale Listings</div>
              <div className="tabular-nums mt-1 text-2xl font-extrabold text-slate-900">
                {overview.counts.activeListings}{' '}
                <span className="text-sm font-semibold text-amber-700">({overview.counts.staleListings} stale)</span>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold uppercase text-slate-500">Active Stock Reservations</div>
              <div className="tabular-nums mt-1 text-2xl font-extrabold text-blue-700">
                {overview.counts.activeReservations}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold uppercase text-slate-500">Open Reports / Disputes</div>
              <div className="tabular-nums mt-1 text-2xl font-extrabold text-red-700">
                {overview.counts.openReports}
              </div>
            </div>
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-slate-900">Pilot Success Metrics (PRD Section 13)</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-xs text-slate-500">Avg Time to Supplier Response</div>
                <div className="tabular-nums mt-1 text-xl font-bold text-slate-900">
                  {overview.pilotMetrics.avgSupplierResponseMinutes !== null
                    ? `${overview.pilotMetrics.avgSupplierResponseMinutes} min`
                    : 'N/A'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-xs text-slate-500">Enquiry Completion Rate</div>
                <div className="tabular-nums mt-1 text-xl font-bold text-slate-900">
                  {overview.pilotMetrics.enquiryCompletionRatePct}% ({overview.counts.completedEnquiries}/
                  {overview.counts.totalEnquiries})
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-xs text-slate-500">Stock Freshness Rate (&le;7d confirmed)</div>
                <div className="tabular-nums mt-1 text-xl font-bold text-emerald-700">
                  {overview.pilotMetrics.stockFreshnessRatePct}%
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-xs text-slate-500">Match Usefulness (Buyer Reviews)</div>
                <div className="tabular-nums mt-1 text-xl font-bold text-slate-900">
                  {overview.pilotMetrics.matchUsefulnessAvg ?? 'N/A'} / 5 ({overview.pilotMetrics.reviewCount} reviews)
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-xs text-slate-500">Active Suppliers (Confirmed &le;7d)</div>
                <div className="tabular-nums mt-1 text-xl font-bold text-slate-900">
                  {overview.pilotMetrics.activeSupplierParticipation}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-xs text-slate-500">Repeat Usage (2+ Enquiries)</div>
                <div className="tabular-nums mt-1 text-xl font-bold text-slate-900">
                  {overview.pilotMetrics.repeatUsageCount} org side(s)
                </div>
              </div>
            </div>
          </section>
        </div>
      ) : tab === 'verifications' ? (
        <div className="mt-6 space-y-4">
          {verifications.map((org) => (
            <article key={org.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex flex-col justify-between gap-4 lg:flex-row">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">{org.legalName}</h2>
                    <VerificationBadge status={org.verificationStatus} verifiedAt={org.verifiedAt} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {org.businessType} · GSTIN: <code>{org.gstin || 'Not provided'}</code> · Area: {org.industrialArea} (
                    {org.pinCode})
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Contact: {org.contactPerson} ({org.email}, {org.phone}) · Email Verified:{' '}
                    {org.emailVerified ? 'Yes' : 'No'} · Phone Verified: {org.phoneVerified ? 'Yes' : 'No'}
                  </p>
                  {org.evidenceDocuments?.length > 0 && (
                    <ul className="mt-2 space-y-1 text-xs text-slate-700">
                      {org.evidenceDocuments.map((d) => (
                        <li key={d.id} className="inline-flex items-center gap-1.5 mr-4">
                          <FileText className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                          {d.documentType}: {d.fileName} ({d.reviewStatus})
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleVerifyOrg(org.id, 'Verified', `${org.businessType} Identity & GST Verified`)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-emerald-700 px-3 text-xs font-bold text-white hover:bg-emerald-800"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Approve Verified
                  </button>
                  <button
                    type="button"
                    onClick={() => handleVerifyOrg(org.id, 'Under Review', '')}
                    className="min-h-9 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-950"
                  >
                    Mark Under Review
                  </button>
                  <button
                    type="button"
                    onClick={() => handleVerifyOrg(org.id, 'Rejected', '')}
                    className="min-h-9 rounded-lg border border-red-300 bg-red-50 px-3 text-xs font-bold text-red-800"
                  >
                    Reject
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : tab === 'reports' ? (
        <div className="mt-6 space-y-4">
          {reports.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No reports submitted.
            </div>
          ) : (
            reports.map((r) => (
              <article key={r.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-col justify-between gap-4 lg:flex-row">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded bg-red-100 px-2 py-0.5 text-xs font-bold text-red-900">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> {r.severity}
                      </span>
                      <span className="rounded bg-slate-900 px-2 py-0.5 text-xs font-bold text-white">{r.status}</span>
                      <span className="text-xs font-semibold text-slate-700">
                        {r.targetType}: <code>{r.targetId}</code> · {r.reason}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-slate-800">{r.description}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Reported by {r.reporterName} ({r.reporterOrgName}) · {formatRelativeTime(r.createdAt)}
                    </p>
                  </div>

                  {['Open', 'Under Review'].includes(r.status) && (
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {r.targetType === 'Listing' && (
                        <button
                          type="button"
                          onClick={() => handleResolveReport(r.id, 'Action Taken', true, false)}
                          className="min-h-9 rounded-lg bg-red-700 px-3 text-xs font-bold text-white hover:bg-red-800"
                        >
                          Moderate Listing &amp; Resolve
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleResolveReport(r.id, 'Action Taken', false, false)}
                        className="min-h-9 rounded-lg bg-slate-900 px-3 text-xs font-bold text-white"
                      >
                        Mark Action Taken
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResolveReport(r.id, 'Dismissed', false, false)}
                        className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))
          )}
        </div>
      ) : tab === 'support' ? (
        <div className="mt-6 space-y-4">
          {supportTickets.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No support tickets submitted yet.
            </div>
          ) : (
            supportTickets.map((t) => (
              <article key={t.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-col justify-between gap-4 lg:flex-row">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="rounded bg-blue-50 px-2 py-0.5 font-mono text-xs font-bold text-blue-900">
                        {t.ticketNumber}
                      </code>
                      <span className="rounded bg-slate-900 px-2 py-0.5 text-xs font-bold text-white">{t.status}</span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                        {t.category}
                      </span>
                    </div>
                    <h2 className="mt-2 text-base font-bold text-slate-900">{t.subject}</h2>
                    <p className="mt-1 text-sm text-slate-700">{t.message}</p>
                    <p className="mt-1.5 text-xs text-slate-500">
                      From: <strong>{t.fullName}</strong>
                      {t.businessName ? ` (${t.businessName})` : ''} · {t.email || 'No email'} ·{' '}
                      {t.phone || 'No phone'} · {formatRelativeTime(t.createdAt)}
                    </p>
                    {t.adminNotes && (
                      <p className="mt-1.5 rounded bg-emerald-50 px-2.5 py-1 text-xs text-emerald-900">
                        <strong>Notes:</strong> {t.adminNotes}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {t.status === 'Open' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateTicket(t.id, 'In Progress', 'Reviewed by Platform Support')}
                        className="min-h-9 rounded-lg border border-blue-300 bg-blue-50 px-3 text-xs font-bold text-blue-900"
                      >
                        Mark In Progress
                      </button>
                    )}
                    {!['Resolved', 'Closed'].includes(t.status) && (
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateTicket(t.id, 'Resolved', 'Resolved by platform support team.')
                        }
                        className="min-h-9 rounded-lg bg-emerald-700 px-3 text-xs font-bold text-white hover:bg-emerald-800"
                      >
                        Mark Resolved
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      ) : tab === 'accounts' ? (
        <div className="mt-6 space-y-8">
          <section>
            <h2 className="mb-3 text-base font-bold text-slate-900">Business Accounts</h2>
            <div tabIndex={0} role="region" aria-label="Accounts management" className="table-wrapper">
              <table className="msp-table">
                <thead>
                  <tr>
                    <th scope="col">Organisation</th>
                    <th scope="col">Verification</th>
                    <th scope="col">Account Status</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((acc) => (
                    <tr key={acc.id}>
                      <td>
                        <div className="font-bold">{acc.displayName}</div>
                        <div className="text-xs text-slate-500">{acc.email}</div>
                      </td>
                      <td>{acc.verificationStatus}</td>
                      <td>
                        <span
                          className={`rounded px-2 py-0.5 text-xs font-bold ${
                            acc.accountStatus === 'Active'
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-red-100 text-red-900'
                          }`}
                        >
                          {acc.accountStatus}
                        </span>
                      </td>
                      <td className="space-x-2">
                        {acc.accountStatus !== 'Active' && (
                          <button
                            type="button"
                            onClick={() => handleAccountStatus(acc.id, 'Active')}
                            className="rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-900"
                          >
                            Activate
                          </button>
                        )}
                        {acc.accountStatus !== 'Restricted' && (
                          <button
                            type="button"
                            onClick={() => handleAccountStatus(acc.id, 'Restricted')}
                            className="rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-950"
                          >
                            Restrict
                          </button>
                        )}
                        {acc.accountStatus !== 'Suspended' && !acc.users?.some((u) => u.roles.includes('admin')) && (
                          <button
                            type="button"
                            onClick={() => handleAccountStatus(acc.id, 'Suspended')}
                            className="rounded border border-red-300 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-800"
                          >
                            Suspend
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h2 className="mb-3 text-base font-bold text-slate-900">Listing Moderation</h2>
            <div tabIndex={0} role="region" aria-label="Listing moderation" className="table-wrapper">
              <table className="msp-table">
                <thead>
                  <tr>
                    <th scope="col">Listing</th>
                    <th scope="col">Supplier</th>
                    <th scope="col">Status</th>
                    <th scope="col">Moderation</th>
                  </tr>
                </thead>
                <tbody>
                  {listings.map((l) => (
                    <tr key={l.id}>
                      <td>
                        <div className="font-bold">{l.title}</div>
                        <div className="text-xs text-slate-500">{l.partNumber}</div>
                      </td>
                      <td className="text-xs">{l.supplierName}</td>
                      <td>{l.status}</td>
                      <td className="space-x-2">
                        {l.status !== 'Moderated' ? (
                          <button
                            type="button"
                            onClick={() => handleListingModerate(l.id, 'Moderated')}
                            className="rounded border border-red-300 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-800"
                          >
                            Suspend / Moderate
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleListingModerate(l.id, 'Active')}
                            className="rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-900"
                          >
                            Restore Active
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        /* Immutable Audit Trail (FR-16) */
        <section className="mt-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <History className="h-5 w-5 text-blue-700" aria-hidden="true" />
              Platform Audit Events
            </h2>
            <select
              aria-label="Filter audit events by entity"
              value={auditEntityFilter}
              onChange={(e) => setAuditEntityFilter(e.target.value)}
              className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold"
            >
              <option value="">All Entities</option>
              <option value="Organisation">Organisation</option>
              <option value="Listing">Listing</option>
              <option value="Request">Request</option>
              <option value="Enquiry">Enquiry</option>
              <option value="Reservation">Reservation</option>
              <option value="Transaction">Transaction</option>
              <option value="Report">Report</option>
              <option value="User">User</option>
            </select>
          </div>

          <div tabIndex={0} role="region" aria-label="Audit trail table" className="table-wrapper">
            <table className="msp-table">
              <thead>
                <tr>
                  <th scope="col">Timestamp</th>
                  <th scope="col">Actor</th>
                  <th scope="col">Entity</th>
                  <th scope="col">Action</th>
                  <th scope="col">Before / After Summary</th>
                </tr>
              </thead>
              <tbody>
                {auditEvents.map((ev) => (
                  <tr key={ev.id}>
                    <td className="whitespace-nowrap text-xs text-slate-600">
                      {new Date(ev.timestamp).toLocaleString()}
                    </td>
                    <td className="text-xs font-semibold text-slate-900">{ev.actorName}</td>
                    <td className="text-xs">
                      <span className="font-semibold">{ev.entityType}</span>{' '}
                      <code className="text-slate-500">{ev.entityId}</code>
                    </td>
                    <td className="font-mono text-xs font-bold text-blue-800">{ev.action}</td>
                    <td className="max-w-md text-[11px] text-slate-600">
                      {Object.keys(ev.beforeSummary || {}).length > 0 && (
                        <div>
                          <strong>Before:</strong> <code>{JSON.stringify(ev.beforeSummary)}</code>
                        </div>
                      )}
                      {Object.keys(ev.afterSummary || {}).length > 0 && (
                        <div>
                          <strong>After:</strong> <code>{JSON.stringify(ev.afterSummary)}</code>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
