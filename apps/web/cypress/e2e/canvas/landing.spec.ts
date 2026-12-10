const chooseLanguage = (name: string) => {
  cy.get('#select-lang').closest('.ant-select').click();
  cy.contains('.ant-select-item-option-content', name).click();
};

describe('landing', () => {
  before(() => {
    cy.visit('/');
  });

  it('home page', () => {
    cy.get('#setup-welcome').should('exist');
    cy.get('#setup-welcome h1').should('have.text', 'Welcome to Beam Studio');
    chooseLanguage('繁體中文');
    cy.get('#setup-welcome h1').should('have.text', '歡迎使用 Beam Studio');
    cy.get('html').should('have.attr', 'lang', 'zh-Hant');
    chooseLanguage('English');
    // Setup starts with the machine; signing in is no longer a step in front of it
    cy.get('#setup-start').click();
    cy.url().should('contain', '#/initialize/connect/select-machine-model');
  });

  it('machine model selection page', () => {
    const prefix = '_-_-packages-core-src-web-app-pages-InitializeMachine-SelectMachineModel';
    cy.visit('#/initialize/connect/select-machine-model');
    cy.url({ timeout: 15000 }).should('contain', '#/initialize/connect/select-machine-model');
    cy.get(`div[class^="${prefix}"]`).should('exist');
    // One flat list: every laser model (Promark is desktop-only)
    cy.get(`button[class^="${prefix}-module__btn--"]`).should('have.length', 7);
    cy.contains('Set Up Later').click();
    window.localStorage.setItem('new-user', 'true');
  });

  it('land to canvas', () => {
    cy.visit('#/studio/beambox');
    cy.url({ timeout: 15000 }).should('contain', '#/studio/beambox');

    // Sentry
    cy.get('div.ant-modal-body').should('exist');
    cy.get('button[class^="ant-btn"]').contains('No').click();

    // Camera Calibration
    cy.get('body').then((body) => {
      if (body.find('div.ant-modal-body').length > 0) {
        cy.get('button[class^="ant-btn"]').contains('No').click();
      }
    });
    // Tutorial
    cy.get('body').then((body) => {
      if (body.find('div.ant-modal-body').length > 0) {
        cy.get('button[class^="ant-btn"]').contains('No').click();
      }
    });

    // FLUX 101 nudge
    cy.get('div.ant-modal-body').should('exist');
    cy.get('button[class^="ant-btn"]').contains('Maybe later').click();

    // change log
    cy.get('div.ant-modal-body').should('exist');
    cy.get('button[class^="ant-btn"]').contains('OK').click();

    cy.get('div.ant-modal-body').should('not.exist');
    cy.get('#root').find('div').should('have.class', 'studio-container beambox-studio en');
  });
});
