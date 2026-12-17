import React from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  FileCheck2,
  AlertTriangle,
  Clock,
  CheckCircle2,
  HelpCircle,
} from 'lucide-react';
import { formatRelativeTime } from '../lib/api.js';

export function VerificationBadge({ status, verifiedAt }) {
  const styles = {
    Verified: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    'Under Review': 'bg-amber-50 text-amber-900 border-amber-200',
    Unverified: 'bg-slate-100 text-slate-700 border-slate-300',
    Rejected: 'bg-red-50 text-red-800 border-red-200',
  };
  const Icon = status === 'Verified' ? ShieldCheck : ShieldAlert;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        styles[status] || styles.Unverified
      }`}
      title={verifiedAt ? `Reviewed on ${new Date(verifiedAt).toLocaleDateString()}` : 'Business identity status'}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Business: {status || 'Unverified'}</span>
    </span>
  );
}

export function ConditionBadge({ condition }) {
  const styles = {
    New: 'bg-blue-50 text-blue-900 border-blue-200',
    'Surplus/Unused': 'bg-teal-50 text-teal-900 border-teal-200',
    'Refurbished/Repaired': 'bg-indigo-50 text-indigo-900 border-indigo-200',
    Used: 'bg-amber-50 text-amber-900 border-amber-200',
    Unknown: 'bg-slate-100 text-slate-700 border-slate-300',
  };
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold ${
        styles[condition] || styles.Unknown
      }`}
    >
      Condition: {condition}
    </span>
  );
}

export function EvidenceBadge({ status }) {
  if (status === 'Evidence Reviewed') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">
        <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
        Product Evidence Reviewed
      </span>
    );
  }
  if (status === 'Evidence Uploaded') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-900">
        <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
        Product Evidence Uploaded
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
      <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
      No Provenance Docs
    </span>
  );
}

export function MatchTypeBadge({ matchKind, matchConfidence }) {
  const isExact = matchKind === 'Exact Identifier Match';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        isExact
          ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
          : 'border-amber-300 bg-amber-50 text-amber-950'
      }`}
    >
      {isExact ? (
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      <span>
        {isExact ? 'Exact Identifier Match' : 'Suggested Match (Verify Fit)'}
        {matchConfidence ? ` · ${matchConfidence}` : ''}
      </span>
    </span>
  );
}

export function StockFreshnessBadge({ stockConfirmedAt, isStale }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium ${
        isStale
          ? 'border-amber-300 bg-amber-50 text-amber-950'
          : 'border-slate-200 bg-slate-50 text-slate-700'
      }`}
    >
      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
      <span>
        {isStale
          ? `Needs Reconfirmation (${formatRelativeTime(stockConfirmedAt)})`
          : `Stock confirmed ${formatRelativeTime(stockConfirmedAt)}`}
      </span>
    </span>
  );
}

export function SafetyCriticalNotice({ isSafetyCritical }) {
  if (!isSafetyCritical) return null;
  return (
    <div className="rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-950">
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
        <div>
          <p className="font-bold">Safety-Critical Component — Qualified Inspection Required</p>
          <p className="mt-0.5 text-red-900">
            This part is flagged for safety-critical systems. Listing or search matching does NOT constitute
            engineering approval or authenticity certification. Require OEM/batch evidence and buyer-side qualified
            engineer inspection before installation.
          </p>
        </div>
      </div>
    </div>
  );
}
