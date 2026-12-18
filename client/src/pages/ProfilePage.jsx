import React, { useCallback, useEffect, useState } from 'react';
import { Building2, CheckCircle2, FileText, Users, Bell, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../lib/api.js';
import { VerificationBadge } from '../components/TrustBadges.jsx';

export default function ProfilePage() {
  const { user, meta, refreshSession, announce } = useAuth();
  const [org, setOrg] = useState(null);
  const [docs, setDocs] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [docForm, setDocForm] = useState({
    documentType: 'Business Registration',
    referenceText: '',
    notes: '',
    file: null,
  });

  const [memberForm, setMemberForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'buyer',
  });

  const [prefs, setPrefs] = useState(
    user?.notificationPrefs || { inApp: true, email: true, push: false, urgentAlerts: true }
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch('/organisations/me');
      setOrg(data.organisation);
      setDocs(data.evidenceDocuments || []);
      setMembers(data.members || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/organisations/me', {
        method: 'PATCH',
        body: org,
      });
      await refreshSession();
      announce('Business profile updated.', 'success');
    } catch (err) {
      announce(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyChannel = async (channel) => {
    try {
      const res = await apiFetch('/organisations/me/verify-contact', {
        method: 'POST',
        body: { channel },
      });
      setOrg(res.organisation);
      announce(`${channel.toUpperCase()} channel verified.`, 'success');
    } catch (err) {
      announce(err.message, 'error');
    }
  };

  const handleUploadVerificationDoc = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('documentType', docForm.documentType);
      fd.append('referenceText', docForm.referenceText);
      fd.append('notes', docForm.notes);
      if (docForm.file) fd.append('file', docForm.file);
      await apiFetch('/uploads/evidence', { method: 'POST', formData: fd });
      setDocForm({ documentType: 'Business Registration', referenceText: '', notes: '', file: null });
      announce('Verification document uploaded.', 'success');
      load();
    } catch (err) {
      announce(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitForReview = async () => {
    try {
      const res = await apiFetch('/organisations/me/submit-verification', { method: 'POST' });
      setOrg(res.organisation);
      await refreshSession();
      announce('Submitted to Admin Verification Queue.', 'success');
    } catch (err) {
      announce(err.message, 'error');
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/organisations/me/members', {
        method: 'POST',
        body: {
          name: memberForm.name,
          email: memberForm.email,
          password: memberForm.password,
          roles: [memberForm.role],
        },
      });
      setMemberForm({ name: '', email: '', password: '', role: 'buyer' });
      announce('Team member added.', 'success');
      load();
    } catch (err) {
      announce(err.message, 'error');
    }
  };

  const handleSavePrefs = async () => {
    try {
      await apiFetch('/auth/preferences', { method: 'PATCH', body: prefs });
      await refreshSession();
      announce('Notification preferences saved.', 'success');
    } catch (err) {
      announce(err.message, 'error');
    }
  };

  if (loading || !org) {
    return <div className="mx-auto max-w-5xl px-4 py-12 text-center text-sm text-slate-500">Loading profile...</div>;
  }

  const toggleCap = (cap) => {
    const set = new Set(org.capabilities || []);
    if (set.has(cap)) set.delete(cap);
    else set.add(cap);
    if (set.size === 0) set.add('buyer');
    setOrg({ ...org, capabilities: [...set] });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Building2 className="h-6 w-6 text-blue-700" aria-hidden="true" />
            <h1 className="text-2xl font-bold text-slate-900">Business Profile &amp; Verification</h1>
            <VerificationBadge status={org.verificationStatus} verifiedAt={org.verifiedAt} />
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {org.verificationScope || 'Submit business registration & GST details for verified status.'}
          </p>
        </div>

        {org.verificationStatus !== 'Verified' && (
          <button
            type="button"
            onClick={handleSubmitForReview}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Submit for Admin Verification
          </button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Profile Form */}
        <form onSubmit={handleSaveProfile} className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Organisation Details</h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-legal" className="block text-sm font-semibold text-slate-800">
                Legal Name *
              </label>
              <input
                id="prof-legal"
                required
                value={org.legalName}
                onChange={(e) => setOrg({ ...org, legalName: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prof-disp" className="block text-sm font-semibold text-slate-800">
                Display Name *
              </label>
              <input
                id="prof-disp"
                required
                value={org.displayName}
                onChange={(e) => setOrg({ ...org, displayName: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="prof-type" className="block text-sm font-semibold text-slate-800">
                Business Type
              </label>
              <select
                id="prof-type"
                value={org.businessType}
                onChange={(e) => setOrg({ ...org, businessType: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
              >
                {(meta.businessTypes || []).map((bt) => (
                  <option key={bt} value={bt}>
                    {bt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prof-gstin" className="block text-sm font-semibold text-slate-800">
                GSTIN
              </label>
              <input
                id="prof-gstin"
                value={org.gstin || ''}
                onChange={(e) => setOrg({ ...org, gstin: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm uppercase"
              />
            </div>
            <div>
              <label htmlFor="prof-stale" className="block text-sm font-semibold text-slate-800">
                Stale Stock Window (Days)
              </label>
              <input
                id="prof-stale"
                type="number"
                min={1}
                max={90}
                value={org.staleThresholdDays || 7}
                onChange={(e) => setOrg({ ...org, staleThresholdDays: Number(e.target.value) })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-contact" className="block text-sm font-semibold text-slate-800">
                Primary Contact Person
              </label>
              <input
                id="prof-contact"
                value={org.contactPerson}
                onChange={(e) => setOrg({ ...org, contactPerson: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prof-hours" className="block text-sm font-semibold text-slate-800">
                Operating Hours
              </label>
              <input
                id="prof-hours"
                value={org.operatingHours}
                onChange={(e) => setOrg({ ...org, operatingHours: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-email" className="block text-sm font-semibold text-slate-800">
                Business Email
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  id="prof-email"
                  type="email"
                  value={org.email}
                  onChange={(e) => setOrg({ ...org, email: e.target.value })}
                  className="min-h-10 flex-1 rounded-lg border border-slate-300 px-3 text-sm"
                />
                {org.emailVerified ? (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 text-xs font-bold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Verified
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleVerifyChannel('email')}
                    className="rounded-lg border border-blue-300 bg-blue-50 px-3 text-xs font-bold text-blue-800"
                  >
                    Verify
                  </button>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="prof-phone" className="block text-sm font-semibold text-slate-800">
                Business Phone
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  id="prof-phone"
                  type="tel"
                  value={org.phone}
                  onChange={(e) => setOrg({ ...org, phone: e.target.value })}
                  className="min-h-10 flex-1 rounded-lg border border-slate-300 px-3 text-sm"
                />
                {org.phoneVerified ? (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 text-xs font-bold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Verified
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleVerifyChannel('phone')}
                    className="rounded-lg border border-blue-300 bg-blue-50 px-3 text-xs font-bold text-blue-800"
                  >
                    Verify
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-pin" className="block text-sm font-semibold text-slate-800">
                Industrial Area / PIN Code
              </label>
              <select
                id="prof-pin"
                value={org.pinCode}
                onChange={(e) => {
                  const found = (meta.pinAreas || []).find((p) => p.pinCode === e.target.value);
                  setOrg({ ...org, pinCode: e.target.value, industrialArea: found ? found.area : org.industrialArea });
                }}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
              >
                {(meta.pinAreas || []).map((p) => (
                  <option key={p.pinCode} value={p.pinCode}>
                    {p.pinCode} — {p.area}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prof-addr" className="block text-sm font-semibold text-slate-800">
                Exact Street / Plot Address (Protected)
              </label>
              <input
                id="prof-addr"
                value={org.address}
                onChange={(e) => setOrg({ ...org, address: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>

          <fieldset className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <legend className="px-1 text-xs font-bold uppercase text-slate-600">
              Dual Buyer / Supplier Capabilities
            </legend>
            <div className="mt-1.5 flex flex-wrap gap-6 text-sm">
              <label className="inline-flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={(org.capabilities || []).includes('buyer')}
                  onChange={() => toggleCap('buyer')}
                  className="h-4 w-4 accent-blue-700"
                />
                Buyer (Search, Request &amp; Enquire)
              </label>
              <label className="inline-flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={(org.capabilities || []).includes('supplier')}
                  onChange={() => toggleCap('supplier')}
                  className="h-4 w-4 accent-blue-700"
                />
                Supplier (List Stock &amp; Reserve)
              </label>
            </div>
          </fieldset>

          {/* Optional Direct Contact Channels & External Google Maps Directions Privacy (FR-19, FR-20) */}
          <fieldset className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
            <legend className="px-1 text-xs font-bold uppercase text-slate-600">
              Contact Privacy, Optional Channels &amp; External Directions
            </legend>
            <p className="text-xs text-slate-600">
              Private phone and email details stay hidden by default. Enable optional channels (requires verified
              phone/email) or approve a destination address for external Google Maps directions.
            </p>

            <div className="grid gap-2.5 sm:grid-cols-3 text-xs">
              <label className="inline-flex items-center gap-2 font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={Boolean(org.contactSettings?.allowCall)}
                  onChange={(e) =>
                    setOrg({
                      ...org,
                      contactSettings: { ...(org.contactSettings || {}), allowCall: e.target.checked },
                    })
                  }
                  className="h-4 w-4 accent-blue-700"
                />
                Allow Call (Phone {org.phoneVerified ? 'Verified' : 'Unverified'})
              </label>
              <label className="inline-flex items-center gap-2 font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={Boolean(org.contactSettings?.allowEmail)}
                  onChange={(e) =>
                    setOrg({
                      ...org,
                      contactSettings: { ...(org.contactSettings || {}), allowEmail: e.target.checked },
                    })
                  }
                  className="h-4 w-4 accent-blue-700"
                />
                Allow Email ({org.emailVerified ? 'Verified' : 'Unverified'})
              </label>
              <label className="inline-flex items-center gap-2 font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={Boolean(org.contactSettings?.allowWhatsApp)}
                  onChange={(e) =>
                    setOrg({
                      ...org,
                      contactSettings: { ...(org.contactSettings || {}), allowWhatsApp: e.target.checked },
                    })
                  }
                  className="h-4 w-4 accent-blue-700"
                />
                Allow WhatsApp ({org.phoneVerified ? 'Phone Verified' : 'Unverified'})
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-wa" className="block text-xs font-semibold text-slate-700">
                  WhatsApp Business Number (optional)
                </label>
                <input
                  id="prof-wa"
                  value={org.contactSettings?.whatsappNumber || ''}
                  onChange={(e) =>
                    setOrg({
                      ...org,
                      contactSettings: { ...(org.contactSettings || {}), whatsappNumber: e.target.value },
                    })
                  }
                  placeholder="e.g., +919845022334"
                  className="mt-1 min-h-9 w-full rounded border border-slate-300 bg-white px-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="prof-dest" className="block text-xs font-semibold text-slate-700">
                  Approved Destination Address for Google Maps
                </label>
                <input
                  id="prof-dest"
                  value={org.contactSettings?.approvedDestinationAddress || ''}
                  onChange={(e) =>
                    setOrg({
                      ...org,
                      contactSettings: {
                        ...(org.contactSettings || {}),
                        approvedDestinationAddress: e.target.value,
                      },
                    })
                  }
                  placeholder="Leave blank to hide Get Directions until acceptance"
                  className="mt-1 min-h-9 w-full rounded border border-slate-300 bg-white px-2.5 text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-5 text-xs">
              <label className="inline-flex items-center gap-2 font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={Boolean(org.contactSettings?.revealContactBeforeAcceptance)}
                  onChange={(e) =>
                    setOrg({
                      ...org,
                      contactSettings: {
                        ...(org.contactSettings || {}),
                        revealContactBeforeAcceptance: e.target.checked,
                      },
                    })
                  }
                  className="h-4 w-4 accent-blue-700"
                />
                Show enabled verified contact actions on listings before acceptance
              </label>
              <label className="inline-flex items-center gap-2 font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={Boolean(org.contactSettings?.approveDirectionsBeforeAcceptance)}
                  onChange={(e) =>
                    setOrg({
                      ...org,
                      contactSettings: {
                        ...(org.contactSettings || {}),
                        approveDirectionsBeforeAcceptance: e.target.checked,
                      },
                    })
                  }
                  className="h-4 w-4 accent-blue-700"
                />
                Show external Get Directions link for approved destination on public listings
              </label>
            </div>
          </fieldset>

          <button
            type="submit"
            disabled={saving}
            className="min-h-10 rounded-lg bg-[#1d4ed8] px-5 py-2 text-sm font-bold text-white hover:bg-blue-800"
          >
            {saving ? 'Saving...' : 'Save Business Profile'}
          </button>
        </form>

        {/* Right Column: Verification Evidence + Notification Prefs */}
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <FileText className="h-4 w-4 text-blue-700" aria-hidden="true" />
              Verification Evidence ({docs.length})
            </h2>
            <ul className="mt-3 space-y-2 text-xs">
              {docs.map((d) => (
                <li key={d.id} className="rounded-lg border border-slate-200 p-2.5">
                  <div className="flex justify-between font-bold">
                    <span>{d.documentType}</span>
                    <span className="text-emerald-700">{d.reviewStatus}</span>
                  </div>
                  <div className="text-slate-600">{d.fileName}</div>
                </li>
              ))}
            </ul>

            <form onSubmit={handleUploadVerificationDoc} className="mt-4 space-y-2.5 border-t border-slate-100 pt-3">
              <select
                aria-label="Document type"
                value={docForm.documentType}
                onChange={(e) => setDocForm({ ...docForm, documentType: e.target.value })}
                className="min-h-9 w-full rounded border border-slate-300 bg-white px-2 text-xs"
              >
                <option value="Business Registration">Business Registration / Udyam</option>
                <option value="GST Certificate">GST Certificate</option>
                <option value="Other">Authorized Dealership Letter</option>
              </select>
              <input
                aria-label="Document reference"
                value={docForm.referenceText}
                onChange={(e) => setDocForm({ ...docForm, referenceText: e.target.value })}
                placeholder="Registration / GST Ref #"
                className="min-h-9 w-full rounded border border-slate-300 px-2.5 text-xs"
              />
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                onChange={(e) => setDocForm({ ...docForm, file: e.target.files?.[0] || null })}
                className="block w-full text-xs"
              />
              <button
                type="submit"
                disabled={saving}
                className="min-h-9 w-full rounded-lg bg-slate-900 text-xs font-bold text-white hover:bg-slate-800"
              >
                Upload Business Evidence
              </button>
            </form>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Bell className="h-4 w-4 text-blue-700" aria-hidden="true" />
              Notification Channels
            </h2>
            <div className="mt-3 space-y-2 text-sm">
              {[
                ['inApp', 'In-App Alerts (Required)'],
                ['email', 'Email Notifications (Log)'],
                ['push', 'Web Push Alerts (Configurable)'],
                ['urgentAlerts', 'Urgent Line-Down Priority Alerts'],
              ].map(([k, label]) => (
                <label key={k} className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    disabled={k === 'inApp'}
                    checked={Boolean(prefs[k])}
                    onChange={(e) => setPrefs({ ...prefs, [k]: e.target.checked })}
                    className="h-4 w-4 accent-blue-700"
                  />
                  {label}
                </label>
              ))}
              <button
                type="button"
                onClick={handleSavePrefs}
                className="mt-2 min-h-9 w-full rounded-lg border border-slate-300 bg-slate-50 text-xs font-bold text-slate-800 hover:bg-slate-100"
              >
                Save Notification Preferences
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* Team Members */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Users className="h-5 w-5 text-blue-700" aria-hidden="true" />
          Organisation Members &amp; Roles ({members.length})
        </h2>

        <div className="mt-4 grid gap-6 md:grid-cols-2">
          <ul className="space-y-2">
            {members.map((m) => (
              <li key={m.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm">
                <div>
                  <div className="font-bold text-slate-900">{m.name}</div>
                  <div className="text-xs text-slate-600">{m.email}</div>
                </div>
                <div className="text-xs font-semibold text-blue-800">{(m.roles || []).join(', ')}</div>
              </li>
            ))}
          </ul>

          <form onSubmit={handleAddMember} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <h3 className="text-sm font-bold text-slate-900">Add Team Member</h3>
            <input
              required
              placeholder="Full Name"
              value={memberForm.name}
              onChange={(e) => setMemberForm({ ...memberForm, name: e.target.value })}
              className="min-h-9 w-full rounded border border-slate-300 bg-white px-2.5 text-sm"
            />
            <input
              required
              type="email"
              placeholder="Email"
              value={memberForm.email}
              onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })}
              className="min-h-9 w-full rounded border border-slate-300 bg-white px-2.5 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                type="password"
                minLength={8}
                placeholder="Temp Password"
                value={memberForm.password}
                onChange={(e) => setMemberForm({ ...memberForm, password: e.target.value })}
                className="min-h-9 rounded border border-slate-300 bg-white px-2.5 text-sm"
              />
              <select
                value={memberForm.role}
                onChange={(e) => setMemberForm({ ...memberForm, role: e.target.value })}
                className="min-h-9 rounded border border-slate-300 bg-white px-2 text-sm"
              >
                <option value="buyer">Buyer</option>
                <option value="factory_supplier">Factory Supplier</option>
                <option value="dealer">Dealer</option>
                <option value="repair_shop">Repair Shop</option>
              </select>
            </div>
            <button type="submit" className="min-h-9 w-full rounded-lg bg-[#1d4ed8] text-xs font-bold text-white">
              Add Member
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
