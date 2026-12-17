describe('rectangle tools', () => {
  beforeEach(() => {
    cy.landingEditor();
    cy.clickToolBtn('Rectangle');
    cy.get('svg#svgcontent').trigger('mousedown', 100, 100, { force: true });
    cy.get('svg#svgcontent').trigger('mousemove', 400, 400, { force: true });
    cy.get('svg#svgcontent').trigger('mouseup', { force: true });
    cy.showPanel('objects');
  });

  it('rounded corner', () => {
    cy.get('input#rounded-corner').dblclick({ force: true });
    cy.get('input#rounded-corner').clear({ force: true }).type('40', { force: true }).blur();
    cy.get('#svg_1').should('have.attr', 'rx').and('eq', '400');
  });

  it('keeps a custom object name when converting to a path', () => {
    cy.get('#object-name').type('Front').blur();
    cy.get('#to_path').click();
    cy.get('path#svg_1').should('have.attr', 'data-object-name', 'Front');
    cy.get('#object-name').should('have.value', 'Front');
  });

  it('infill', () => {
    cy.get('#svg_1').should('have.attr', 'fill', 'none');
    cy.get('#infill').click();
    cy.get('#svg_1').should('have.attr', 'fill', '#333333');
  });
});
