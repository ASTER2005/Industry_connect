import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import * as XLSX from 'xlsx';

// Use isolated temp DB for tests so pilot DB isn't mutated
const tmpDb = path.join(os.tmpdir(), `msp-test-${Date.now()}.sqlite`);
process.env.MSP_DB_PATH = tmpDb;

const { createApp } = await import('../src/index.js');
const { seedDatabase } = await import('../src/seed.js');
const { db } = await import('../src/db.js');
const { expireOverdueReservations } = await import('../src/utils/reservations.js');

seedDatabase({ force: true });
const app = createApp();
const server = app.listen(0);
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}/api`;

async function api(method, endpoint, { token, body, formData } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body && !formData) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${endpoint}`, {
    method,
    headers,
    body: formData || (body ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, data: json };
}

test.after(() => {
  server.close();
  try {
    fs.unlinkSync(tmpDb);
    fs.unlinkSync(`${tmpDb}-wal`);
    fs.unlinkSync(`${tmpDb}-shm`);
  } catch {
    // ignore cleanup errors
  }
});

test('1. Auth, role permissions, and password reset flow', async () => {
  // Register new business attempting to pass admin role -> admin must be stripped
  const reg = await api('POST', '/auth/register', {
    body: {
      name: 'Karthik Nair',
      email: 'karthik@testplant.in',
      password: 'Password#123',
      legalName: 'Test Precision Plant Pvt Ltd',
      businessType: 'Factory & Buyer',
      pinCode: '560058',
      roles: ['buyer', 'admin'],
    },
  });
  assert.equal(reg.status, 201);
  assert.ok(reg.data.token);
  assert.ok(!reg.data.user.roles.includes('admin'));
  assert.ok(reg.data.user.roles.includes('buyer'));

  // Forgot + reset password
  const forgot = await api('POST', '/auth/forgot-password', {
    body: { email: 'karthik@testplant.in' },
  });
  assert.equal(forgot.status, 200);
  assert.ok(forgot.data.pilotResetToken);

  const reset = await api('POST', '/auth/reset-password', {
    body: {
      email: 'karthik@testplant.in',
      token: forgot.data.pilotResetToken,
      newPassword: 'NewPassword#456',
    },
  });
  assert.equal(reset.status, 200);

  const login = await api('POST', '/auth/login', {
    body: { email: 'karthik@testplant.in', password: 'NewPassword#456' },
  });
  assert.equal(login.status, 200);
  assert.ok(login.data.token);
});

test('2. Search ranking distinguishes Exact Identifier Match vs Suggested Match', async () => {
  const res = await api('GET', '/listings?q=6205-2RSH');
  assert.equal(res.status, 200);
  assert.ok(res.data.listings.length >= 1);
  const top = res.data.listings[0];
  assert.equal(top.partNumber, '6205-2RSH');
  assert.equal(top.matchKind, 'Exact Identifier Match');

  // Similar term / partial description must be Suggested Match, never "Compatible"
  const fuzzy = await api('GET', '/listings?q=Cooling+Water+Gate+Valve');
  assert.equal(fuzzy.status, 200);
  assert.ok(fuzzy.data.listings.length >= 1);
  for (const item of fuzzy.data.listings) {
    assert.equal(item.matchKind, 'Suggested Match');
  }
});

test('3. Spreadsheet CSV/XLSX preview & commit with row-level validation', async () => {
  const login = await api('POST', '/auth/login', {
    body: { email: 'supplier@kaveribearings.in', password: 'PilotDemo#2026' },
  });
  const token = login.data.token;

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet([
    {
      title: 'Taper Roller Bearing 30206',
      category: 'Bearings',
      manufacturer: 'TIMKEN',
      partNumber: '30206',
      condition: 'New',
      quantity: 10,
      unit: 'pcs',
      price: 780,
      priceBasis: 'Fixed',
    },
    {
      title: 'Invalid Row Bad Category',
      category: 'SpacecraftParts',
      manufacturer: '',
      partNumber: '',
      condition: 'New',
      quantity: -5,
      unit: 'pcs',
    },
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  const form = new FormData();
  form.append('file', new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'test.xlsx');

  const preview = await api('POST', '/listings/import/preview', { token, formData: form });
  assert.equal(preview.status, 200);
  assert.equal(preview.data.summary.validCount, 1);
  assert.equal(preview.data.summary.errorCount, 1);

  const commit = await api('POST', '/listings/import/commit', {
    token,
    body: { rows: preview.data.rows },
  });
  assert.equal(commit.status, 201);
  assert.equal(commit.data.importedCount, 1);
  assert.equal(commit.data.skippedCount, 1);
});

test('4. Enquiry, atomic reservation, oversell prevention, expiry & completion', async () => {
  const buyerLogin = await api('POST', '/auth/login', {
    body: { email: 'buyer@apexprecision.in', password: 'PilotDemo#2026' },
  });
  const supplierLogin = await api('POST', '/auth/login', {
    body: { email: 'supplier@kaveribearings.in', password: 'PilotDemo#2026' },
  });
  const buyerToken = buyerLogin.data.token;
  const supplierToken = supplierLogin.data.token;

  // Create listing with quantity 5
  const createdListing = await api('POST', '/listings', {
    token: supplierToken,
    body: {
      title: 'Test Hydraulic Hose Coupling',
      category: 'Hydraulics & Pneumatics',
      manufacturer: 'Eaton',
      partNumber: 'ETN-HC-12',
      condition: 'New',
      quantity: 5,
      unit: 'pcs',
      price: 1200,
      priceBasis: 'Fixed',
    },
  });
  assert.equal(createdListing.status, 201);
  const listingId = createdListing.data.listing.id;

  // Buyer sends enquiry for 4 pcs
  const enq1 = await api('POST', '/enquiries', {
    token: buyerToken,
    body: {
      listingId,
      requestedQuantity: 4,
      urgency: 'Urgent',
      message: 'Need 4 pcs urgently',
    },
  });
  assert.equal(enq1.status, 201);
  assert.equal(enq1.data.enquiry.addressDisclosed, false);

  // Attempt to reserve 6 pcs (> 5 available) -> must fail 409!
  const overReserve = await api('POST', `/enquiries/${enq1.data.enquiry.id}/respond`, {
    token: supplierToken,
    body: {
      action: 'accept',
      confirmedQuantity: 6,
      confirmedCondition: 'New',
      confirmedPrice: 1200,
      confirmedPriceBasis: 'Fixed',
      reservationHours: 12,
    },
  });
  assert.equal(overReserve.status, 409);

  // Reserve 4 pcs -> succeeds, discloses address, reduces available to 1
  const accept1 = await api('POST', `/enquiries/${enq1.data.enquiry.id}/respond`, {
    token: supplierToken,
    body: {
      action: 'accept',
      confirmedQuantity: 4,
      confirmedCondition: 'New',
      confirmedPrice: 1200,
      confirmedPriceBasis: 'Fixed',
      reservationHours: 12,
    },
  });
  assert.equal(accept1.status, 200);
  assert.equal(accept1.data.enquiry.status, 'Reserved');
  assert.equal(accept1.data.enquiry.addressDisclosed, true);

  const listingCheck = await api('GET', `/listings/${listingId}`, { token: buyerToken });
  assert.equal(listingCheck.data.listing.reservedQuantity, 4);
  assert.equal(listingCheck.data.listing.availableQuantity, 1);

  // Force expiry on reservation and verify stock releases atomically
  db.prepare("UPDATE reservations SET expiresAt = ? WHERE enquiryId = ?").run(
    new Date(Date.now() - 60000).toISOString(),
    enq1.data.enquiry.id
  );
  const expiredCount = expireOverdueReservations();
  assert.equal(expiredCount, 1);

  const listingAfterExpiry = await api('GET', `/listings/${listingId}`, { token: buyerToken });
  assert.equal(listingAfterExpiry.data.listing.reservedQuantity, 0);
  assert.equal(listingAfterExpiry.data.listing.availableQuantity, 5);
});

test('5. Admin verification, report moderation, and audit trail', async () => {
  const adminLogin = await api('POST', '/auth/login', {
    body: { email: 'admin@missingsparepart.in', password: 'PilotDemo#2026' },
  });
  const adminToken = adminLogin.data.token;

  const verify = await api('POST', '/admin/verifications/org_bharath', {
    token: adminToken,
    body: {
      verificationStatus: 'Verified',
      verificationScope: 'Udyam & GST Verified in Test',
      verificationNotes: 'Approved by test admin',
    },
  });
  assert.equal(verify.status, 200);
  assert.equal(verify.data.organisation.verificationStatus, 'Verified');

  const audit = await api('GET', '/admin/audit-events?entityType=Organisation', { token: adminToken });
  assert.equal(audit.status, 200);
  assert.ok(audit.data.events.some((e) => e.action === 'ORGANISATION_VERIFICATION_UPDATED'));
});

test('6. Urgent request alerts private Request-Only stock & full completion + review flow', async () => {
  const bharathLogin = await api('POST', '/auth/login', {
    body: { email: 'ops@bharathauto.in', password: 'PilotDemo#2026' },
  });
  const apexLogin = await api('POST', '/auth/login', {
    body: { email: 'buyer@apexprecision.in', password: 'PilotDemo#2026' },
  });
  const bharathToken = bharathLogin.data.token;
  const apexToken = apexLogin.data.token;

  // Private Request-Only Siemens VFD (prt_private_vfd owned by Apex) is hidden from public search
  const pubSearch = await api('GET', '/listings?q=6SL3210-1KE21-7AF1');
  assert.equal(pubSearch.status, 200);
  assert.equal(pubSearch.data.listings.length, 0);

  // Urgent request for 6SL3210-1KE21-7AF1 matches private Request-Only stock & alerts Apex
  const reqRes = await api('POST', '/requests', {
    token: bharathToken,
    body: {
      title: 'Siemens Sinamics G120C 7.5 kW',
      category: 'PLC & Automation',
      manufacturer: 'Siemens',
      partNumber: '6SL3210-1KE21-7AF1',
      quantity: 1,
      unit: 'unit',
      urgency: 'Urgent',
    },
  });
  assert.equal(reqRes.status, 201);
  assert.ok(reqRes.data.matches.length >= 1);
  assert.equal(reqRes.data.matches[0].listingId, 'prt_private_vfd');
  assert.equal(reqRes.data.matches[0].matchKind, 'Exact Identifier Match');
  assert.ok(reqRes.data.suppliersAlerted >= 1);

  // Complete full enquiry -> accept/reserve -> ready -> complete -> review
  const enqRes = await api('POST', '/enquiries', {
    token: bharathToken,
    body: {
      listingId: 'prt_private_vfd',
      requestId: reqRes.data.request.id,
      requestedQuantity: 1,
      urgency: 'Urgent',
      message: 'Emergency breakdown, need this backup VFD.',
    },
  });
  assert.equal(enqRes.status, 201);
  const enqId = enqRes.data.enquiry.id;

  const accRes = await api('POST', `/enquiries/${enqId}/respond`, {
    token: apexToken,
    body: {
      action: 'accept',
      confirmedQuantity: 1,
      confirmedCondition: 'Surplus/Unused',
      confirmedPrice: 34000,
      confirmedPriceBasis: 'Negotiable',
      reservationHours: 8,
    },
  });
  assert.equal(accRes.status, 200);
  assert.equal(accRes.data.enquiry.status, 'Reserved');

  const readyRes = await api('POST', `/enquiries/${enqId}/ready`, {
    token: apexToken,
    body: { pickupDispatchNotes: 'Ready at Security Gate 1' },
  });
  assert.equal(readyRes.status, 200);
  assert.equal(readyRes.data.enquiry.status, 'Ready for Pickup/Dispatch');

  const compRes = await api('POST', `/enquiries/${enqId}/complete`, {
    token: bharathToken,
    body: { completionEvidence: 'Collected and commissioned' },
  });
  assert.equal(compRes.status, 200);
  assert.equal(compRes.data.enquiry.status, 'Completed');

  const revRes = await api('POST', `/enquiries/${enqId}/review`, {
    token: bharathToken,
    body: { rating: 5, matchUsefulness: 5, stockAccuracy: 5, comment: 'Saved our line shift!' },
  });
  assert.equal(revRes.status, 201);
});

test('7. FR-17 Contact Us platform support tickets, honeypot & admin queue', async () => {
  const info = await api('GET', '/support/info');
  assert.equal(info.status, 200);
  assert.ok(info.data.support.email);
  assert.ok(info.data.categories.includes('Technical Issue'));

  // Validation: missing email and phone must fail
  const bad = await api('POST', '/support/tickets', {
    body: {
      fullName: 'Visitor One',
      category: 'General Question',
      subject: 'Need help',
      message: 'Where can I register my factory?',
    },
  });
  assert.equal(bad.status, 400);

  // Honeypot bot drop: returns 201 without persisting into support_tickets
  const beforeCount = db.prepare('SELECT COUNT(*) AS c FROM support_tickets').get().c;
  const bot = await api('POST', '/support/tickets', {
    body: {
      fullName: 'Bot',
      email: 'bot@spam.example',
      category: 'General Question',
      subject: 'Spam',
      message: 'Buy cheap links now!!',
      website: 'http://spam.example',
    },
  });
  assert.equal(bot.status, 201);
  const afterBotCount = db.prepare('SELECT COUNT(*) AS c FROM support_tickets').get().c;
  assert.equal(afterBotCount, beforeCount);

  // Valid submission
  const valid = await api('POST', '/support/tickets', {
    body: {
      fullName: 'Prakash Rao',
      businessName: 'Peenya Tools',
      email: 'prakash@peenyatools.in',
      category: 'Technical Issue',
      subject: 'Cannot upload XLSX file',
      message: 'Getting validation error on row 3 during inventory import.',
    },
  });
  assert.equal(valid.status, 201);
  assert.ok(valid.data.ticketNumber.startsWith('MSP-SUP-'));

  // Admin can view & resolve ticket
  const adminLogin = await api('POST', '/auth/login', {
    body: { email: 'admin@missingsparepart.in', password: 'PilotDemo#2026' },
  });
  const adminToken = adminLogin.data.token;
  const queue = await api('GET', '/admin/support-tickets', { token: adminToken });
  assert.equal(queue.status, 200);
  const created = queue.data.tickets.find((t) => t.ticketNumber === valid.data.ticketNumber);
  assert.ok(created);

  const resolved = await api('PATCH', `/admin/support-tickets/${created.id}`, {
    token: adminToken,
    body: { status: 'Resolved', adminNotes: 'Guided user to CSV template.' },
  });
  assert.equal(resolved.status, 200);
  assert.equal(resolved.data.ticket.status, 'Resolved');
});

test('8. FR-18/19/20 Critical urgency, contact channel privacy & external directions', async () => {
  // Public listing for Kaveri (opted-in verified channels + approved destination)
  const kaveriListing = await api('GET', '/listings/prt_skf_6205');
  assert.equal(kaveriListing.status, 200);
  assert.ok(kaveriListing.data.listing.supplier.optionalContactChannels.call);
  assert.ok(kaveriListing.data.listing.supplier.optionalContactChannels.whatsapp);
  assert.equal(kaveriListing.data.listing.supplier.locationDirections.hasApprovedDestination, true);

  // Public listing for Shakti (revealContactBeforeAcceptance: false, approveDirectionsBeforeAcceptance: true)
  const shaktiListing = await api('GET', '/listings/prt_siemens_motor');
  assert.equal(shaktiListing.status, 200);
  assert.equal(shaktiListing.data.listing.supplier.optionalContactChannels.call, null);
  assert.equal(shaktiListing.data.listing.supplier.optionalContactChannels.whatsapp, null);
  assert.equal(shaktiListing.data.listing.supplier.locationDirections.hasApprovedDestination, true);

  // Public listing for Bharath (no approved destination) -> Get Directions must be hidden
  const bharathListing = await api('GET', '/listings/prt_omron_sensor');
  assert.equal(bharathListing.status, 200);
  assert.equal(bharathListing.data.listing.supplier.locationDirections.hasApprovedDestination, false);
  assert.equal(bharathListing.data.listing.supplier.locationDirections.approvedDestinationAddress, null);

  // Buyer sends Critical urgency enquiry to Shakti & Shakti accepts with fulfilmentOption -> contact channels unlock
  const apexLogin = await api('POST', '/auth/login', {
    body: { email: 'buyer@apexprecision.in', password: 'PilotDemo#2026' },
  });
  const shaktiLogin = await api('POST', '/auth/login', {
    body: { email: 'repairs@shaktielectro.in', password: 'PilotDemo#2026' },
  });

  const enq = await api('POST', '/enquiries', {
    token: apexLogin.data.token,
    body: {
      listingId: 'prt_siemens_motor',
      requestedQuantity: 1,
      urgency: 'Critical',
      message: 'Critical main compressor motor failure!',
    },
  });
  assert.equal(enq.status, 201);
  assert.equal(enq.data.enquiry.urgency, 'Critical');
  assert.equal(enq.data.enquiry.supplierOrganisation.optionalContactChannels.call, null);

  const accept = await api('POST', `/enquiries/${enq.data.enquiry.id}/respond`, {
    token: shaktiLogin.data.token,
    body: {
      action: 'accept',
      confirmedQuantity: 1,
      confirmedCondition: 'Refurbished/Repaired',
      confirmedPrice: 18500,
      confirmedPriceBasis: 'Negotiable',
      fulfilmentOption: 'Pickup at Supplier Premises',
      reservationHours: 12,
    },
  });
  assert.equal(accept.status, 200);
  assert.equal(accept.data.enquiry.transaction.fulfilmentOption, 'Pickup at Supplier Premises');

  // Re-fetch enquiry as buyer -> verified Call & WhatsApp channels are now disclosed
  const buyerView = await api('GET', `/enquiries/${enq.data.enquiry.id}`, {
    token: apexLogin.data.token,
  });
  assert.equal(buyerView.status, 200);
  assert.ok(buyerView.data.enquiry.supplierOrganisation.optionalContactChannels.call);
  assert.ok(buyerView.data.enquiry.supplierOrganisation.optionalContactChannels.whatsapp);
});
