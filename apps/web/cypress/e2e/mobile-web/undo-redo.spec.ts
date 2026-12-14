describe('mobile undo redo', () => {
  beforeEach(() => {
    cy.viewport('iphone-xr');
    cy.landingEditor();
  });

  it('undo and redo by canvas bar', () => {
    cy.get('.adm-tab-bar-item-title').contains('Text').should('exist').click();
    cy.get('#svg_1').should('exist');
    cy.getElementTitle().should('have.text', 'Layer 1 > Text');
    cy.get('#mobile-tab-bar button').contains('Undo').should('exist').click();
    cy.get('#svg_1').should('not.exist');
    cy.getElementTitle().should('not.exist');
    cy.get('#mobile-tab-bar button').contains('Redo').should('exist').click();
    cy.get('#svg_1').should('exist').click({ force: true });
    cy.getElementTitle().should('have.text', 'Layer 1 > Text');
  });
});
