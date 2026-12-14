describe('import from element panel', () => {
  beforeEach(() => {
    cy.landingEditor();
  });

  it('import ellipse element', () => {
    cy.clickToolBtn('Element', false);
    cy.get('.ant-drawer-header').contains('Element').should('exist');
    cy.get('.ant-drawer-body').should('exist');
    cy.get('.ant-drawer-header .ant-select-selection-item').should('exist');
    cy.get('.ant-drawer-header .ant-select-selection-item').should('have.text', 'Basic');
    cy.get('button[id="basic/icon-circle"]').click();
    cy.get('#svg_1').should('exist');
    cy.get('#svg_1').should(([circle]) => {
      const box = (circle as unknown as SVGGraphicsElement).getBBox();

      expect(box.width).to.be.closeTo(500, 0.1);
      expect(box.height).to.be.closeTo(500, 0.1);
      expect(box.x).to.be.greaterThan(0);
      expect(box.y).to.be.greaterThan(0);
    });
    cy.get('#svg_1').should('have.attr', 'fill', '#333333');
  });

  it('switch tab and import svg element', () => {
    cy.clickToolBtn('Element', false);
    cy.get('.ant-drawer-header .ant-select-selector').click();
    cy.get('.ant-select-item-option').contains('Decor').click();
    cy.get('.ant-drawer-header .ant-select-selection-item').should('exist');
    cy.get('.ant-drawer-header .ant-select-selection-item').should('have.text', 'Decor');
    cy.get('button[id="decor/i_circular-1"]').click();
    cy.get('#svg_1').should('exist');
    cy.get('#svg_1').should('have.attr', 'fill', '#333333');
    cy.get('path#svg_1').should(([path]) => {
      const box = (path as unknown as SVGGraphicsElement).getBBox();

      expect(box.width).to.be.closeTo(500, 0.5);
      expect(box.height).to.be.closeTo(383, 1);
    });
  });
});
