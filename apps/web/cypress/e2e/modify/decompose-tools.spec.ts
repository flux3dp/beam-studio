it('decompose', () => {
  cy.landingEditor();
  cy.clickToolBtn('Element', false);
  cy.get('.ant-drawer-header').contains('Element').should('exist');
  cy.get('button[id="basic/icon-tablet"]').click();
  cy.get('.ant-drawer-header button[aria-label="Close"]').click();
  cy.get('.ant-drawer-header').should('not.exist');
  cy.get('#svg_1').should('exist').should('have.attr', 'fill', '#333333');
  cy.get('#svg_1').click({ force: true });
  cy.showPanel('objects');
  cy.get('button#infill').click();
  cy.get<SVGPathElement>('path#svg_1').then(($source) => {
    const originalLength = $source[0].getTotalLength();
    cy.get('button#decompose_path').click();
    cy.get('path#svg_1').should('not.exist');
    cy.get<SVGPathElement>('path#svg_2, path#svg_3').should(($paths) => {
      expect($paths).to.have.length(2);
      let totalLength = 0;

      for (const path of $paths.toArray()) {
        expect(path.getAttribute('stroke')).to.equal('#333333');
        expect(path.getAttribute('fill-opacity')).to.equal('0');
        expect(path.getAttribute('d')!.match(/[Mm]/g)).to.have.length(1);
        expect(path.getTotalLength()).to.be.greaterThan(0);
        totalLength += path.getTotalLength();
      }

      expect(totalLength).to.be.closeTo(originalLength, 0.1);
    });
  });
});
