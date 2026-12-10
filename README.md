# Powerside_Automation_Test

Automated end-to-end tests, written in Cypress, for the Power Quality Monitor test app

The suite automates the following 10 test cases.

## 1. Prerequisites

- Node.js 20 or later
  Check the install with:
  node --version
  npm --version
- Clone the repository.

## 2. Install
```
git clone https://github.com/mujtaba65/Powerside_Automation_Test.git
cd Powerside_Automation_Test
npm install
```

`npm install` installs Cypress (the version is pinned in `package.json` and `package-lock.json`). It also downloads the Cypress app, about 500 MB, once per machine.

If your npm version blocks install scripts and Cypress reports that its binary is missing, run (high possibility of running into this):

```
npx cypress install
```

Check that Cypress works:

```
npx cypress verify
```

## 3. Add the credentials

The credentials are not stored in the repository. Provide them in the following way

A local `cypress.env.json` file (recommended). Copy the example file:

```
cp cypress.env.example.json cypress.env.json      # macOS / Linux / Git Bash
Copy-Item cypress.env.example.json cypress.env.json   # Windows PowerShell
```

Then fill in the values:

```json
{
  "operatorUsername": "operator",
  "operatorPassword": "<operator password>"
}
```

Since `cypress.env.json` is listed in `.gitignore`, so it is never committed.

Put the real values only in `cypress.env.json`

## 4. Run the tests
Two ways to execute it, I used cypress app for debugging. Headless mode for quick testing.
- Open the Cypress app and watch the tests run,  `npm run cy:open`, then select `powerside_testcases.cy.js` 
- Run all test cases headless (Electron),  `npm test` 


