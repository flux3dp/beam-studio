const topbarModulesPrefix = '_-_-packages-core-src-web-app-components-beambox-TopBar-';

describe('check the existence of the top bar tools on mobile', () => {
  beforeEach(() => {
    cy.viewport('iphone-xr');
    cy.landingEditor();
    cy.getTopBar().should('exist');
  });

  it('menu', () => {
    cy.get('[data-testid="drawer-menu-trigger"]').should('exist').click();
    cy.get('.ant-drawer-body').contains('File').should('exist');
    cy.get('.ant-drawer-body').contains('Edit').should('exist');
    cy.get('.ant-drawer-body').contains('View').should('exist');
    cy.get('.ant-drawer-body').contains('Machines').should('exist');
    cy.get('.ant-drawer-body').contains('Account').should('exist');
    cy.get('.ant-drawer-body').contains('Help').should('exist');
  });

  it('welcome page button', () => {
    cy.get(`[class*="${topbarModulesPrefix}WelcomePageButton-module__button"]`).should('exist').click();
    cy.location('hash').should('eq', '#/studio/welcome');
  });

  it('camera preview', () => {
    cy.getTopBar('[title="Preview"]').should('not.exist');
  });

  it('common tools', () => {
    // Undo and Redo are pinned in the bottom tab bar on phones
    cy.get(`[class*="${topbarModulesPrefix}CommonTools-module__common-tools-container"]`).should('not.exist');
    cy.getTopBar('[title="Delete"]').should('not.exist');
    cy.getTopBar('[title^="Undo ("]').should('not.exist');
    cy.getTopBar('[title^="Redo ("]').should('not.exist');
    cy.get('#mobile-tab-bar button').contains('Undo').should('exist');
    cy.get('#mobile-tab-bar button').contains('Redo').should('exist');
  });

  it('buttons on right', () => {
    cy.get(`[class*="${topbarModulesPrefix}TopBar-module__right"]`).should('exist');
    cy.get(`[class*="${topbarModulesPrefix}SelectMachineButton-module__button"]`).should('exist');
    // Document Settings is in the bottom tab bar on phones
    cy.getTopBar('[title="Document Settings"]').should('not.exist');
    cy.getTopBar('[aria-label="Framing"]').should('exist');
    cy.getTopBar('[aria-label="Prepare Job File"]').should('exist');
  });

  it('file name', () => {
    cy.get(`[class*="${topbarModulesPrefix}FileName-index-module__file-name"]`)
      .should('exist')
      .should('have.text', 'Untitled');
    cy.get('.adm-tab-bar-item-title').contains('Text').should('exist').click();
    cy.get(`[class*="${topbarModulesPrefix}FileName-index-module__file-name"]`).should('have.text', 'Untitled*');
  });
});
