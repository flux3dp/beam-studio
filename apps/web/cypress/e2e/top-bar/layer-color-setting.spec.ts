it('layer color setting', () => {
  cy.landingEditor();
  cy.getMenuItem(['Edit', 'Layer'], 'Color Settings').click();
  cy.get('.ant-modal').should('be.visible');

  cy.get('.ant-btn').contains('Add Color').click();
  // Open color picker and select color via hex input (scope to the Add Color modal)
  // Wait for Add Color modal to be fully rendered
  cy.get('.ant-modal').last().find('[class*="ColorPicker-module__trigger"]').should('be.visible').click();
  // Commit all six digits in one input event so the picker cannot reformat a partial color.
  cy.get('.ant-color-picker-hex-input input')
    .should('be.visible')
    .focus()
    .then(($input) => {
      const input = $input[0];
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      set.call(input, 'AA0000');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  // Wait for color picker to process the input
  cy.get('.ant-color-picker-color-block-inner').should('have.css', 'background-color', 'rgb(170, 0, 0)');
  cy.get('.ant-color-picker').contains('OK').click();
  // Update power value (first input in the Add Color modal, Power field)
  cy.get('.ant-modal').last().find('.ant-input-number-input').first().clear().type('25');
  cy.contains('.ant-btn-primary', /^Add$/).click();

  const checkColorRow = () => {
    cy.contains('.ant-modal tr', '#AA0000').within(() => {
      cy.get('td').first().find('[aria-hidden="true"]').should('have.css', 'background-color', 'rgb(170, 0, 0)');
      cy.get('td').eq(1).should('contain.text', '10\u00a0mm/s');
      cy.get('td').eq(2).should('contain.text', '25\u00a0%');
      cy.get('td').eq(3).should('contain.text', '1');
    });
  };

  checkColorRow();
  cy.contains('.ant-modal-footer button', 'Save').click();
  cy.get('.ant-modal').should('not.exist');
  cy.getMenuItem(['Edit', 'Layer'], 'Color Settings').click();
  cy.get('.ant-modal .ant-pagination-next button').click();
  checkColorRow();

  cy.get('.ant-modal button[aria-label="Delete #AA0000"]').should('be.visible').click();
  cy.contains('.ant-modal tr', '#AA0000').should('not.exist');

  // Close the modal to ensure clean state for subsequent test runs
  cy.contains('.ant-modal-footer button', 'Save').click();
  cy.get('.ant-modal').should('not.exist');
});

it('persists whole passes and the displayed power after a range correction', () => {
  cy.landingEditor();
  const open = () => cy.getMenuItem(['Edit', 'Layer'], 'Color Settings').click();
  const cell = (index: number) => cy.get('.editable-row').first().find('td').eq(index);

  open();
  cell(3).find('.editable-cell-value-wrap').click();
  cell(3).find('input').clear().type('2.3{enter}');
  cell(2).find('.editable-cell-value-wrap').click();
  cell(2).find('input').clear().type('111').blur();
  cell(2).find('.editable-cell-value-wrap').click();
  cell(2).find('input').clear().type('42{esc}');
  cell(2).should('contain.text', '100\u00a0%');
  cell(2).find('.editable-cell-value-wrap').click();
  cell(2).find('input').clear().type('1%5').blur();
  cy.contains('.ant-modal-footer button', 'Save').click();
  cy.get('.ant-modal').should('not.exist');
  open();
  cell(3).invoke('text').should('match', /^2\s*$/);
  cell(2).should('contain.text', '100\u00a0%');
  cy.contains('.ant-modal-footer button', 'Save').click();
});
