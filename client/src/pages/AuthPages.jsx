import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, Building2, LogIn, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../lib/api.js';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState([]);
  const [demoPass, setDemoPass] = useState('PilotDemo#2026');

  useEffect(() => {
    apiFetch('/auth/demo-accounts')
      .then((d) => {
        setDemoAccounts(d.accounts || []);
        if (d.demoPasswordHint) setDemoPass(d.demoPasswordHint);
      })
      .catch(() => {});
  }, []);

  const submitLogin = async (targetEmail, targetPassword) => {
    setError('');
    setBusy(true);
    try {
      const data = await login(targetEmail, targetPassword);
      const roles = data.user.roles || [];
      if (roles.includes('admin')) navigate('/admin');
      else if (roles.includes('buyer')) navigate('/buyer');
      else navigate('/supplier');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submitLogin(email, password);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="grid gap-8 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h1 className="text-xl font-bold text-slate-900">Sign in to your account</h1>
          <p className="mt-1 text-sm text-slate-600">
            Access spare-part search, urgent requests, inventory, and live enquiries.
          </p>

          {error && (
            <div role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm text-red-900">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-sm font-semibold text-slate-800">
                Work Email <span aria-hidden="true">*</span>
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="msp-input mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm font-semibold text-slate-800">
                Password <span aria-hidden="true">*</span>
              </label>
              <input
                id="login-password"
                name="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="msp-input mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>

            <div className="flex items-center justify-between text-sm">
              <Link to="/reset-password" className="font-semibold text-blue-700 hover:underline">
                Reset credentials?
              </Link>
              <Link to="/register" className="font-semibold text-slate-700 hover:underline">
                Register business
              </Link>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#1d4ed8] px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              {busy ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        </div>

        <aside className="rounded-xl border border-slate-200 bg-slate-50 p-6">
          <h2 className="text-base font-bold text-slate-900">Pilot Cluster Quick Sign-In</h2>
          <p className="mt-1 text-xs text-slate-600">
            Test any role in the Peenya Industrial Cluster immediately (password: <code>{demoPass}</code>).
          </p>

          <ul className="mt-4 space-y-2.5">
            {demoAccounts.map((acc) => (
              <li key={acc.email}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => submitLogin(acc.email, demoPass)}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left transition hover:border-blue-400 hover:bg-blue-50/40"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900">{acc.orgName}</div>
                    <div className="text-xs text-slate-600">
                      {acc.businessType} · Roles: {acc.roles.join(', ')} · {acc.verificationStatus}
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register, meta } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    legalName: '',
    displayName: '',
    businessType: 'Factory & Buyer',
    gstin: '',
    pinCode: '560058',
    industrialArea: 'Peenya Industrial Area Phase 1-3',
    address: '',
    operatingHours: 'Mon-Sat 09:00-18:00',
    capBuyer: true,
    capSupplier: true,
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handlePinChange = (pin) => {
    const found = (meta.pinAreas || []).find((p) => p.pinCode === pin);
    setForm((f) => ({
      ...f,
      pinCode: pin,
      industrialArea: found ? found.area : f.industrialArea,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const roles = [];
      if (form.capBuyer) roles.push('buyer');
      if (form.capSupplier) {
        if (form.businessType === 'Industrial Dealer') roles.push('dealer');
        else if (form.businessType === 'Repair Shop') roles.push('repair_shop');
        else roles.push('factory_supplier');
      }
      if (!roles.length) roles.push('buyer');

      await register({
        ...form,
        capabilities: [form.capBuyer ? 'buyer' : null, form.capSupplier ? 'supplier' : null].filter(Boolean),
        roles,
      });
      navigate(form.capBuyer ? '/buyer' : '/supplier');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex items-center gap-2.5">
          <Building2 className="h-6 w-6 text-blue-700" aria-hidden="true" />
          <h1 className="text-xl font-bold text-slate-900">Register Industrial Business</h1>
        </div>
        <p className="mt-1 text-sm text-slate-600">
          Your organisation can operate as a buyer, supplier, or both. Exact street addresses remain hidden until an
          enquiry is accepted.
        </p>

        {error && (
          <div role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm text-red-900">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-name" className="block text-sm font-semibold text-slate-800">
                Contact Person Full Name *
              </label>
              <input
                id="reg-name"
                required
                autoComplete="name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="msp-input mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="reg-phone" className="block text-sm font-semibold text-slate-800">
                Work Phone
              </label>
              <input
                id="reg-phone"
                type="tel"
                autoComplete="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="msp-input mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-email" className="block text-sm font-semibold text-slate-800">
                Work Email *
              </label>
              <input
                id="reg-email"
                type="email"
                required
                autoComplete="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="msp-input mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="reg-password" className="block text-sm font-semibold text-slate-800">
                Password *
              </label>
              <span id="reg-pwd-hint" className="block text-xs text-slate-500">
                Minimum 8 characters.
              </span>
              <input
                id="reg-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                aria-describedby="reg-pwd-hint"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="msp-input mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-legal" className="block text-sm font-semibold text-slate-800">
                Business Legal Name *
              </label>
              <input
                id="reg-legal"
                required
                value={form.legalName}
                onChange={(e) => setForm({ ...form, legalName: e.target.value })}
                className="msp-input mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="reg-display" className="block text-sm font-semibold text-slate-800">
                Display Name
              </label>
              <input
                id="reg-display"
                value={form.displayName}
                onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                className="msp-input mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-type" className="block text-sm font-semibold text-slate-800">
                Business Type *
              </label>
              <select
                id="reg-type"
                value={form.businessType}
                onChange={(e) => setForm({ ...form, businessType: e.target.value })}
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                {(meta.businessTypes || ['Factory', 'Industrial Dealer', 'Repair Shop', 'Factory & Buyer']).map((bt) => (
                  <option key={bt} value={bt}>
                    {bt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="reg-gstin" className="block text-sm font-semibold text-slate-800">
                GSTIN (Optional at signup)
              </label>
              <input
                id="reg-gstin"
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: e.target.value })}
                placeholder="e.g., 29AABCA4821K1Z5"
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm uppercase"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-pin" className="block text-sm font-semibold text-slate-800">
                Industrial Area / PIN Code *
              </label>
              <select
                id="reg-pin"
                value={form.pinCode}
                onChange={(e) => handlePinChange(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                {(meta.pinAreas || []).map((p) => (
                  <option key={p.pinCode} value={p.pinCode}>
                    {p.pinCode} — {p.area}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="reg-hours" className="block text-sm font-semibold text-slate-800">
                Operating Hours
              </label>
              <input
                id="reg-hours"
                value={form.operatingHours}
                onChange={(e) => setForm({ ...form, operatingHours: e.target.value })}
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-address" className="block text-sm font-semibold text-slate-800">
              Street / Plot Address (kept private until enquiry acceptance)
            </label>
            <textarea
              id="reg-address"
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"
            />
          </div>

          <fieldset className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <legend className="px-1 text-sm font-bold text-slate-800">Platform Capabilities</legend>
            <div className="mt-2 flex flex-wrap gap-6">
              <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={form.capBuyer}
                  onChange={(e) => setForm({ ...form, capBuyer: e.target.checked })}
                  className="h-4 w-4 accent-blue-700"
                />
                Buy / Source Spare Parts (Buyer)
              </label>
              <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={form.capSupplier}
                  onChange={(e) => setForm({ ...form, capSupplier: e.target.checked })}
                  className="h-4 w-4 accent-blue-700"
                />
                List Inventory / Respond to Enquiries (Supplier)
              </label>
            </div>
          </fieldset>

          <button
            type="submit"
            disabled={busy}
            className="min-h-11 w-full rounded-lg bg-[#1d4ed8] px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60"
          >
            {busy ? 'Creating Account...' : 'Create Business Account'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const { announce } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState(1);
  const [pilotTokenHint, setPilotTokenHint] = useState('');
  const [error, setError] = useState('');

  const handleRequest = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const data = await apiFetch('/auth/forgot-password', {
        method: 'POST',
        body: { email },
      });
      if (data.pilotResetToken) {
        setPilotTokenHint(data.pilotResetToken);
        setToken(data.pilotResetToken);
      }
      setStep(2);
      announce('Reset token generated.', 'info');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/auth/reset-password', {
        method: 'POST',
        body: { email, token, newPassword },
      });
      announce('Password reset successfully. Please sign in.', 'success');
      navigate('/login');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-blue-700" aria-hidden="true" />
          <h1 className="text-xl font-bold text-slate-900">Reset Credentials</h1>
        </div>
        {error && (
          <div role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
            {error}
          </div>
        )}

        {step === 1 ? (
          <form onSubmit={handleRequest} className="mt-5 space-y-4">
            <div>
              <label htmlFor="rst-email" className="block text-sm font-semibold text-slate-800">
                Registered Email *
              </label>
              <input
                id="rst-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="msp-input mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <button
              type="submit"
              className="min-h-11 w-full rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-bold text-white hover:bg-blue-800"
            >
              Generate Reset Token
            </button>
          </form>
        ) : (
          <form onSubmit={handleReset} className="mt-5 space-y-4">
            {pilotTokenHint && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                <strong>Pilot Token (no SMTP in demo):</strong> <code>{pilotTokenHint}</code>
              </div>
            )}
            <div>
              <label htmlFor="rst-token" className="block text-sm font-semibold text-slate-800">
                Reset Token *
              </label>
              <input
                id="rst-token"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label htmlFor="rst-pwd" className="block text-sm font-semibold text-slate-800">
                New Password (8+ chars) *
              </label>
              <input
                id="rst-pwd"
                type="password"
                minLength={8}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="msp-input mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <button
              type="submit"
              className="min-h-11 w-full rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-bold text-white hover:bg-blue-800"
            >
              Update Password
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
