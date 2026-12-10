const isRunningAtGithub = Cypress.env('envType') === 'github';
const beamSeriesName = Cypress.env('beamSeriesName');

describe('test machine connection', () => {
  if (isRunningAtGithub) {
    it('skip test on github', () => {
      cy.log('skip test on github');
    });
    return;
  }

  beforeEach(() => {
    cy.setUpBackend(Cypress.env('backendIP'));
    cy.landingEditor();
  });

  it('select connect Beam Seriers machine', () => {
    cy.connectMachine(beamSeriesName);
    cy.getMenuItem(['Machines', 'Ador (Cruz)'], 'Machine Info').click();
    cy.contains('192.168.1.177').should('exist');
    cy.get('.ant-btn').contains('OK').click();
    cy.get('[data-testid="select-machine"]').click();
    // the selected machine is live, so the button opens the machine menu first
    cy.get('.ant-dropdown-menu-item').contains('Select a machine').click();
    cy.get('.ant-modal li button').contains('Ador (Cruz)').click();
    cy.get('.ant-btn').contains('Yes').click();
  });
});
