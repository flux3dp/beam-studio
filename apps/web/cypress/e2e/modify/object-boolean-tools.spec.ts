import { md5 } from '../../support/utils';

const drawRectangle = () => {
  cy.clickToolBtn('Rectangle');
  cy.get('svg#svgcontent').trigger('mousedown', 0, 0, { force: true });
  cy.get('svg#svgcontent').trigger('mousemove', 100, 100, { force: true });
  cy.get('svg#svgcontent').trigger('mouseup', { force: true });
  cy.get('#svg_1').should('exist');
  cy.showPanel('objects');
  cy.get('#infill').click();
  cy.get('#x_position').clear().type('0{enter}');
  cy.get('#y_position').clear().type('0{enter}');
  cy.get('#w_size').clear().type('75{enter}');
  cy.get('#h_size').clear().type('75{enter}');
};

const drawEllipse = () => {
  cy.clickToolBtn('Ellipse');
  cy.get('svg#svgcontent').trigger('mousedown', 0, 0, { force: true });
  cy.get('svg#svgcontent').trigger('mousemove', 100, 100, { force: true });
  cy.get('svg#svgcontent').trigger('mouseup', { force: true });
  cy.get('#svg_2').should('exist');
  cy.get('#infill').click();
  cy.get('#cx_position').clear().type('0{enter}');
  cy.get('#cy_position').clear().type('0{enter}');
  cy.get('#rx_size').clear().type('150{enter}');
  cy.get('#ry_size').clear().type('150{enter}');
};

const drawText = () => {
  cy.clickToolBtn('Text');
  cy.get('svg#svgcontent').realClick({ x: 180, y: 260 });
  // Wait for text element to be created
  cy.get('#svg_2').should('exist');
  cy.inputText('ABC');
  cy.showPanel('objects');
  cy.get('#infill').click();
  cy.get('#x_position').clear().type('0{enter}');
  cy.get('#y_position').clear().type('0{enter}');
  cy.get('#w_size').clear().type('75{enter}');
  cy.get('#h_size').clear().type('75{enter}');
};

function selectAll() {
  cy.clickToolBtn('Cursor');
  cy.get('svg#svgcontent').trigger('mousedown', -100, -100, { force: true });
  cy.get('svg#svgcontent').trigger('mousemove', 300, 300, { force: true });
  cy.get('svg#svgcontent').trigger('mouseup', { force: true });
  cy.getElementTitle().should('have.text', 'Multiple Objects');
}

function checkDimensions(x: number, y: number, w: number, h: number) {
  cy.inputValueCloseTo('#x_position', x, 0.01);
  cy.inputValueCloseTo('#y_position', y, 0.01);
  cy.inputValueCloseTo('#w_size', w, 0.01);
  cy.inputValueCloseTo('#h_size', h, 0.01);
}

describe('shapes boolean operation', () => {
  beforeEach(() => {
    cy.landingEditor();
    drawRectangle();
    drawEllipse();
    selectAll();
  });

  it('union', () => {
    cy.get('#union').click();
    cy.get('#svg_4')
      .invoke('attr', 'd')
      .then((d) => expect(md5(d)).equal('912e2860d13f9628cda3a6d6772f2f4c'));
    checkDimensions(-75, -75, 150, 150);
  });

  it('subtract', () => {
    cy.get('#subtract').click();
    cy.get('#svg_4')
      .invoke('attr', 'd')
      .then((d) => expect(md5(d)).equal('5cdceb1e2f74d60a431465fc7f1cf605'));
    checkDimensions(0, 0, 75, 75);
  });

  it('intersect', () => {
    cy.get('#intersect').click();
    cy.get('#svg_4')
      .invoke('attr', 'd')
      .then((d) => expect(md5(d)).equal('5c625cfbecc7ac0aae927cb7db4e85ea'));
    checkDimensions(0, 0, 75, 75);
  });

  it('difference', () => {
    cy.get('#difference').click();
    cy.get('#svg_4')
      .invoke('attr', 'd')
      .then((d) => expect(md5(d)).equal('c6ad6181d778be740f9fde2d8bd650cf'));
    checkDimensions(-75, -75, 150, 150);
  });
});

describe('text and shapes boolean operation', () => {
  beforeEach(() => {
    cy.landingEditor();
    drawRectangle();
    drawText();
    selectAll();
  });

  // ABC straddles the right edge of the 75 mm square. Check the three regions of
  // the boolean operation without depending on a platform-specific glyph origin.
  const operations = {
    union: [true, true, true],
    subtract: [true, false, false],
    intersect: [false, true, false],
    difference: [true, false, true],
  };

  for (const [operation, [squareOnly, overlap, textOnly]] of Object.entries(operations)) {
    it(operation, () => {
      cy.get(`#${operation}`).click();
      cy.get<SVGPathElement>('path#svg_6').should(($path) => {
        const path = $path[0];
        const box = path.getBBox();
        const inside = (x: number, y: number) => path.isPointInFill(new DOMPoint(x, y));

        expect(inside(20, 20), 'square corner').to.equal(squareOnly);
        expect(inside(730, 730), 'opposite corner').to.equal(squareOnly);
        // Sample across the stems of A and B. Their exact positions depend on the font metrics.
        const row = Array.from({ length: 60 }, (_, i) => inside(i * 10 + 5, 400));
        expect(
          row.some((value) => value !== squareOnly),
          'glyphs cut the square',
        ).to.equal(overlap !== squareOnly);
        expect(row.includes(overlap), 'overlapping strokes').to.be.true;
        const rightEdge = box.x + box.width;
        if (textOnly) {
          expect(rightEdge, 'C extends outside the square').to.be.greaterThan(850);
        } else if (squareOnly) {
          expect(rightEdge, 'subtraction preserves the square corners').to.be.closeTo(750, 0.1);
        } else {
          // The square can end in the gap between B and C. Only ink inside it survives intersection.
          expect(box.x).to.be.at.least(-0.1);
          expect(rightEdge).to.be.at.most(750.1);
        }

        if (squareOnly) {
          expect(box.x).to.equal(0);
          expect(box.y).to.equal(0);
          expect(box.height).to.equal(750);
        } else {
          expect(box.y).to.be.greaterThan(0);
          expect(box.y + box.height).to.be.lessThan(750);
          expect(box.width).to.be.greaterThan(650);
        }
      });
    });
  }
});
