import { createApp } from '../server/src/index.js';
import { seedDatabase } from '../server/src/seed.js';
import { expireOverdueReservations, markStaleListings } from '../server/src/utils/reservations.js';

let initialized = false;

function ensureInitialized() {
  if (!initialized) {
    seedDatabase();
    expireOverdueReservations();
    markStaleListings();
    initialized = true;
  }
}

const app = createApp();

export default function handler(req, res) {
  ensureInitialized();
  return app(req, res);
}
