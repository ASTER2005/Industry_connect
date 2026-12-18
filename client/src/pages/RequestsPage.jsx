import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, PlusCircle, ArrowLeft, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch, formatRelativeTime } from '../lib/api.js';
import { MatchTypeBadge, ConditionBadge, VerificationBadge } from '../components/TrustBadges.jsx';

export function RequestsListPage() {
  const { isBuyer } = useAuth();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/requests?scope=mine')
      .then((d) => setRequests(d.requests || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Spare-Part Requests</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track normal and urgent line-down requests and review automatically matched nearby suppliers.
          </p>
        </div>
        {isBuyer && (
          <Link
            to="/requests/new"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-bold text-white hover:bg-blue-800"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            New Spare-Part Request
          </Link>
        )}
      </div>

      {loading ? (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading requests...
        </div>
      ) : requests.length === 0 ? (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          You have not submitted any spare-part requests yet.
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {requests.map((r) => (
            <article key={r.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    {(r.urgency === 'Urgent' || r.urgency === 'Critical') ? (
                      <span
                        className={`inline-flex items-center gap-1 rounded px-2.5 py-0.5 text-xs font-bold ${
                          r.urgency === 'Critical' ? 'bg-red-100 text-red-900' : 'bg-amber-100 text-amber-950'
                        }`}
                      >
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> {r.urgency.toUpperCase()}
                      </span>
                    ) : (
                      <span className="rounded bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        Normal
                      </span>
                    )}
                    <span className="rounded bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-900">{r.status}</span>
                    <span className="text-xs text-slate-500">{r.category}</span>
                  </div>
                  <h2 className="mt-2 text-lg font-bold text-slate-900">
                    <Link to={`/requests/${r.id}`} className="hover:text-blue-700 hover:underline">
                      {r.title}
                    </Link>
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Part #: <code>{r.partNumber || 'Not specified'}</code> · Qty: {r.quantity} {r.unit} · Machine:{' '}
                    {r.machineModel || 'N/A'} · Created {formatRelativeTime(r.createdAt)}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="tabular-nums text-lg font-extrabold text-emerald-700">{r.matchCount}</div>
                    <div className="text-[11px] text-slate-500">Matched Listings</div>
                  </div>
                  <Link
                    to={`/requests/${r.id}`}
                    className="inline-flex min-h-10 items-center gap-1 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    View Matches <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export function CreateRequestPage() {
  const { meta, organisation, announce } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    title: '',
    category: 'Bearings',
    manufacturer: '',
    partNumber: '',
    machineModel: '',
    quantity: 1,
    unit: 'pcs',
    urgency: 'Urgent',
    requiredBy: '',
    pinCode: organisation?.pinCode || '560058',
    industrialArea: organisation?.industrialArea || 'Peenya Industrial Area Phase 1-3',
    notes: '',
  });
  const [specs, setSpecs] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const criticalKeys = meta.categoryCriticalAttributes?.[form.category] || [];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await apiFetch('/requests', {
        method: 'POST',
        body: {
          ...form,
          quantity: Number(form.quantity),
          specifications: specs,
        },
      });
      announce(
        `Request created! Found ${data.matches?.length || 0} candidate match(es)${
          data.suppliersAlerted ? ` and alerted ${data.suppliersAlerted} supplier(s)` : ''
        }.`,
        'success'
      );
      navigate(`/requests/${data.request.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link to="/requests" className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Requests
      </Link>

      <div className="mt-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <h1 className="text-xl font-bold text-slate-900">Create Spare-Part Request</h1>
        <p className="mt-1 text-sm text-slate-600">
          Urgent requests automatically evaluate public and private <strong>Request-Only</strong> supplier stock and alert
          matching nearby businesses.
        </p>

        {error && (
          <div role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="req-title" className="block text-sm font-semibold text-slate-800">
                Part Name / Requirement Title *
              </label>
              <input
                id="req-title"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g., Sinamics G120C 7.5 kW VFD"
                className="msp-input mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="req-cat" className="block text-sm font-semibold text-slate-800">
                Category *
              </label>
              <select
                id="req-cat"
                value={form.category}
                onChange={(e) => {
                  setForm({ ...form, category: e.target.value });
                  setSpecs({});
                }}
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                {(meta.categories || []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="req-mfg" className="block text-sm font-semibold text-slate-800">
                Preferred Manufacturer
              </label>
              <input
                id="req-mfg"
                value={form.manufacturer}
                onChange={(e) => setForm({ ...form, manufacturer: e.target.value })}
                placeholder="e.g., Siemens, SKF"
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="req-pn" className="block text-sm font-semibold text-slate-800">
                Manufacturer Part Number
              </label>
              <input
                id="req-pn"
                value={form.partNumber}
                onChange={(e) => setForm({ ...form, partNumber: e.target.value })}
                placeholder="e.g., 6SL3210-1KE21-7AF1"
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="req-machine" className="block text-sm font-semibold text-slate-800">
                Machine / Equipment Model
              </label>
              <input
                id="req-machine"
                value={form.machineModel}
                onChange={(e) => setForm({ ...form, machineModel: e.target.value })}
                placeholder="e.g., CNC Conveyor"
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>

          {criticalKeys.length > 0 && (
            <fieldset className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <legend className="px-1 text-xs font-bold uppercase tracking-wide text-slate-600">
                Critical Technical Attributes ({form.category})
              </legend>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                {criticalKeys.map((k) => (
                  <div key={k}>
                    <label htmlFor={`spec-${k}`} className="block text-xs font-semibold text-slate-700">
                      {k}
                    </label>
                    <input
                      id={`spec-${k}`}
                      value={specs[k] || ''}
                      onChange={(e) => setSpecs({ ...specs, [k]: e.target.value })}
                      className="mt-1 min-h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                    />
                  </div>
                ))}
              </div>
            </fieldset>
          )}

          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label htmlFor="req-qty" className="block text-sm font-semibold text-slate-800">
                Quantity *
              </label>
              <input
                id="req-qty"
                type="number"
                min={1}
                required
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                className="msp-input mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="req-unit" className="block text-sm font-semibold text-slate-800">
                Unit
              </label>
              <select
                id="req-unit"
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                {(meta.units || ['pcs', 'unit', 'set']).map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="req-urg" className="block text-sm font-semibold text-slate-800">
                Urgency *
              </label>
              <select
                id="req-urg"
                value={form.urgency}
                onChange={(e) => setForm({ ...form, urgency: e.target.value })}
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="Critical">Critical (Line Down / Emergency)</option>
                <option value="Urgent">Urgent (Notify Matching Suppliers)</option>
                <option value="Normal">Normal</option>
              </select>
            </div>
            <div>
              <label htmlFor="req-by" className="block text-sm font-semibold text-slate-800">
                Required By
              </label>
              <input
                id="req-by"
                type="datetime-local"
                value={form.requiredBy}
                onChange={(e) => setForm({ ...form, requiredBy: e.target.value })}
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="req-notes" className="block text-sm font-semibold text-slate-800">
              Engineering / Tolerance / Application Notes
            </label>
            <textarea
              id="req-notes"
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Describe failure context, shaft/mounting tolerances, or whether surplus/refurbished units are acceptable."
              className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="min-h-11 w-full rounded-lg bg-[#1d4ed8] px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60"
          >
            {busy ? 'Submitting & Finding Matches...' : 'Submit Spare-Part Request'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function RequestDetailPage() {
  const { id } = useParams();
  const { announce } = useAuth();
  const navigate = useNavigate();
  const [request, setRequest] = useState(null);
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sendingFor, setSendingFor] = useState(null);

  useEffect(() => {
    apiFetch(`/requests/${id}`)
      .then((d) => {
        setRequest(d.request);
        setMatches(d.matches || []);
      })
      .finally(() => setLoading(false));
  }, [id]);

  const quickEnquire = async (match) => {
    setSendingFor(match.listingId);
    try {
      const data = await apiFetch('/enquiries', {
        method: 'POST',
        body: {
          listingId: match.listingId,
          requestId: request.id,
          requestedQuantity: Math.min(request.quantity, match.availableQuantity),
          urgency: request.urgency,
          requiredBy: request.requiredBy,
          message: `Matched against our ${request.urgency} request "${request.title}". Please confirm availability and terms.`,
        },
      });
      announce('Enquiry sent from request match.', 'success');
      navigate(`/enquiries/${data.enquiry.id}`);
    } catch (err) {
      announce(err.message, 'error');
    } finally {
      setSendingFor(null);
    }
  };

  if (loading) {
    return <div className="mx-auto max-w-5xl px-4 py-12 text-center text-sm text-slate-500">Loading request...</div>;
  }
  if (!request) {
    return <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-red-700">Request not found.</div>;
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link to="/requests" className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Requests
      </Link>

      <section className="mt-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          {request.urgency === 'Urgent' && (
            <span className="rounded bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-950">URGENT REQUEST</span>
          )}
          <span className="rounded bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-900">{request.status}</span>
          <span className="text-xs text-slate-500">{request.category}</span>
        </div>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">{request.title}</h1>
        <p className="mt-1 text-sm text-slate-600">
          Qty: <strong>{request.quantity} {request.unit}</strong> · Part #: <code>{request.partNumber || 'Unknown'}</code> ·
          Manufacturer: {request.manufacturer || 'Any'} · Machine: {request.machineModel || 'N/A'}
        </p>
        {request.notes && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{request.notes}</p>}
      </section>

      <section className="mt-6">
        <h2 className="text-lg font-bold text-slate-900">
          Ranked Candidate Matches ({matches.length})
        </h2>
        <p className="mt-0.5 text-xs text-slate-600">
          Exact identifier matches appear first. Suggested matches require technical verification before ordering.
        </p>

        {matches.length === 0 ? (
          <div className="mt-3 rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
            No matching inventory found yet. Opted-in alerts will notify you when a supplier adds or updates matching
            stock.
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {matches.map((m) => (
              <div key={m.listingId} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <MatchTypeBadge matchKind={m.matchKind} matchConfidence={m.matchConfidence} />
                      <ConditionBadge condition={m.condition} />
                      <VerificationBadge status={m.supplierVerificationStatus} />
                      {m.visibility === 'Request-Only' && (
                        <span className="rounded bg-purple-100 px-2 py-0.5 text-[11px] font-bold text-purple-900">
                          Private Contingency Stock Matched
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{m.title}</h3>
                    <div className="text-xs text-slate-600">
                      Brand: <strong>{m.manufacturer}</strong> · Part #: <code>{m.partNumber}</code> · Available:{' '}
                      <strong className="text-emerald-700">
                        {m.availableQuantity} {m.unit}
                      </strong>{' '}
                      · {m.supplierName} ({m.supplierArea})
                      {m.distanceKm !== null ? ` · ~${m.distanceKm} km` : ''}
                    </div>
                    {m.matchReasons?.length > 0 && (
                      <div className="text-xs text-slate-500">Signals: {m.matchReasons.join(' · ')}</div>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={sendingFor === m.listingId}
                      onClick={() => quickEnquire(m)}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#1d4ed8] px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      {sendingFor === m.listingId ? 'Sending...' : 'Send Enquiry'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
