describe('manipulate view', () => {
  const addLayerBtnPrefix = '_-_-packages-core-src-web-app-components-beambox-RightPanel-AddLayerButton-module__btn';
  const zoomBlockPrefix = '_-_-packages-core-src-web-app-components-common-ZoomBlock-module_';
  const zoomRatio = () => cy.get(`[class*="${zoomBlockPrefix}_ratio"]`);

  beforeEach(() => {
    cy.landingEditor();
  });

  const readZoom = () =>
    zoomRatio()
      .invoke('text')
      .then((text) => parseInt(text, 10));

  // The initial fit depends on the space left by the toolbars.
  for (const [action, factor] of [
    ['Zoom In', 1.1],
    ['Zoom Out', 1 / 1.1],
  ] as const) {
    it(`top menu - ${action}`, () => {
      readZoom().then((initial) => {
        cy.getMenuItem(['View'], action).click();
        zoomRatio().should(($zoom) => expect(parseInt($zoom.text(), 10)).to.be.closeTo(initial * factor, 1));
      });
    });
  }

  it('top menu - fit to window size', () => {
    readZoom().then((initial) => {
      cy.getMenuItem(['View'], 'Zoom In').click();
      zoomRatio().should('not.have.text', `${initial}%`);
      cy.getMenuItem(['View'], 'Fit to Window').click();
      zoomRatio().should('have.text', `${initial}%`);
    });
  });

  it('auto fit to window size', () => {
    cy.getMenuItem(['View'], 'Auto-fit on Resize').click();
    readZoom().then((initial) => {
      cy.viewport(1500, 1200);
      zoomRatio().should(($zoom) => expect(parseInt($zoom.text(), 10)).to.be.greaterThan(initial));
      readZoom().then((resized) => {
        cy.getMenuItem(['View'], 'Fit to Window').click();
        zoomRatio().should('have.text', `${resized}%`);
      });
    });
  });

  it('show grids', () => {
    cy.getMenuItem(['View'], 'Show Grids').should('have.attr', 'aria-checked', 'true');
    cy.get('#canvasGrid').then((elem) => {
      expect(elem.css('display')).equal('inline');
    });
  });

  it('show rulers', () => {
    cy.getMenuItem(['View'], 'Show Rulers').click();
    cy.get('#ruler_x').should('exist');
    cy.get('#ruler_y').should('exist');
  });

  it('use layer color', () => {
    cy.get(`button[class*="${addLayerBtnPrefix}"]`).click({ force: true });
    cy.get('div[class*="src-web-app-widgets-ColorPicker-module__color"]').should(
      'have.attr',
      'style',
      'background: rgb(49, 104, 235);',
    );
    cy.clickToolBtn('Rectangle');
    cy.get('svg#svgcontent').trigger('mousedown', 100, 100, { force: true });
    cy.get('svg#svgcontent').trigger('mousemove', 200, 200, { force: true });
    cy.get('svg#svgcontent').trigger('mouseup', { force: true });
    cy.get('#svg_1').should('have.attr', 'stroke', '#3168EB');
    cy.getMenuItem(['View'], 'Use Layer Color').click();
    cy.get('#svg_1').should('have.attr', 'stroke', '#000');
  });

  it('anti aliasing', () => {
    cy.getMenuItem(['View'], 'Anti-Aliasing').should('have.attr', 'aria-checked', 'true');
    cy.clickToolBtn('Ellipse');
    cy.get('svg#svgcontent').trigger('mousedown', 100, 100, { force: true });
    cy.get('svg#svgcontent').trigger('mousemove', 200, 200, { force: true });
    cy.get('svg#svgcontent').trigger('mouseup', { force: true });
    cy.get('svg#svgcontent').should(($shapeRendering) => {
      const str = $shapeRendering.attr('style');
      expect(str.substring(50)).equal('');
    });
  });
});
