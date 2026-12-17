import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  ShieldCheck,
  Clock,
  FileSpreadsheet,
  ArrowRight,
  Factory,
  Wrench,
  PackageCheck,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function LandingPage() {
  const { user, meta } = useAuth();
  const [query, setQuery] = useState('');
  const [pinCode, setPinCode] = useState('560058');
  const navigate = useNavigate();

  const handleQuickSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (pinCode) params.set('pinCode', pinCode);
    navigate(`/search?${params.toString()}`);
  };

  return (
    <div className="space-y-12 pb-16">
      {/* Hero & Search */}
      <section className="border-b border-slate-200 bg-gradient-to-br from-[#0f2942] via-[#133554] to-[#1b466d] text-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
          <div className="max-w-3xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-200">
              Pilot Industrial Ecosystem · Peenya &amp; Bengaluru Industrial Clusters
            </p>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
              Find the right, available spare part nearby—before downtime compounds.
            </h1>
            <p className="mt-4 text-base text-slate-200 sm:text-lg">
              The Missing Spare Part connects factories, industrial dealers, and repair workshops across a local
              cluster. Search verified local stock, submit urgent line-down requests, confirm live availability, and
              reserve quantities with full evidence transparency.
            </p>
          </div>

          <search className="mt-8 max-w-4xl">
            <form
              onSubmit={handleQuickSearch}
              className="flex flex-col gap-3 rounded-xl border border-white/15 bg-white p-3 text-slate-900 shadow-xl sm:flex-row sm:items-end"
            >
              <div className="flex-1">
                <label htmlFor="hero-search-q" className="block text-xs font-bold uppercase tracking-wide text-slate-600">
                  Part name, OEM part number, or machine model
                </label>
                <input
                  id="hero-search-q"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="e.g., 6205-2RSH, Parker RE06, Siemens 5.5 kW, Kirloskar pump..."
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
                />
              </div>

              <div className="sm:w-64">
                <label htmlFor="hero-search-pin" className="block text-xs font-bold uppercase tracking-wide text-slate-600">
                  Your industrial area / PIN
                </label>
                <select
                  id="hero-search-pin"
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
                >
                  {(meta.pinAreas || []).map((p) => (
                    <option key={p.pinCode} value={p.pinCode}>
                      {p.pinCode} — {p.area}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#1d4ed8] px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-800"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                Search Stock
              </button>
            </form>
          </search>

          <div className="mt-6 flex flex-wrap items-center gap-3 text-sm">
            {!user ? (
              <>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2.5 font-bold text-slate-950 hover:bg-amber-400"
                >
                  Register Your Factory or Shop
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/30 bg-white/10 px-4 py-2.5 font-semibold text-white hover:bg-white/20"
                >
                  Sign In / Try Pilot Demo Accounts
                </Link>
              </>
            ) : (
              <Link
                to="/requests/new"
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2.5 font-bold text-slate-950 hover:bg-amber-400"
              >
                Post Urgent Spare-Part Request
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Core Principles & 5 Trust Dimensions */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-slate-900">Built for industrial accountability, not guesswork</h2>
          <p className="mt-1 text-sm text-slate-600">
            Every listing clearly separates business identity, provenance evidence, physical condition, technical match
            confidence, and stock confirmation timestamps.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-3 text-base font-bold text-slate-900">Trust Over Appearance</h3>
            <p className="mt-1.5 text-sm text-slate-600">
              Unknown manufacturers or part numbers are explicitly marked. Similar listings are labeled{' '}
              <strong>Suggested Match</strong>—never claimed compatible from text alone.
            </p>
          </article>

          <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-3 text-base font-bold text-slate-900">Human Confirmation &amp; Atomic Hold</h3>
            <p className="mt-1.5 text-sm text-slate-600">
              Suppliers explicitly confirm quantity, condition, and price before accepting. Accepted enquiries
              atomically reserve stock with timed expiry to prevent double-selling.
            </p>
          </article>

          <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-3 text-base font-bold text-slate-900">Low-Friction Inventory &amp; Privacy</h3>
            <p className="mt-1.5 text-sm text-slate-600">
              Import messy spreadsheets with row-level preview, expose surplus selectively via Request-Only visibility,
              and protect exact street addresses until an enquiry is accepted.
            </p>
          </article>
        </div>
      </section>

      {/* How it works across roles */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <h2 className="text-xl font-bold text-slate-900">How the ecosystem works</h2>
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-blue-800">
                <Factory className="h-4 w-4" aria-hidden="true" />
                <span>1. Factory Buyers &amp; Maintenance</span>
              </div>
              <p className="mt-2 text-sm text-slate-600">
                Search by OEM part number, dimensions, or machine model; filter by area proximity; send normal or urgent
                enquiries; track reservations through pickup and completion.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-800">
                <PackageCheck className="h-4 w-4" aria-hidden="true" />
                <span>2. Dealers &amp; Surplus Factories</span>
              </div>
              <p className="mt-2 text-sm text-slate-600">
                List selected surplus or dealer stock manually or via CSV/XLSX import, confirm shelf counts with one
                click, and turn idle inventory into working capital.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-indigo-800">
                <Wrench className="h-4 w-4" aria-hidden="true" />
                <span>3. Repair Workshops</span>
              </div>
              <p className="mt-2 text-sm text-slate-600">
                Offer refurbished motors, cylinders, and valves transparently with repair history, test bench evidence,
                known defects, and workshop warranty terms.
              </p>
            </div>
          </div>

          <div className="mt-6 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <p>
              <strong>Platform Scope &amp; Safety Notice:</strong> The Missing Spare Part facilitates discovery,
              enquiries, and stock reservations. It does not process payments, certify part authenticity, or replace
              qualified engineering inspection for safety-critical components.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
