import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Plus,
  RefreshCw,
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  Edit3,
  FileCheck2,
  PauseCircle,
  PlayCircle,
  Archive,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch, formatRelativeTime } from '../lib/api.js';
import ModalDialog from '../components/ModalDialog.jsx';
import { ConditionBadge, StockFreshnessBadge, EvidenceBadge } from '../components/TrustBadges.jsx';

const EMPTY_FORM = {
  title: '',
  category: 'Bearings',
  manufacturer: '',
  partNumber: '',
  supplierSku: '',
  crossReferences: '',
  compatibleMachines: '',
  condition: 'New',
  quantity: 1,
  unit: 'pcs',
  price: '',
  priceBasis: 'Fixed',
  taxesIncluded: false,
  deliveryNotes: '',
  warrantyTerms: '',
  knownDefects: '',
  repairHistory: '',
  storageLimitations: '',
  isSafetyCritical: false,
  visibility: 'Public',
  photos: [],
};

export default function InventoryPage() {
  const { meta, announce } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'import' ? 'import' : 'listings';

  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [specs, setSpecs] = useState({});
  const [saving, setSaving] = useState(false);

  const [evidenceModalListing, setEvidenceModalListing] = useState(null);
  const [evidenceForm, setEvidenceForm] = useState({
    documentType: 'Purchase Invoice',
    referenceText: '',
    notes: '',
    file: null,
  });

  // Spreadsheet import state (FR-05)
  const [importPreview, setImportPreview] = useState(null);
  const [importResult, setImportResult] = useState(null);
  const [importing, setImporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch('/listings/mine');
      setListings(data.listings || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setSpecs({});
    setEditorOpen(true);
  };

  const openEdit = (l) => {
    setEditingId(l.id);
    setForm({
      title: l.title,
      category: l.category,
      manufacturer: l.manufacturer === 'Unknown' ? '' : l.manufacturer,
      partNumber: l.partNumber === 'Unknown' ? '' : l.partNumber,
      supplierSku: l.supplierSku || '',
      crossReferences: (l.crossReferences || []).join(', '),
      compatibleMachines: l.compatibleMachines || '',
      condition: l.condition,
      quantity: l.quantity,
      unit: l.unit,
      price: l.price ?? '',
      priceBasis: l.priceBasis,
      taxesIncluded: l.taxesIncluded,
      deliveryNotes: l.deliveryNotes || '',
      warrantyTerms: l.warrantyTerms || '',
      knownDefects: l.knownDefects || '',
      repairHistory: l.repairHistory || '',
      storageLimitations: l.storageLimitations || '',
      isSafetyCritical: l.isSafetyCritical,
      visibility: l.visibility,
      photos: l.photos || [],
    });
    setSpecs(l.specifications || {});
    setEditorOpen(true);
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const data = await apiFetch('/uploads/photo', { method: 'POST', formData: fd });
      setForm((prev) => ({ ...prev, photos: [...prev.photos, data.url] }));
      announce('Photo uploaded.', 'success');
    } catch (err) {
      announce(err.message, 'error');
    }
  };

  const handleSaveListing = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        manufacturer: form.manufacturer.trim() || 'Unknown',
        partNumber: form.partNumber.trim() || 'Unknown',
        crossReferences: form.crossReferences
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        specifications: specs,
        quantity: Number(form.quantity),
        price: form.price === '' ? null : Number(form.price),
        confirmStock: true,
      };
      if (editingId) {
        await apiFetch(`/listings/${editingId}`, { method: 'PATCH', body: payload });
        announce('Listing updated.', 'success');
      } else {
        const res = await apiFetch('/listings', { method: 'POST', body: payload });
        announce(
          `Listing created!${
            res.matchedRequestsAlerted ? ` Alerted ${res.matchedRequestsAlerted} matching buyer request(s).` : ''
          }`,
          'success'
        );
      }
      setEditorOpen(false);
      await load();
    } catch (err) {
      announce(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmStock = async (l) => {
    try {
      await apiFetch(`/listings/${l.id}/confirm-stock`, { method: 'POST', body: {} });
      announce(`Confirmed live stock for "${l.title}".`, 'success');
      load();
    } catch (err) {
      announce(err.message, 'error');
    }
  };

  const handleStatusChange = async (l, nextStatus) => {
    try {
      await apiFetch(`/listings/${l.id}`, { method: 'PATCH', body: { status: nextStatus } });
      announce(`Listing marked ${nextStatus}.`, 'info');
      load();
    } catch (err) {
      announce(err.message, 'error');
    }
  };

  const handleEvidenceSubmit = async (e) => {
    e.preventDefault();
    if (!evidenceModalListing) return;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('listingId', evidenceModalListing.id);
      fd.append('documentType', evidenceForm.documentType);
      fd.append('referenceText', evidenceForm.referenceText);
      fd.append('notes', evidenceForm.notes);
      if (evidenceForm.file) fd.append('file', evidenceForm.file);

      await apiFetch('/uploads/evidence', { method: 'POST', formData: fd });
      setEvidenceModalListing(null);
      setEvidenceForm({ documentType: 'Purchase Invoice', referenceText: '', notes: '', file: null });
      announce('Provenance evidence attached to listing.', 'success');
      load();
    } catch (err) {
      announce(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  // Spreadsheet Preview & Inline Fix handlers (FR-05)
  const handleFilePreview = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportResult(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const data = await apiFetch('/listings/import/preview', { method: 'POST', formData: fd });
      setImportPreview(data);
    } catch (err) {
      announce(err.message, 'error');
    } finally {
      setImporting(false);
    }
  };

  const updatePreviewRow = (rowIdx, field, value) => {
    setImportPreview((prev) => {
      if (!prev) return prev;
      const rows = prev.rows.map((r, i) => {
        if (i !== rowIdx) return r;
        const nextData = { ...r.data, [field]: value };
        const errors = [];
        if (!String(nextData.title || '').trim()) errors.push('Missing part title/name');
        if (!(meta.categories || []).includes(nextData.category)) errors.push('Invalid category');
        if (!(meta.conditions || []).includes(nextData.condition)) errors.push('Invalid condition');
        const q = Number(nextData.quantity);
        if (!Number.isInteger(q) || q < 0) errors.push('Quantity must be non-negative integer');
        return {
          ...r,
          data: nextData,
          errors,
          status: errors.length ? 'error' : r.warnings?.length ? 'warning' : 'valid',
        };
      });
      return {
        ...prev,
        rows,
        summary: {
          totalRows: rows.length,
          validCount: rows.filter((r) => r.status === 'valid').length,
          warningCount: rows.filter((r) => r.status === 'warning').length,
          errorCount: rows.filter((r) => r.status === 'error').length,
        },
      };
    });
  };

  const handleCommitImport = async () => {
    if (!importPreview?.rows?.length) return;
    setImporting(true);
    try {
      const data = await apiFetch('/listings/import/commit', {
        method: 'POST',
        body: { rows: importPreview.rows },
      });
      setImportResult(data);
      setImportPreview(null);
      announce(`Imported ${data.importedCount} listing(s) (${data.skippedCount} skipped).`, 'success');
      load();
    } catch (err) {
      announce(err.message, 'error');
    } finally {
      setImporting(false);
    }
  };

  const criticalKeys = meta.categoryCriticalAttributes?.[form.category] || [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Inventory Management &amp; Import</h1>
          <p className="mt-1 text-sm text-slate-600">
            Create manual listings, confirm stock freshness, attach provenance documents, or import CSV/XLSX sheets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex rounded-lg border border-slate-300 bg-white p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setSearchParams({})}
              className={`rounded-md px-3 py-1.5 ${activeTab === 'listings' ? 'bg-slate-900 text-white' : 'text-slate-700'}`}
            >
              My Listings ({listings.length})
            </button>
            <button
              type="button"
              onClick={() => setSearchParams({ tab: 'import' })}
              className={`rounded-md px-3 py-1.5 ${activeTab === 'import' ? 'bg-slate-900 text-white' : 'text-slate-700'}`}
            >
              CSV / XLSX Import
            </button>
          </div>

          <button
            type="button"
            onClick={openCreate}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-bold text-white hover:bg-blue-800"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Part Listing
          </button>
        </div>
      </div>

      {activeTab === 'listings' ? (
        <div className="mt-6">
          {loading ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Loading inventory...
            </div>
          ) : (
            <div tabIndex={0} role="region" aria-label="Supplier spare parts inventory" className="table-wrapper">
              <table className="msp-table msp-table-responsive">
                <caption className="visually-hidden">Your spare part listings</caption>
                <thead>
                  <tr>
                    <th scope="col">Part &amp; Identifiers</th>
                    <th scope="col">Condition &amp; Evidence</th>
                    <th scope="col">Stock &amp; Freshness</th>
                    <th scope="col">Price</th>
                    <th scope="col">Status</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {listings.map((l) => (
                    <tr key={l.id}>
                      <td data-label="Part">
                        <Link to={`/parts/${l.id}`} className="font-bold text-slate-900 hover:text-blue-700 hover:underline">
                          {l.title}
                        </Link>
                        <div className="mt-0.5 text-xs text-slate-600">
                          {l.category} · {l.manufacturer} · <code>{l.partNumber}</code>
                        </div>
                        {l.visibility === 'Request-Only' && (
                          <span className="mt-1 inline-block rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-bold text-purple-900">
                            Request-Only Private
                          </span>
                        )}
                      </td>
                      <td data-label="Condition">
                        <div className="flex flex-col items-start gap-1">
                          <ConditionBadge condition={l.condition} />
                          <EvidenceBadge status={l.evidenceStatus} />
                        </div>
                      </td>
                      <td data-label="Stock">
                        <div className="tabular-nums text-sm font-bold text-slate-900">
                          {l.availableQuantity} / {l.quantity} {l.unit}
                        </div>
                        {l.reservedQuantity > 0 && (
                          <div className="text-xs text-amber-800">{l.reservedQuantity} reserved</div>
                        )}
                        <div className="mt-1">
                          <StockFreshnessBadge stockConfirmedAt={l.stockConfirmedAt} isStale={l.isStale} />
                        </div>
                      </td>
                      <td data-label="Price">
                        <div className="tabular-nums font-semibold">
                          {l.price !== null ? `₹${l.price}` : 'Quote'}
                        </div>
                        <div className="text-xs text-slate-500">{l.priceBasis}</div>
                      </td>
                      <td data-label="Status">
                        <span
                          className={`inline-block rounded px-2 py-0.5 text-xs font-bold ${
                            l.status === 'Active'
                              ? 'bg-emerald-100 text-emerald-900'
                              : l.status === 'Needs Reconfirmation'
                              ? 'bg-amber-100 text-amber-950'
                              : l.status === 'Moderated'
                              ? 'bg-red-100 text-red-900'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {l.status}
                        </span>
                      </td>
                      <td data-label="Actions">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleConfirmStock(l)}
                            title="Confirm Stock Now"
                            className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                          >
                            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(l)}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setEvidenceModalListing(l)}
                            className="inline-flex items-center gap-1 rounded border border-sky-300 bg-sky-50 px-2 py-1 text-xs font-semibold text-sky-900 hover:bg-sky-100"
                          >
                            <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Evidence
                          </button>
                          {l.status === 'Active' ? (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(l, 'Paused')}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs text-slate-600 hover:bg-slate-100"
                            >
                              <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              Pause
                            </button>
                          ) : l.status === 'Paused' ? (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(l, 'Active')}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs text-emerald-700 hover:bg-emerald-50"
                            >
                              <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              Resume
                            </button>
                          ) : null}
                          {l.status !== 'Archived' && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(l, 'Archived')}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs text-slate-500 hover:bg-slate-100"
                            >
                              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                              Archive
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* CSV / XLSX Spreadsheet Import Workflow (FR-05) */
        <section className="mt-6 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-lg font-bold text-slate-900">1. Download Template &amp; Upload Spreadsheet</h2>
            <p className="mt-1 text-sm text-slate-600">
              Upload a <code>.csv</code> or <code>.xlsx</code> file. You can preview every row, fix validation errors
              inline, and import valid rows while skipping invalid ones.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <a
                href="/api/listings/import/template?format=csv"
                download="spare_parts_template.csv"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download CSV Template
              </a>
              <a
                href="/api/listings/import/template?format=xlsx"
                download="spare_parts_template.xlsx"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download XLSX Template
              </a>

              <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-bold text-white hover:bg-blue-800">
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>{importing ? 'Parsing...' : 'Upload CSV / XLSX to Preview'}</span>
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  onChange={handleFilePreview}
                  className="visually-hidden"
                />
              </label>
            </div>
          </div>

          {importPreview && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    2. Row-Level Preview ({importPreview.fileName})
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-600">
                    <span className="font-bold text-emerald-700">{importPreview.summary.validCount} valid</span> ·{' '}
                    <span className="font-bold text-amber-800">{importPreview.summary.warningCount} warnings</span> ·{' '}
                    <span className="font-bold text-red-700">{importPreview.summary.errorCount} errors</span>
                  </p>
                </div>

                <button
                  type="button"
                  disabled={importing}
                  onClick={handleCommitImport}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Import Valid Rows ({importPreview.summary.validCount + importPreview.summary.warningCount})
                </button>
              </div>

              <div tabIndex={0} role="region" aria-label="Spreadsheet import preview" className="table-wrapper mt-4">
                <table className="msp-table">
                  <thead>
                    <tr>
                      <th scope="col">Row</th>
                      <th scope="col">Validation</th>
                      <th scope="col">Title</th>
                      <th scope="col">Category</th>
                      <th scope="col">Part #</th>
                      <th scope="col">Condition</th>
                      <th scope="col">Qty</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importPreview.rows.map((r, idx) => (
                      <tr key={r.rowNumber} className={r.status === 'error' ? 'bg-red-50/60' : ''}>
                        <td className="tabular-nums font-mono text-xs">{r.rowNumber}</td>
                        <td>
                          {r.status === 'error' ? (
                            <div className="text-xs font-semibold text-red-800">
                              <AlertTriangle className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
                              {r.errors.join('; ')}
                            </div>
                          ) : r.status === 'warning' ? (
                            <div className="text-xs font-semibold text-amber-800">{r.warnings.join('; ')}</div>
                          ) : (
                            <span className="text-xs font-semibold text-emerald-700">Valid</span>
                          )}
                        </td>
                        <td>
                          <input
                            aria-label={`Row ${r.rowNumber} title`}
                            value={r.data.title}
                            onChange={(e) => updatePreviewRow(idx, 'title', e.target.value)}
                            className="w-44 rounded border border-slate-300 px-2 py-1 text-xs"
                          />
                        </td>
                        <td>
                          <select
                            aria-label={`Row ${r.rowNumber} category`}
                            value={r.data.category}
                            onChange={(e) => updatePreviewRow(idx, 'category', e.target.value)}
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                          >
                            <option value="">-- Select --</option>
                            {(meta.categories || []).map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <input
                            aria-label={`Row ${r.rowNumber} part number`}
                            value={r.data.partNumber}
                            onChange={(e) => updatePreviewRow(idx, 'partNumber', e.target.value)}
                            className="w-32 rounded border border-slate-300 px-2 py-1 font-mono text-xs"
                          />
                        </td>
                        <td>
                          <select
                            aria-label={`Row ${r.rowNumber} condition`}
                            value={r.data.condition}
                            onChange={(e) => updatePreviewRow(idx, 'condition', e.target.value)}
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                          >
                            {(meta.conditions || []).map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <input
                            type="number"
                            aria-label={`Row ${r.rowNumber} quantity`}
                            value={r.data.quantity}
                            onChange={(e) => updatePreviewRow(idx, 'quantity', Number(e.target.value))}
                            className="w-20 rounded border border-slate-300 px-2 py-1 text-xs"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {importResult && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-5 text-sm text-emerald-950">
              <h3 className="font-bold">Import Complete</h3>
              <p className="mt-1">
                Successfully imported <strong>{importResult.importedCount}</strong> listing(s). Skipped{' '}
                <strong>{importResult.skippedCount}</strong> invalid row(s).
              </p>
              {importResult.skipped?.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-xs text-red-900">
                  {importResult.skipped.map((s) => (
                    <li key={s.rowNumber}>
                      Row {s.rowNumber} ({s.title}): {s.errors.join(', ')}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}

      {/* Add / Edit Listing Modal */}
      <ModalDialog
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingId ? 'Edit Spare-Part Listing' : 'Create Spare-Part Listing'}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSaveListing} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="lst-title" className="block text-sm font-semibold text-slate-800">
                Part Name / Title *
              </label>
              <input
                id="lst-title"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="msp-input mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="lst-cat" className="block text-sm font-semibold text-slate-800">
                Category *
              </label>
              <select
                id="lst-cat"
                value={form.category}
                onChange={(e) => {
                  setForm({ ...form, category: e.target.value });
                  setSpecs({});
                }}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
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
              <label htmlFor="lst-mfg" className="block text-sm font-semibold text-slate-800">
                Manufacturer (blank = Unknown)
              </label>
              <input
                id="lst-mfg"
                value={form.manufacturer}
                onChange={(e) => setForm({ ...form, manufacturer: e.target.value })}
                placeholder="Unknown if not marked"
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="lst-pn" className="block text-sm font-semibold text-slate-800">
                Part Number (blank = Unknown)
              </label>
              <input
                id="lst-pn"
                value={form.partNumber}
                onChange={(e) => setForm({ ...form, partNumber: e.target.value })}
                placeholder="Unknown if unreadable"
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="lst-sku" className="block text-sm font-semibold text-slate-800">
                Supplier SKU
              </label>
              <input
                id="lst-sku"
                value={form.supplierSku}
                onChange={(e) => setForm({ ...form, supplierSku: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
          </div>

          {criticalKeys.length > 0 && (
            <fieldset className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <legend className="px-1 text-xs font-bold uppercase text-slate-600">
                Category Technical Specifications ({form.category})
              </legend>
              <div className="mt-1.5 grid gap-2.5 sm:grid-cols-2">
                {criticalKeys.map((k) => (
                  <div key={k}>
                    <label htmlFor={`lst-spec-${k}`} className="block text-xs font-semibold text-slate-700">
                      {k}
                    </label>
                    <input
                      id={`lst-spec-${k}`}
                      value={specs[k] || ''}
                      onChange={(e) => setSpecs({ ...specs, [k]: e.target.value })}
                      className="mt-0.5 min-h-9 w-full rounded border border-slate-300 bg-white px-2.5 text-sm"
                    />
                  </div>
                ))}
              </div>
            </fieldset>
          )}

          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label htmlFor="lst-cond" className="block text-sm font-semibold text-slate-800">
                Condition *
              </label>
              <select
                id="lst-cond"
                value={form.condition}
                onChange={(e) => setForm({ ...form, condition: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
              >
                {(meta.conditions || []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="lst-qty" className="block text-sm font-semibold text-slate-800">
                Quantity *
              </label>
              <input
                id="lst-qty"
                type="number"
                min={0}
                required
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                className="msp-input mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="lst-unit" className="block text-sm font-semibold text-slate-800">
                Unit
              </label>
              <select
                id="lst-unit"
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
              >
                {(meta.units || []).map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="lst-vis" className="block text-sm font-semibold text-slate-800">
                Visibility
              </label>
              <select
                id="lst-vis"
                value={form.visibility}
                onChange={(e) => setForm({ ...form, visibility: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
              >
                <option value="Public">Public Searchable</option>
                <option value="Request-Only">Request-Only (Private Surplus)</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="lst-pbasis" className="block text-sm font-semibold text-slate-800">
                Price Basis
              </label>
              <select
                id="lst-pbasis"
                value={form.priceBasis}
                onChange={(e) => setForm({ ...form, priceBasis: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
              >
                {(meta.priceBases || []).map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="lst-price" className="block text-sm font-semibold text-slate-800">
                Unit Price (₹)
              </label>
              <input
                id="lst-price"
                type="number"
                min={0}
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                placeholder="Blank if quote on request"
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-sm text-slate-800">
                <input
                  type="checkbox"
                  checked={form.taxesIncluded}
                  onChange={(e) => setForm({ ...form, taxesIncluded: e.target.checked })}
                  className="h-4 w-4 accent-blue-700"
                />
                Taxes included
              </label>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="lst-machines" className="block text-sm font-semibold text-slate-800">
                Compatible Machines / Equipment
              </label>
              <input
                id="lst-machines"
                value={form.compatibleMachines}
                onChange={(e) => setForm({ ...form, compatibleMachines: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="lst-xref" className="block text-sm font-semibold text-slate-800">
                Cross-References (comma-separated)
              </label>
              <input
                id="lst-xref"
                value={form.crossReferences}
                onChange={(e) => setForm({ ...form, crossReferences: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="lst-warranty" className="block text-sm font-semibold text-slate-800">
                Warranty / Return Terms
              </label>
              <input
                id="lst-warranty"
                value={form.warrantyTerms}
                onChange={(e) => setForm({ ...form, warrantyTerms: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="lst-defects" className="block text-sm font-semibold text-slate-800">
                Known Defects / Shelf Limitations
              </label>
              <input
                id="lst-defects"
                value={form.knownDefects}
                onChange={(e) => setForm({ ...form, knownDefects: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="lst-repair" className="block text-sm font-semibold text-slate-800">
              Repair / Test History (for Used/Refurbished parts)
            </label>
            <textarea
              id="lst-repair"
              rows={2}
              value={form.repairHistory}
              onChange={(e) => setForm({ ...form, repairHistory: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <label className="inline-flex items-center gap-2 text-sm font-semibold text-red-900">
              <input
                type="checkbox"
                checked={form.isSafetyCritical}
                onChange={(e) => setForm({ ...form, isSafetyCritical: e.target.checked })}
                className="h-4 w-4 accent-red-700"
              />
              Flag as Safety-Critical Component
            </label>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Attach Part Photo ({form.photos.length})
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handlePhotoUpload} className="visually-hidden" />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-10 rounded-lg bg-[#1d4ed8] px-5 text-sm font-bold text-white hover:bg-blue-800"
            >
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Publish Listing'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Attach Provenance Evidence Modal */}
      <ModalDialog
        open={Boolean(evidenceModalListing)}
        onClose={() => setEvidenceModalListing(null)}
        title={`Attach Provenance Evidence — ${evidenceModalListing?.title || ''}`}
      >
        <form onSubmit={handleEvidenceSubmit} className="space-y-4">
          <div>
            <label htmlFor="ev-type" className="block text-sm font-semibold text-slate-800">
              Document Type *
            </label>
            <select
              id="ev-type"
              value={evidenceForm.documentType}
              onChange={(e) => setEvidenceForm({ ...evidenceForm, documentType: e.target.value })}
              className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="Purchase Invoice">Purchase Invoice</option>
              <option value="Manufacturer Certificate">Manufacturer Certificate</option>
              <option value="Serial/Batch Photo">Serial/Batch Photo</option>
              <option value="Inspection Note">Inspection / Test Bench Note</option>
              <option value="Datasheet">Technical Datasheet</option>
            </select>
          </div>
          <div>
            <label htmlFor="ev-ref" className="block text-sm font-semibold text-slate-800">
              Invoice / Batch / Serial Reference (if not uploading a file)
            </label>
            <input
              id="ev-ref"
              value={evidenceForm.referenceText}
              onChange={(e) => setEvidenceForm({ ...evidenceForm, referenceText: e.target.value })}
              placeholder="e.g., OEM Batch #PK-2026-991"
              className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="ev-file" className="block text-sm font-semibold text-slate-800">
              Upload Document / Photo (PDF, PNG, JPG)
            </label>
            <input
              id="ev-file"
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp"
              onChange={(e) => setEvidenceForm({ ...evidenceForm, file: e.target.files?.[0] || null })}
              className="mt-1 block w-full text-sm"
            />
          </div>
          <div>
            <label htmlFor="ev-notes" className="block text-sm font-semibold text-slate-800">
              Notes
            </label>
            <textarea
              id="ev-notes"
              rows={2}
              value={evidenceForm.notes}
              onChange={(e) => setEvidenceForm({ ...evidenceForm, notes: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEvidenceModalListing(null)}
              className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-10 rounded-lg bg-[#1d4ed8] px-4 text-sm font-bold text-white"
            >
              {saving ? 'Uploading...' : 'Attach Evidence'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
