const drawingTools = ['Cursor', 'Text', 'Rectangle', 'Ellipse', 'Polygon', 'Line', 'Pen'];

function checkActive(activeItem: string) {
  drawingTools.forEach((item) => {
    cy.checkToolBtnActive(item, item === activeItem);
  });
}

it('check the existence of the left toolbar and default active tool', () => {
  cy.landingEditor();

  cy.get('div[class*="src-web-app-components-beambox-LeftPanel-index-module__container"]').should('exist');
  checkActive('Cursor');

  drawingTools.forEach((tool) => {
    cy.clickToolBtn(tool);
    checkActive(tool);
  });
});

describe('shape drafts', () => {
  beforeEach(() => {
    cy.landingEditor();
  });

  it('cancels the draft on Escape before mouse up', () => {
    cy.clickToolBtn('Rectangle');
    cy.get('svg#svgcontent').trigger('mousedown', 150, 150, { force: true });
    cy.get('svg#svgcontent').trigger('mousemove', 300, 250, { force: true });
    cy.get('#svgcontent g.layer rect').should('exist');
    cy.get('body').type('{esc}');
    cy.get('svg#svgcontent').trigger('mouseup', 300, 250, { force: true });
    cy.get('#svgcontent g.layer rect').should('not.exist');
  });

  it('leaves no size controls after a polygon click without dragging', () => {
    cy.clickToolBtn('Polygon');
    cy.get('svg#svgcontent').trigger('mousedown', 200, 200, { force: true });
    cy.get('svg#svgcontent').trigger('mouseup', 200, 200, { force: true });
    cy.showPanel('objects');
    cy.get('#svgcontent g.layer polygon, #w_size, #h_size').should('not.exist');
  });

  it('uses Shift pressed between the last movement and mouse up', () => {
    cy.clickToolBtn('Rectangle');
    cy.get('svg#svgcontent').trigger('mousedown', 150, 150, { force: true });
    cy.get('svg#svgcontent').trigger('mousemove', 300, 250, { force: true });
    cy.get('svg#svgcontent').trigger('mouseup', 300, 250, { force: true, shiftKey: true });
    cy.get('#svgcontent g.layer rect').should(($rect) => {
      expect(Number($rect.attr('width'))).to.be.greaterThan(0);
      expect($rect.attr('width')).to.equal($rect.attr('height'));
    });
  });
});
