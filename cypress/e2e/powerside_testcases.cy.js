// Each test case is labelled at block level, and each step is commented

import { alarmCol, compareText, deviceCol, exact, sel } from '../support/utils';

// Used for fetching pages
const DEVICES_LIST = { method: 'GET', pathname: '/api/devices' };
const ALARMS_LIST = { method: 'GET', pathname: '/api/events' };


// TC-01 Successful sign-in and post-login dialog
describe('TC-01 Successful sign-in and post-login dialog', () => {
  /** The value shown on a dashboard summary card. */
  const cardValue = (label) => cy.contains('h3', exact(label)).next().find('p').first();

  it('signs in as operator, shows "What\'s new", the dashboard and the user menu', () => {
    cy.credentials('operator').then(({ username }) => {
      // Step 1: the login page
      cy.visit('/login');

      // Assertions
      cy.contains('h1', exact('Power Quality Monitor')).should('be.visible');
      cy.contains('Sign in to view facility power quality data').should('be.visible');
      cy.contains('label', 'Username').should('be.visible');
      cy.get('#username').should('be.visible');
      cy.contains('label', 'Password').should('be.visible');
      cy.get('#password').should('be.visible').and('have.attr', 'type', 'password');
      cy.contains('button', exact('Log In')).should('be.visible');

      // Step 2: Sign in and check for dialog
      cy.loginViaUi('operator', { dismissWhatsNew: false });

      // Assertions
      cy.get(sel.whatsNew).should('be.visible').find('#whats-new-title').should('contain.text', "What's new");

      // Step 3: Select "Got it" and dismiss dialog
      cy.dismissWhatsNew();

      // Assertions
      cy.location('pathname').should('eq', '/');
      cy.contains(sel.h1, exact('Dashboard')).should('be.visible');
      cardValue('Total devices').should('have.text', '26');
      cy.contains('h3', exact('Active alarms')).should('be.visible');
      cy.contains('h3', exact('Devices out of spec')).should('be.visible');
      cardValue('Offline devices').should('have.text', '2');

      // Step 4: the user menu and assertions
      cy.userMenuButton().should('have.text', `${username} (operator)`).click();
      cy.get('[role="menu"]').within(() => {
        cy.contains(`Signed in as ${username}`).should('be.visible');
        cy.contains('[role="menuitem"]', exact('Log out')).should('be.visible');
      });
    });
  });
});


// TC-02 Rejected sign-in, protected pages and sign-out
describe('TC-02 Rejected sign-in, protected pages and sign-out', () => {
  const logInButton = () => cy.contains('button', exact('Log In'));
  const errorAlert = () => cy.get('form .MuiAlert-standardError');

  it('rejects bad credentials, protects pages and signs out', () => {
    cy.intercept('POST', '/api/auth/login').as('loginRequest');

    cy.credentials('operator').then(({ username }) => {
      // Step 1: both fields empty, Log In disabled
      cy.visit('/login');
      cy.get('#username').should('have.value', '');
      cy.get('#password').should('have.value', '');
      logInButton().should('be.disabled');

      // Step 2: username only, still disabled
      cy.get('#username').type(username);
      logInButton().should('be.disabled');

      // Step 3: wrong password, error, stays on /login, no dialog
      cy.get('#password').type('wrong-password');
      logInButton().click();
      cy.wait('@loginRequest').its('response.statusCode').should('be.gte', 400);
      errorAlert().should('have.text', 'Invalid username or password');
      cy.location('pathname').should('eq', '/login');
      cy.get(sel.whatsNew).should('not.exist');
      cy.get('[role="dialog"]').should('not.exist');

      // Step 4: unknown user, error messagge
      cy.submitLogin('nobody', 'whatever');
      cy.wait('@loginRequest').its('response.statusCode').should('be.gte', 400);
      errorAlert().should('have.text', 'Invalid username or password');
      cy.location('pathname').should('eq', '/login');

      // Step 5: a protected page while signed out redirected to /login
      cy.visit('/alarms');
      cy.location('pathname').should('eq', '/login');

      // Step 6: signing in returns to the page originally requested
      cy.loginViaUi('operator');
      cy.location('pathname').should('eq', '/alarms');
      cy.contains(sel.h1, exact('Alarms')).should('be.visible');

      // Step 7: log out, goes back to  /login
      cy.logoutViaUi();
      cy.location('pathname').should('eq', '/login');

      // Step 8: root path while signed out, goes back to /login
      cy.visit('/');
      cy.location('pathname').should('eq', '/login');
      cy.contains('button', exact('Log In')).should('be.visible');
    });
  });
});


// TC-03 Role-based access to the Administration page (operator only)
describe('TC-03 Role-based access to the Administration page', () => {
  it('hides Admin from operators, redirects /admin and shows the 404 page', () => {
    cy.credentials('operator').then(({ username }) => {
      // Step 1: sign in as operator
      cy.visit('/login');
      cy.loginViaUi('operator');
      cy.contains(sel.h1, exact('Dashboard')).should('be.visible');
      cy.userMenuButton().should('have.text', `${username} (operator)`);

      // Step 2: main navigation has no Admin link
      cy.navLabels()
        .should('include.members', ['Dashboard', 'Devices', 'Events', 'Alarms'])
        .and('not.include', 'Admin');

      // Step 3: /admin by URL, redirected to the dashboard
      cy.visit('/admin');
      cy.location('pathname').should('eq', '/');
      cy.contains(sel.h1, exact('Dashboard')).should('be.visible');
      cy.contains(sel.h1, exact('Administration')).should('not.exist');

      // Step 4: unknown address, /404 as invalid url
      cy.visit('/does-not-exist');
      cy.location('pathname').should('eq', '/404');
      cy.contains('main h2', exact('Page not found')).should('be.visible');
      cy.contains('The page you were looking for does not exist.').should('be.visible');
      cy.contains('main a', exact('Back to dashboard')).should('be.visible');

      // Step 5: Back to dashboard
      cy.contains('main a', exact('Back to dashboard')).click();
      cy.location('pathname').should('eq', '/');
      cy.contains(sel.h1, exact('Dashboard')).should('be.visible');
    });
  });
});

// TC-04 Devices search and status filter
describe('TC-04 Devices search and status filter', () => {
  // Types into the search box and waits for the (debounced) request with that search text. 
  const search = (text) => {
    cy.get('#device-search').clear();
    if (text) cy.get('#device-search').type(text);
    cy.waitForRequest('@devices', (url) => (url.searchParams.get('search') ?? '') === text);
  };

  const names = () => cy.columnTexts(sel.deviceRow, deviceCol.name);

  // Hook, signing before test starts
  beforeEach(() => {
    cy.login('operator');
    cy.intercept(DEVICES_LIST).as('devices');
    cy.visit('/');
  });

  it('filters the device list by search text and status', () => {
    // Step 1: open Devices
    cy.navTo('Devices');
    cy.contains(sel.h1, exact('Devices')).should('be.visible');
    cy.get(sel.deviceRow).should('have.length', 10);
    cy.paginationShould('1–10 of 26');

    // Step 2: "MDP"
    const mdpDevices = ['MDP-01 Main Distribution', 'MDP-09 Production Main', 'MDP-26 Annex Main'];
    search('MDP');
    cy.get(sel.deviceRow).should('have.length', 3);
    names().should('have.members', mdpDevices);
    cy.paginationShould('1–3 of 3');

    // Step 3: "mdp" (search is not case-sensitive)
    search('mdp');
    cy.get(sel.deviceRow).should('have.length', 3);
    names().should('have.members', mdpDevices);

    // Step 4: "Substation 2"
    search('Substation 2');
    cy.get(sel.deviceRow).should('have.length', 4);
    names().should('have.members', [
      'SUB-19 Feeder North',
      'SUB-20 Feeder South',
      'SUB-21 Feeder East',
      'GEN-22 Standby Generator',
    ]);
    cy.columnTexts(sel.deviceRow, deviceCol.location).should('deep.equal', Array(4).fill('Substation 2'));

    // Step 5: no match
    search('XYZ-999');
    cy.get(sel.deviceRow).should('not.exist');
    cy.contains('No devices match your filters').should('be.visible');
    cy.contains('Try clearing the search box or selecting a different status.').should('be.visible');

    // Step 6: clear the search box
    search('');
    cy.get(sel.deviceRow).should('have.length', 10);
    cy.paginationShould('1–10 of 26');

    // Step 7: status "Offline"
    cy.selectOption('device-status-filter', 'Offline');
    cy.waitForRequest('@devices', (url) => url.searchParams.get('status') === 'Offline');
    cy.get(sel.deviceRow).should('have.length', 2);
    names().should('have.members', ['MDP-26 Annex Main', 'SUB-17 Tie Breaker']);
    cy.columnTexts(sel.deviceRow, deviceCol.status).should('deep.equal', ['Offline', 'Offline']);
  });
});

// TC-05 Devices sorting and pagination
describe('TC-05 Devices sorting and pagination', () => {
  const sortBy = (column) => cy.contains('thead [role="button"]', exact(column)).click();

  const waitForSort = (sort, order) =>
    cy.waitForRequest(
      '@devices',
      (url) => url.searchParams.get('sort') === sort && url.searchParams.get('order') === order,
    );

  /** Asserts the column is sorted: 'asc' (each value <= next) or 'desc' (each value >= next). */
  const expectSorted = (columnIndex, direction) =>
    cy.columnTexts(sel.deviceRow, columnIndex).should((values) => {
      expect(values, 'rows').to.have.length.greaterThan(1);
      for (let i = 0; i < values.length - 1; i += 1) {
        const cmp = compareText(values[i], values[i + 1]);
        const ok = direction === 'asc' ? cmp <= 0 : cmp >= 0;
        expect(ok, `"${values[i]}" then "${values[i + 1]}" (${direction})`).to.be.true;
      }
    });

  const firstCell = (columnIndex) => cy.get(sel.deviceRow).first().find('td').eq(columnIndex);

  beforeEach(() => {
    cy.login('operator');
    cy.intercept(DEVICES_LIST).as('devices');
    cy.visit('/devices');
    cy.wait('@devices');
  });

  it('sorts by column headers and pages through the results', () => {
    // Step 1: default sort is Name A to Z
    firstCell(deviceCol.name).should('have.text', 'AHU-04 Air Handler Feed');
    expectSorted(deviceCol.name, 'asc');

    // Step 2: Name, Z to A
    sortBy('Name');
    waitForSort('name', 'desc');
    firstCell(deviceCol.name).should('have.text', 'WLD-13 Welding Bay');
    expectSorted(deviceCol.name, 'desc');

    // Step 3: Location, A to Z
    sortBy('Location');
    waitForSort('location', 'asc');
    firstCell(deviceCol.location).should('have.text', 'Building A - Floor 1');
    expectSorted(deviceCol.location, 'asc');

    // Step 4: Location again, Z to A
    sortBy('Location');
    waitForSort('location', 'desc');
    firstCell(deviceCol.location).should('have.text', 'Substation 2');
    expectSorted(deviceCol.location, 'desc');

    // Step 5: Name, A to Z again
    sortBy('Name');
    waitForSort('name', 'asc');
    firstCell(deviceCol.name).should('have.text', 'AHU-04 Air Handler Feed');
    expectSorted(deviceCol.name, 'asc');

    // Step 6: 5 rows per page
    cy.setRowsPerPage(5);
    cy.get(sel.deviceRow).should('have.length', 5);
    cy.paginationShould('1–5 of 26');
    cy.columnTexts(sel.deviceRow, deviceCol.name).should('have.length', 5).as('pageOne', { type: 'static' });

    // Step 7: next page
    cy.nextPageButton().click();
    cy.paginationShould('6–10 of 26');
    const pageTwo = [
      'INV-24 Solar Inverter B',
      'MCC-10 Press Line Feeder',
      'MCC-11 Conveyor Bank',
      'MDP-01 Main Distribution',
      'MDP-09 Production Main',
    ];
    cy.columnTexts(sel.deviceRow, deviceCol.name).should('deep.equal', pageTwo);
    cy.get('@pageOne').then((pageOne) => {
      pageTwo.forEach((name) => expect(pageOne).not.to.include(name));
    });

    // Step 8: last page (pages 3, 4, 5 and 6)
    ['11–15 of 26', '16–20 of 26', '21–25 of 26', '26–26 of 26'].forEach((text) => {
      cy.nextPageButton().click();
      cy.paginationShould(text);
    });
    cy.get(sel.deviceRow).should('have.length', 1);
    firstCell(deviceCol.name).should('have.text', 'WLD-13 Welding Bay');
    cy.nextPageButton().should('be.disabled');

    // Step 9: 25 rows per page -> back to the first page
    cy.setRowsPerPage(25);
    cy.get(sel.deviceRow).should('have.length', 25);
    cy.paginationShould('1–25 of 26');
  });
});

// TC-06 Alarms combined filters and empty state
describe('TC-06 Alarms combined filters and empty state', () => {
  const DEVICE = 'MCC-10 Press Line Feeder';

  /**
   * Waits for the alarms request that carries the given filter values.
   * A device must be selected (deviceId other than "All") in every step that uses this.
   */
  const waitForAlarms = (params) =>
    cy.waitForRequest(
      '@alarms',
      (url) =>
        url.searchParams.get('deviceId') !== 'All' &&
        Object.entries(params).every(([key, value]) => url.searchParams.get(key) === value),
    );

  /** Asserts that every alarm row on the page has the expected cell values. */
  const everyRowMatches = (expected) => {
    cy.get(sel.alarmRow).should('have.length.greaterThan', 0);
    Object.entries(expected).forEach(([column, value]) => {
      cy.columnTexts(sel.alarmRow, alarmCol[column]).should((values) => {
        expect(values, `${column} column`).to.have.length.greaterThan(0);
        values.forEach((v) => expect(v, column).to.eq(value));
      });
    });
  };

  beforeEach(() => {
    cy.login('operator');
    cy.intercept(ALARMS_LIST).as('alarms');
    cy.visit('/');
  });

  it('combines Device, Severity and Status filters and clears them', () => {
    // Step 1: open Alarms
    cy.navTo('Alarms');
    cy.contains(sel.h1, exact('Alarms')).should('be.visible');
    cy.get('table[aria-label="Alarms across all devices"]').should('be.visible');
    cy.get(sel.alarmRow).should('have.length.greaterThan', 0);

    // Step 2: Device
    cy.selectOption('alarm-device-filter', DEVICE);
    waitForAlarms({ severity: 'All', status: 'All' });
    everyRowMatches({ device: DEVICE });

    // Step 3: Severity Critical
    cy.selectOption('alarm-severity-filter', 'Critical');
    waitForAlarms({ severity: 'Critical' });
    everyRowMatches({ device: DEVICE, severity: 'Critical' });

    // Step 4: Status Active
    cy.selectOption('alarm-status-filter', 'Active');
    waitForAlarms({ severity: 'Critical', status: 'Active' });
    everyRowMatches({ device: DEVICE, severity: 'Critical', status: 'Active' });

    // Step 5: next page still matches all three filters
    cy.nextPageButton().should('be.enabled').click();
    waitForAlarms({ severity: 'Critical', status: 'Active', page: '2' });
    everyRowMatches({ device: DEVICE, severity: 'Critical', status: 'Active' });

    // Step 6: a device with no alarms, empty state
    cy.selectOption('alarm-device-filter', 'MDP-26 Annex Main');
    cy.get(sel.alarmRow).should('not.exist');
    cy.contains('No alarms match your filters').should('be.visible');
    cy.contains('Try widening the date range or clearing a filter.').should('be.visible');
    cy.contains('button', exact('Clear filters')).should('be.visible');

    // Step 7: Clear filters
    cy.contains('button', exact('Clear filters')).click();
    cy.get('#alarm-severity-filter').should('have.text', 'All');
    cy.get('#alarm-status-filter').should('have.text', 'All');
    cy.get('#alarm-device-filter').should('have.text', 'All devices');
    cy.get(sel.alarmRow).should('have.length.greaterThan', 0);
  });
});

/**
 * TC-07 Device settings validation and save (v02, steps 1-13)
 * Steps 8 and 10 save real changes (max current 210, name "PNL-02 Lighting Panel East").
 * Steps 12-13 put the original data back. If the test fails before step 12,
 * the after() hook restores the device instead, so the test can be run again.
 */
describe('TC-07 Device settings validation and save', () => {
  const ORIGINAL_NAME = 'PNL-02 Lighting Panel';
  const ORIGINAL_MAX_CURRENT = '200';
  const NEW_NAME = 'PNL-02 Lighting Panel East';
  const SETTINGS_FIELDS = [
    'name',
    'location',
    'min_voltage',
    'max_voltage',
    'max_current',
    'max_thd_v',
    'max_thd_i',
    'min_power_factor',
    'frequency_tolerance',
  ];

  const saveButton = () => cy.contains('button', exact('Save'));
  const resetButton = () => cy.contains('button', exact('Reset changes'));
  const unsavedText = () => cy.contains('Unsaved changes');
  const helperText = (fieldId) => cy.get(`#${fieldId}-helper-text`);

  const expectPristine = () => {
    saveButton().should('be.disabled');
    resetButton().should('be.disabled');
    unsavedText().should('not.exist');
  };

  let deviceId;
  let originalSettings;
  let restored = false;

  beforeEach(() => {
    cy.login('operator');
    cy.intercept(DEVICES_LIST).as('devices');
    cy.intercept({ method: 'GET', pathname: /^\/api\/devices\/\d+$/ }).as('device');
  });

  // Safety net: only runs if the test failed before steps 12-13 restored the data.
  // Cypress clears the session before the next test, not after this one,
  // so the request below still runs as the signed-in operator.
  after(() => {
    if (restored || !deviceId || !originalSettings) return;
    cy.request('PUT', `/api/devices/${deviceId}`, {
      ...originalSettings,
      name: ORIGINAL_NAME,
      max_current: Number(ORIGINAL_MAX_CURRENT),
    });
  });

  it('validates the form, saves, trims the name, then restores the original data', () => {
    // Step 1: open the device from the Devices page
    cy.visit('/devices');
    cy.get('#device-search').type('PNL-02');
    cy.waitForRequest('@devices', (url) => url.searchParams.get('search') === 'PNL-02');
    cy.contains(`${sel.deviceRow} td`, exact(ORIGINAL_NAME)).click();
    cy.location('pathname').should('match', /^\/devices\/\d+$/);
    cy.wait('@device').then(({ request, response }) => {
      deviceId = new URL(request.url).pathname.split('/').pop();
      const device = response.body.device ?? response.body;
      originalSettings = Object.fromEntries(SETTINGS_FIELDS.map((key) => [key, device[key]]));
    });
    cy.contains(sel.h1, exact(ORIGINAL_NAME)).should('be.visible');

    // Step 2: the untouched form
    cy.contains('h2', exact('Device settings')).scrollIntoView().should('be.visible');
    cy.get('#device-name').should('have.value', ORIGINAL_NAME);
    expectPristine();

    // Step 3: empty name
    cy.get('#device-name').clear();
    helperText('device-name').should('have.text', 'Device name is required');
    saveButton().should('be.disabled');
    unsavedText().should('be.visible');
    resetButton().should('be.enabled');

    // Step 4: name too short
    cy.get('#device-name').type('AB');
    helperText('device-name').should('have.text', 'Device name must be at least 3 characters');
    saveButton().should('be.disabled');

    // Step 5: Reset changes
    resetButton().click();
    cy.get('#device-name').should('have.value', ORIGINAL_NAME);
    expectPristine();

    // Step 6: min voltage above max voltage
    cy.setField('device-min-voltage', 500);
    cy.setField('device-max-voltage', 450);
    cy.contains('Minimum voltage must be less than maximum voltage').should('be.visible');
    saveButton().should('be.disabled');

    // Step 7: power factor out of range
    resetButton().click();
    cy.setField('device-min-power-factor', 1.5);
    cy.contains('Minimum power factor must be between 0 and 1').should('be.visible');
    saveButton().should('be.disabled');

    // Step 8: a valid change is saved
    resetButton().click();
    cy.setField('device-max-current', 210);
    saveButton().should('be.enabled').click();
    cy.toastShould('Device settings saved');
    expectPristine();

    // Step 9: the value is kept after reload
    cy.reload();
    cy.get('#device-max-current').should('have.value', '210');

    // Step 10: a trailing space in the name is trimmed on save
    cy.setField('device-name', `${NEW_NAME} `);
    saveButton().click();
    cy.toastShould('Device settings saved');
    cy.get(sel.h1).should('have.text', NEW_NAME);
    expectPristine();

    // Step 11: the trimmed name is kept after reload
    cy.reload();
    cy.get(sel.h1).should('have.text', NEW_NAME);
    cy.get('#device-name').should('have.value', NEW_NAME);

    // Step 12: restore the original data (name and maximum current 200) and save
    cy.setField('device-name', ORIGINAL_NAME);
    cy.setField('device-max-current', ORIGINAL_MAX_CURRENT);
    saveButton().should('be.enabled').click();
    cy.toastShould('Device settings saved');

    // Step 13: the original values are kept after reload
    cy.reload();
    cy.get(sel.h1).should('have.text', ORIGINAL_NAME);
    cy.get('#device-name').should('have.value', ORIGINAL_NAME);
    cy.get('#device-max-current')
      .should('have.value', ORIGINAL_MAX_CURRENT)
      .then(() => {
        restored = true;
      });
  });
});


// TC-08 Acknowledge and resolve alarms, single and bulk
describe('TC-08 Acknowledge and resolve alarms, single and bulk', () => {
  const DEVICE = 'MCC-10 Press Line Feeder';

  const row = (id) => cy.get(`${sel.alarmRow}[data-alarm-id="${id}"]`);
  const rowStatus = (id) => row(id).find('td').eq(alarmCol.status);
  const rowCheckbox = (id) => row(id).find('input[type="checkbox"]');
  const rowCheckboxes = () => cy.get(`${sel.alarmRow} input[type="checkbox"]`);
  const ackButton = (id) => cy.get(`button[aria-label="Acknowledge alarm ${id}"]`);
  const resolveButton = (id) => cy.get(`button[aria-label="Resolve alarm ${id}"]`);
  const headerCheckbox = () => cy.get('input[aria-label="Select all active alarms on this page"]');

  /** The value under a caption (e.g. "Acknowledged") in the open alarm detail. */
  const detailValue = (caption) =>
    cy.get(sel.alarmDetail).contains('.MuiTypography-caption', exact(caption)).next();

  /** Opens the detail of an alarm if it is not already open. */
  const openDetail = (id) =>
    row(id)
      .find('[data-cy="expand-row"]')
      .then(($button) => {
        if ($button.attr('aria-expanded') !== 'true') cy.wrap($button).click();
      });

  beforeEach(() => {
    cy.login('operator');
    cy.intercept(ALARMS_LIST).as('alarms');
    cy.visit('/alarms');
  });

  it('acknowledges and resolves one alarm, then acknowledges several at once', () => {
    cy.credentials('operator').then(({ username }) => {
      // Step 1: filter by device, pick the first Active alarm and open its detail
      cy.selectOption('alarm-device-filter', DEVICE);
      cy.waitForRequest('@alarms', (url) => url.searchParams.get('deviceId') !== 'All');
      cy.columnTexts(sel.alarmRow, alarmCol.device).should((devices) => {
        expect(devices).to.have.length.greaterThan(0);
        devices.forEach((device) => expect(device).to.eq(DEVICE));
      });
      cy.contains(`${sel.alarmRow} td`, exact('Active'))
        .parents(sel.alarmRow)
        .invoke('attr', 'data-alarm-id')
        .then((id) => {
          cy.log(`Alarm under test: ${id}`);
          openDetail(id);
          cy.get(sel.alarmDetail).within(() => {
            cy.contains('h3', exact('Alarm detail')).should('be.visible');
            ['Breached measurement', 'Threshold', 'Actual value'].forEach((caption) => {
              cy.contains(caption).should('be.visible');
            });
          });
          detailValue('Location').should('have.text', 'Building B - Production');
          detailValue('Acknowledged').should('have.text', 'Not acknowledged');
          detailValue('Resolved').should('have.text', 'Not resolved');

          // Step 2: Acknowledge
          ackButton(id).click();
          cy.toastShould('Alarm acknowledged');
          rowStatus(id).should('have.text', 'Acknowledged');
          rowCheckbox(id).should('be.disabled');
          ackButton(id).should('be.disabled');

          // Step 3: the detail shows who acknowledged it and when
          openDetail(id);
          detailValue('Acknowledged')
            .invoke('text')
            .should('match', new RegExp(`\\d.* by ${username}$`));
          detailValue('Resolved').should('have.text', 'Not resolved');

          // Step 4: Resolve
          resolveButton(id).click();
          cy.toastShould('Alarm resolved');
          rowStatus(id).should('have.text', 'Resolved');
          resolveButton(id).should('be.disabled');
          openDetail(id);
          detailValue('Resolved').invoke('text').should('match', /\d/).and('not.eq', 'Not resolved');
        });

      // Step 5: Status Active, tick the first 3 rows
      cy.selectOption('alarm-status-filter', 'Active');
      cy.waitForRequest('@alarms', (url) => url.searchParams.get('status') === 'Active');
      cy.columnTexts(sel.alarmRow, alarmCol.status).should((statuses) => {
        expect(statuses).to.have.length.greaterThan(2);
        statuses.forEach((status) => expect(status).to.eq('Active'));
      });
      cy.get(sel.alarmRow)
        .then(($rows) => [...$rows].slice(0, 3).map((r) => r.getAttribute('data-alarm-id')))
        .then((ids) => {
          ids.forEach((id) => rowCheckbox(id).check());
          cy.contains('3 alarms selected').should('be.visible');
          cy.contains('button', exact('Acknowledge selected')).should('be.visible');

          // Step 6: Acknowledge selected
          cy.contains('button', exact('Acknowledge selected')).click();
          cy.toastShould('Acknowledged 3 alarms');
          cy.contains('button', exact('Acknowledge selected')).should('not.exist');
          cy.contains(/\d+ alarms? selected/).should('not.exist');
          ids.forEach((id) => row(id).should('not.exist'));
        });

      // Step 7: header checkbox selects every active alarm on the page
      cy.get(sel.alarmRow).should('have.length', 15);
      headerCheckbox().check();
      rowCheckboxes().should(($boxes) => {
        expect($boxes).to.have.length(15);
        $boxes.each((_, box) => expect(box.checked, 'row checkbox ticked').to.be.true);
      });
      cy.contains('15 alarms selected').should('be.visible');

      // Step 8: header checkbox again clears the selection
      headerCheckbox().uncheck();
      rowCheckboxes().should(($boxes) => {
        $boxes.each((_, box) => expect(box.checked, 'row checkbox cleared').to.be.false);
      });
      cy.contains(/\d+ alarms? selected/).should('not.exist');
      cy.contains('button', exact('Acknowledge selected')).should('not.exist');
    });
  });
});

// TC-09 Server error, slow response and empty device
describe('TC-09 Server error, slow response and empty device', () => {
  beforeEach(() => {
    cy.login('operator');
  });

  it('shows an error with Retry when the devices list fails (steps 1-2)', () => {
    // Step 1: make the devices list fail with HTTP 500.
    // The app's own failure switch (simulateError=true) is added to the real request,
    // so the error message comes from the server.
    let failRequests = true;
    cy.intercept(DEVICES_LIST, (req) => {
      if (failRequests) req.query.simulateError = 'true';
    }).as('devices');

    cy.visit('/devices');
    cy.wait('@devices').its('response.statusCode').should('eq', 500);
    cy.get('main .MuiAlert-standardError').within(() => {
      cy.contains('Something went wrong').should('be.visible');
      cy.contains('Simulated server error').should('be.visible');
      cy.contains('button', exact('Retry')).should('be.visible');
    });
    cy.get(sel.deviceRow).should('not.exist');

    // Step 2: stop the failure and select Retry
    cy.then(() => {
      failRequests = false;
    });
    cy.contains('button', exact('Retry')).click();
    cy.wait('@devices').its('response.statusCode').should('eq', 200);
    cy.contains('Something went wrong').should('not.exist');
    cy.get(sel.deviceRow).should('have.length', 10);
    cy.paginationShould('1–10 of 26');
  });

  it('shows a loading indicator while the devices list is slow (step 3)', () => {
    // Step 3: delay the devices list by 3 seconds
    cy.intercept(DEVICES_LIST, (req) => {
      req.on('response', (res) => {
        res.setDelay(3000);
      });
    }).as('slowDevices');

    cy.visit('/devices');
    cy.contains(sel.spinner, 'Loading devices...').should('be.visible');
    cy.get(sel.deviceRow).should('not.exist');

    cy.wait('@slowDevices');
    cy.contains(sel.spinner, 'Loading devices...').should('not.exist');
    cy.get(sel.deviceRow).should('have.length.greaterThan', 0);
  });

  it('shows empty states for a device that has never reported (step 4)', () => {
    // Step 4: no delay; search and open MDP-26
    cy.intercept(DEVICES_LIST).as('devices');
    cy.visit('/devices');
    cy.get('#device-search').type('MDP-26');
    cy.waitForRequest('@devices', (url) => url.searchParams.get('search') === 'MDP-26');
    cy.contains(`${sel.deviceRow} td`, exact('MDP-26 Annex Main')).click();

    cy.contains(sel.h1, exact('MDP-26 Annex Main')).should('be.visible');
    cy.get(sel.h1).next('.MuiChip-root').should('have.text', 'Offline');
    cy.contains(
      'This device has not reported any readings yet. Charts and current values will appear once data arrives.',
    ).should('be.visible');
    cy.contains('No power quality events').should('be.visible');
    cy.contains('No alarms for this device').scrollIntoView().should('be.visible');
  });
});

