const open = '#output-review-button';
const panel = '#output-review';
const layer = '#svgcontent > g.layer';

describe('Layer output summary', () => {
  beforeEach(() => {
    cy.landingEditor();
    cy.showPanel('layers');
  });

  it('keeps the layer list as the default, shows exclusions and returns keyboard focus to the list', () => {
    cy.get(panel).should('not.exist');
    cy.get('#add-layer-button').click();
    cy.get('#layervis-0').click();
    cy.get(open).click();
    cy.get(`${panel} li`).should('have.length', 2);
    cy.contains(`${panel} li`, 'Layer 2').should('contain.text', 'No visible artwork');
    cy.contains(`${panel} li`, 'Layer 1').should('contain.text', 'Layer hidden');
    cy.contains(`${panel} button`, 'Layer 1').click();
    cy.get(panel).should('not.exist');
    cy.get('#layerdoubleclick-0').should('have.focus');
    cy.get(layer).first().should('have.attr', 'display', 'none');
    cy.get(open).click();
    cy.get(`${panel} li`).should('have.length', 2);
    cy.get(`${panel} header button`).focus().type('{esc}');
    cy.get(panel).should('not.exist');
    cy.get(open).should('have.focus');
  });

  it('locates locked artwork without editing it and rechecks changes to geometry and layer settings', () => {
    cy.clickToolBtn('Rectangle');
    cy.get('#svgcontent')
      .trigger('mousedown', 100, 100, { force: true })
      .trigger('mousemove', 200, 200, { force: true })
      .trigger('mouseup', { force: true });
    cy.showPanel('layers');
    cy.get('#svg_1').should('exist');
    cy.get('[data-testid="Layer 1"]').rightclick();
    cy.contains('.ant-dropdown-menu-item', 'Lock').click();
    cy.get(layer).should('have.attr', 'data-lock', 'true');

    // Pin the test geometry to the left edge regardless of the default machine or canvas zoom.
    cy.get('#svg_1').invoke('attr', 'x', '-10');
    cy.get(layer).invoke('attr', 'data-strength', '32');
    cy.get(layer).invoke('attr', 'data-speed', '45');
    cy.get(layer).invoke('attr', 'data-repeat', '2');
    cy.get(layer).then(($group) => {
      const before = $group[0].outerHTML;

      cy.get(open).click();
      cy.get(`${panel} li[data-status="expected"]`).should('contain.text', '32%').and('contain.text', '45 mm/s');
      cy.contains(`${panel} button`, 'Locate object').click();
      cy.get('[data-testid="output-review-marker"]').should('exist');
      cy.get(layer).should(($current) => expect($current[0].outerHTML).to.equal(before));
    });
    cy.get('#svg_1').invoke('attr', 'x', '10');
    cy.get(`${panel} li[data-status="expected"]`).should('not.contain.text', 'Outside work area');
    cy.get(layer).invoke('attr', 'data-repeat', '0');
    cy.get(`${panel} li[data-status="excluded"]`).should('contain.text', '0 passes');
    cy.get(layer).invoke('attr', 'data-repeat', '1');
    cy.get(layer).invoke('attr', 'data-strength', '0');
    cy.get(`${panel} li[data-status="unknown"]`).should('contain.text', '0% power');
  });
});

export {};
