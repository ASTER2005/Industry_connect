import React, { useState } from 'react';
import { Phone, Mail, MessageCircle, Navigation, ExternalLink, MapPin } from 'lucide-react';

export default function SupplierActionsPanel({ supplier, distanceKm = null }) {
  const [originCoords, setOriginCoords] = useState(null);
  const [locStatus, setLocStatus] = useState('');

  if (!supplier) return null;

  const channels = supplier.optionalContactChannels || {};
  const dirs = supplier.locationDirections || {};
  const hasAnyChannel = Boolean(channels.call || channels.email || channels.whatsapp);

  const requestCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocStatus('Browser geolocation unavailable; enter starting point inside Google Maps.');
      return;
    }
    setLocStatus('Requesting location permission...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOriginCoords({
          lat: pos.coords.latitude.toFixed(6),
          lng: pos.coords.longitude.toFixed(6),
        });
        setLocStatus('Current location attached as starting point.');
      },
      () => {
        setOriginCoords(null);
        setLocStatus('Location permission declined; Google Maps will let you enter a starting point.');
      },
      { timeout: 6000 }
    );
  };

  const buildMapsUrl = () => {
    if (!dirs.hasApprovedDestination || !dirs.approvedDestinationAddress) return null;
    const params = new URLSearchParams({
      api: '1',
      destination: dirs.approvedDestinationAddress,
    });
    if (originCoords) {
      params.set('origin', `${originCoords.lat},${originCoords.lng}`);
    }
    return `https://www.google.com/maps/dir/?${params.toString()}`;
  };

  const mapsUrl = buildMapsUrl();

  return (
    <div className="space-y-4">
      {/* Location & External Google Maps Directions (FR-20) */}
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
        <div className="flex items-start gap-2">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-600" aria-hidden="true" />
          <div className="flex-1">
            <div className="font-bold text-slate-900">Location &amp; Directions</div>
            <div className="mt-0.5 text-slate-700">
              {supplier.industrialArea} (PIN {supplier.pinCode})
            </div>
            {distanceKm !== null && (
              <div className="tabular-nums mt-0.5 font-semibold text-blue-800">
                ~{distanceKm} km approximate distance (straight-line estimate)
              </div>
            )}

            {mapsUrl ? (
              <div className="mt-2.5 space-y-2">
                <div className="rounded border border-emerald-200 bg-emerald-50 p-2 text-emerald-950">
                  <strong>Approved Destination:</strong> {dirs.approvedDestinationAddress}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#1d4ed8] px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-800"
                  >
                    <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                    Get Directions (Google Maps)
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>

                  {!originCoords && (
                    <button
                      type="button"
                      onClick={requestCurrentLocation}
                      className="min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Use my location as origin
                    </button>
                  )}
                </div>

                {locStatus && <div className="text-[11px] text-slate-600">{locStatus}</div>}
                <p className="text-[11px] text-slate-500">
                  Opens external Google Maps in a new tab. Platform does not embed maps or calculate live routes or
                  delivery ETAs.
                </p>
              </div>
            ) : (
              <p className="mt-1.5 text-[11px] text-slate-500">
                Area-level location only. Exact destination and external Get Directions link appear only when approved
                by the supplier or after enquiry acceptance.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Optional Verified Contact Channels (FR-19) */}
      <div className="rounded-lg border border-slate-200 bg-white p-3.5 text-xs">
        <div className="font-bold text-slate-900">Direct Contact Channels (Optional)</div>
        {hasAnyChannel ? (
          <div className="mt-2 space-y-2">
            <div className="flex flex-wrap gap-2">
              {channels.call && (
                <a
                  href={`tel:${channels.call.phone}`}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-900 hover:bg-slate-100"
                >
                  <Phone className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                  Call ({channels.call.phone})
                </a>
              )}
              {channels.email && (
                <a
                  href={`mailto:${channels.email.email}`}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-900 hover:bg-slate-100"
                >
                  <Mail className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                  Email
                </a>
              )}
              {channels.whatsapp && (
                <a
                  href={`https://wa.me/${channels.whatsapp.whatsappDigits}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-950 hover:bg-emerald-100"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  WhatsApp
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              Verified channels enabled by supplier. In-platform enquiry remains the primary communication and audit
              trail.
            </p>
          </div>
        ) : (
          <p className="mt-1 text-[11px] text-slate-500">
            Private phone and email details are protected by supplier privacy settings. Use the in-platform{' '}
            <strong>Contact Supplier</strong> enquiry workflow as the primary audit trail.
          </p>
        )}
      </div>
    </div>
  );
}
