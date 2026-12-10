// Framework (Helper functions as I would use in Playwright)
// Selectors use the app's own data-cy attributes, element ids, ARIA labels and visible texts
import { exact } from './utils';

/**
 * Gets { username, password } for a role ("operator")/ regular user.
 * Credentials come from cypress.env.json environment variables
 */
Cypress.Commands.add('credentials', (role = 'operator') =>
  cy.env([`${role}Username`, `${role}Password`], { log: false }).then((env) => {
    const username = env[`${role}Username`];
    const password = env[`${role}Password`];
    if (!username || !password) {
      throw new Error(
        `Missing ${role} credentials. Set "${role}Username" and "${role}Password" in cypress.env.json, ` +
          `or the CYPRESS_${role}Username / CYPRESS_${role}Password environment variables (see README).`,
      );
    }
    return { username, password };
  }),
);

// Fills the login form (the page must already be /login) and selects "Log In". 
Cypress.Commands.add('submitLogin', (username, password) => {
  cy.get('#username').clear();
  if (username) cy.get('#username').type(username);
  cy.get('#password').clear();
  if (password) cy.get('#password').type(password, { log: false });
  cy.contains('button', exact('Log In')).click();
});

// Adds onto the login button, dismisses the whats new dailog after sign in
Cypress.Commands.add('loginViaUi', (role = 'operator', { dismissWhatsNew = true } = {}) => {
  cy.credentials(role).then(({ username, password }) => {
    cy.submitLogin(username, password);
    if (dismissWhatsNew) cy.dismissWhatsNew();
  });
});

// Selects "Got it" in the "What's new" dialog and waits for it to close.
Cypress.Commands.add('dismissWhatsNew', () => {
  cy.get('[data-cy="whats-new-dialog"]').should('be.visible').contains('button', exact('Got it')).click();
  cy.get('[data-cy="whats-new-dialog"]').should('not.exist');
});

/**
 * Fast sign-in for tests where being signed in is only a precondition.
 * The session cookie is cached with cy.session and checked against /api/auth/me.
 */
Cypress.Commands.add('login', (role = 'operator') => {
  cy.credentials(role).then(({ username }) => {
    cy.session(
      ['ui-login', role, username],
      () => {
        cy.visit('/login');
        cy.loginViaUi(role);
        cy.location('pathname').should('eq', '/');
      },
      {
        cacheAcrossSpecs: true,
        validate() {
          cy.request('/api/auth/me').its('body.user.username').should('eq', username);
        },
      },
    );
  });
});


// The top-bar button that shows "<username> (<role>)" and opens the user menu
Cypress.Commands.add('userMenuButton', () => cy.get('header button[aria-haspopup="menu"]'));

// Opens the user menu and selects Logout
Cypress.Commands.add('logoutViaUi', () => {
  cy.userMenuButton().click();
  cy.contains('[role="menuitem"]', exact('Log out')).click();
});

// selects an item in navigation..
Cypress.Commands.add('navTo', (label) => {
  cy.get('header').contains('a', exact(label)).click();
});

// Yields the labels of the main navigation links, in order (a retrying query).
Cypress.Commands.addQuery('navLabels', () => () =>
  Cypress.$('header a[href^="/"]')
    .toArray()
    .map((a) => a.textContent.trim())
    .filter(Boolean),
);


/** Opens an MUI select (by the id of its combobox) and picks an option by its exact text. */
Cypress.Commands.add('selectOption', (selectId, option) => {
  cy.get(`#${selectId}`).click();
  cy.get('ul[role="listbox"]').contains('li[role="option"]', exact(option)).click();
  cy.get('ul[role="listbox"]').should('not.exist');
});

/** Replaces the value of a text field (by id) and moves the focus away. */
Cypress.Commands.add('setField', (fieldId, value) => {
  cy.get(`#${fieldId}`).clear();
  if (String(value) !== '') cy.get(`#${fieldId}`).type(String(value));
  cy.get(`#${fieldId}`).blur();
});

// Pagination verification
Cypress.Commands.add('paginationShould', (text) => {
  cy.get('.MuiTablePagination-displayedRows').should('have.text', text);
});

Cypress.Commands.add('setRowsPerPage', (rows) => {
  cy.get('.MuiTablePagination-root [role="combobox"]').click();
  cy.get('ul[role="listbox"]').contains('li[role="option"]', exact(String(rows))).click();
  cy.get('ul[role="listbox"]').should('not.exist');
});

Cypress.Commands.add('nextPageButton', () => cy.get('button[aria-label="Go to next page"]'));

/**
 * Yields the trimmed text of one column for every row matching the selector.
 * It is a query, so a following .should() retries it until the table has re-rendered.
 */
Cypress.Commands.addQuery('columnTexts', (rowSelector, columnIndex) => () =>
  Cypress.$(rowSelector)
    .toArray()
    .map((row) => row.cells[columnIndex].innerText.trim()),
);

/**
 * Waits on an intercepted request alias until one is seen whose URL satisfies the predicate.
 * Useful because the Devices search is debounced, so several keystrokes give one request.
 */
Cypress.Commands.add('waitForRequest', (alias, predicate, attempts = 10) =>
  cy.wait(alias).then((interception) => {
    if (predicate(new URL(interception.request.url))) return interception;
    if (attempts <= 1) throw new Error(`No ${alias} request matched the expected parameters`);
    return cy.waitForRequest(alias, predicate, attempts - 1);
  }),
);


// Checks that the toast (snackbar) shows the given text.
Cypress.Commands.add('toastShould', (text) => {
  cy.get('[data-cy="toast"]').should('be.visible').and('contain.text', text);
});
