import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Flag,
  MapPin,
  Send,
  ShieldCheck,
  FileText,
  AlertTriangle,
  Star,
  Lock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch, formatRelativeTime } from '../lib/api.js';
import ModalDialog from '../components/ModalDialog.jsx';
import {
  ConditionBadge,
  EvidenceBadge,
  SafetyCriticalNotice,
  StockFreshnessBadge,
  VerificationBadge,
} from '../components/TrustBadges.jsx';

export default function PartDetailPage() {
  const { id } = useParams();
  const { user, organisation, isBuyer, announce } = useAuth();
  const navigate = useNavigate();

  const [listing, setListing] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [enquiryOpen, setEnquiryOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const [enquiryForm, setEnquiryForm] = useState({
    requestedQuantity: 1,
    urgency: 'Normal',
    requiredBy: '',
    message: '',
  });
  const [reportForm, setReportForm] = useState({
    reason: 'Suspected Counterfeit',
    severity: 'High',
    description: '',
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setLoading(true);
    apiFetch(`/listings/${id}`)
      .then((d) => {
        setListing(d.listing);
        setReviews(d.reviews || []);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  const handleSendEnquiry = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const data = await apiFetch('/enquiries', {
        method: 'POST',
        body: {
          listingId: listing.id,
          requestedQuantity: Number(enquiryForm.requestedQuantity),
          urgency: enquiryForm.urgency,
          requiredBy: enquiryForm.requiredBy,
          message: enquiryForm.message,
        },
      });
      setEnquiryOpen(false);
      announce('Enquiry sent to supplier.', 'success');
      navigate(`/enquiries/${data.enquiry.id}`);
    } catch (err) {
      announce(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReport = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/reports', {
        method: 'POST',
        body: {
          targetType: 'Listing',
          targetId: listing.id,
          ...reportForm,
        },
      });
      setReportOpen(false);
      announce('Report submitted to platform administrators.', 'success');
    } catch (err) {
      announce(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 text-center text-sm text-slate-500">
        Loading part specifications &amp; evidence...
      </div>
    );
  }
  if (error || !listing) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-900">
          <h1 className="text-lg font-bold">Unable to load listing</h1>
          <p className="mt-1 text-sm">{error || 'Listing not found.'}</p>
          <Link to="/search" className="mt-4 inline-block text-sm font-semibold underline">
            Back to Search
          </Link>
        </div>
      </div>
    );
  }

  const isOwnListing = organisation?.id === listing.supplierOrganisationId;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <Link to="/search" className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Search Results
        </Link>

        {user && !isOwnListing && (
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Flag className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
            Report Listing / Suspected Counterfeit
          </button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main Specifications & Mandatory Disclosures */}
        <div className="space-y-6 lg:col-span-2">
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                {listing.category}
              </span>
              <ConditionBadge condition={listing.condition} />
              <StockFreshnessBadge stockConfirmedAt={listing.stockConfirmedAt} isStale={listing.isStale} />
              {listing.visibility === 'Request-Only' && (
                <span className="inline-flex items-center gap-1 rounded border border-purple-200 bg-purple-50 px-2 py-0.5 text-xs font-semibold text-purple-900">
                  <Lock className="h-3 w-3" aria-hidden="true" /> Request-Only Private Stock
                </span>
              )}
            </div>

            <h1 className="mt-3 text-2xl font-bold text-slate-900">{listing.title}</h1>

            <div className="mt-4 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
              <div>
                <div className="text-xs font-semibold uppercase text-slate-500">Manufacturer / Brand</div>
                <div className={`mt-0.5 text-sm font-bold ${listing.isUnknownManufacturer ? 'text-amber-800' : 'text-slate-900'}`}>
                  {listing.manufacturer}
                  {listing.isUnknownManufacturer && ' (Explicitly Marked Unknown)'}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold uppercase text-slate-500">Manufacturer Part Number</div>
                <div className={`mt-0.5 font-mono text-sm font-bold ${listing.isUnknownPartNumber ? 'text-amber-800' : 'text-slate-900'}`}>
                  {listing.partNumber}
                  {listing.isUnknownPartNumber && ' (Explicitly Marked Unknown)'}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold uppercase text-slate-500">Supplier SKU / Cross-References</div>
                <div className="mt-0.5 text-sm text-slate-800">
                  {listing.supplierSku || 'Not specified'}
                  {listing.crossReferences?.length > 0 && ` · Cross-refs: ${listing.crossReferences.join(', ')}`}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold uppercase text-slate-500">Equipment / Machine Context</div>
                <div className="mt-0.5 text-sm text-slate-800">{listing.compatibleMachines || 'Not specified'}</div>
              </div>
            </div>

            <div className="mt-4">
              <SafetyCriticalNotice isSafetyCritical={listing.isSafetyCritical} />
            </div>

            {/* Technical Attributes */}
            <div className="mt-5">
              <h2 className="text-base font-bold text-slate-900">Technical Specifications</h2>
              {Object.keys(listing.specifications || {}).length === 0 ? (
                <p className="mt-1 text-sm text-slate-500">No structured technical attributes entered.</p>
              ) : (
                <dl className="mt-2 grid gap-2 sm:grid-cols-2">
                  {Object.entries(listing.specifications).map(([k, v]) => (
                    <div key={k} className="flex justify-between rounded-md border border-slate-100 bg-slate-50 px-3 py-2 text-sm">
                      <dt className="font-medium text-slate-600">{k}</dt>
                      <dd className="font-semibold text-slate-900">{String(v)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>

            {/* Mandatory Condition & Provenance Disclosures (Section 8.1) */}
            <div className="mt-6 border-t border-slate-200 pt-5">
              <h2 className="text-base font-bold text-slate-900">Mandatory Condition, Defect &amp; Commercial Disclosures</h2>
              <dl className="mt-3 space-y-2.5 text-sm">
                <div className="grid sm:grid-cols-3">
                  <dt className="font-semibold text-slate-600">Warranty / Return Terms</dt>
                  <dd className="sm:col-span-2 text-slate-900">{listing.warrantyTerms || 'None declared'}</dd>
                </div>
                <div className="grid sm:grid-cols-3">
                  <dt className="font-semibold text-slate-600">Known Defects</dt>
                  <dd className="sm:col-span-2 text-slate-900">{listing.knownDefects || 'None declared'}</dd>
                </div>
                <div className="grid sm:grid-cols-3">
                  <dt className="font-semibold text-slate-600">Repair / Reconditioning History</dt>
                  <dd className="sm:col-span-2 text-slate-900">{listing.repairHistory || 'Not applicable / None reported'}</dd>
                </div>
                <div className="grid sm:grid-cols-3">
                  <dt className="font-semibold text-slate-600">Storage &amp; Shelf Limitations</dt>
                  <dd className="sm:col-span-2 text-slate-900">{listing.storageLimitations || 'None specified'}</dd>
                </div>
                <div className="grid sm:grid-cols-3">
                  <dt className="font-semibold text-slate-600">Price &amp; Tax Basis</dt>
                  <dd className="sm:col-span-2 text-slate-900">
                    {listing.priceBasis} · {listing.taxesIncluded ? 'Taxes included' : 'Taxes & delivery extra'}
                    {listing.deliveryNotes ? ` · ${listing.deliveryNotes}` : ''}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Photos */}
            {listing.photos?.length > 0 && (
              <div className="mt-6 border-t border-slate-200 pt-5">
                <h2 className="text-base font-bold text-slate-900">Part &amp; Label Photos</h2>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {listing.photos.map((url, idx) => (
                    <a key={idx} href={url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border border-slate-200">
                      <img src={url} alt={`${listing.title} reference ${idx + 1}`} className="h-32 w-full object-cover" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* 5-Dimension Trust & Evidence Panel (Section 8) */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <ShieldCheck className="h-5 w-5 text-emerald-700" aria-hidden="true" />
              Trust, Authenticity &amp; Compatibility Breakdown
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              This platform facilitates evidence-based assessment; it does not certify authenticity or guarantee
              engineering suitability.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 p-3.5">
                <div className="text-xs font-bold uppercase text-slate-500">1. Business Identity</div>
                <div className="mt-1.5">
                  <VerificationBadge status={listing.supplier?.verificationStatus} verifiedAt={listing.supplier?.verifiedAt} />
                </div>
                <p className="mt-1.5 text-xs text-slate-600">
                  {listing.supplier?.verificationScope || 'Registration details reviewed as of verification date; not a performance guarantee.'}
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 p-3.5">
                <div className="text-xs font-bold uppercase text-slate-500">2. Product Provenance</div>
                <div className="mt-1.5">
                  <EvidenceBadge status={listing.evidenceStatus} />
                </div>
                <ul className="mt-2 space-y-1 text-xs text-slate-700">
                  {(listing.evidenceDocuments || []).map((doc) => (
                    <li key={doc.id} className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1">
                        <FileText className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        {doc.documentType}: {doc.fileName}
                      </span>
                      <span className="font-semibold text-emerald-700">{doc.reviewStatus}</span>
                    </li>
                  ))}
                  {(!listing.evidenceDocuments || listing.evidenceDocuments.length === 0) &&
                    listing.evidenceRefs?.map((ref, i) => <li key={i}>Ref: {ref}</li>)}
                  {!listing.evidenceDocuments?.length && !listing.evidenceRefs?.length && (
                    <li className="text-slate-500">No invoice or test certificate uploaded yet.</li>
                  )}
                </ul>
              </div>

              <div className="rounded-lg border border-slate-200 p-3.5">
                <div className="text-xs font-bold uppercase text-slate-500">3. Stock Accuracy</div>
                <div className="mt-1.5">
                  <StockFreshnessBadge stockConfirmedAt={listing.stockConfirmedAt} isStale={listing.isStale} />
                </div>
                <p className="mt-1.5 text-xs text-slate-600">
                  Supplier-declared stock is NOT live ERP inventory. Supplier must reconfirm exact quantity on acceptance.
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 p-3.5">
                <div className="text-xs font-bold uppercase text-slate-500">4. Technical Compatibility</div>
                <p className="mt-1.5 text-xs text-slate-700">
                  <strong>Buyer &amp; Engineer Confirmation Required:</strong> Listing identifiers and search matches do
                  not constitute engineering approval. Confirm tolerances, voltage, and seals prior to installation.
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Right Action & Supplier Column */}
        <aside className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="tabular-nums text-2xl font-extrabold text-slate-900">
              {listing.price !== null && listing.price !== undefined
                ? `₹${Number(listing.price).toLocaleString('en-IN')}`
                : 'Quote on Request'}
              {listing.price !== null && (
                <span className="ml-1 text-sm font-normal text-slate-500">/ {listing.unit}</span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              {listing.priceBasis} · {listing.taxesIncluded ? 'Taxes included' : 'Taxes & freight extra'}
            </p>

            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Declared Total:</span>
                <span className="tabular-nums font-semibold">
                  {listing.quantity} {listing.unit}
                </span>
              </div>
              <div className="mt-1 flex justify-between">
                <span className="text-slate-600">Active Reservations:</span>
                <span className="tabular-nums font-semibold text-amber-800">
                  {listing.reservedQuantity} {listing.unit}
                </span>
              </div>
              <div className="mt-1 flex justify-between border-t border-slate-200 pt-1.5">
                <span className="font-bold text-slate-800">Available to Reserve:</span>
                <span className="tabular-nums font-bold text-emerald-700">
                  {listing.availableQuantity} {listing.unit}
                </span>
              </div>
            </div>

            <div className="mt-4">
              {!user ? (
                <Link
                  to="/login"
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#1d4ed8] px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800"
                >
                  Sign In to Send Enquiry
                </Link>
              ) : isOwnListing ? (
                <Link
                  to="/inventory"
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-100"
                >
                  Manage in Your Inventory
                </Link>
              ) : isBuyer ? (
                <button
                  type="button"
                  onClick={() => {
                    setEnquiryForm({
                      requestedQuantity: Math.min(1, Math.max(1, listing.availableQuantity)),
                      urgency: 'Normal',
                      requiredBy: '',
                      message: `Enquiring about ${listing.title} (${listing.partNumber}). Please confirm live stock and terms.`,
                    });
                    setEnquiryOpen(true);
                  }}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#1d4ed8] px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Contact Supplier / Send Enquiry
                </button>
              ) : (
                <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  Enable Buyer capability in Business Profile to send procurement enquiries.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">Supplier Profile</h2>
            <div className="mt-2 text-base font-bold text-slate-900">{listing.supplier?.displayName}</div>
            <div className="text-xs text-slate-600">{listing.supplier?.businessType}</div>

            <div className="mt-3 space-y-2 text-xs text-slate-700">
              <div className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                <div>
                  <div>
                    {listing.supplier?.industrialArea} (PIN {listing.supplier?.pinCode})
                  </div>
                  {listing.distanceKm !== null && (
                    <div className="font-semibold text-blue-800">~{listing.distanceKm} km from your business</div>
                  )}
                  {listing.addressDisclosed ? (
                    <div className="mt-1 rounded border border-emerald-200 bg-emerald-50 p-2 text-emerald-950">
                      <strong>Disclosed Address:</strong> {listing.supplier.address}
                      <br />
                      <strong>Contact:</strong> {listing.supplier.contactPerson} ({listing.supplier.phone})
                    </div>
                  ) : (
                    <div className="mt-1 text-slate-500">
                      Exact street address &amp; phone remain private until supplier accepts an enquiry.
                    </div>
                  )}
                </div>
              </div>
              <div>
                <strong>Operating Hours:</strong> {listing.supplier?.operatingHours}
              </div>
              <div>
                <strong>Avg Response:</strong>{' '}
                {listing.supplier?.avgResponseMinutes ? `~${Math.round(listing.supplier.avgResponseMinutes)} min` : 'New'}
                {' · '}
                <strong>Completed Orders:</strong> {listing.supplier?.fulfilledCount || 0}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">
              Transaction-Linked Feedback ({reviews.length})
            </h2>
            {reviews.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No transaction reviews yet.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {reviews.map((rev) => (
                  <li key={rev.id} className="border-b border-slate-100 pb-2.5 last:border-0">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-800">{rev.buyerName}</span>
                      <span className="inline-flex items-center gap-0.5 font-bold text-amber-600">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-hidden="true" />
                        {rev.rating}/5
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{rev.comment}</p>
                    <div className="mt-1 text-[11px] text-slate-400">
                      Match usefulness: {rev.matchUsefulness}/5 · Stock accuracy: {rev.stockAccuracy}/5 ·{' '}
                      {formatRelativeTime(rev.createdAt)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>

      {/* Send Enquiry Modal */}
      <ModalDialog open={enquiryOpen} onClose={() => setEnquiryOpen(false)} title="Send Spare-Part Enquiry">
        <form onSubmit={handleSendEnquiry} className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            <strong>{listing.title}</strong> ({listing.partNumber}) · Available: {listing.availableQuantity}{' '}
            {listing.unit}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="enq-qty" className="block text-sm font-semibold text-slate-800">
                Requested Quantity ({listing.unit}) *
              </label>
              <input
                id="enq-qty"
                type="number"
                min={1}
                required
                value={enquiryForm.requestedQuantity}
                onChange={(e) => setEnquiryForm({ ...enquiryForm, requestedQuantity: e.target.value })}
                className="msp-input mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="enq-urgency" className="block text-sm font-semibold text-slate-800">
                Urgency *
              </label>
              <select
                id="enq-urgency"
                value={enquiryForm.urgency}
                onChange={(e) => setEnquiryForm({ ...enquiryForm, urgency: e.target.value })}
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="Normal">Normal</option>
                <option value="Urgent">Urgent (Line Down / Priority Alert)</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="enq-reqby" className="block text-sm font-semibold text-slate-800">
              Required By (Optional)
            </label>
            <input
              id="enq-reqby"
              type="datetime-local"
              value={enquiryForm.requiredBy}
              onChange={(e) => setEnquiryForm({ ...enquiryForm, requiredBy: e.target.value })}
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="enq-msg" className="block text-sm font-semibold text-slate-800">
              Technical / Pickup Message to Supplier *
            </label>
            <textarea
              id="enq-msg"
              rows={3}
              required
              value={enquiryForm.message}
              onChange={(e) => setEnquiryForm({ ...enquiryForm, message: e.target.value })}
              className="msp-input mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEnquiryOpen(false)}
              className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-10 rounded-lg bg-[#1d4ed8] px-4 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {submitting ? 'Sending...' : 'Send Enquiry'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Report Listing Modal */}
      <ModalDialog open={reportOpen} onClose={() => setReportOpen(false)} title="Report Listing or Safety Issue">
        <form onSubmit={handleReport} className="space-y-4">
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>Reports are reviewed by platform administrators and logged in the immutable audit trail.</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="rep-reason" className="block text-sm font-semibold text-slate-800">
                Reason *
              </label>
              <select
                id="rep-reason"
                value={reportForm.reason}
                onChange={(e) => setReportForm({ ...reportForm, reason: e.target.value })}
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="Suspected Counterfeit">Suspected Counterfeit</option>
                <option value="Unsafe / Safety-Critical Issue">Unsafe / Safety-Critical Issue</option>
                <option value="Misrepresented Condition">Misrepresented Condition</option>
                <option value="Stale / Unavailable Stock">Stale / Unavailable Stock</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label htmlFor="rep-sev" className="block text-sm font-semibold text-slate-800">
                Severity *
              </label>
              <select
                id="rep-sev"
                value={reportForm.severity}
                onChange={(e) => setReportForm({ ...reportForm, severity: e.target.value })}
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical (Safety Risk)</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="rep-desc" className="block text-sm font-semibold text-slate-800">
              Evidence / Details *
            </label>
            <textarea
              id="rep-desc"
              rows={3}
              required
              value={reportForm.description}
              onChange={(e) => setReportForm({ ...reportForm, description: e.target.value })}
              className="msp-input mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReportOpen(false)}
              className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-10 rounded-lg bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
