import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, Phone, Clock, ShieldCheck, CheckCircle2, LifeBuoy, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch, formatRelativeTime } from '../lib/api.js';

export default function ContactUsPage() {
  const { user, organisation, meta, announce } = useAuth();
  const [supportInfo, setSupportInfo] = useState(
    meta.platformSupportInfo || {
      email: 'support@missingsparepart.in',
      phone: '+91-80-40001000',
      operatingHours: 'Mon–Sat, 08:30–19:30 IST',
      responseSla: 'Within 4 business hours',
      privacyNotice:
        'Your contact details are used solely to respond to your support request and are routed only to authorised platform support staff. Private administrator contact details are never exposed.',
    }
  );
  const [categories, setCategories] = useState(
    meta.supportCategories || [
      'General Question',
      'Account/Login Help',
      'Technical Issue',
      'Report a Listing/User',
      'Complaint',
      'Partnership',
    ]
  );

  const [form, setForm] = useState({
    fullName: user?.name || '',
    businessName: organisation?.displayName || '',
    email: user?.email || '',
    phone: user?.phone || '',
    category: 'General Question',
    subject: '',
    message: '',
    website: '', // Honeypot field for bot/spam protection
  });

  const [myTickets, setMyTickets] = useState([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState(null);

  useEffect(() => {
    apiFetch('/support/info')
      .then((d) => {
        if (d.support) setSupportInfo(d.support);
        if (d.categories?.length) setCategories(d.categories);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (user) {
      setForm((prev) => ({
        ...prev,
        fullName: prev.fullName || user.name || '',
        businessName: prev.businessName || organisation?.displayName || '',
        email: prev.email || user.email || '',
        phone: prev.phone || user.phone || '',
      }));
      apiFetch('/support/my-tickets')
        .then((d) => setMyTickets(d.tickets || []))
        .catch(() => {});
    }
  }, [user, organisation]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.email.trim() && !form.phone.trim()) {
      setError('Please enter at least an email address or a phone number so our team can respond.');
      return;
    }
    setSubmitting(true);
    try {
      const data = await apiFetch('/support/tickets', {
        method: 'POST',
        body: form,
      });
      setSubmittedTicket(data);
      setForm((prev) => ({ ...prev, subject: '', message: '', website: '' }));
      announce(`Support ticket ${data.ticketNumber} submitted.`, 'success');
      if (user) {
        const tData = await apiFetch('/support/my-tickets');
        setMyTickets(tData.tickets || []);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-950">
        <strong>Platform Support Only:</strong> Use this form to contact <strong>The Missing Spare Part</strong> team
        for account help, technical issues, reporting, complaints, or partnerships. Looking to buy a part?{' '}
        <Link to="/search" className="font-bold underline hover:text-blue-700">
          Search listings and use Contact Supplier on the part page
        </Link>
        .
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-3">
        {/* Form Column */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
          <div className="flex items-center gap-2.5">
            <LifeBuoy className="h-6 w-6 text-blue-700" aria-hidden="true" />
            <h1 className="text-2xl font-bold text-slate-900">Contact Us — Platform Support</h1>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Submit an enquiry or support request. You will receive a confirmation and reference number immediately.
          </p>

          {submittedTicket && (
            <div
              role="status"
              className="mt-5 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-950"
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
                <div>
                  <div className="font-bold">Support Request Submitted</div>
                  <p className="mt-1">
                    Your reference number is{' '}
                    <code className="rounded bg-white px-2 py-0.5 font-mono font-bold text-emerald-900">
                      {submittedTicket.ticketNumber}
                    </code>
                    . Our support/admin team has received your submission.
                  </p>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm text-red-900">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {/* Accessible spam honeypot */}
            <div className="visually-hidden" aria-hidden="true">
              <label htmlFor="sup-website">Leave this field empty</label>
              <input
                id="sup-website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={form.website}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="sup-name" className="block text-sm font-semibold text-slate-800">
                  Full Name *
                </label>
                <input
                  id="sup-name"
                  required
                  autoComplete="name"
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="msp-input mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="sup-biz" className="block text-sm font-semibold text-slate-800">
                  Business Name (Optional)
                </label>
                <input
                  id="sup-biz"
                  autoComplete="organization"
                  value={form.businessName}
                  onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="sup-email" className="block text-sm font-semibold text-slate-800">
                  Email Address
                </label>
                <span id="sup-contact-hint" className="block text-xs text-slate-500">
                  Provide at least an email or phone number.
                </span>
                <input
                  id="sup-email"
                  type="email"
                  autoComplete="email"
                  aria-describedby="sup-contact-hint"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="msp-input mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="sup-phone" className="block text-sm font-semibold text-slate-800">
                  Phone Number
                </label>
                <span className="block text-xs text-slate-500">Include country/STD code if applicable.</span>
                <input
                  id="sup-phone"
                  type="tel"
                  autoComplete="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="sup-cat" className="block text-sm font-semibold text-slate-800">
                  Enquiry Category *
                </label>
                <select
                  id="sup-cat"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="sup-subj" className="block text-sm font-semibold text-slate-800">
                  Subject *
                </label>
                <input
                  id="sup-subj"
                  required
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  placeholder="Brief summary of your question or issue"
                  className="msp-input mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="sup-msg" className="block text-sm font-semibold text-slate-800">
                Message *
              </label>
              <span id="sup-msg-hint" className="block text-xs text-slate-500">
                Minimum 10 characters. Include listing/enquiry IDs if reporting an issue.
              </span>
              <textarea
                id="sup-msg"
                rows={4}
                required
                minLength={10}
                aria-describedby="sup-msg-hint"
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                className="msp-input mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#1d4ed8] px-6 py-2.5 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {submitting ? 'Submitting Request...' : 'Submit Support Request'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </section>

        {/* Platform Contact Details & Privacy Notice */}
        <aside className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">Platform Support Channels</h2>
            <ul className="mt-4 space-y-3 text-sm text-slate-700">
              <li className="flex items-start gap-2.5">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
                <div>
                  <div className="text-xs font-semibold uppercase text-slate-500">Support Email</div>
                  <a href={`mailto:${supportInfo.email}`} className="font-semibold text-blue-700 hover:underline">
                    {supportInfo.email}
                  </a>
                </div>
              </li>
              {supportInfo.phone && (
                <li className="flex items-start gap-2.5">
                  <Phone className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
                  <div>
                    <div className="text-xs font-semibold uppercase text-slate-500">Support Desk Phone</div>
                    <a href={`tel:${supportInfo.phone}`} className="font-semibold text-slate-900 hover:underline">
                      {supportInfo.phone}
                    </a>
                  </div>
                </li>
              )}
              <li className="flex items-start gap-2.5">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
                <div>
                  <div className="text-xs font-semibold uppercase text-slate-500">Operating Hours</div>
                  <div>{supportInfo.operatingHours}</div>
                  <div className="text-xs text-slate-500">{supportInfo.responseSla}</div>
                </div>
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-xs text-slate-700">
            <div className="flex items-center gap-1.5 font-bold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              Privacy &amp; Data Handling Notice
            </div>
            <p className="mt-1.5 leading-relaxed">{supportInfo.privacyNotice}</p>
          </div>

          {user && myTickets.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">Your Support Tickets ({myTickets.length})</h2>
              <ul className="mt-3 space-y-2.5 text-xs">
                {myTickets.slice(0, 5).map((t) => (
                  <li key={t.id} className="rounded-lg border border-slate-200 p-2.5">
                    <div className="flex items-center justify-between font-bold">
                      <code className="text-blue-800">{t.ticketNumber}</code>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px]">{t.status}</span>
                    </div>
                    <div className="mt-1 font-semibold text-slate-800">{t.subject}</div>
                    <div className="text-slate-500">
                      {t.category} · {formatRelativeTime(t.createdAt)}
                    </div>
                    {t.adminNotes && (
                      <div className="mt-1 rounded bg-emerald-50 p-1.5 text-emerald-900">
                        <strong>Support Note:</strong> {t.adminNotes}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
