import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Check,
  Clock3,
  Factory,
  MapPin,
  PackageCheck,
  Search,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const trustSignals = [
  { title: 'Business identity', detail: 'Verification status shown clearly' },
  { title: 'Part condition', detail: 'New, used, repaired, or unknown' },
  { title: 'Stock freshness', detail: 'See when availability was confirmed' },
  { title: 'Match confidence', detail: 'Exact identifiers kept distinct' },
  { title: 'Provenance evidence', detail: 'Documents and references surfaced' },
];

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
    <div className="landing-page">
      <section className="landing-hero">
        <div className="landing-hero__grid" aria-hidden="true" />
        <div className="landing-shell landing-hero__inner">
          <div className="landing-copy">
            <div className="landing-eyebrow"><span /> PEENYA · BENGALURU INDUSTRIAL NETWORK</div>
            <h1>Keep production<br /><em>moving.</em></h1>
            <p className="landing-lede">
              Find industrial spare parts from nearby suppliers, confirm what is actually on the shelf, and move from
              urgent need to a clear conversation.
            </p>

            <form className="landing-search" onSubmit={handleQuickSearch}>
              <label className="landing-search__query">
                <span>PART, OEM NUMBER OR MACHINE</span>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Try 6205-2RSH or a machine model"
                  aria-label="Part name, OEM part number, or machine model"
                />
              </label>
              <label className="landing-search__area">
                <span><MapPin size={13} aria-hidden="true" /> INDUSTRIAL AREA</span>
                <select value={pinCode} onChange={(e) => setPinCode(e.target.value)} aria-label="Industrial area or PIN">
                  {(meta.pinAreas || []).map((p) => (
                    <option key={p.pinCode} value={p.pinCode}>{p.pinCode} · {p.area}</option>
                  ))}
                </select>
              </label>
              <button type="submit" className="landing-search__button" aria-label="Search stock">
                <Search size={19} aria-hidden="true" /><span>Find stock</span>
              </button>
            </form>

            <div className="landing-hero__actions">
              {!user ? (
                <>
                  <Link to="/register" className="landing-primary-link">Register your business <ArrowRight size={16} /></Link>
                  <Link to="/login" className="landing-secondary-link">Sign in or try the pilot</Link>
                </>
              ) : (
                <Link to="/requests/new" className="landing-primary-link">Post a part request <ArrowRight size={16} /></Link>
              )}
              <span className="landing-location-note"><span className="landing-live-dot" /> Local-first sourcing</span>
            </div>
          </div>

          <div className="landing-visual" aria-label="A preview of the marketplace's supplier trust and stock confirmation signals">
            <div className="landing-visual__orbit landing-visual__orbit--outer" />
            <div className="landing-visual__orbit landing-visual__orbit--inner" />
            <div className="landing-visual__crosshair" aria-hidden="true">+</div>
            <div className="landing-part-mark" aria-hidden="true">
              <div className="landing-part-mark__ring"><div className="landing-part-mark__core"><Wrench size={39} strokeWidth={1.4} /></div></div>
              <span>INDUSTRIAL<br />SUPPLY</span>
            </div>
            <div className="landing-signal landing-signal--top">
              <span className="landing-signal__icon"><BadgeCheck size={17} /></span>
              <span><b>Verified business</b><small>Identity status visible</small></span>
              <Check className="landing-signal__check" size={15} />
            </div>
            <div className="landing-signal landing-signal--bottom">
              <span className="landing-signal__icon landing-signal__icon--amber"><Clock3 size={17} /></span>
              <span><b>Stock confirmation</b><small>Timestamp shown on listings</small></span>
              <ArrowUpRight className="landing-signal__check" size={15} />
            </div>
            <div className="landing-visual__caption">A clearer view of local industrial supply.</div>
          </div>
        </div>
        <div className="landing-hero__foot"><span>BUILT FOR THE PEOPLE WHO KEEP INDUSTRY RUNNING</span><span>01 — LOCAL DISCOVERY</span></div>
      </section>

      <section className="landing-trust-band" aria-label="Marketplace trust information">
        <div className="landing-shell landing-trust-band__inner">
          <div className="landing-trust-band__intro"><ShieldCheck size={20} /><span>BUY WITH<br />BETTER CONTEXT</span></div>
          {trustSignals.map((item, index) => (
            <div className="landing-trust-item" key={item.title}>
              <span className="landing-trust-item__number">0{index + 1}</span>
              <div><b>{item.title}</b><small>{item.detail}</small></div>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-shell landing-approach">
        <div className="landing-section-heading">
          <p className="landing-kicker">LESS GUESSWORK. BETTER HANDOFFS.</p>
          <h2>From a part number<br />to a supplier conversation.</h2>
        </div>
        <div className="landing-steps">
          <article className="landing-step">
            <span className="landing-step__index">01</span>
            <div className="landing-step__icon"><Search size={20} /></div>
            <h3>Search the local network</h3>
            <p>Look up OEM numbers, specifications, and machine references across nearby public listings.</p>
            <Link to="/search">Explore available parts <ArrowRight size={15} /></Link>
          </article>
          <article className="landing-step">
            <span className="landing-step__index">02</span>
            <div className="landing-step__icon"><PackageCheck size={20} /></div>
            <h3>Check the details</h3>
            <p>Review condition, match confidence, evidence references, and the supplier's stock confirmation.</p>
            <span className="landing-step__note">Clear listing information</span>
          </article>
          <article className="landing-step">
            <span className="landing-step__index">03</span>
            <div className="landing-step__icon"><ArrowUpRight size={20} /></div>
            <h3>Agree before reserving</h3>
            <p>Ask questions, confirm quantity and terms, then reserve stock through the enquiry workflow.</p>
            <span className="landing-step__note">Supplier-confirmed availability</span>
          </article>
        </div>
      </section>

      <section className="landing-roles">
        <div className="landing-shell landing-roles__inner">
          <div className="landing-section-heading landing-section-heading--light">
            <p className="landing-kicker">ONE NETWORK, DIFFERENT OPERATIONS</p>
            <h2>Made for the whole<br />maintenance supply chain.</h2>
            <p>Factories, dealers, and repair workshops can take part as buyers, suppliers, or both.</p>
          </div>
          <div className="landing-role-list">
            <div className="landing-role"><span><Factory size={20} /></span><div><b>Factories & maintenance teams</b><p>Find parts, post urgent requirements, and track supplier replies.</p></div><ArrowUpRight size={18} /></div>
            <div className="landing-role"><span><PackageCheck size={20} /></span><div><b>Industrial dealers</b><p>Publish available stock, confirm shelf counts, and respond to enquiries.</p></div><ArrowUpRight size={18} /></div>
            <div className="landing-role"><span><Wrench size={20} /></span><div><b>Repair workshops</b><p>Describe refurbished parts with repair history and known condition details.</p></div><ArrowUpRight size={18} /></div>
          </div>
        </div>
      </section>

      <section className="landing-shell landing-bottom-cta">
        <div className="landing-bottom-cta__mark"><Check size={20} /></div>
        <div><p className="landing-kicker">A MORE INFORMED FIRST STEP</p><h2>Find the part. Verify the details. Keep work moving.</h2></div>
        <Link to={user ? '/search' : '/register'}>{user ? 'Search parts' : 'Join the network'} <ArrowRight size={16} /></Link>
      </section>

      <div className="landing-shell landing-disclaimer">
        The platform supports discovery, enquiries, and stock reservations. It does not process payments or certify part authenticity; safety-critical components require qualified engineering review.
      </div>
    </div>
  );
}
