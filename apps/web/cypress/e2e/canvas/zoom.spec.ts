const zoomBlockPrefix = '_-_-packages-core-src-web-app-components-common-ZoomBlock-module_';
const zoomRatioText = () => cy.get(`[class*="${zoomBlockPrefix}_ratio"]`);

it('zoom in/out', () => {
  cy.landingEditor();
  cy.get(`[class*="${zoomBlockPrefix}_container"]`).should('exist');
  cy.get('button[aria-label="Zoom Out"]').should('exist');
  cy.get('button[aria-label="Zoom In"]').should('exist');

  let zoomRatio: number;
  zoomRatioText().should(($div) => {
    zoomRatio = parseInt($div.text().replace('%', ''));
  });

  cy.get('button[aria-label="Zoom In"]').click();
  zoomRatioText().should(($div) => {
    expect(parseInt($div.text().replace('%', '')) > zoomRatio).to.be.true;
    zoomRatio = parseInt($div.text().replace('%', ''));
  });

  cy.get('button[aria-label="Zoom Out"]').click();
  zoomRatioText().should(($div) => {
    expect(parseInt($div.text().replace('%', '')) < zoomRatio).to.be.true;
  });
});
