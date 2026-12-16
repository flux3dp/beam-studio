describe('Keyboard shortcuts reference', () => {
  it('finds commands and shared keys in Help without running them', () => {
    cy.landingEditor();
    cy.getMenuItem(['Help'], 'Keyboard shortcuts').click();

    const input = 'input[aria-label="Search by command or shortcut"]';

    cy.get(input).type('group');
    cy.findByTestId('shortcut-group').should('be.visible');
    cy.findByTestId('shortcut-ungroup').should('be.visible');
    cy.findByTestId('shortcut-save').should('not.exist');
    const groupKeys = Cypress.platform === 'darwin' ? 'Cmd+G' : 'Ctrl+G';

    cy.get(input).clear().type(groupKeys).should('have.value', groupKeys);
    cy.findByTestId('shortcut-group').should('be.visible');
    cy.findByTestId('shortcut-ungroup').should('not.exist');
    cy.get(input).clear().type('Esc');
    cy.findByTestId('shortcut-return_to_select').should('be.visible');
    cy.findByTestId('shortcut-end_path_preview').should('be.visible');
    cy.get('button[aria-label="Clear search"]').filter(':visible').click();
    cy.get(input).should('have.focus').and('have.value', '');
    cy.findByTestId('shortcut-save').should('be.visible');
    cy.get(input).type('{esc}');
    cy.get(input).should('not.exist');
    cy.get('#svgcontent > g.layer > *:not(title, defs, filter)').should('not.exist');
  });
});
