it('infill', () => {
  cy.landingEditor();
  cy.clickToolBtn('Element', false);
  cy.get('.ant-drawer-header').contains('Element').should('exist');
  cy.get('button[id="basic/icon-circle"]').click();
  cy.get('.ant-drawer-header button[aria-label="Close"]').click();
  cy.get('.ant-drawer-header').should('not.exist');
  cy.get('#svg_1').should('exist');
  cy.get<SVGGraphicsElement>('#svg_1').should(($circle) => {
    const box = $circle[0].getBBox();

    expect(box.width).to.be.closeTo(500, 0.1);
    expect(box.height).to.be.closeTo(500, 0.1);
    expect(box.x).to.be.greaterThan(0);
    expect(box.y).to.be.greaterThan(0);
  });
  cy.get('#svg_1').should('have.attr', 'fill', '#333333');
  cy.contains('[data-testid="retention-choice"] button', 'Skip on this browser').click();
  cy.get('[data-testid="retention-choice"]').should('not.exist');
  cy.get('#svg_1').click();
  cy.showPanel('objects');
  cy.get('#infill').click();
  cy.get('#svg_1').should('have.attr', 'fill', 'none');
});
