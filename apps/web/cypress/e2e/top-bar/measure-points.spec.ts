const openMeasure = () => {
  cy.getMenuItem(['View'], 'Measure Two Points').click();
  cy.get('#measure-points').should('contain.text', 'Choose starting point A');
};

// Use document coordinates so the same test works at every initial fit.
const pick = (x: number, y: number) => {
  cy.get<SVGSVGElement>('#svgcontent').then(($content) => {
    const content = $content[0];

    const point = content.createSVGPoint();

    point.x = x;
    point.y = y;

    const screen = point.matrixTransform(content.getScreenCTM()!);
    const options = {
      button: 0,
      clientX: screen.x,
      clientY: screen.y,
      eventConstructor: 'MouseEvent',
      force: true,
    };

    cy.get('#measure-points-surface')
      .trigger('mousemove', options)
      .trigger('mousedown', options)
      .trigger('mouseup', options);
  });
};

describe('Measure Two Points', () => {
  beforeEach(() => {
    cy.landingEditor();
  });

  it('measures a selected rectangle without adding a drawing or undo step', () => {
    cy.clickToolBtn('Rectangle');
    cy.get('#svgcontent')
      .trigger('mousedown', 100, 100, { force: true })
      .trigger('mousemove', 200, 200, { force: true })
      .trigger('mouseup', { force: true });
    cy.get('#svg_1').then(($rect) => {
      const rect = $rect[0];

      // Set an exact 30 x 40 mm fixture independent of view zoom and pointer rounding.
      rect.setAttribute('x', '1000');
      rect.setAttribute('y', '500');
      rect.setAttribute('width', '300');
      rect.setAttribute('height', '400');
    });
    cy.get('#svgcontent > .layer').then(($layer) => {
      const layer = $layer[0];

      const before = layer.outerHTML;

      openMeasure();
      pick(1000, 500);
      pick(1000, 500);
      cy.get('#measure-points').should('contain.text', 'Choose a different point');
      pick(1300, 900);
      cy.get('#measure-points section')
        .should('contain.text', '50.00 mm')
        .and('contain.text', 'ΔX +30.00 mm')
        .and('contain.text', 'ΔY +40.00 mm');
      cy.contains('#measure-points button', 'Measure again').click();
      pick(1300, 900);
      pick(1000, 500);
      cy.get('#measure-points section').should('contain.text', 'ΔX -30.00 mm').and('contain.text', 'ΔY -40.00 mm');
      cy.get('#measure-points-surface').type('{del}{esc}', { force: true });
      cy.get('#measure-points').should('not.exist');
      cy.get('#svgcontent > .layer').should(($current) => expect($current[0].outerHTML).to.equal(before));
      cy.get('[title^="Undo ("]').click();
      cy.get('#svg_1').should('not.exist');
    });
  });

  it('snaps across two lines, marks free picks and discards the result on cancel', () => {
    cy.get('#svgcontent > .layer')
      .first()
      .then(($layer) => {
        const layer = $layer[0];

        for (const [x, y] of [
          [1000, 500],
          [1200, 505],
        ]) {
          const line = layer.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'line');

          line.setAttribute('x1', String(x));
          line.setAttribute('y1', String(y));
          line.setAttribute('x2', String(x));
          line.setAttribute('y2', String(y + 300));
          line.setAttribute('stroke', 'black');
          layer.append(line);
        }
      });
    openMeasure();
    pick(1000, 500);
    pick(1200, 505);
    cy.get('#measure-points section')
      .should('contain.text', '20.01 mm')
      .and('contain.text', 'ΔY +0.50 mm')
      .and('contain.text', 'A · Snapped')
      .and('contain.text', 'B · Snapped');
    cy.contains('#measure-points button', 'Measure again').click();
    pick(1000, 500);
    pick(1400, 800);
    cy.get('#measure-points section').should('contain.text', '≈').and('contain.text', 'B · Free point');
    cy.contains('#measure-points button', 'Cancel').click();
    cy.get('#measure-points').should('not.exist');
    openMeasure();
    cy.get('#measure-points strong').should('not.exist');
    cy.get('#measure-points-surface').type('{esc}', { force: true });
    cy.get('#measure-points-surface').should('not.exist');
  });
});

export {};
