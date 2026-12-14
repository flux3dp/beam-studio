describe('mobile element tools', () => {
  beforeEach(() => {
    cy.viewport('iphone-xr');
    cy.landingEditor();
  });

  it('import ellipse element', () => {
    cy.get('.adm-tab-bar-item').contains('Element').click();
    cy.get('[class*="src-web-app-widgets-FloatingPanel-module__title--"]').contains('Element').should('exist');
    cy.get(`button[id="basic/icon-circle"]`).eq(0).click();
    cy.get('#svg_1').should('exist');
    cy.get('#svg_1').should(([circle]) => {
      const box = (circle as unknown as SVGGraphicsElement).getBBox();

      expect(box.width).to.be.closeTo(500, 0.1);
      expect(box.height).to.be.closeTo(500, 0.1);
      expect(box.x).to.be.greaterThan(0);
      expect(box.y).to.be.greaterThan(0);
    });
    cy.get('#svg_1').should('have.attr', 'fill', '#333333');
    cy.get('#selectorGrip_rotate_bottom').should('be.visible');
    cy.get('#selectorGrip_dimension_info').should('be.visible').should('have.text', '50\u00a0mm × 50\u00a0mm');
  });

  it('import svg element', () => {
    cy.get('.adm-tab-bar-item').contains('Element').click();
    cy.get('.adm-capsule-tabs-tab-wrapper').contains('Decor').click();
    cy.get(`button[id="decor/i_circular-1"]`).eq(0).click();
    cy.get('#svg_1').should('exist').should('have.attr', 'fill', '#333333');
    cy.get('path#svg_1').should(([path]) => {
      const box = (path as unknown as SVGGraphicsElement).getBBox();

      expect(box.width).to.be.closeTo(500, 0.5);
      expect(box.height).to.be.closeTo(383, 1);
    });
    cy.get('#selectorGrip_rotate_bottom').should('be.visible');
    cy.get('#selectorGrip_dimension_info').should('be.visible').should('have.text', '50\u00a0mm × 38.3\u00a0mm');
  });
});
