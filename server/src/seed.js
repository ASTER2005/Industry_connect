import { db, initSchema } from './db.js';
import { hashPassword } from './utils/auth.js';
import { PIN_COORDINATES } from './constants.js';

export function seedDatabase({ force = false } = {}) {
  initSchema();

  const existingOrgs = db.prepare('SELECT COUNT(*) AS c FROM organisations').get().c;
  if (existingOrgs > 0 && !force) {
    return { seeded: false, reason: 'Database already populated' };
  }

  if (force) {
    db.exec(`
      DELETE FROM support_tickets;
      DELETE FROM audit_events;
      DELETE FROM reviews;
      DELETE FROM reports;
      DELETE FROM transactions;
      DELETE FROM reservations;
      DELETE FROM enquiry_messages;
      DELETE FROM enquiries;
      DELETE FROM evidence_documents;
      DELETE FROM notifications;
      DELETE FROM spare_part_requests;
      DELETE FROM spare_part_listings;
      DELETE FROM users;
      DELETE FROM organisations;
    `);
  }

  const now = Date.now();
  const iso = (offsetMinutes = 0) => new Date(now + offsetMinutes * 60 * 1000).toISOString();
  const daysAgo = (days) => new Date(now - days * 24 * 3600 * 1000).toISOString();
  const demoPass = hashPassword('PilotDemo#2026');

  // 1. Organisations (Peenya / Bengaluru Industrial Cluster)
  const orgs = [
    {
      id: 'org_apex',
      legalName: 'Apex Precision Manufacturing Pvt Ltd',
      displayName: 'Apex Precision Manufacturing',
      businessType: 'Factory & Buyer',
      gstin: '29AABCA4821K1Z5',
      contactPerson: 'Raghavendra Rao',
      email: 'buyer@apexprecision.in',
      phone: '+91-80-28394410',
      emailVerified: 1,
      phoneVerified: 1,
      address: 'Plot 42, 3rd Cross, Peenya Industrial Area Phase 2',
      industrialArea: PIN_COORDINATES['560058'].area,
      pinCode: '560058',
      lat: PIN_COORDINATES['560058'].lat,
      lng: PIN_COORDINATES['560058'].lng,
      operatingHours: 'Mon-Sat 08:00-20:00',
      verificationStatus: 'Verified',
      verificationScope: 'Factory Identity, GSTIN & Peenya Premises Verified',
      verificationNotes: 'Pilot cluster founding factory verified via GST & site contact.',
      verifiedAt: daysAgo(18),
      verifiedBy: 'Meera Krishnan (Admin)',
      capabilities: JSON.stringify(['buyer', 'supplier']),
      avgResponseMinutes: 22,
      totalResponses: 6,
      fulfilledCount: 4,
      contactSettings: JSON.stringify({
        allowCall: false,
        allowEmail: false,
        allowWhatsApp: false,
        whatsappNumber: '',
        revealContactBeforeAcceptance: false,
        approveDirectionsBeforeAcceptance: false,
        approvedDestinationAddress: '',
      }),
    },
    {
      id: 'org_kaveri',
      legalName: 'Kaveri Industrial Bearings & Drives LLP',
      displayName: 'Kaveri Industrial Bearings & Drives',
      businessType: 'Industrial Dealer',
      gstin: '29AAKFK9012M1Z8',
      contactPerson: 'Suresh Gowda',
      email: 'supplier@kaveribearings.in',
      phone: '+91-80-28371920',
      emailVerified: 1,
      phoneVerified: 1,
      address: 'No. 18, Tumkur Road Service Lane, Hegganahalli Cross',
      industrialArea: PIN_COORDINATES['560091'].area,
      pinCode: '560091',
      lat: PIN_COORDINATES['560091'].lat,
      lng: PIN_COORDINATES['560091'].lng,
      operatingHours: 'Mon-Sat 09:00-19:30',
      verificationStatus: 'Verified',
      verificationScope: 'Dealer Registration, GSTIN & Distributor Invoices Verified',
      verificationNotes: 'Authorized bearing & drive stockist.',
      verifiedAt: daysAgo(14),
      verifiedBy: 'Meera Krishnan (Admin)',
      capabilities: JSON.stringify(['supplier', 'buyer']),
      avgResponseMinutes: 15,
      totalResponses: 11,
      fulfilledCount: 9,
      contactSettings: JSON.stringify({
        allowCall: true,
        allowEmail: true,
        allowWhatsApp: true,
        whatsappNumber: '+919845022334',
        revealContactBeforeAcceptance: true,
        approveDirectionsBeforeAcceptance: true,
        approvedDestinationAddress:
          'Kaveri Industrial Bearings & Drives LLP, No. 18, Tumkur Road Service Lane, Hegganahalli Cross, Bengaluru 560091',
      }),
    },
    {
      id: 'org_shakti',
      legalName: 'Shakti Electro-Mechanical Repairs & Rewinding',
      displayName: 'Shakti Electro-Mechanical Repairs',
      businessType: 'Repair Shop',
      gstin: '29ABDFS3319P1Z1',
      contactPerson: 'Venkatesh Murthy',
      email: 'repairs@shaktielectro.in',
      phone: '+91-80-28361105',
      emailVerified: 1,
      phoneVerified: 1,
      address: 'Shed B-7, Jalahalli Industrial Estate',
      industrialArea: PIN_COORDINATES['560013'].area,
      pinCode: '560013',
      lat: PIN_COORDINATES['560013'].lat,
      lng: PIN_COORDINATES['560013'].lng,
      operatingHours: 'Mon-Sat 08:30-19:00',
      verificationStatus: 'Verified',
      verificationScope: 'Repair Workshop Registration & Test Bench Capability Reviewed',
      verificationNotes: 'Specializes in motor rewinding, seal kits & refurbished valves.',
      verifiedAt: daysAgo(10),
      verifiedBy: 'Meera Krishnan (Admin)',
      capabilities: JSON.stringify(['supplier']),
      avgResponseMinutes: 28,
      totalResponses: 5,
      fulfilledCount: 3,
      contactSettings: JSON.stringify({
        allowCall: true,
        allowEmail: false,
        allowWhatsApp: true,
        whatsappNumber: '+919845033445',
        revealContactBeforeAcceptance: false,
        approveDirectionsBeforeAcceptance: true,
        approvedDestinationAddress:
          'Shakti Electro-Mechanical Repairs, Shed B-7, Jalahalli Industrial Estate, Bengaluru 560013',
      }),
    },
    {
      id: 'org_bharath',
      legalName: 'Bharath Auto Components Works',
      displayName: 'Bharath Auto Components',
      businessType: 'Factory',
      gstin: '29AAACB7721E1Z9',
      contactPerson: 'Anitha Deshmukh',
      email: 'ops@bharathauto.in',
      phone: '+91-80-28395588',
      emailVerified: 1,
      phoneVerified: 0,
      address: 'Plot 109, Nagasandra Industrial Sector',
      industrialArea: PIN_COORDINATES['560073'].area,
      pinCode: '560073',
      lat: PIN_COORDINATES['560073'].lat,
      lng: PIN_COORDINATES['560073'].lng,
      operatingHours: 'Mon-Fri 09:00-18:00',
      verificationStatus: 'Under Review',
      verificationScope: '',
      verificationNotes: 'GST certificate uploaded; awaiting phone OTP & admin review.',
      verifiedAt: null,
      verifiedBy: null,
      capabilities: JSON.stringify(['buyer', 'supplier']),
      avgResponseMinutes: 45,
      totalResponses: 2,
      fulfilledCount: 1,
      contactSettings: JSON.stringify({
        allowCall: false,
        allowEmail: false,
        allowWhatsApp: false,
        whatsappNumber: '',
        revealContactBeforeAcceptance: false,
        approveDirectionsBeforeAcceptance: false,
        approvedDestinationAddress: '',
      }),
    },
    {
      id: 'org_admin',
      legalName: 'The Missing Spare Part Platform Operations',
      displayName: 'Platform Operations (Admin)',
      businessType: 'Factory & Buyer',
      gstin: '',
      contactPerson: 'Meera Krishnan',
      email: 'admin@missingsparepart.in',
      phone: '+91-80-40001000',
      emailVerified: 1,
      phoneVerified: 1,
      address: 'Pilot Ops Desk, Yeshwanthpur Industrial Suburb',
      industrialArea: PIN_COORDINATES['560022'].area,
      pinCode: '560022',
      lat: PIN_COORDINATES['560022'].lat,
      lng: PIN_COORDINATES['560022'].lng,
      operatingHours: 'Mon-Sat 08:00-21:00',
      verificationStatus: 'Verified',
      verificationScope: 'Platform Administration',
      verificationNotes: 'Internal platform governance account',
      verifiedAt: daysAgo(30),
      verifiedBy: 'System',
      capabilities: JSON.stringify(['buyer', 'supplier']),
      avgResponseMinutes: null,
      totalResponses: 0,
      fulfilledCount: 0,
      contactSettings: JSON.stringify({
        allowCall: false,
        allowEmail: false,
        allowWhatsApp: false,
        whatsappNumber: '',
        revealContactBeforeAcceptance: false,
        approveDirectionsBeforeAcceptance: false,
        approvedDestinationAddress: '',
      }),
    },
  ];

  const insertOrg = db.prepare(`
    INSERT INTO organisations (
      id, legalName, displayName, businessType, gstin, contactPerson, email, phone,
      emailVerified, phoneVerified, address, industrialArea, pinCode, latitude, longitude,
      operatingHours, verificationStatus, verificationScope, verificationNotes, verifiedAt, verifiedBy,
      capabilities, accountStatus, avgResponseMinutes, totalResponses, fulfilledCount, staleThresholdDays,
      contactSettings, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?, ?, ?, 7, ?, ?, ?)
  `);

  for (const o of orgs) {
    insertOrg.run(
      o.id, o.legalName, o.displayName, o.businessType, o.gstin, o.contactPerson, o.email, o.phone,
      o.emailVerified, o.phoneVerified, o.address, o.industrialArea, o.pinCode, o.lat, o.lng,
      o.operatingHours, o.verificationStatus, o.verificationScope, o.verificationNotes, o.verifiedAt, o.verifiedBy,
      o.capabilities, o.avgResponseMinutes, o.totalResponses, o.fulfilledCount, o.contactSettings, daysAgo(20), iso(-5)
    );
  }

  // 2. Users
  const users = [
    {
      id: 'usr_apex_buyer',
      name: 'Raghavendra Rao',
      email: 'buyer@apexprecision.in',
      phone: '+91-9845011223',
      roles: JSON.stringify(['buyer', 'factory_supplier']),
      orgId: 'org_apex',
    },
    {
      id: 'usr_kaveri_dealer',
      name: 'Suresh Gowda',
      email: 'supplier@kaveribearings.in',
      phone: '+91-9845022334',
      roles: JSON.stringify(['dealer', 'buyer']),
      orgId: 'org_kaveri',
    },
    {
      id: 'usr_shakti_repair',
      name: 'Venkatesh Murthy',
      email: 'repairs@shaktielectro.in',
      phone: '+91-9845033445',
      roles: JSON.stringify(['repair_shop']),
      orgId: 'org_shakti',
    },
    {
      id: 'usr_bharath_ops',
      name: 'Anitha Deshmukh',
      email: 'ops@bharathauto.in',
      phone: '+91-9845044556',
      roles: JSON.stringify(['buyer', 'factory_supplier']),
      orgId: 'org_bharath',
    },
    {
      id: 'usr_admin',
      name: 'Meera Krishnan',
      email: 'admin@missingsparepart.in',
      phone: '+91-9845099999',
      roles: JSON.stringify(['admin', 'buyer']),
      orgId: 'org_admin',
    },
  ];

  const insertUser = db.prepare(`
    INSERT INTO users (id, name, email, phone, passwordHash, accountStatus, roles, organisationId, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, 'Active', ?, ?, ?, ?)
  `);
  for (const u of users) {
    insertUser.run(u.id, u.name, u.email, u.phone, demoPass, u.roles, u.orgId, daysAgo(20), iso(-5));
  }

  // 3. Spare Part Listings (covering every PRD scenario)
  const listings = [
    {
      id: 'prt_skf_6205',
      orgId: 'org_kaveri',
      title: 'Deep Groove Ball Bearing 6205-2RSH',
      category: 'Bearings',
      manufacturer: 'SKF',
      partNumber: '6205-2RSH',
      supplierSku: 'KAV-BRG-6205',
      crossReferences: ['6205-2RS', '6205DDU', '6205-2RS1'],
      specs: { boreMm: '25', outerDiameterMm: '52', widthMm: '15', sealType: '2RS Rubber Contact' },
      machines: 'Kirloskar KDS Pump, Siemens 1LE0 2.2kW Motor, CNC Spindle Fan',
      condition: 'New',
      quantity: 18,
      reservedQuantity: 4,
      unit: 'pcs',
      price: 440,
      priceBasis: 'Fixed',
      taxesIncluded: 0,
      deliveryNotes: 'Counter pickup within 20 mins or local courier via buyer arrangement',
      warrantyTerms: '6 months OEM manufacturing defect warranty',
      knownDefects: '',
      repairHistory: '',
      storageLimitations: 'Sealed original SKF boxes; dry rack storage',
      isSafetyCritical: 0,
      visibility: 'Public',
      evidenceRefs: ['Distributor Invoice #INV-2026-884'],
      stockConfirmedAt: iso(-90),
      status: 'Active',
    },
    {
      id: 'prt_fag_6205',
      orgId: 'org_apex',
      title: 'Surplus Ball Bearing 6205-2RSR (Unused Store Stock)',
      category: 'Bearings',
      manufacturer: 'FAG',
      partNumber: '6205-2RSR',
      supplierSku: 'APX-SUR-019',
      crossReferences: ['6205-2RS', '6205-2RSH'],
      specs: { boreMm: '25', outerDiameterMm: '52', widthMm: '15', sealType: '2RS Rubber Contact' },
      machines: 'Conveyor Drive Roller, Exhaust Blower',
      condition: 'Surplus/Unused',
      quantity: 8,
      reservedQuantity: 0,
      unit: 'pcs',
      price: 350,
      priceBasis: 'Negotiable',
      taxesIncluded: 0,
      deliveryNotes: 'Gate pickup at Peenya Phase 2 with gate pass',
      warrantyTerms: 'As-is surplus; inspect at pickup',
      knownDefects: 'Outer carton slightly dusty from store shelf',
      repairHistory: '',
      storageLimitations: 'Stored in climate-controlled maintenance crib',
      isSafetyCritical: 0,
      visibility: 'Public',
      evidenceRefs: ['Original Factory Purchase PO #PO-4412'],
      stockConfirmedAt: daysAgo(1),
      status: 'Active',
    },
    {
      id: 'prt_siemens_motor',
      orgId: 'org_shakti',
      title: 'Refurbished 3-Phase Induction Motor 5.5 kW (7.5 HP) Foot Mounted',
      category: 'Motors & Drives',
      manufacturer: 'Siemens',
      partNumber: '1LE0101-1CB23-4AA4',
      supplierSku: 'SHK-MTR-55',
      crossReferences: ['1LE1001-1CB23', 'ABB M2BAX 132SA4'],
      specs: { powerKw: '5.5', voltage: '415V 3-Ph', rpm: '1440', frameSize: '132S' },
      machines: 'Hydraulic Power Pack, Air Compressor, Industrial Mixer',
      condition: 'Refurbished/Repaired',
      quantity: 2,
      reservedQuantity: 0,
      unit: 'unit',
      price: 18500,
      priceBasis: 'Negotiable',
      taxesIncluded: 0,
      deliveryNotes: 'Load test certificate provided at pickup',
      warrantyTerms: '90-day Shakti workshop rewinding & bearing warranty',
      knownDefects: 'Repainted casing; minor cosmetic scratches on terminal box cover',
      repairHistory: 'Full Class-F copper rewinding, new SKF 6308 bearings installed, Megger & no-load tested on 15 Dec 2026',
      storageLimitations: 'Keep dry before energising',
      isSafetyCritical: 0,
      visibility: 'Public',
      evidenceRefs: ['Workshop Megger & No-Load Test Report'],
      stockConfirmedAt: daysAgo(2),
      status: 'Active',
    },
    {
      id: 'prt_parker_valve',
      orgId: 'org_kaveri',
      title: 'Hydraulic Proportional Pressure Relief Valve (Safety-Critical)',
      category: 'Valves & Actuators',
      manufacturer: 'Parker',
      partNumber: 'RE06M35W2N1JW',
      supplierSku: 'KAV-HYD-RE06',
      crossReferences: ['D1VW020BNJW', 'R4V06'],
      specs: { portSize: 'NG06 / CETOP 3', pressureBar: '350', actuationType: '24VDC Solenoid', bodyMaterial: 'Cast Iron' },
      machines: 'Injection Moulding Press 180T, Hydraulic Bending Press',
      condition: 'New',
      quantity: 3,
      reservedQuantity: 0,
      unit: 'pcs',
      price: 22400,
      priceBasis: 'Fixed',
      taxesIncluded: 0,
      deliveryNotes: 'Sealed OEM box; buyer engineer must verify pressure setting before commissioning',
      warrantyTerms: '12 months Parker India warranty',
      knownDefects: '',
      repairHistory: '',
      storageLimitations: 'Port plugs intact; keep contamination-free',
      isSafetyCritical: 1,
      visibility: 'Public',
      evidenceRefs: ['Parker Batch Test Certificate #PK-9921'],
      stockConfirmedAt: iso(-240),
      status: 'Active',
    },
    {
      id: 'prt_grundfos_seal',
      orgId: 'org_kaveri',
      title: 'Mechanical Shaft Seal Kit 16mm CR Series',
      category: 'Pumps & Seals',
      manufacturer: 'Grundfos',
      partNumber: '96511844',
      supplierSku: 'KAV-SEAL-16',
      crossReferences: ['HQQE 16mm', 'CR10-16'],
      specs: { shaftSizeMm: '16', flowRateLpm: '160', headMeters: '80', sealFaceMaterial: 'SiC/SiC EPDM' },
      machines: 'Grundfos CR10, CR15, CR20 Multistage Coolant Pumps',
      condition: 'New',
      quantity: 5,
      reservedQuantity: 0,
      unit: 'set',
      price: 6800,
      priceBasis: 'Fixed',
      taxesIncluded: 1,
      deliveryNotes: 'Includes GST invoice',
      warrantyTerms: 'OEM seal integrity guarantee on unopened pack',
      knownDefects: '',
      repairHistory: '',
      storageLimitations: 'Elastomer shelf life valid until Dec 2028',
      isSafetyCritical: 0,
      visibility: 'Public',
      evidenceRefs: ['OEM Batch Label Photo'],
      stockConfirmedAt: daysAgo(1),
      status: 'Active',
    },
    {
      id: 'prt_omron_sensor',
      orgId: 'org_bharath',
      title: 'Inductive Proximity Sensor M12 Shielded PNP NO',
      category: 'Sensors & Switches',
      manufacturer: 'Omron',
      partNumber: 'E2B-M12KS04-WP-B1',
      supplierSku: 'BHR-SNS-04',
      crossReferences: ['IME12-04BPSZC0S', 'XS612B1PAL2'],
      specs: { sensingRangeMm: '4', outputType: 'PNP NO', supplyVoltage: '12-24VDC', threadSize: 'M12x1' },
      machines: 'CNC Turret Indexing, Pick & Place Pneumatic Slide',
      condition: 'Surplus/Unused',
      quantity: 12,
      reservedQuantity: 0,
      unit: 'pcs',
      price: 950,
      priceBasis: 'Negotiable',
      taxesIncluded: 0,
      deliveryNotes: '2m pre-wired cable intact',
      warrantyTerms: '7-day bench test return',
      knownDefects: '',
      repairHistory: '',
      storageLimitations: '',
      isSafetyCritical: 0,
      visibility: 'Public',
      evidenceRefs: [],
      stockConfirmedAt: daysAgo(3),
      status: 'Active',
    },
    {
      id: 'prt_schneider_contactor',
      orgId: 'org_kaveri',
      title: 'TeSys D 3-Pole Power Contactor 32A 230VAC Coil',
      category: 'Electrical Switchgear',
      manufacturer: 'Schneider Electric',
      partNumber: 'LC1D32P7',
      supplierSku: 'KAV-SWG-32P7',
      crossReferences: ['LC1D32M7', '3RT2027-1AP00'],
      specs: { ratedCurrentA: '32', ratedVoltage: '415VAC', poles: '3P + 1NO/1NC', breakingCapacityKa: '15' },
      machines: 'Main MCC Panel, Chiller Compressor Starter',
      condition: 'New',
      quantity: 10,
      reservedQuantity: 0,
      unit: 'pcs',
      price: 2150,
      priceBasis: 'Fixed',
      taxesIncluded: 0,
      deliveryNotes: 'Same-day pickup available',
      warrantyTerms: '12 months standard',
      knownDefects: '',
      repairHistory: '',
      storageLimitations: '',
      isSafetyCritical: 0,
      visibility: 'Public',
      evidenceRefs: ['Schneider Distributor Invoice'],
      stockConfirmedAt: daysAgo(2),
      status: 'Active',
    },
    {
      id: 'prt_unknown_valve',
      orgId: 'org_shakti',
      title: 'Used 2-Inch Flanged Gate Valve (Unknown Make)',
      category: 'Valves & Actuators',
      manufacturer: 'Unknown',
      partNumber: 'Unknown',
      supplierSku: 'SHK-VLV-02',
      crossReferences: [],
      specs: { portSize: '50mm (2 inch)', pressureBar: '16', actuationType: 'Manual Handwheel', bodyMaterial: 'Cast Steel' },
      machines: 'Cooling Tower Line, Utility Water Header',
      condition: 'Used',
      quantity: 3,
      reservedQuantity: 0,
      unit: 'pcs',
      price: null,
      priceBasis: 'Quote on request',
      taxesIncluded: 0,
      deliveryNotes: 'Inspect stem and flange face at workshop before purchase',
      warrantyTerms: 'Sold as inspected on site',
      knownDefects: 'Surface rust on handwheel; gland packing replaced recently',
      repairHistory: 'Hydro-tested at 16 bar for 15 mins on workshop bench',
      storageLimitations: 'Non-potable utility water lines only; not certified for steam',
      isSafetyCritical: 0,
      visibility: 'Public',
      evidenceRefs: [],
      stockConfirmedAt: daysAgo(4),
      status: 'Active',
    },
    {
      id: 'prt_stale_belt',
      orgId: 'org_bharath',
      title: 'V-Belt B54 Classical Wrapped Section',
      category: 'Belts & Couplings',
      manufacturer: 'Fenner',
      partNumber: 'B54-FEN',
      supplierSku: 'BHR-BLT-B54',
      crossReferences: ['17x1370Li', 'B54'],
      specs: { profile: 'B-Section', lengthMm: '1372', boreMm: 'N/A', torqueNm: 'Standard' },
      machines: 'Pillar Drill, Lathe Headstock Drive',
      condition: 'Surplus/Unused',
      quantity: 14,
      reservedQuantity: 0,
      unit: 'pcs',
      price: 290,
      priceBasis: 'Fixed',
      taxesIncluded: 0,
      deliveryNotes: 'Confirm shelf count before dispatch',
      warrantyTerms: 'None',
      knownDefects: '',
      repairHistory: '',
      storageLimitations: 'Avoid direct sunlight',
      isSafetyCritical: 0,
      visibility: 'Public',
      evidenceRefs: [],
      stockConfirmedAt: daysAgo(12),
      status: 'Needs Reconfirmation',
    },
    {
      id: 'prt_private_vfd',
      orgId: 'org_apex',
      title: 'Sinamics G120C VFD Drive 7.5 kW (Emergency Backup Stock)',
      category: 'PLC & Automation',
      manufacturer: 'Siemens',
      partNumber: '6SL3210-1KE21-7AF1',
      supplierSku: 'APX-CRT-VFD',
      crossReferences: ['6SL3210-1KE21-7UF1'],
      specs: { supplyVoltage: '380-480V 3-Ph', ioCount: '6DI / 2DO / 1AI', protocol: 'PROFINET', series: 'G120C' },
      machines: 'CNC Conveyor Line, Packaging Extruder',
      condition: 'Surplus/Unused',
      quantity: 1,
      reservedQuantity: 0,
      unit: 'unit',
      price: 34000,
      priceBasis: 'Negotiable',
      taxesIncluded: 0,
      deliveryNotes: 'Held as plant contingency stock — released only for urgent verified breakdown requests',
      warrantyTerms: 'Power-on self test verified at Apex maintenance lab',
      knownDefects: '',
      repairHistory: '',
      storageLimitations: 'Anti-static box',
      isSafetyCritical: 0,
      visibility: 'Request-Only',
      evidenceRefs: ['Factory Store GRN #GRN-2025-918'],
      stockConfirmedAt: daysAgo(1),
      status: 'Active',
    },
    {
      id: 'prt_hyd_cylinder',
      orgId: 'org_shakti',
      title: 'Reconditioned Hydraulic Tie-Rod Cylinder 63x32x300mm',
      category: 'Hydraulics & Pneumatics',
      manufacturer: 'Rexroth',
      partNumber: 'CDT3MP5/63/32/300',
      supplierSku: 'SHK-CYL-63',
      crossReferences: ['CD70F63/32-300'],
      specs: { boreMm: '63', strokeMm: '300', maxPressureBar: '160', threadSize: 'M22x1.5' },
      machines: 'Baling Press, Fixture Clamping Unit',
      condition: 'Refurbished/Repaired',
      quantity: 2,
      reservedQuantity: 0,
      unit: 'pcs',
      price: 12500,
      priceBasis: 'Negotiable',
      taxesIncluded: 0,
      deliveryNotes: 'Includes new polyurethane seal kit',
      warrantyTerms: '60-day leak-free warranty',
      knownDefects: 'Minor weld mark on clevis mounting ear (cosmetic)',
      repairHistory: 'Piston rod hard-chrome re-ground; new Hallite seals fitted & pressure tested at 180 bar',
      storageLimitations: '',
      isSafetyCritical: 1,
      visibility: 'Public',
      evidenceRefs: ['Pressure Test Sheet'],
      stockConfirmedAt: daysAgo(2),
      status: 'Active',
    },
  ];

  const insertListing = db.prepare(`
    INSERT INTO spare_part_listings (
      id, supplierOrganisationId, title, category, manufacturer, partNumber, supplierSku,
      crossReferences, specifications, compatibleMachines, condition, quantity, reservedQuantity,
      unit, price, priceBasis, taxesIncluded, deliveryNotes, warrantyTerms, knownDefects,
      repairHistory, storageLimitations, isSafetyCritical, visibility, photos, evidenceRefs,
      stockConfirmedAt, status, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?)
  `);

  for (const l of listings) {
    insertListing.run(
      l.id, l.orgId, l.title, l.category, l.manufacturer, l.partNumber, l.supplierSku,
      JSON.stringify(l.crossReferences), JSON.stringify(l.specs), l.machines, l.condition,
      l.quantity, l.reservedQuantity, l.unit, l.price, l.priceBasis, l.taxesIncluded,
      l.deliveryNotes, l.warrantyTerms, l.knownDefects, l.repairHistory, l.storageLimitations,
      l.isSafetyCritical, l.visibility, JSON.stringify(l.evidenceRefs), l.stockConfirmedAt,
      l.status, daysAgo(10), iso(-30)
    );
  }

  // 4. Evidence Documents
  const docs = [
    {
      id: 'evd_kaveri_gst',
      orgId: 'org_kaveri',
      listingId: null,
      type: 'GST Certificate',
      name: 'Kaveri_GST_Registration_29AAKFK9012M1Z8.pdf',
      ref: 'ref:GST-29AAKFK9012M1Z8',
      notes: 'Verified against active taxpayer portal',
      status: 'Approved',
      reviewedBy: 'Meera Krishnan',
      reviewedAt: daysAgo(14),
    },
    {
      id: 'evd_parker_cert',
      orgId: 'org_kaveri',
      listingId: 'prt_parker_valve',
      type: 'Manufacturer Certificate',
      name: 'Parker_Batch_Cert_PK-9921.pdf',
      ref: 'ref:Parker-Batch-PK-9921',
      notes: 'OEM pressure test batch certificate for safety-critical valve',
      status: 'Approved',
      reviewedBy: 'Meera Krishnan',
      reviewedAt: daysAgo(5),
    },
    {
      id: 'evd_bharath_gst',
      orgId: 'org_bharath',
      listingId: null,
      type: 'Business Registration',
      name: 'Bharath_Auto_Udyam_GST.pdf',
      ref: 'ref:UDYAM-KR-03-0048192',
      notes: 'Submitted for admin verification queue',
      status: 'Pending',
      reviewedBy: null,
      reviewedAt: null,
    },
    {
      id: 'evd_shakti_test',
      orgId: 'org_shakti',
      listingId: 'prt_siemens_motor',
      type: 'Inspection Note',
      name: 'Motor_5.5kW_Megger_LoadTest.pdf',
      ref: 'ref:SHK-TEST-2026-112',
      notes: 'Insulation resistance > 500 MOhm; no-load current 4.2A balanced',
      status: 'Approved',
      reviewedBy: 'Meera Krishnan',
      reviewedAt: daysAgo(2),
    },
  ];

  const insertDoc = db.prepare(`
    INSERT INTO evidence_documents (
      id, ownerOrganisationId, listingId, requestId, documentType, fileName, mimeType, storageRef,
      notes, reviewStatus, reviewedBy, reviewedAt, createdAt
    ) VALUES (?, ?, ?, NULL, ?, ?, 'application/pdf', ?, ?, ?, ?, ?, ?)
  `);
  for (const d of docs) {
    insertDoc.run(d.id, d.orgId, d.listingId, d.type, d.name, d.ref, d.notes, d.status, d.reviewedBy, d.reviewedAt, daysAgo(6));
  }

  // 5. Sample Spare-Part Requests
  db.prepare(`
    INSERT INTO spare_part_requests (
      id, buyerOrganisationId, createdByUserId, title, category, manufacturer, partNumber,
      machineModel, specifications, quantity, unit, urgency, requiredBy, industrialArea, pinCode,
      notes, attachments, status, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?)
  `).run(
    'req_urgent_bearing',
    'org_apex',
    'usr_apex_buyer',
    '6205-2RS Spindle Bearing (Line-2 Breakdown)',
    'Bearings',
    'SKF',
    '6205-2RSH',
    'Kirloskar KDS Coolant Pump',
    JSON.stringify({ boreMm: '25', outerDiameterMm: '52', widthMm: '15' }),
    4,
    'pcs',
    'Urgent',
    iso(240),
    PIN_COORDINATES['560058'].area,
    '560058',
    'Line 2 coolant pump seized; maintenance technician ready for immediate pickup.',
    'Matched',
    iso(-120),
    iso(-90)
  );

  db.prepare(`
    INSERT INTO spare_part_requests (
      id, buyerOrganisationId, createdByUserId, title, category, manufacturer, partNumber,
      machineModel, specifications, quantity, unit, urgency, requiredBy, industrialArea, pinCode,
      notes, attachments, status, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?)
  `).run(
    'req_bharath_vfd',
    'org_bharath',
    'usr_bharath_ops',
    'Siemens Sinamics G120C 7.5 kW VFD',
    'PLC & Automation',
    'Siemens',
    '6SL3210-1KE21-7AF1',
    'Conveyor Line Main Drive',
    JSON.stringify({ supplyVoltage: '380-480V 3-Ph', protocol: 'PROFINET' }),
    1,
    'unit',
    'Urgent',
    iso(480),
    PIN_COORDINATES['560073'].area,
    '560073',
    'Need replacement drive before morning shift; open to surplus/tested units.',
    'Matched',
    iso(-60),
    iso(-60)
  );

  // 6. Sample Enquiries + Active Reservation + Completed Transaction + Review
  // 6a. Active Reserved Enquiry (4 pcs of SKF 6205-2RSH at Kaveri)
  db.prepare(`
    INSERT INTO enquiries (
      id, requestId, listingId, buyerOrganisationId, buyerUserId, supplierOrganisationId,
      requestedQuantity, confirmedQuantity, confirmedCondition, confirmedPrice, confirmedPriceBasis,
      confirmedTerms, urgency, requiredBy, message, responseMessage, status, addressDisclosed,
      respondedAt, firstResponseSeconds, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, 4, 4, 'New', 440, 'Fixed', 'GST 18% extra; gate pickup at Hegganahalli Cross', 'Urgent', ?, ?, ?, 'Reserved', 1, ?, 720, ?, ?)
  `).run(
    'enq_reserved_6205',
    'req_urgent_bearing',
    'prt_skf_6205',
    'org_apex',
    'usr_apex_buyer',
    'org_kaveri',
    iso(240),
    'Line-2 pump down. Need 4 pcs SKF 6205-2RSH immediately. Please confirm sealed box stock.',
    'Confirmed 4 pcs sealed SKF 6205-2RSH ready at dispatch desk. Reserved for 18 hours.',
    iso(-95),
    iso(-110),
    iso(-95)
  );

  db.prepare(`
    INSERT INTO reservations (id, listingId, enquiryId, quantity, expiresAt, status, createdBy, createdAt)
    VALUES ('rsv_6205_active', 'prt_skf_6205', 'enq_reserved_6205', 4, ?, 'Active', 'usr_kaveri_dealer', ?)
  `).run(iso(18 * 60), iso(-95));

  db.prepare(`
    INSERT INTO transactions (
      id, enquiryId, buyerOrganisationId, supplierOrganisationId, agreedQuantity, agreedPrice, agreedTerms,
      fulfilmentStatus, createdAt, updatedAt
    ) VALUES ('txn_6205_active', 'enq_reserved_6205', 'org_apex', 'org_kaveri', 4, 440, 'Fixed ₹440 + GST; pickup today', 'Reserved', ?, ?)
  `).run(iso(-95), iso(-95));

  db.prepare(`
    INSERT INTO enquiry_messages (id, enquiryId, senderUserId, senderOrganisationId, senderRole, body, messageType, createdAt)
    VALUES
      ('msg_1', 'enq_reserved_6205', 'usr_apex_buyer', 'org_apex', 'buyer', 'Line-2 pump down. Need 4 pcs SKF 6205-2RSH immediately. Please confirm sealed box stock.', 'message', ?),
      ('msg_2', 'enq_reserved_6205', 'usr_kaveri_dealer', 'org_kaveri', 'supplier', 'Accepted & reserved 4 pcs | Condition: New | Price: ₹440 (Fixed) | Terms: GST 18% extra; gate pickup at Hegganahalli Cross', 'acceptance', ?)
  `).run(iso(-110), iso(-95));

  // 6b. Pending Enquiry (waiting for supplier response)
  db.prepare(`
    INSERT INTO enquiries (
      id, requestId, listingId, buyerOrganisationId, buyerUserId, supplierOrganisationId,
      requestedQuantity, urgency, requiredBy, message, status, addressDisclosed, createdAt, updatedAt
    ) VALUES (?, NULL, ?, ?, ?, ?, 1, 'Normal', ?, ?, 'Enquiry Sent', 0, ?, ?)
  `).run(
    'enq_pending_motor',
    'prt_siemens_motor',
    'org_bharath',
    'usr_bharath_ops',
    'org_shakti',
    iso(1440),
    'Can you share shaft diameter tolerance and confirm if terminal box is on top or right side?',
    iso(-45),
    iso(-45)
  );

  db.prepare(`
    INSERT INTO enquiry_messages (id, enquiryId, senderUserId, senderOrganisationId, senderRole, body, messageType, createdAt)
    VALUES ('msg_3', 'enq_pending_motor', 'usr_bharath_ops', 'org_bharath', 'buyer', 'Can you share shaft diameter tolerance and confirm if terminal box is on top or right side?', 'message', ?)
  `).run(iso(-45));

  // 6c. Completed Enquiry + Review
  db.prepare(`
    INSERT INTO enquiries (
      id, requestId, listingId, buyerOrganisationId, buyerUserId, supplierOrganisationId,
      requestedQuantity, confirmedQuantity, confirmedCondition, confirmedPrice, confirmedPriceBasis,
      confirmedTerms, urgency, message, responseMessage, status, addressDisclosed,
      respondedAt, firstResponseSeconds, createdAt, updatedAt
    ) VALUES (?, NULL, ?, ?, ?, ?, 2, 2, 'New', 2150, 'Fixed', 'Delivered with GST tax invoice', 'Urgent', ?, ?, 'Completed', 1, ?, 540, ?, ?)
  `).run(
    'enq_completed_contactor',
    'prt_schneider_contactor',
    'org_apex',
    'usr_apex_buyer',
    'org_kaveri',
    'Need 2 pcs LC1D32P7 contactor for MCC panel.',
    'Stock confirmed and kept ready at counter.',
    daysAgo(3),
    daysAgo(3),
    daysAgo(2)
  );

  db.prepare(`
    INSERT INTO transactions (
      id, enquiryId, buyerOrganisationId, supplierOrganisationId, agreedQuantity, agreedPrice, agreedTerms,
      fulfilmentStatus, pickupDispatchNotes, completionEvidence, completedAt, createdAt, updatedAt
    ) VALUES ('txn_completed_1', 'enq_completed_contactor', 'org_apex', 'org_kaveri', 2, 2150, 'Fixed ₹2150 + GST', 'Completed', 'Collected by Apex technician', 'Installed and tested in MCC bay 4', ?, ?, ?)
  `).run(daysAgo(2), daysAgo(3), daysAgo(2));

  db.prepare(`
    INSERT INTO reviews (
      id, transactionId, enquiryId, listingId, buyerOrganisationId, supplierOrganisationId,
      createdByUserId, rating, matchUsefulness, stockAccuracy, conditionAccuracy, communicationScore, comment, createdAt
    ) VALUES ('rev_1', 'txn_completed_1', 'enq_completed_contactor', 'prt_schneider_contactor', 'org_apex', 'org_kaveri', 'usr_apex_buyer', 5, 5, 5, 5, 5, 'Fast stock confirmation, exact Schneider part number in sealed box. Saved 1 day of downtime.', ?)
  `).run(daysAgo(2));

  // 7. Sample Report for Admin Moderation Queue
  db.prepare(`
    INSERT INTO reports (
      id, reporterUserId, reporterOrganisationId, targetType, targetId, reason, severity, description, status, createdAt
    ) VALUES ('rpt_stale_belt', 'usr_apex_buyer', 'org_apex', 'Listing', 'prt_stale_belt', 'Stale / Unavailable Stock', 'Low', 'Stock was last confirmed 12 days ago; needs supplier reconfirmation before buyers rely on it.', 'Open', ?)
  `).run(daysAgo(1));

  // 8. Sample Notifications
  const insertNotif = db.prepare(`
    INSERT INTO notifications (id, recipientUserId, recipientOrganisationId, type, title, body, referenceType, referenceId, channel, readAt, deliveryStatus, createdAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'in_app', NULL, 'Delivered', ?)
  `);
  insertNotif.run(
    'ntf_seed_1',
    'usr_apex_buyer',
    'org_apex',
    'enquiry_accepted_reserved',
    'Enquiry Accepted & Stock Reserved',
    'Kaveri Industrial Bearings confirmed 4 pcs SKF 6205-2RSH and reserved stock for 18h. Exact pickup address is now disclosed.',
    'Enquiry',
    'enq_reserved_6205',
    iso(-95)
  );
  insertNotif.run(
    'ntf_seed_2',
    'usr_shakti_repair',
    'org_shakti',
    'enquiry_received',
    'New Enquiry for Refurbished 5.5 kW Motor',
    'Bharath Auto Components asked about shaft tolerance & terminal box orientation.',
    'Enquiry',
    'enq_pending_motor',
    iso(-45)
  );
  insertNotif.run(
    'ntf_seed_3',
    'usr_admin',
    'org_admin',
    'verification_submitted',
    'Verification Queue: Bharath Auto Components',
    'Bharath Auto Components uploaded Udyam/GST documents and is awaiting admin review.',
    'Organisation',
    'org_bharath',
    daysAgo(2)
  );

  // 9. Sample Audit Events
  const insertAudit = db.prepare(`
    INSERT INTO audit_events (id, actorUserId, actorName, actorOrganisationId, entityType, entityId, action, beforeSummary, afterSummary, timestamp)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertAudit.run(
    'aud_seed_1',
    'usr_admin',
    'Meera Krishnan',
    'org_admin',
    'Organisation',
    'org_kaveri',
    'ORGANISATION_VERIFICATION_UPDATED',
    JSON.stringify({ verificationStatus: 'Under Review' }),
    JSON.stringify({ verificationStatus: 'Verified', scope: 'Dealer Registration & GSTIN Verified' }),
    daysAgo(14)
  );
  insertAudit.run(
    'aud_seed_2',
    'usr_kaveri_dealer',
    'Suresh Gowda',
    'org_kaveri',
    'Reservation',
    'rsv_6205_active',
    'STOCK_RESERVED_ON_ACCEPTANCE',
    JSON.stringify({ reservedQuantity: 0 }),
    JSON.stringify({ reservedQuantity: 4, enquiryId: 'enq_reserved_6205' }),
    iso(-95)
  );

  // 10. Sample Support Ticket
  db.prepare(`
    INSERT INTO support_tickets (
      id, ticketNumber, userId, organisationId, fullName, businessName, email, phone,
      category, subject, message, status, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open', ?, ?)
  `).run(
    'tkt_seed_1',
    'MSP-SUP-20261217-1042',
    'usr_bharath_ops',
    'org_bharath',
    'Anitha Deshmukh',
    'Bharath Auto Components',
    'ops@bharathauto.in',
    '+91-9845044556',
    'Account/Login Help',
    'Verification status follow-up for Peenya North plant',
    'We uploaded our Udyam and GST certificate two days ago. Requesting review before our weekend maintenance shutdown.',
    daysAgo(1),
    daysAgo(1)
  );

  return { seeded: true, organisations: orgs.length, listings: listings.length };
}

// Allow running directly via `node src/seed.js`
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  const force = process.argv.includes('--force');
  const result = seedDatabase({ force });
  console.log('Seed result:', result);
}
