import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, MapPin, SlidersHorizontal, ArrowUpRight, AlertCircle, Send, Navigation } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../lib/api.js';
import {
  ConditionBadge,
  EvidenceBadge,
  MatchTypeBadge,
  SafetyCriticalNotice,
  StockFreshnessBadge,
  VerificationBadge,
} from '../components/TrustBadges.jsx';

export default function SearchPage() {
  const { meta, organisation } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [filters, setFilters] = useState({
    q: searchParams.get('q') || '',
    partNumber: searchParams.get('partNumber') || '',
    manufacturer: searchParams.get('manufacturer') || '',
    machineModel: searchParams.get('machineModel') || '',
    category: searchParams.get('category') || '',
    condition: searchParams.get('condition') || '',
    supplierType: searchParams.get('supplierType') || '',
    priceBasis: searchParams.get('priceBasis') || '',
    pinCode: searchParams.get('pinCode') || organisation?.pinCode || '560058',
    maxDistanceKm: searchParams.get('maxDistanceKm') || '',
    availableOnly: searchParams.get('availableOnly') === 'true',
    verifiedOnly: searchParams.get('verifiedOnly') === 'true',
    sortBy: searchParams.get('sortBy') || 'relevance',
  });

  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const runSearch = useCallback(async (f) => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      Object.entries(f).forEach(([k, v]) => {
        if (v !== '' && v !== false && v !== null && v !== undefined) {
          qs.set(k, String(v));
        }
      });
      const data = await apiFetch(`/listings?${qs.toString()}`);
      setResults(data.listings || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    runSearch(filters);
  }, [runSearch]); // initial load

  const handleSubmit = (e) => {
    e.preventDefault();
    const nextParams = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== '' && v !== false) nextParams.set(k, String(v));
    });
    setSearchParams(nextParams);
    runSearch(filters);
  };

  const resetFilters = () => {
    const clean = {
      q: '',
      partNumber: '',
      manufacturer: '',
      machineModel: '',
      category: '',
      condition: '',
      supplierType: '',
      priceBasis: '',
      pinCode: organisation?.pinCode || '560058',
      maxDistanceKm: '',
      availableOnly: false,
      verifiedOnly: false,
      sortBy: 'relevance',
    };
    setFilters(clean);
    setSearchParams({});
    runSearch(clean);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Search Hyperlocal Spare Parts</h1>
          <p className="mt-1 text-sm text-slate-600">
            Exact OEM identifiers rank first. Suggested matches require engineer/buyer verification before installation.
          </p>
        </div>
        <Link
          to="/requests/new"
          className="inline-flex min-h-10 items-center justify-center rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
        >
          Part Not Listed? Post Urgent Request
        </Link>
      </div>

      {/* Search & Filter Form */}
      <search className="mt-6">
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
        >
          <div className="grid gap-3 md:grid-cols-4">
            <div className="md:col-span-2">
              <label htmlFor="s-q" className="block text-xs font-bold uppercase tracking-wide text-slate-600">
                Keywords / Part Name / Specs
              </label>
              <input
                id="s-q"
                type="search"
                value={filters.q}
                onChange={(e) => setFilters({ ...filters, q: e.target.value })}
                placeholder="Bearing 6205, VFD, Valve, 25mm bore..."
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="s-pn" className="block text-xs font-bold uppercase tracking-wide text-slate-600">
                Exact Part Number / SKU
              </label>
              <input
                id="s-pn"
                value={filters.partNumber}
                onChange={(e) => setFilters({ ...filters, partNumber: e.target.value })}
                placeholder="e.g., 6205-2RSH"
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-mono"
              />
            </div>

            <div>
              <label htmlFor="s-machine" className="block text-xs font-bold uppercase tracking-wide text-slate-600">
                Machine / Equipment Model
              </label>
              <input
                id="s-machine"
                value={filters.machineModel}
                onChange={(e) => setFilters({ ...filters, machineModel: e.target.value })}
                placeholder="e.g., Kirloskar KDS"
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div>
              <label htmlFor="s-cat" className="block text-xs font-semibold text-slate-600">
                Category
              </label>
              <select
                id="s-cat"
                value={filters.category}
                onChange={(e) => setFilters({ ...filters, category: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
              >
                <option value="">All Categories</option>
                {(meta.categories || []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="s-cond" className="block text-xs font-semibold text-slate-600">
                Condition
              </label>
              <select
                id="s-cond"
                value={filters.condition}
                onChange={(e) => setFilters({ ...filters, condition: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
              >
                <option value="">Any Condition</option>
                {(meta.conditions || []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="s-stype" className="block text-xs font-semibold text-slate-600">
                Supplier Type
              </label>
              <select
                id="s-stype"
                value={filters.supplierType}
                onChange={(e) => setFilters({ ...filters, supplierType: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
              >
                <option value="">All Suppliers</option>
                {(meta.businessTypes || []).map((bt) => (
                  <option key={bt} value={bt}>
                    {bt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="s-pin" className="block text-xs font-semibold text-slate-600">
                Reference Area (No-Map)
              </label>
              <select
                id="s-pin"
                value={filters.pinCode}
                onChange={(e) => setFilters({ ...filters, pinCode: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
              >
                {(meta.pinAreas || []).map((p) => (
                  <option key={p.pinCode} value={p.pinCode}>
                    {p.pinCode} · {p.area.split('/')[0]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="s-dist" className="block text-xs font-semibold text-slate-600">
                Max Approx. Distance
              </label>
              <select
                id="s-dist"
                value={filters.maxDistanceKm}
                onChange={(e) => setFilters({ ...filters, maxDistanceKm: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
              >
                <option value="">Any Distance</option>
                <option value="5">Within ~5 km</option>
                <option value="15">Within ~15 km</option>
                <option value="35">Within ~35 km</option>
              </select>
            </div>

            <div>
              <label htmlFor="s-sort" className="block text-xs font-semibold text-slate-600">
                Sort By
              </label>
              <select
                id="s-sort"
                value={filters.sortBy}
                onChange={(e) => setFilters({ ...filters, sortBy: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
              >
                <option value="relevance">Best Match Rank</option>
                <option value="nearest">Nearest Approximate Area</option>
                <option value="availability">Highest Available Qty</option>
                <option value="responseSpeed">Fastest Supplier Response</option>
                <option value="stockFreshness">Most Recently Confirmed</option>
              </select>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-5">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={filters.availableOnly}
                  onChange={(e) => setFilters({ ...filters, availableOnly: e.target.checked })}
                  className="h-4 w-4 accent-blue-700"
                />
                Available stock only (&gt; 0)
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={filters.verifiedOnly}
                  onChange={(e) => setFilters({ ...filters, verifiedOnly: e.target.checked })}
                  className="h-4 w-4 accent-blue-700"
                />
                Verified businesses only
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-10 rounded-lg border border-slate-300 px-3.5 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Reset
              </button>
              <button
                type="submit"
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#1d4ed8] px-4 py-1.5 text-sm font-bold text-white hover:bg-blue-800"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                Apply Search &amp; Filters
              </button>
            </div>
          </div>
        </form>
      </search>

      {/* Results */}
      <div className="mt-6">
        <div className="mb-3 flex items-center justify-between text-sm text-slate-600">
          <span>
            <SlidersHorizontal className="mr-1.5 inline h-4 w-4" aria-hidden="true" />
            Showing <strong className="text-slate-900">{results.length}</strong> matching listing(s) from PIN{' '}
            <span className="font-mono">{filters.pinCode}</span>
          </span>
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900">
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Searching local industrial inventory...
          </div>
        ) : results.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
            <h2 className="mt-2 text-base font-bold text-slate-900">No public listings matched your criteria</h2>
            <p className="mt-1 text-sm text-slate-600">
              Factories also hold private <strong>Request-Only</strong> contingency stock. Submit a spare-part request
              to alert nearby verified suppliers automatically.
            </p>
            <Link
              to="/requests/new"
              className="mt-4 inline-flex rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-bold text-white hover:bg-blue-800"
            >
              Create Spare-Part Request
            </Link>
          </div>
        ) : (
          <div className="grid gap-4">
            {results.map((item) => (
              <article
                key={item.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-blue-300"
              >
                <div className="flex flex-col justify-between gap-4 lg:flex-row">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                        {item.category}
                      </span>
                      <MatchTypeBadge matchKind={item.matchKind} matchConfidence={item.matchConfidence} />
                      <ConditionBadge condition={item.condition} />
                    </div>

                    <h2 className="text-lg font-bold text-slate-900">
                      <Link to={`/parts/${item.id}`} className="hover:text-blue-700 hover:underline">
                        {item.title}
                      </Link>
                    </h2>

                    <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-700">
                      <span>
                        <strong>Brand:</strong>{' '}
                        <span className={item.isUnknownManufacturer ? 'font-semibold text-amber-800' : ''}>
                          {item.manufacturer}
                        </span>
                      </span>
                      <span>
                        <strong>Part #:</strong>{' '}
                        <code
                          className={`rounded px-1.5 py-0.5 text-xs ${
                            item.isUnknownPartNumber
                              ? 'bg-amber-100 font-semibold text-amber-900'
                              : 'bg-slate-100 text-slate-900'
                          }`}
                        >
                          {item.partNumber}
                        </code>
                      </span>
                      {item.compatibleMachines && (
                        <span>
                          <strong>Equipment:</strong> {item.compatibleMachines}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <VerificationBadge
                        status={item.supplier?.verificationStatus}
                        verifiedAt={item.supplier?.verifiedAt}
                      />
                      <EvidenceBadge status={item.evidenceStatus} />
                      <StockFreshnessBadge stockConfirmedAt={item.stockConfirmedAt} isStale={item.isStale} />
                    </div>

                    {item.matchReasons?.length > 0 && (
                      <p className="text-xs text-slate-500">
                        Match signals: {item.matchReasons.join(' · ')}
                      </p>
                    )}

                    <SafetyCriticalNotice isSafetyCritical={item.isSafetyCritical} />
                  </div>

                  <div className="flex shrink-0 flex-col justify-between gap-3 border-t border-slate-100 pt-3 lg:w-64 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5">
                    <div>
                      <div className="tabular-nums text-xl font-extrabold text-slate-900">
                        {item.price !== null && item.price !== undefined
                          ? `₹${Number(item.price).toLocaleString('en-IN')}`
                          : 'Quote on Request'}
                        {item.price !== null && (
                          <span className="ml-1 text-xs font-medium text-slate-500">/ {item.unit}</span>
                        )}
                      </div>
                      <div className="text-xs text-slate-600">
                        {item.priceBasis} · {item.taxesIncluded ? 'Taxes included' : 'Taxes & freight extra'}
                      </div>

                      <div className="mt-2.5 text-sm font-semibold text-slate-800">
                        Available:{' '}
                        <span
                          className={`tabular-nums ${
                            item.availableQuantity > 0 ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {item.availableQuantity} {item.unit}
                        </span>
                        {item.reservedQuantity > 0 && (
                          <span className="ml-1 text-xs font-normal text-slate-500">
                            ({item.reservedQuantity} reserved)
                          </span>
                        )}
                      </div>

                      <div className="mt-2 flex items-start gap-1.5 text-xs text-slate-600">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                        <div>
                          <div className="font-semibold text-slate-800">{item.supplier?.displayName}</div>
                          <div>
                            {item.supplier?.industrialArea} ({item.supplier?.pinCode})
                          </div>
                          {item.distanceKm !== null && (
                            <div className="tabular-nums font-semibold text-blue-800">
                              ~{item.distanceKm} km away (approx.)
                            </div>
                          )}
                          {item.supplier?.avgResponseMinutes && (
                            <div className="text-slate-500">
                              Avg response: ~{Math.round(item.supplier.avgResponseMinutes)} min
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      <Link
                        to={`/parts/${item.id}?enquire=1`}
                        className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-bold text-white hover:bg-blue-800"
                      >
                        <Send className="h-4 w-4" aria-hidden="true" />
                        Contact Supplier
                      </Link>
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          to={`/parts/${item.id}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-blue-700 hover:underline"
                        >
                          Inspect Details
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                        {item.supplier?.locationDirections?.hasApprovedDestination && (
                          <a
                            href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                              item.supplier.locationDirections.approvedDestinationAddress
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                          >
                            <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                            Get Directions
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
