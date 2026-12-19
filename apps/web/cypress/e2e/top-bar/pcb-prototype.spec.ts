// Uses the real parser and CAM worker. The example is an offline fixture.
it('keeps an existing drawing separate and invalidates PCB review on a machine change', () => {
  cy.landingEditor();
  cy.getMenuItem(['File'], 'New PCB Prototype').click();
  cy.contains('button', 'Try sample board').click();
  cy.contains('#pcb-prototype', '36 × 24 mm', { timeout: 20000 }).should('be.visible');
  cy.viewport(1024, 680);
  cy.get('[data-step="files"]').should('have.attr', 'aria-current', 'step');
  cy.get('#pcb-prototype nav button').should('have.length', 5);
  cy.get('#pcb-prototype')
    .find('aside')
    .each(($panel) => {
      expect($panel[0].scrollWidth).to.equal($panel[0].clientWidth);
    });
  cy.get('[data-step="copper"]').click();
  cy.contains('label', 'Isolation').click();
  cy.contains('button', 'Add rectangle').click();
  cy.get('#pcb-prototype button[aria-label="Delete 1"]').should('exist');
  cy.get('.ant-modal-header button[aria-label="Undo"]').click();
  cy.get('#pcb-prototype button[aria-label="Delete 1"]').should('not.exist');
  cy.get('.ant-modal-header button[aria-label="Redo"]').click();
  cy.get('#pcb-prototype button[aria-label="Delete 1"]').click();
  cy.get('[data-step="review"]').click();
  cy.contains('button', 'Confirm review').should('be.disabled');
  cy.get('#pcb-prototype').contains('button', 'Choose a connection method').click();
  cy.get('[data-step="holes"]').should('have.attr', 'aria-current', 'step');
  cy.get('[data-step="files"]').click();
  cy.viewport(1440, 930);
  cy.contains('button', 'Sensor example').click();
  cy.contains('8 matched').should('exist');
  cy.get('[data-step="alignment"]').click();
  cy.contains('button', 'Assume ideal flip (drawings only)').click();
  cy.get('[data-step="review"]').click();
  cy.contains('button', 'Confirm review').should('be.enabled').click();
  cy.contains('button', 'Export handoff ZIP').should('be.visible');
  cy.contains('button', 'External schedule CSV (2)').should('be.visible');
  cy.get('[aria-label="Laser source"]').closest('.ant-select').click();
  cy.contains('.ant-select-item-option-content', 'Promark MOPA').click();
  cy.contains('button', 'Export handoff ZIP').should('not.exist');
  cy.contains('button', 'Confirm review').should('be.disabled');
  cy.get('.ant-modal-close').first().click();
  cy.contains('button', 'Discard').click();
  cy.get('#pcb-prototype').should('not.exist');
  cy.get('#svgcontent path').should('not.exist');
});

it('undoes a continuous material edit and opens the selected drill file', () => {
  cy.landingEditor();
  cy.getMenuItem(['File'], 'New PCB Prototype').click();
  cy.contains('button', 'Try sample board').click();
  cy.contains('#pcb-prototype', '36 × 24 mm', { timeout: 20000 }).should('be.visible');
  const material = () => cy.get('#pcb-prototype input[placeholder="Unspecified"]').first();

  material().type('Double sided copper laminate 0.8 mm').blur();
  cy.get('.ant-modal-header button[aria-label="Undo"]').click();
  material().should('have.value', '');
  cy.get('.ant-modal-header button[aria-label="Redo"]').click();
  material().should('have.value', 'Double sided copper laminate 0.8 mm');

  for (const file of ['Sensor-NPTH.drl', 'Sensor-PTH.drl']) {
    cy.get('[data-step="files"]').click();
    cy.get(`#pcb-prototype button[aria-label="${file}"]`).click();
    cy.get('[data-step="holes"]').should('have.attr', 'aria-current', 'step');
    cy.get('[aria-label="Source group"]').closest('.ant-select').siblings('small').should('have.text', file);
  }
});
