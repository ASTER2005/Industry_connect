import {
  CATEGORY_CRITICAL_ATTRIBUTES,
  DEFAULT_STALE_STOCK_DAYS,
  PIN_COORDINATES,
} from '../constants.js';
import { parseJson } from '../db.js';

function normalizeToken(val) {
  if (val === null || val === undefined) return '';
  return String(val)
    .trim()
    .toLowerCase()
    .replace(/[\s\-_./]+/g, '');
}

function normalizeText(val) {
  if (val === null || val === undefined) return '';
  return String(val).trim().toLowerCase();
}

export function computeDistanceKm(lat1, lng1, lat2, lng2) {
  if (
    typeof lat1 !== 'number' ||
    typeof lng1 !== 'number' ||
    typeof lat2 !== 'number' ||
    typeof lng2 !== 'number'
  ) {
    return null;
  }
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function resolvePinCoordinates(pinCode) {
  if (!pinCode) return null;
  return PIN_COORDINATES[String(pinCode).trim()] || null;
}

export function isListingStockStale(listing, org) {
  const days = org?.staleThresholdDays || DEFAULT_STALE_STOCK_DAYS;
  if (!listing?.stockConfirmedAt) return true;
  const confirmedMs = Date.parse(listing.stockConfirmedAt);
  if (Number.isNaN(confirmedMs)) return true;
  const ageDays = (Date.now() - confirmedMs) / (1000 * 60 * 60 * 24);
  return ageDays > days || listing.status === 'Needs Reconfirmation';
}

/**
 * Deterministic scoring and match classification (PRD Section 7.2).
 * Never claims "Compatible" purely from text similarity:
 * - "Exact Identifier Match": exact manufacturer part number or exact cross-ref/SKU
 * - "Suggested Match": technical attributes, category, title, or equipment match
 */
export function scoreListingMatch(listing, queryParams = {}, buyerCoords = null) {
  const {
    q = '',
    partNumber = '',
    manufacturer = '',
    machineModel = '',
    category = '',
    specs = {},
  } = queryParams;

  const qNorm = normalizeText(q);
  const qCompact = normalizeToken(q);
  const pnCompact = normalizeToken(partNumber || q);
  const mfgNorm = normalizeText(manufacturer);
  const machineNorm = normalizeText(machineModel);

  const listingPnCompact = normalizeToken(listing.partNumber);
  const listingSkuCompact = normalizeToken(listing.supplierSku);
  const crossRefs = (Array.isArray(listing.crossReferences)
    ? listing.crossReferences
    : parseJson(listing.crossReferences, [])
  ).map(normalizeToken);
  const listingSpecs =
    typeof listing.specifications === 'object' && listing.specifications !== null
      ? listing.specifications
      : parseJson(listing.specifications, {});
  const listingTitle = normalizeText(listing.title);
  const listingMfg = normalizeText(listing.manufacturer);
  const listingMachines = normalizeText(listing.compatibleMachines);
  const listingCategory = listing.category;

  let score = 0;
  const matchReasons = [];
  let matchKind = 'Suggested Match'; // Never "Compatible" from text alone!
  let matchConfidence = 'Low';

  // 1. Exact manufacturer part number match
  const isKnownPartNum = listingPnCompact && listingPnCompact !== 'unknown';
  if (pnCompact && isKnownPartNum && listingPnCompact === pnCompact) {
    score += 120;
    matchKind = 'Exact Identifier Match';
    matchConfidence = 'Exact Part Number';
    matchReasons.push(`Exact manufacturer part number match (${listing.partNumber})`);
  } else if (pnCompact && isKnownPartNum && listingPnCompact.includes(pnCompact) && pnCompact.length >= 4) {
    score += 45;
    matchReasons.push(`Partial part number match (${listing.partNumber})`);
  }

  // 2. Exact supplier SKU or cross-reference match
  if (pnCompact && listingSkuCompact && listingSkuCompact === pnCompact) {
    score += 100;
    if (matchKind !== 'Exact Identifier Match') {
      matchKind = 'Exact Identifier Match';
      matchConfidence = 'Exact Supplier SKU';
    }
    matchReasons.push(`Exact supplier SKU match (${listing.supplierSku})`);
  } else if (pnCompact && crossRefs.includes(pnCompact)) {
    score += 95;
    if (matchKind !== 'Exact Identifier Match') {
      matchKind = 'Exact Identifier Match';
      matchConfidence = 'Exact Cross-Reference';
    }
    matchReasons.push('Exact cross-reference identifier match');
  }

  // 3. Matching critical technical attributes per category
  const criticalKeys = CATEGORY_CRITICAL_ATTRIBUTES[listingCategory] || [];
  let matchedCritical = 0;
  let checkedCritical = 0;
  for (const key of criticalKeys) {
    const reqVal = specs?.[key];
    if (reqVal !== undefined && reqVal !== null && String(reqVal).trim() !== '') {
      checkedCritical++;
      const listVal = listingSpecs?.[key];
      if (listVal !== undefined && normalizeToken(listVal) === normalizeToken(reqVal)) {
        matchedCritical++;
        score += 22;
      }
    }
  }
  if (matchedCritical > 0) {
    matchReasons.push(
      `Matched ${matchedCritical}/${checkedCritical} critical ${listingCategory} attributes`
    );
    if (matchKind !== 'Exact Identifier Match' && matchedCritical === checkedCritical && checkedCritical >= 2) {
      matchConfidence = 'High Spec Overlap';
    }
  }

  // 4. Manufacturer match
  if (mfgNorm && listingMfg && listingMfg !== 'unknown') {
    if (listingMfg === mfgNorm || listingMfg.includes(mfgNorm) || mfgNorm.includes(listingMfg)) {
      score += 20;
      matchReasons.push(`Manufacturer: ${listing.manufacturer}`);
    }
  }

  // 5. Category & name / equipment / spec keyword similarity
  if (category && listingCategory === category) {
    score += 18;
  }

  if (machineNorm && listingMachines && listingMachines.includes(machineNorm)) {
    score += 25;
    matchReasons.push(`Equipment reference: ${machineModel}`);
  }

  if (qNorm) {
    const tokens = qNorm.split(/\s+/).filter((t) => t.length >= 2);
    const haystack = [
      listingTitle,
      listingMfg,
      normalizeText(listing.partNumber),
      normalizeText(listing.supplierSku),
      listingMachines,
      normalizeText(listing.category),
      normalizeText(JSON.stringify(listingSpecs)),
      normalizeText(crossRefs.join(' ')),
    ].join(' ');

    let tokenHits = 0;
    for (const tok of tokens) {
      if (haystack.includes(tok)) tokenHits++;
    }
    if (qCompact && normalizeToken(listingTitle).includes(qCompact)) {
      score += 30;
      matchReasons.push('Direct title match');
    } else if (tokens.length > 0 && tokenHits > 0) {
      score += Math.round((tokenHits / tokens.length) * 28);
      matchReasons.push(`Keyword match (${tokenHits}/${tokens.length} terms)`);
    }
  }

  // 6. Stock availability & freshness
  const availableQty = Math.max(0, (listing.quantity || 0) - (listing.reservedQuantity || 0));
  if (availableQty > 0) {
    score += 15;
  } else {
    score -= 40;
  }
  if (listing.isStale) {
    score -= 12;
  } else {
    score += 8;
  }

  // 7. Approximate distance proximity
  let distanceKm = null;
  if (
    buyerCoords &&
    typeof listing.supplierLatitude === 'number' &&
    typeof listing.supplierLongitude === 'number'
  ) {
    distanceKm = computeDistanceKm(
      buyerCoords.lat,
      buyerCoords.lng,
      listing.supplierLatitude,
      listing.supplierLongitude
    );
    if (distanceKm !== null) {
      if (distanceKm <= 3) score += 16;
      else if (distanceKm <= 10) score += 10;
      else if (distanceKm <= 25) score += 5;
    }
  }

  // 8. Supplier verification & response reliability
  if (listing.supplierVerificationStatus === 'Verified') {
    score += 10;
  }
  if (typeof listing.supplierAvgResponseMinutes === 'number') {
    if (listing.supplierAvgResponseMinutes <= 30) score += 10;
    else if (listing.supplierAvgResponseMinutes <= 120) score += 5;
  }

  if (matchConfidence === 'Low' && score >= 40) {
    matchConfidence = 'Moderate';
  }

  const hasQuery = Boolean(
    qNorm || pnCompact || mfgNorm || machineNorm || Object.keys(specs || {}).some((k) => specs[k])
  );
  const matchedQuery = !hasQuery || matchReasons.length > 0;

  return {
    score,
    matchKind,
    matchConfidence,
    matchReasons,
    distanceKm,
    availableQuantity: availableQty,
    matchedQuery,
  };
}
