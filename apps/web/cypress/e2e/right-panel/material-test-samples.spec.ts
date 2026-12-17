// The internal row count is horizontal (X). The generated layers appear in reverse order.
const importSamples = () => {
  cy.showPanel('layers');
  cy.findByTestId('compare-samples').should('not.exist');
  cy.contains('#laser-panel button', 'Material Test Generator').click();
  cy.get('input[data-testid="column-count"]').type('{selectall}2{enter}').should('have.value', '2');
  cy.get('input[data-testid="row-count"]').type('{selectall}3{enter}').should('have.value', '3');
  cy.contains('.ant-modal button', 'Import to Canvas').click();
  cy.get('.ant-modal-content').should('not.exist');
  cy.showPanel('layers');
  cy.findByTestId('compare-samples').should('contain.text', '3 × 2');
};

describe('Compare material test samples', () => {
  beforeEach(() => {
    cy.landingEditor();
    cy.changeWorkarea('beamo');
  });

  it('matches the lower right cell, saves separately, then updates only the original layer in one step', () => {
    cy.clickToolBtn('Rectangle');
    cy.get('#svgcontent')
      .trigger('mousedown', 100, 100, { force: true })
      .trigger('mousemove', 200, 200, { force: true })
      .trigger('mouseup', { force: true });
    cy.clickToolBtn('Cursor');
    cy.get('#svg_1').parent().as('original');
    cy.get('@original').invoke('attr', 'data-strength').as('power', { type: 'static' });
    importSamples();
    cy.get('#svgcontent g.layer[data-strength="100"][data-speed="300"]').as('source', { type: 'static' });
    cy.get('@source').find('rect').should('have.attr', 'x', '700');
    cy.get('@source').find('rect').should('have.attr', 'y', '550');
    cy.findByTestId('compare-samples').click();
    cy.get('table button[aria-pressed]').should('have.length', 6);
    cy.findByTestId('save-sample').should('be.disabled');
    cy.findByTestId('sample-2-3').click();
    cy.get('dd').contains('100 %');
    cy.get('dd').contains('300 mm/s');
    cy.findByTestId('sample-name').type('Maple');
    cy.findByTestId('save-sample').click();
    cy.findByTestId('apply-sample').should('contain.text', 'Layer 1');
    cy.get<string>('@power').then((power) => cy.get('@original').should('have.attr', 'data-strength', power));
    cy.findByTestId('apply-sample').click();
    cy.get('@original').should('have.attr', 'data-configName', 'beamo · Cut · Maple');
    cy.get('@original').should('have.attr', 'data-strength', '100');
    cy.get('@original').should('have.attr', 'data-speed', '300');
    cy.get('@source').should('not.have.attr', 'data-configName', 'beamo · Cut · Maple');
    cy.get('[title^="Undo ("]').click();
    cy.get<string>('@power').then((power) => cy.get('@original').should('have.attr', 'data-strength', power));
    cy.get('[title^="Redo ("]').click();
    cy.get('@original').should('have.attr', 'data-configName', 'beamo · Cut · Maple');
  });

  it('prevents saving a changed grid and never retargets an empty layer', () => {
    importSamples();
    cy.findByTestId('compare-samples').click();
    cy.findByTestId('sample-1-1').click();
    cy.findByTestId('sample-name').type('Maple');
    cy.findByTestId('save-sample').click();
    cy.contains('Saved to').should('be.visible');
    cy.findByTestId('apply-sample').should('not.exist');
    cy.findByTestId('sample-2-3').click();
    cy.findByTestId('sample-name').should('have.value', '').type('Birch');
    cy.get('#svgcontent g.layer[data-strength="100"][data-speed="300"]').invoke('attr', 'data-strength', '20');
    cy.findByTestId('save-sample').click();
    cy.contains('The grid or setup changed.').should('be.visible');
    cy.findByTestId('save-sample').should('not.exist');
    cy.findByTestId('apply-sample').should('not.exist');
  });
});
