describe('verify shortcuts', () => {
  beforeEach(() => {
    cy.landingEditor();
  });

  it('open the settings modal', () => {
    const cmdKey = Cypress.platform === 'darwin' ? 'command' : 'ctrl';
    cy.get('body').type(`{${cmdKey}+k}`);
    cy.get('.ant-modal-title').should('have.text', 'Preferences');
  });

  it('open the machine setup dialog without leaving the editor', () => {
    cy.get('body').type('{option+M}');
    cy.get('[data-editor-machine-setup]').should('be.visible');
    cy.location('hash').should('eq', '#/studio/beambox');
  });
});
