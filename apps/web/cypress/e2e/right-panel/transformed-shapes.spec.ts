export {};

function select(markup?: string) {
  cy.window().then((win) => {
    if (markup) win.document.querySelector('#svgcontent > g.layer')!.insertAdjacentHTML('beforeend', markup);

    (win as unknown as { svgCanvas: { selectAll(): void } }).svgCanvas.selectAll();
  });
  cy.showPanel('objects');
}

const edit = (id: string, value: string) => cy.get(`#${id}`).type(`{selectall}${value}`).blur();
const undo = () => cy.get('[title^="Undo ("]').first().click();
const redo = () => cy.get('[title^="Redo ("]').first().click();
const line = 'id="piece" x1="500" y1="700" x2="1100" y2="1100"';
const placement = 'translate(150 100) rotate(30 800 900)';
const rectangle = 'M500 700L1100 700L1100 1100L500 1100Z';

describe('object panel geometry', () => {
  beforeEach(() => {
    cy.intercept('https://**', { forceNetworkError: true });
    cy.landingEditor();
    cy.window().its('svgCanvas').should('exist');
  });

  it('edits a translated line in canvas coordinates', () => {
    select(`<line ${line} transform="translate(150 100)"/>`);
    cy.inputValueCloseTo('#x2_position', 125, 0.01);
    edit('x2_position', '75');
    select();
    cy.inputValueCloseTo('#x2_position', 75, 0.01);
    cy.get('#piece').should('have.attr', 'x2', '600');
    undo();
    cy.get('#piece').should('have.attr', 'x2', '1100');
  });

  it('keeps the other end of a locked rotated line fixed across history', () => {
    select(`<line ${line} transform="rotate(90 800 900)"/>`);
    cy.get('#lock').click();
    edit('x2_position', '135');
    const check = () => {
      select();
      cy.inputValueCloseTo('#x1_position', 100, 0.01);
      cy.inputValueCloseTo('#y1_position', 60, 0.01);
      cy.inputValueCloseTo('#x2_position', 135, 0.01);
      cy.inputValueCloseTo('#y2_position', 7.5, 0.01);
    };

    check();
    undo();
    cy.get('#piece').should('have.attr', 'transform', 'rotate(90 800 900)');
    redo();
    check();
  });

  it('edits the displayed ellipse diameter and preserves its center', () => {
    select('<ellipse id="piece" transform="scale(.5 1)" cx="800" cy="900" rx="300" ry="200"/>');
    cy.inputValueCloseTo('#rx_size', 30, 0.01);
    edit('rx_size', '50');
    select();
    cy.inputValueCloseTo('#rx_size', 50, 0.01);
    cy.get('#piece').should('have.attr', 'rx', '500');
    cy.get('#piece').should('have.attr', 'cx', '800');
    undo();
    cy.get('#piece').should('have.attr', 'rx', '300');
  });

  it('limits both locked dimensions at the shortest permitted side', () => {
    select('<rect id="piece" width="600" height="1" x="500" y="700"/>');
    cy.get('#lock').click();
    edit('w_size', '1');
    select();
    cy.inputValueCloseTo('#w_size', 6, 0.001);
    cy.inputValueCloseTo('#h_size', 0.01, 0.001);
    undo();
    cy.get('#piece').should('have.attr', 'width', '600');
    cy.get('#piece').should('have.attr', 'height', '1');
  });

  it('preserves the source opacity when converting to a path', () => {
    select('<rect id="piece" opacity=".6" x="500" y="700" width="600" height="400"/>');
    cy.get('#to_path').click();
    cy.get('path#piece').should('have.css', 'opacity', '0.6');
    undo();
    cy.get('rect#piece').should('have.css', 'opacity', '0.6');
    redo();
    cy.get('path#piece').should('have.css', 'opacity', '0.6');
  });

  it('keeps both contours painted and positioned when decomposing a transformed path', () => {
    select(`<path id="piece" transform="${placement}" d="${rectangle} M600 800L900 800L900 1000Z" opacity=".4" stroke-width="8"/>`);
    cy.get('#decompose_path').click();
    cy.get('#svgcanvas').click(600, 500, { force: true });
    const check = () => cy.get('#svgcontent > g.layer > path').should('have.length', 2).each((part) => {
      expect(part.attr('transform')).to.equal(placement);
      expect(part.css('opacity')).to.equal('0.4');
      expect(part.css('stroke-width')).to.equal('8px');
    });

    check();
    undo();
    cy.get('#piece').should('have.attr', 'transform', placement);
    redo();
    check();
  });

  it('flips about the translated center and restores the complete transform', () => {
    select(`<path id="piece" transform="${placement}" d="${rectangle}"/>`);
    cy.get('#piece').then((elements) => {
      const before = elements[0].getBoundingClientRect();

      cy.get('#horizontal_flip').click();
      cy.get('#piece').should((flipped) => {
        const after = flipped[0].getBoundingClientRect();

        expect(after.left).to.be.closeTo(before.left, 0.05);
        expect(after.top).to.be.closeTo(before.top, 0.05);
      });
    });
    undo();
    cy.get('#piece').should('have.attr', 'transform', placement);
  });

  it('rejects an unlocked line endpoint edit that would erase the line', () => {
    select('<line id="piece" x1="500" y1="700" x2="1100" y2="700"/>');
    edit('x2_position', '50');
    select();
    cy.get('#piece').should('have.attr', 'x2', '1100');
    cy.inputValueCloseTo('#x2_position', 110, 0.01);
  });

  it('normalizes negative rotation and immediately refreshes all four endpoints', () => {
    select(`<line ${line}/>`);
    cy.get('#rotate').type('{selectall}-270');
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.get('#rotate').should('have.value', '90.00');
    cy.inputValueCloseTo('#x1_position', 100, 0.01);
    cy.inputValueCloseTo('#y1_position', 60, 0.01);
    cy.inputValueCloseTo('#x2_position', 60, 0.01);
    cy.inputValueCloseTo('#y2_position', 120, 0.01);
  });

  it('resizes an explicit SVG skew and restores it on undo', () => {
    select('<rect id="piece" transform="skewX(20)" x="500" y="700" width="600" height="400"/>');
    edit('w_size', '95');
    select();
    cy.inputValueCloseTo('#w_size', 95, 0.01);
    undo();
    cy.get('#piece').should('have.attr', 'transform', 'skewX(20)');
    redo();
    select();
    cy.inputValueCloseTo('#w_size', 95, 0.01);
  });

  it('keeps an external pivot through undo and edits X independently of Y', () => {
    select('<rect id="piece" transform="rotate(30 600 700)" x="500" y="700" width="600" height="400"/>');
    edit('w_size', '95');
    undo();
    cy.get('#piece').should('have.attr', 'transform', 'rotate(30 600 700)');
    select();
    edit('x_position', '100');
    select();
    cy.inputValueCloseTo('#x_position', 100, 0.01);
    cy.inputValueCloseTo('#y_position', 70, 0.01);
  });

  it('measures a resized group without counting empty corners of its rotated path', () => {
    select(
      `<g id="piece"><path id="part" transform="rotate(30 800 900)" d="${rectangle}"/>` +
        '<rect id="other" x="100" y="1600" width="950" height="350"/></g>',
    );
    edit('w_size', '95');
    select();
    cy.inputValueCloseTo('#w_size', 95, 0.01);
    undo();
    cy.get('#part').should('have.attr', 'transform', 'rotate(30 800 900)');
  });

  it('resizes a translated member about the shared top left', () => {
    select(
      '<rect id="piece" transform="translate(150 100)" x="500" y="700" width="600" height="400"/>' +
        '<rect id="other" x="100" y="1600" width="950" height="350"/>',
    );
    edit('w_size', '140');
    select();
    cy.inputValueCloseTo('#w_size', 140, 0.01);
    cy.inputValueCloseTo('#x_position', 10, 0.01);
    cy.inputValueCloseTo('#y_position', 80, 0.01);
    undo();
    cy.get('#piece').should('have.attr', 'x', '500');
    cy.get('#piece').should('have.attr', 'y', '700');
  });

  it('reflects a sheared group about the canvas axis', () => {
    select(
      '<g id="piece" transform="matrix(1 0 0.25 1 200 80)">' +
        '<rect id="large" x="500" y="700" width="600" height="400"/>' +
        '<rect id="small" x="1100" y="1100" width="300" height="100"/></g>',
    );
    cy.get('#large').then((elements) => {
      const left = elements[0].getBoundingClientRect().left;

      cy.get('#horizontal_flip').click();
      cy.get('#small').should((items) => {
        expect(items[0].getBoundingClientRect().left).to.be.closeTo(left, 0.05);
      });
    });
    undo();
    cy.get('#piece').should('have.attr', 'transform', 'matrix(1 0 0.25 1 200 80)');
  });
});
