describe('polygen tools', () => {
  beforeEach(() => {
    cy.landingEditor();
    cy.clickToolBtn('Polygon');
    cy.get('#workarea').should('have.css', 'cursor', 'crosshair');
    cy.get('svg#svgcontent').trigger('mousedown', 200, 200, { force: true });
    cy.get('svg#svgcontent').trigger('mousemove', 250, 250, { force: true });
    cy.get('svg#svgcontent').trigger('mouseup', { force: true });
    cy.get('#svg_1').should('exist');
    cy.showPanel('objects');
  });

  it('steps from the typed side count before blur', () => {
    cy.get('input#polygon-sides').clear().type('8{uparrow}').blur();
    cy.get('#svg_1').should('have.attr', 'sides', '9');
    cy.get('input#polygon-sides').should('have.value', '9');
  });

  it('change sides by keyboard', () => {
    cy.get('#svg_1').trigger('keydown', { code: 189, key: '-', force: true });
    cy.get('#svg_1').trigger('keyup', { code: 189, key: '-', force: true });
    cy.get('input#polygon-sides').should('have.attr', 'value').and('eq', '4');
    cy.get('#svg_1').trigger('keydown', { code: 187, key: '+', force: true });
    cy.get('#svg_1').trigger('keyup', { code: 187, key: '+', force: true });
    cy.get('input#polygon-sides').should('have.attr', 'value').and('eq', '5');
  });

  it('lock rotate by shift', () => {
    cy.get('#svg_1').click({ force: true });
    // Drag towards the lower left relative to the shape, independent of toolbar height and zoom.
    cy.get('#svg_1').then(($shape) => {
      const { x, y, width, height } = $shape[0].getBoundingClientRect();

      cy.get('#selectorGrip_rotate')
        .trigger('mousedown', { which: 1, force: true })
        .trigger('mousemove', {
          which: 1,
          pageX: x + width / 2 - 80,
          pageY: y + height / 2 + 80,
          shiftKey: true,
          force: true,
        })
        .trigger('mouseup', { force: true });
    });
    cy.get('#rotate').should('have.value', '-135.00');
  });
});
