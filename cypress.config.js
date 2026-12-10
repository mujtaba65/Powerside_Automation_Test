const { defineConfig } = require('cypress');

module.exports = defineConfig({
  // Credentials are read with cy.env(); the deprecated Cypress.env() is turned off.
  allowCypressEnv: false,
  e2e: {
    baseUrl: 'https://testapp.andresfloresv.com',
    specPattern: 'cypress/e2e/**/*.cy.js',
    viewportWidth: 1440,
    viewportHeight: 900,
    defaultCommandTimeout: 10000,
    // The tests change shared data (acknowledging alarms, saving settings),
    // so a failed test is not retried automatically.
    retries: 0,
    video: false,
    screenshotOnRunFailure: true,
  },
});
