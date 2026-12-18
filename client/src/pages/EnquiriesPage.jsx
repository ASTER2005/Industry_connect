import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  CheckCircle2,
  MapPin,
  MessageSquare,
  AlertTriangle,
  Truck,
  XCircle,
  Flag,
  Star,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch, formatCountdown, formatRelativeTime } from '../lib/api.js';
import ModalDialog from '../components/ModalDialog.jsx';
import SupplierActionsPanel from '../components/SupplierActionsPanel.jsx';

const STEP_ORDER = [
  'Enquiry Sent',
  'Supplier Responded',
  'Reserved',
  'Ready for Pickup/Dispatch',
  'Completed',
];

export function EnquiriesListPage() {
  const { isBuyer, isSupplier } = useAuth();
  const [roleFilter, setRoleFilter] = useState('all');
  const [enquiries, setEnquiries] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch(`/enquiries?role=${roleFilter}`)
      .then((d) => setEnquiries(d.enquiries || []))
      .finally(() => setLoading(false));
  }, [roleFilter]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Enquiries, Reservations &amp; Orders</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track supplier confirmations, timed stock holds, pickup readiness, and transaction history.
          </p>
        </div>

        <div className="flex rounded-lg border border-slate-300 bg-white p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setRoleFilter('all')}
            className={`rounded-md px-3 py-1.5 ${roleFilter === 'all' ? 'bg-slate-900 text-white' : 'text-slate-700'}`}
          >
            All
          </button>
          {isBuyer && (
            <button
              type="button"
              onClick={() => setRoleFilter('buyer')}
              className={`rounded-md px-3 py-1.5 ${roleFilter === 'buyer' ? 'bg-slate-900 text-white' : 'text-slate-700'}`}
            >
              As Buyer
            </button>
          )}
          {isSupplier && (
            <button
              type="button"
              onClick={() => setRoleFilter('supplier')}
              className={`rounded-md px-3 py-1.5 ${roleFilter === 'supplier' ? 'bg-slate-900 text-white' : 'text-slate-700'}`}
            >
              As Supplier
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading enquiries...
        </div>
      ) : enquiries.length === 0 ? (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No enquiries found.
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {enquiries.map((enq) => (
            <Link
              key={enq.id}
              to={`/enquiries/${enq.id}`}
              className="block rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-blue-400"
            >
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    {(enq.urgency === 'Urgent' || enq.urgency === 'Critical') && (
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                          enq.urgency === 'Critical' ? 'bg-red-100 text-red-900' : 'bg-amber-100 text-amber-950'
                        }`}
                      >
                        {enq.urgency.toUpperCase()}
                      </span>
                    )}
                    <span
                      className={`rounded px-2.5 py-0.5 text-xs font-bold ${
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
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        Hold: {formatCountdown(enq.reservation.expiresAt)}
                      </span>
                    )}
                  </div>
                  <h2 className="mt-1.5 text-base font-bold text-slate-900">{enq.listing?.title}</h2>
                  <p className="text-xs text-slate-600">
                    Buyer: <strong>{enq.buyerOrganisation?.displayName}</strong> → Supplier:{' '}
                    <strong>{enq.supplierOrganisation?.displayName}</strong> · Qty:{' '}
                    {enq.confirmedQuantity ?? enq.requestedQuantity} {enq.listing?.unit}
                  </p>
                </div>

                <div className="text-right text-xs text-slate-500">
                  <div>Updated {formatRelativeTime(enq.updatedAt)}</div>
                  <div className="mt-1 font-bold text-blue-700">Open Thread &amp; Actions →</div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function EnquiryDetailPage() {
  const { id } = useParams();
  const { organisation, meta, announce } = useAuth();
  const [enquiry, setEnquiry] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [chatText, setChatText] = useState('');
  const [busy, setBusy] = useState(false);

  const [acceptOpen, setAcceptOpen] = useState(false);
  const [clarifyOpen, setClarifyOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [readyOpen, setReadyOpen] = useState(false);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);

  const [acceptForm, setAcceptForm] = useState({
    confirmedQuantity: 1,
    confirmedCondition: 'New',
    confirmedPrice: '',
    confirmedPriceBasis: 'Fixed',
    fulfilmentOption: 'Pickup at Supplier Premises',
    confirmedTerms: '',
    reservationHours: 24,
    responseMessage: '',
  });
  const [actionText, setActionText] = useState('');
  const [disputeForm, setDisputeForm] = useState({
    reason: 'Pricing / Terms Dispute',
    severity: 'High',
    description: '',
  });
  const [reviewForm, setReviewForm] = useState({
    rating: 5,
    matchUsefulness: 5,
    stockAccuracy: 5,
    conditionAccuracy: 5,
    communicationScore: 5,
    comment: '',
  });

  const load = useCallback(async () => {
    try {
      const data = await apiFetch(`/enquiries/${id}`);
      setEnquiry(data.enquiry);
      setMessages(data.messages || []);
      if (data.enquiry?.listing) {
        setAcceptForm((prev) => ({
          ...prev,
          confirmedQuantity: Math.min(data.enquiry.requestedQuantity, Math.max(1, data.enquiry.listing.availableQuantity)),
          confirmedCondition: data.enquiry.listing.condition || 'New',
          confirmedPrice: data.enquiry.listing.price ?? '',
          confirmedPriceBasis: data.enquiry.listing.priceBasis || 'Fixed',
        }));
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return <div className="mx-auto max-w-5xl px-4 py-12 text-center text-sm text-slate-500">Loading enquiry...</div>;
  }
  if (!enquiry) {
    return <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-red-700">Enquiry not found.</div>;
  }

  const isSupplier = organisation?.id === enquiry.supplierOrganisationId;
  const isBuyer = organisation?.id === enquiry.buyerOrganisationId;
  const activeStepIdx = STEP_ORDER.indexOf(enquiry.status);
  const canSupplierRespond =
    isSupplier && ['Enquiry Sent', 'Supplier Responded', 'Clarification Requested'].includes(enquiry.status);
  const canMarkReady = isSupplier && ['Reserved', 'Accepted'].includes(enquiry.status);
  const canComplete = isBuyer && ['Reserved', 'Accepted', 'Ready for Pickup/Dispatch'].includes(enquiry.status);
  const canCancel = !['Completed', 'Cancelled', 'Rejected'].includes(enquiry.status);
  const canReview =
    isBuyer &&
    !enquiry.review &&
    ['Reserved', 'Ready for Pickup/Dispatch', 'Completed'].includes(enquiry.status);

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    setBusy(true);
    try {
      await apiFetch(`/enquiries/${id}/messages`, { method: 'POST', body: { body: chatText } });
      setChatText('');
      await load();
    } catch (err) {
      announce(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAccept = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch(`/enquiries/${id}/respond`, {
        method: 'POST',
        body: {
          action: 'accept',
          ...acceptForm,
          confirmedQuantity: Number(acceptForm.confirmedQuantity),
          confirmedPrice: acceptForm.confirmedPrice === '' ? null : Number(acceptForm.confirmedPrice),
          reservationHours: Number(acceptForm.reservationHours),
        },
      });
      setAcceptOpen(false);
      announce('Enquiry accepted & stock atomically reserved!', 'success');
      await load();
    } catch (err) {
      announce(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSimpleRespond = async (action, closeFn) => {
    setBusy(true);
    try {
      await apiFetch(`/enquiries/${id}/respond`, {
        method: 'POST',
        body: { action, responseMessage: actionText },
      });
      closeFn(false);
      setActionText('');
      announce(action === 'clarify' ? 'Clarification requested.' : 'Enquiry declined.', 'info');
      await load();
    } catch (err) {
      announce(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleMarkReady = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch(`/enquiries/${id}/ready`, {
        method: 'POST',
        body: { pickupDispatchNotes: actionText || 'Ready at dispatch desk.' },
      });
      setReadyOpen(false);
      setActionText('');
      announce('Marked Ready for Pickup / Dispatch.', 'success');
      await load();
    } catch (err) {
      announce(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleComplete = async () => {
    setBusy(true);
    try {
      await apiFetch(`/enquiries/${id}/complete`, {
        method: 'POST',
        body: { completionEvidence: 'Buyer confirmed physical receipt and inspection.' },
      });
      announce('Transaction marked Completed! Stock inventory updated.', 'success');
      await load();
    } catch (err) {
      announce(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    setBusy(true);
    try {
      await apiFetch(`/enquiries/${id}/cancel`, {
        method: 'POST',
        body: { reason: `Cancelled by ${organisation.displayName}` },
      });
      announce('Enquiry cancelled and any reserved stock released.', 'info');
      await load();
    } catch (err) {
      announce(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDispute = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch(`/enquiries/${id}/dispute`, { method: 'POST', body: disputeForm });
      setDisputeOpen(false);
      announce('Dispute reported to platform administrators.', 'warning');
      await load();
    } catch (err) {
      announce(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleReview = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch(`/enquiries/${id}/review`, { method: 'POST', body: reviewForm });
      setReviewOpen(false);
      announce('Transaction feedback submitted!', 'success');
      await load();
    } catch (err) {
      announce(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link to="/enquiries" className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Enquiries
      </Link>

      {/* Status Header & Stepper */}
      <section className="mt-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {(enquiry.urgency === 'Urgent' || enquiry.urgency === 'Critical') && (
                <span
                  className={`rounded px-2.5 py-0.5 text-xs font-bold ${
                    enquiry.urgency === 'Critical' ? 'bg-red-100 text-red-900' : 'bg-amber-100 text-amber-950'
                  }`}
                >
                  {enquiry.urgency.toUpperCase()}
                </span>
              )}
              <span className="rounded bg-slate-900 px-2.5 py-0.5 text-xs font-bold text-white">{enquiry.status}</span>
              <span className="font-mono text-xs text-slate-500">{enquiry.id}</span>
            </div>
            <h1 className="mt-2 text-xl font-bold text-slate-900">
              <Link to={`/parts/${enquiry.listingId}`} className="hover:text-blue-700 hover:underline">
                {enquiry.listing?.title}
              </Link>
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Part #: <code>{enquiry.listing?.partNumber}</code> · Requested:{' '}
              <strong>
                {enquiry.requestedQuantity} {enquiry.listing?.unit}
              </strong>
              {enquiry.confirmedQuantity && (
                <>
                  {' '}
                  · Confirmed:{' '}
                  <strong className="text-emerald-700">
                    {enquiry.confirmedQuantity} {enquiry.listing?.unit}
                  </strong>
                </>
              )}
            </p>
          </div>

          {enquiry.reservation && (
            <div
              className={`rounded-lg border px-4 py-2.5 text-xs ${
                enquiry.reservation.status === 'Active'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                  : 'border-slate-300 bg-slate-50 text-slate-700'
              }`}
            >
              <div className="font-bold">Reservation: {enquiry.reservation.status}</div>
              <div className="tabular-nums mt-0.5">
                Held Qty: {enquiry.reservation.quantity} {enquiry.listing?.unit}
                {enquiry.reservation.status === 'Active' && ` · ${formatCountdown(enquiry.reservation.expiresAt)}`}
              </div>
            </div>
          )}
        </div>

        {/* Status Timeline */}
        <ol className="mt-5 grid gap-2 sm:grid-cols-5" aria-label="Order status history">
          {STEP_ORDER.map((step, idx) => {
            const reached = activeStepIdx >= idx;
            return (
              <li
                key={step}
                className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                  reached
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                    : 'border-slate-200 bg-slate-50 text-slate-500'
                }`}
              >
                <span className="mr-1">{idx + 1}.</span>
                {step}
              </li>
            );
          })}
        </ol>

        {/* Role Action Bar */}
        <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-4">
          {canSupplierRespond && (
            <>
              <button
                type="button"
                onClick={() => setAcceptOpen(true)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Confirm Stock &amp; Accept (Reserve)
              </button>
              <button
                type="button"
                onClick={() => setClarifyOpen(true)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                Request Clarification
              </button>
              <button
                type="button"
                onClick={() => setRejectOpen(true)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3.5 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
              >
                Decline
              </button>
            </>
          )}

          {canMarkReady && (
            <button
              type="button"
              onClick={() => setReadyOpen(true)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-bold text-white hover:bg-blue-800"
            >
              <Truck className="h-4 w-4" aria-hidden="true" />
              Mark Ready for Pickup / Dispatch
            </button>
          )}

          {canComplete && (
            <button
              type="button"
              disabled={busy}
              onClick={handleComplete}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Confirm Receipt &amp; Complete
            </button>
          )}

          {canReview && (
            <button
              type="button"
              onClick={() => setReviewOpen(true)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
            >
              <Star className="h-4 w-4" aria-hidden="true" />
              Leave Feedback
            </button>
          )}

          {canCancel && (
            <button
              type="button"
              disabled={busy}
              onClick={handleCancel}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <XCircle className="h-4 w-4" aria-hidden="true" />
              Cancel &amp; Release Stock
            </button>
          )}

          {!['Disputed', 'Rejected', 'Cancelled'].includes(enquiry.status) && (
            <button
              type="button"
              onClick={() => setDisputeOpen(true)}
              className="ml-auto inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-800 hover:bg-red-100"
            >
              <Flag className="h-3.5 w-3.5" aria-hidden="true" />
              Report Problem / Dispute
            </button>
          )}
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {/* Message Thread */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <MessageSquare className="h-5 w-5 text-blue-700" aria-hidden="true" />
            Enquiry Communication Thread
          </h2>

          <ul className="mt-4 max-h-[28rem] space-y-3 overflow-y-auto pr-1">
            {messages.map((m) => {
              const mine = m.senderOrganisationId === organisation?.id;
              return (
                <li
                  key={m.id}
                  className={`rounded-lg border p-3.5 text-sm ${
                    m.messageType === 'acceptance'
                      ? 'border-emerald-300 bg-emerald-50'
                      : m.messageType === 'system' || m.messageType === 'rejection'
                      ? 'border-amber-200 bg-amber-50'
                      : mine
                      ? 'border-blue-200 bg-blue-50/60'
                      : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span className="font-bold text-slate-900">
                      {m.senderName} ({m.senderOrgName})
                    </span>
                    <span>{formatRelativeTime(m.createdAt)}</span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-slate-800">{m.body}</p>
                </li>
              );
            })}
          </ul>

          <form onSubmit={sendMessage} className="mt-4 flex gap-2 border-t border-slate-100 pt-4">
            <label htmlFor="chat-msg" className="visually-hidden">
              Message
            </label>
            <input
              id="chat-msg"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Ask about tolerances, pickup timing, batch label, or dispatch..."
              className="min-h-11 flex-1 rounded-lg border border-slate-300 px-3 text-sm"
            />
            <button
              type="submit"
              disabled={busy || !chatText.trim()}
              className="min-h-11 rounded-lg bg-[#1d4ed8] px-4 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              Send
            </button>
          </form>
        </section>

        {/* Party & Address Disclosure Sidebar */}
        <aside className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">Buyer &amp; Supplier Details</h2>

            <div className="mt-3 space-y-3 text-xs">
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="font-bold text-slate-900">Buyer: {enquiry.buyerOrganisation?.displayName}</div>
                <div className="text-slate-600">
                  {enquiry.buyerOrganisation?.industrialArea} (PIN {enquiry.buyerOrganisation?.pinCode})
                </div>
                {enquiry.buyerOrganisation?.address && (
                  <div className="mt-1.5 text-slate-800">
                    <strong>Contact:</strong> {enquiry.buyerOrganisation.contactPerson} ·{' '}
                    {enquiry.buyerOrganisation.phone}
                    <br />
                    <strong>Address:</strong> {enquiry.buyerOrganisation.address}
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                <div>
                  <div className="font-bold text-slate-900">Supplier: {enquiry.supplierOrganisation?.displayName}</div>
                  {enquiry.addressDisclosed && enquiry.supplierOrganisation?.address && (
                    <div className="mt-1 rounded bg-emerald-50 p-2 text-emerald-950">
                      <div className="flex items-center gap-1 font-bold">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> Disclosed Contact
                      </div>
                      <p className="mt-0.5">
                        {enquiry.supplierOrganisation.contactPerson} · {enquiry.supplierOrganisation.phone}
                      </p>
                    </div>
                  )}
                </div>
                <SupplierActionsPanel supplier={enquiry.supplierOrganisation} />
              </div>
            </div>
          </div>

          {enquiry.transaction && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs text-xs">
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">Agreed Commercial Terms</h2>
              <dl className="mt-2.5 space-y-1.5">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Quantity:</dt>
                  <dd className="font-bold">{enquiry.transaction.agreedQuantity} {enquiry.listing?.unit}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Unit Price:</dt>
                  <dd className="font-bold">
                    {enquiry.transaction.agreedPrice !== null
                      ? `₹${enquiry.transaction.agreedPrice}`
                      : 'Quote / Agreed offline'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Fulfilment Status:</dt>
                  <dd className="font-bold">{enquiry.transaction.fulfilmentStatus}</dd>
                </div>
                {enquiry.transaction.fulfilmentOption && (
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Fulfilment Option:</dt>
                    <dd className="font-semibold">{enquiry.transaction.fulfilmentOption}</dd>
                  </div>
                )}
                {enquiry.transaction.agreedTerms && (
                  <div className="border-t border-slate-100 pt-1.5 text-slate-700">
                    <strong>Terms:</strong> {enquiry.transaction.agreedTerms}
                  </div>
                )}
                {enquiry.transaction.pickupDispatchNotes && (
                  <div className="text-slate-700">
                    <strong>Pickup Note:</strong> {enquiry.transaction.pickupDispatchNotes}
                  </div>
                )}
              </dl>
            </div>
          )}
        </aside>
      </div>

      {/* Supplier Explicit Confirmation & Reserve Modal (FR-10, FR-12) */}
      <ModalDialog
        open={acceptOpen}
        onClose={() => setAcceptOpen(false)}
        title="Confirm Stock, Condition & Price to Reserve"
      >
        <form onSubmit={handleAccept} className="space-y-4">
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>
              Accepting creates an atomic stock reservation and discloses your exact pickup address to the buyer.
              Available unreserved stock: <strong>{enquiry.listing?.availableQuantity} {enquiry.listing?.unit}</strong>.
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="acc-qty" className="block text-sm font-semibold text-slate-800">
                Confirmed Quantity *
              </label>
              <input
                id="acc-qty"
                type="number"
                min={1}
                max={enquiry.listing?.availableQuantity || 1}
                required
                value={acceptForm.confirmedQuantity}
                onChange={(e) => setAcceptForm({ ...acceptForm, confirmedQuantity: e.target.value })}
                className="msp-input mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="acc-cond" className="block text-sm font-semibold text-slate-800">
                Confirmed Condition *
              </label>
              <select
                id="acc-cond"
                value={acceptForm.confirmedCondition}
                onChange={(e) => setAcceptForm({ ...acceptForm, confirmedCondition: e.target.value })}
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                {(meta.conditions || []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="acc-basis" className="block text-sm font-semibold text-slate-800">
                Price Basis *
              </label>
              <select
                id="acc-basis"
                value={acceptForm.confirmedPriceBasis}
                onChange={(e) => setAcceptForm({ ...acceptForm, confirmedPriceBasis: e.target.value })}
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                {(meta.priceBases || ['Fixed', 'Negotiable', 'Quote on request']).map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="acc-price" className="block text-sm font-semibold text-slate-800">
                Confirmed Unit Price (₹)
              </label>
              <input
                id="acc-price"
                type="number"
                min={0}
                required={acceptForm.confirmedPriceBasis !== 'Quote on request'}
                value={acceptForm.confirmedPrice}
                onChange={(e) => setAcceptForm({ ...acceptForm, confirmedPrice: e.target.value })}
                className="msp-input mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="acc-hrs" className="block text-sm font-semibold text-slate-800">
                Hold Duration (Hours) *
              </label>
              <input
                id="acc-hrs"
                type="number"
                min={1}
                max={168}
                required
                value={acceptForm.reservationHours}
                onChange={(e) => setAcceptForm({ ...acceptForm, reservationHours: e.target.value })}
                className="msp-input mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="acc-fulfil" className="block text-sm font-semibold text-slate-800">
              Fulfilment Option *
            </label>
            <select
              id="acc-fulfil"
              value={acceptForm.fulfilmentOption}
              onChange={(e) => setAcceptForm({ ...acceptForm, fulfilmentOption: e.target.value })}
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              {(meta.fulfilmentOptions || [
                'Pickup at Supplier Premises',
                'Local Courier (Buyer Arranged)',
                'Supplier Local Dispatch',
                'Counter Inspection & Cash/UPI/NEFT',
              ]).map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="acc-terms" className="block text-sm font-semibold text-slate-800">
              Pickup / Tax / Payment Terms
            </label>
            <input
              id="acc-terms"
              value={acceptForm.confirmedTerms}
              onChange={(e) => setAcceptForm({ ...acceptForm, confirmedTerms: e.target.value })}
              placeholder="e.g., 18% GST extra; counter pickup before 6 PM"
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAcceptOpen(false)}
              className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-10 rounded-lg bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800"
            >
              {busy ? 'Reserving...' : 'Confirm & Reserve Stock'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Clarify Modal */}
      <ModalDialog open={clarifyOpen} onClose={() => setClarifyOpen(false)} title="Request Clarification from Buyer">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSimpleRespond('clarify', setClarifyOpen);
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="clr-txt" className="block text-sm font-semibold text-slate-800">
              Clarification Question *
            </label>
            <textarea
              id="clr-txt"
              rows={3}
              required
              value={actionText}
              onChange={(e) => setActionText(e.target.value)}
              className="msp-input mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setClarifyOpen(false)} className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="min-h-10 rounded-lg bg-[#1d4ed8] px-4 text-sm font-bold text-white">
              Send Clarification Request
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Reject Modal */}
      <ModalDialog open={rejectOpen} onClose={() => setRejectOpen(false)} title="Decline Enquiry">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSimpleRespond('reject', setRejectOpen);
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="rej-txt" className="block text-sm font-semibold text-slate-800">
              Reason for Declining *
            </label>
            <textarea
              id="rej-txt"
              rows={3}
              required
              value={actionText}
              onChange={(e) => setActionText(e.target.value)}
              placeholder="e.g., Physical shelf count was exhausted earlier today."
              className="msp-input mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRejectOpen(false)} className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="min-h-10 rounded-lg bg-red-700 px-4 text-sm font-bold text-white">
              Decline Enquiry
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Ready Modal */}
      <ModalDialog open={readyOpen} onClose={() => setReadyOpen(false)} title="Mark Ready for Pickup / Dispatch">
        <form onSubmit={handleMarkReady} className="space-y-4">
          <div>
            <label htmlFor="rdy-txt" className="block text-sm font-semibold text-slate-800">
              Gate / Dispatch Counter Instructions
            </label>
            <textarea
              id="rdy-txt"
              rows={3}
              value={actionText}
              onChange={(e) => setActionText(e.target.value)}
              placeholder="e.g., Packed at Security Gate 2; ask for Mr. Suresh."
              className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReadyOpen(false)} className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="min-h-10 rounded-lg bg-[#1d4ed8] px-4 text-sm font-bold text-white">
              Confirm Ready
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Dispute Modal */}
      <ModalDialog open={disputeOpen} onClose={() => setDisputeOpen(false)} title="Report Problem or Dispute">
        <form onSubmit={handleDispute} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="dsp-reason" className="block text-sm font-semibold text-slate-800">
                Issue Type
              </label>
              <select
                id="dsp-reason"
                value={disputeForm.reason}
                onChange={(e) => setDisputeForm({ ...disputeForm, reason: e.target.value })}
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="Pricing / Terms Dispute">Pricing / Terms Dispute</option>
                <option value="Misrepresented Condition">Misrepresented Condition</option>
                <option value="Suspected Counterfeit">Suspected Counterfeit</option>
                <option value="Stale / Unavailable Stock">Stale / Unavailable Stock</option>
              </select>
            </div>
            <div>
              <label htmlFor="dsp-sev" className="block text-sm font-semibold text-slate-800">
                Severity
              </label>
              <select
                id="dsp-sev"
                value={disputeForm.severity}
                onChange={(e) => setDisputeForm({ ...disputeForm, severity: e.target.value })}
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="dsp-desc" className="block text-sm font-semibold text-slate-800">
              Description *
            </label>
            <textarea
              id="dsp-desc"
              rows={3}
              required
              value={disputeForm.description}
              onChange={(e) => setDisputeForm({ ...disputeForm, description: e.target.value })}
              className="msp-input mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDisputeOpen(false)} className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="min-h-10 rounded-lg bg-red-700 px-4 text-sm font-bold text-white">
              Submit Dispute
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Review Modal */}
      <ModalDialog open={reviewOpen} onClose={() => setReviewOpen(false)} title="Submit Transaction Feedback">
        <form onSubmit={handleReview} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ['rating', 'Overall Rating (1-5)'],
              ['matchUsefulness', 'Match Usefulness (1-5)'],
              ['stockAccuracy', 'Stock Accuracy (1-5)'],
              ['conditionAccuracy', 'Condition Accuracy (1-5)'],
            ].map(([key, label]) => (
              <div key={key}>
                <label htmlFor={`rev-${key}`} className="block text-xs font-semibold text-slate-700">
                  {label}
                </label>
                <select
                  id={`rev-${key}`}
                  value={reviewForm[key]}
                  onChange={(e) => setReviewForm({ ...reviewForm, [key]: Number(e.target.value) })}
                  className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} / 5
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <div>
            <label htmlFor="rev-comment" className="block text-sm font-semibold text-slate-800">
              Comment
            </label>
            <textarea
              id="rev-comment"
              rows={3}
              value={reviewForm.comment}
              onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReviewOpen(false)} className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="min-h-10 rounded-lg bg-amber-500 px-4 text-sm font-bold text-slate-950">
              Submit Review
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
