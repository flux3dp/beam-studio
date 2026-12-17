describe('verify top bar behaviors under device disconnection', () => {
  const isRunningAtGithub = Cypress.env('envType') === 'github';

  const expectNoMachineDialog = () => {
    cy.get('.ant-modal-content [title="Error code 801"]').should('be.visible').and('have.text', '#801');
    cy.contains('.ant-modal-content button', 'Add Machine').should('be.visible');
  };

  beforeEach(() => {
    cy.landingEditor();
  });

  it('show error code 801 while clicking on preview button', () => {
    cy.clickToolBtn('Preview', false);
    expectNoMachineDialog();
  });

  it('show error code 801 while clicking on select machine button', () => {
    cy.findByTestId('select-machine').should('exist');
    cy.findByTestId('select-machine').click();
    expectNoMachineDialog();
  });

  it('show error code 801 while clicking on framing button', () => {
    cy.clickToolBtn('Rectangle');
    cy.get('svg#svgcontent').trigger('mousedown', 150, 150, { force: true });
    cy.get('svg#svgcontent').trigger('mousemove', 350, 350, { force: true });
    cy.get('svg#svgcontent').trigger('mouseup', { force: true });
    cy.get('#svg_1').should('exist');

    cy.getTopBar('[aria-label="Framing"]').should('exist');
    cy.getTopBar('[aria-label="Framing"]').click();
    expectNoMachineDialog();
  });

  if (!isRunningAtGithub) {
    // github does not support webgl
    it('allows opening the local preview without a machine', () => {
      cy.getTopBar('#topbar-design').should('have.attr', 'aria-pressed', 'true');
      cy.getTopBar('#topbar-path-preview').should('not.have.attr', 'aria-disabled', 'true');
    });
  }

  it('GO button is disabled', () => {
    cy.getTopBar('[aria-label="Go"]').should('exist');
    cy.getTopBar('[aria-label="Go"]').invoke('attr', 'class').should('contain', 'disabled');
    // still focusable, so it can say why it is unavailable; clicking it does nothing
    cy.getTopBar('[aria-label="Go"]').should('have.attr', 'aria-disabled', 'true');
    cy.getTopBar('[aria-label="Go"]').focus();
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
