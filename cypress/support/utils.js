// Small helpers shared by commands and specs.

export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A regex that matches the whole (trimmed) text exactly, for cy.contains(). */
export const exact = (text) => new RegExp(`^\\s*${escapeRegex(text)}\\s*$`);

/** Case-insensitive comparison used to check the sort order of table columns. */
export const compareText = (a, b) => {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  if (x < y) return -1;
  return x > y ? 1 : 0;
};

// Selectors used across specs.
export const sel = {
  deviceRow: '[data-cy="device-row"]',
  alarmRow: '[data-cy="alarm-row"]',
  alarmDetail: '[data-cy="alarm-detail"]',
  whatsNew: '[data-cy="whats-new-dialog"]',
  idleDialog: '[data-cy="idle-warning-dialog"]',
  userRow: '[data-cy="user-row"]',
  spinner: '[data-cy="loading-spinner"]',
  h1: 'main h1',
};

// Column positions in the Devices table. 
export const deviceCol = { name: 0, location: 1, status: 2 };

// Column positions in the Alarms table (checkbox, expand, Time, Device, Severity, Status, ...).
export const alarmCol = { device: 3, severity: 4, status: 5 };
