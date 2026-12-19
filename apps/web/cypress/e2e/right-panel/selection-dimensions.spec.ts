interface DimensionCanvas {
  selectAll: () => void;
}

const select = (markup?: string) => {
  cy.window().then((win) => {
    const { svgCanvas } = win as unknown as { svgCanvas: DimensionCanvas };
    if (markup) win.document.querySelector('#svgcontent > g.layer')!.insertAdjacentHTML('beforeend', markup);
    svgCanvas.selectAll();
  });
  cy.showPanel('objects');
};

const edit = (id: string, draft: string) => {
  cy.get(`#${id}`).type(`{selectall}${draft}`).blur();
};

const rect = '<rect id="piece" x="500" y="700" width="600" height="400" fill="black"/>';
const triangle = 'M500 700L1100 800L600 1100Z';
const undo = () => cy.get('[title^="Undo ("]').first().click();

describe('selection dimensions', () => {
  beforeEach(() => {
    cy.intercept('https://**', { forceNetworkError: true });
    cy.landingEditor();
    cy.window().its('svgCanvas').should('exist');
  });

  it('steps the draft width and cancels the previewed rotation without recording it', () => {
    select(rect);
    edit('w_size', '10{uparrow}');
    cy.get('#piece').should('have.attr', 'width', '110');
    cy.get('#rotate').type('{selectall}60{esc}');
    cy.inputValueCloseTo('#rotate', 0, 0.01);
    cy.get('#piece').should('not.have.attr', 'transform');
    undo();
    cy.get('#piece').should('have.attr', 'width', '600');
  });

  it('refreshes rotated bounds and skips the discarded aspect lock on undo', () => {
    select(rect + '<rect id="other" x="1300" y="900" width="400" height="300" fill="black"/>');
    edit('rotate', '90');
    cy.inputValueCloseTo('#w_size', 50, 0.01);
    cy.inputValueCloseTo('#h_size', 120, 0.01);
    cy.get('#lock').click();
    cy.get('#svgcanvas').click(600, 500, { force: true });
    undo();
    cy.get('#piece').should('not.have.attr', 'transform');
    cy.get('#other').should('not.have.attr', 'transform');
  });

  it('uses the resized short side and restores both corner radii in one undo', () => {
    select('<rect id="piece" width="600" height="400" rx="40" ry="80"/>');
    edit('w_size', '6');
    edit('rounded-corner', '9');
    cy.get('#piece').should('have.attr', 'rx', '30');
    cy.get('#piece').should('have.attr', 'ry', '30');
    undo();
    cy.get('#piece').should('have.attr', 'rx', '40');
    cy.get('#piece').should('have.attr', 'ry', '80');
  });

  it('undoes the shear and geometry together after a flip and keeps the resized frame on reselection', () => {
    const transform = 'matrix(1 0 0.35 1 50 40)';

    select(`<path id="piece" d="${triangle}" transform="${transform}"/>`);
    cy.get('#horizontal_flip').click();
    cy.get('#piece').should('not.have.attr', 'd', triangle);
    undo();
    cy.get('#piece').should('have.attr', 'transform', transform);
    cy.get('#piece').should('have.attr', 'd', triangle);
    select();
    edit('w_size', '90');
    select();
    cy.inputValueCloseTo('#w_size', 90, 0.01);
  });

  it('keeps a translated path anchored when resized', () => {
    select(`<path id="piece" d="${triangle}" transform="translate(300 100)"/>`);
    edit('w_size', '90');
    select();
    cy.inputValueCloseTo('#x_position', 80, 0.01);
    cy.inputValueCloseTo('#w_size', 90, 0.01);
  });

  it('measures and moves translated rectangles in the same coordinates', () => {
    select('<rect id="piece" x="500" y="700" width="600" height="400" transform="translate(300 100)"/>');
    cy.inputValueCloseTo('#y_position', 80, 0.01);
    edit('y_position', '100');
    select();
    cy.inputValueCloseTo('#y_position', 100, 0.01);
    undo();
    select();
    cy.inputValueCloseTo('#y_position', 80, 0.01);
  });

  it('moves a circle by its left edge and scales its diameter', () => {
    select('<circle id="piece" cx="800" cy="900" r="200"/>');
    cy.inputValueCloseTo('#x_position', 60, 0.01);
    edit('x_position', '100');
    cy.get('#piece').should('have.attr', 'cx', '1200');
    edit('w_size', '60');
    cy.get('#piece').should('have.attr', 'r', '300');
    cy.inputValueCloseTo('#h_size', 60, 0.01);
  });

  it('resizes an open polyline', () => {
    select('<polyline id="piece" points="500,700 1100,800 600,1100"/>');
    cy.inputValueCloseTo('#w_size', 60, 0.01);
    edit('w_size', '90');
    cy.get<SVGPolylineElement>('#piece').should((pieces) => {
      expect(pieces[0].getBBox().width).to.be.closeTo(900, 0.01);
    });
  });
});
