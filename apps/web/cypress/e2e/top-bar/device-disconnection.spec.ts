describe('verify top bar behaviors under device disconnection', () => {
  const isRunningAtGithub = Cypress.env('envType') === 'github';
  beforeEach(() => {
    cy.landingEditor();
  });

  it('show error code 801 while clicking on preview button', () => {
    cy.clickToolBtn('Preview', false);
    cy.get('.ant-modal-content').contains('Error code 801').should('exist');
  });

  it('show error code 801 while clicking on select machine button', () => {
    cy.findByTestId('select-machine').should('exist');
    cy.findByTestId('select-machine').click();
    cy.get('.ant-modal-content').contains('Error code 801').should('exist');
  });

  it('show error code 801 while clicking on framing button', () => {
    cy.clickToolBtn('Rectangle');
    cy.get('svg#svgcontent').trigger('mousedown', 150, 150, { force: true });
    cy.get('svg#svgcontent').trigger('mousemove', 350, 350, { force: true });
    cy.get('svg#svgcontent').trigger('mouseup', { force: true });
    cy.get('#svg_1').should('exist');

    cy.getTopBar('[aria-label="Framing"]').should('exist');
    cy.getTopBar('[aria-label="Framing"]').click();
    cy.get('.ant-modal-content').contains('Error code 801').should('exist');
  });

  if (!isRunningAtGithub) {
    // github does not support webgl
    it('path preview button is disabled', () => {
      cy.getTopBar('[aria-label="Path Preview"]').should('exist');
      cy.getTopBar('[aria-label="Path Preview"]').invoke('attr', 'class').should('contain', 'disabled');
      cy.getTopBar('[aria-label="Path Preview"]').should('have.attr', 'aria-disabled', 'true');
    });
  }

  it('GO button is disabled', () => {
    cy.getTopBar('[aria-label="Prepare Job File"]').should('exist');
    cy.getTopBar('[aria-label="Prepare Job File"]').invoke('attr', 'class').should('contain', 'disabled');
    // still focusable, so it can say why it is unavailable; clicking it does nothing
    cy.getTopBar('[aria-label="Prepare Job File"]').should('have.attr', 'aria-disabled', 'true');
    cy.getTopBar('[aria-label="Prepare Job File"]').focus();
    cy.get('.ant-tooltip').should('contain.text', 'No machine found.');
  });

  it('toturial is unable to start', () => {
    cy.getMenuItem(['Help'], 'Getting Started Tutorial').click();
    cy.contains('Searching machine for tutorial...').should('exist');
    cy.contains('Searching machine for tutorial...').should('not.exist');
    cy.get('.ant-modal-content').should(
      'have.text',
      'No machine found. To explore the interface without a machine, choose Skip, then open Help > Interface Tour.Set ConnectionRetrySkip',
    );
  });
});
