// Controlled domain constants aligned with PRD sections 6, 7, 8, and Appendix A

export const PART_CATEGORIES = [
  'Bearings',
  'Valves & Actuators',
  'Pumps & Seals',
  'Motors & Drives',
  'PLC & Automation',
  'Hydraulics & Pneumatics',
  'Belts & Couplings',
  'Sensors & Switches',
  'Electrical Switchgear',
  'Fasteners & Hardware',
];

// Category-specific critical technical attributes used for deterministic ranking (Section 7.2)
export const CATEGORY_CRITICAL_ATTRIBUTES = {
  'Bearings': ['boreMm', 'outerDiameterMm', 'widthMm', 'sealType'],
  'Valves & Actuators': ['portSize', 'pressureBar', 'actuationType', 'bodyMaterial'],
  'Pumps & Seals': ['shaftSizeMm', 'flowRateLpm', 'headMeters', 'sealFaceMaterial'],
  'Motors & Drives': ['powerKw', 'voltage', 'rpm', 'frameSize'],
  'PLC & Automation': ['supplyVoltage', 'ioCount', 'protocol', 'series'],
  'Hydraulics & Pneumatics': ['boreMm', 'strokeMm', 'maxPressureBar', 'threadSize'],
  'Belts & Couplings': ['profile', 'lengthMm', 'boreMm', 'torqueNm'],
  'Sensors & Switches': ['sensingRangeMm', 'outputType', 'supplyVoltage', 'threadSize'],
  'Electrical Switchgear': ['ratedCurrentA', 'ratedVoltage', 'poles', 'breakingCapacityKa'],
  'Fasteners & Hardware': ['threadSize', 'lengthMm', 'grade', 'material'],
};

export const PART_CONDITIONS = [
  'New',
  'Used',
  'Refurbished/Repaired',
  'Surplus/Unused',
  'Unknown',
];

export const PART_UNITS = ['pcs', 'set', 'box', 'mtr', 'kg', 'unit'];

export const PRICE_BASES = ['Fixed', 'Negotiable', 'Quote on request'];

export const BUSINESS_TYPES = [
  'Factory',
  'Industrial Dealer',
  'Repair Shop',
  'Factory & Buyer',
];

export const USER_ROLES = [
  'buyer',
  'factory_supplier',
  'dealer',
  'repair_shop',
  'admin',
];

export const VERIFICATION_STATUSES = [
  'Unverified',
  'Under Review',
  'Verified',
  'Rejected',
];

export const ENQUIRY_STATUSES = [
  'Enquiry Sent',
  'Supplier Responded',
  'Clarification Requested',
  'Accepted',
  'Reserved',
  'Ready for Pickup/Dispatch',
  'Completed',
  'Rejected',
  'Cancelled',
  'Disputed',
  'Reservation Expired',
];

export const LISTING_STATUSES = [
  'Active',
  'Paused',
  'Archived',
  'Needs Reconfirmation',
  'Moderated',
];

// Industrial cluster coordinates by PIN code for no-map approximate proximity (Section 7.3)
export const PIN_COORDINATES = {
  '560058': { area: 'Peenya Industrial Area Phase 1-3', lat: 13.0285, lng: 77.5197 },
  '560091': { area: 'Peenya 2nd Stage / Hegganahalli', lat: 13.0112, lng: 77.5034 },
  '560073': { area: 'Nagasandra / Peenya North', lat: 13.0445, lng: 77.5015 },
  '560013': { area: 'Jalahalli Industrial Estate', lat: 13.0468, lng: 77.5471 },
  '560022': { area: 'Yeshwanthpur Industrial Suburb', lat: 13.0221, lng: 77.5499 },
  '560044': { area: 'Rajajinagar Industrial Estate', lat: 12.9896, lng: 77.5529 },
  '560099': { area: 'Bommasandra Industrial Area', lat: 12.8165, lng: 77.6941 },
  '560100': { area: 'Electronic City Industrial Zone', lat: 12.8452, lng: 77.6602 },
  '560048': { area: 'Whitefield / Mahadevapura Industrial', lat: 12.9866, lng: 77.7077 },
  '562111': { area: 'Bidadi Industrial Area', lat: 12.7965, lng: 77.3863 },
};

export const DEFAULT_STALE_STOCK_DAYS = 7;
export const DEFAULT_RESERVATION_HOURS = 24;
export const NO_RESPONSE_REMINDER_MINUTES = 120;

export const URGENCY_LEVELS = ['Normal', 'Urgent', 'Critical'];

export const FULFILMENT_OPTIONS = [
  'Pickup at Supplier Premises',
  'Local Courier (Buyer Arranged)',
  'Supplier Local Dispatch',
  'Counter Inspection & Cash/UPI/NEFT',
];

export const SUPPORT_CATEGORIES = [
  'General Question',
  'Account/Login Help',
  'Technical Issue',
  'Report a Listing/User',
  'Complaint',
  'Partnership',
];

export const PLATFORM_SUPPORT_INFO = {
  email: 'support@missingsparepart.in',
  phone: '+91-80-40001000',
  operatingHours: 'Mon–Sat, 08:30–19:30 IST',
  responseSla: 'Within 4 business hours for account/technical support',
  privacyNotice:
    'Your contact details are used solely to respond to your support request and are routed only to authorised platform support staff. Private administrator contact details are never exposed.',
};

