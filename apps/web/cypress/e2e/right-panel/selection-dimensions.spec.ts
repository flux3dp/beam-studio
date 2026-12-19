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

  it('undoes two alignments as two edits', () => {
    select(rect + '<rect id="other" x="100" y="1600" width="950" height="350"/>');
    cy.get('#left_align').click();
    cy.get('#top_align').click();
    cy.get('#piece').should('have.attr', 'x', '100');
    cy.get('#other').should('have.attr', 'y', '700');
    undo();
    cy.get('#other').should('have.attr', 'y', '1600');
    undo();
    cy.get('#piece').should('have.attr', 'x', '500');
  });

  it('makes widths equal in the presence of an existing path scale', () => {
    select(rect.replace('width="600"', 'width="950"') + `<path id="scaled" d="${triangle}" transform="scale(1.5)"/>`);
    cy.get('#same-width').click();
    cy.get('#scaled').should((paths) => {
      const path = paths[0];
      const reference = path.ownerDocument.getElementById('piece')!;

      expect(path.getBoundingClientRect().width).to.be.closeTo(reference.getBoundingClientRect().width, 0.01);
    });
  });

  it('stretches a circle with its selection and restores its original size on undo', () => {
    select(rect + '<circle id="ball" cx="1500" cy="1100" r="120"/>');
    cy.get('#lock').then((button) => {
      if (button.attr('aria-pressed') === 'true') cy.wrap(button).click();
    });
    edit('w_size', '180');
    select();
    cy.inputValueCloseTo('#w_size', 180, 0.01);
    undo();
    select();
    cy.inputValueCloseTo('#w_size', 112, 0.01);
    cy.get('#ball').should('not.have.attr', 'transform');
  });

  it('flips and resizes a scaled rectangle about the displayed frame', () => {
    select(rect.replace('<rect', '<rect transform="scale(1.5)"'));
    cy.inputValueCloseTo('#w_size', 90, 0.01);
    cy.get('#horizontal_flip').click();
    select();
    cy.inputValueCloseTo('#x_position', 75, 0.01);
    edit('w_size', '95');
    select();
    cy.inputValueCloseTo('#w_size', 95, 0.01);
    undo();
    select();
    cy.inputValueCloseTo('#w_size', 90, 0.01);
  });

  it('returns a sheared triangle to its first vertex after two reflections', () => {
    select(`<path id="piece" d="${triangle}" transform="matrix(1 0 0.35 1 50 40)"/>`);
    cy.get('#horizontal_flip').click();
    cy.get('#horizontal_flip').click();
    cy.get<SVGPathElement>('#piece').should((paths) => {
      expect(paths[0].getPointAtLength(0).x).to.be.closeTo(795, 0.01);
    });
  });

  it('removes a trailing rotation and restores the original pivot and transform order on undo', () => {
    const original = 'translate(100 100) rotate(30 600 700)';

    select(rect.replace('<rect', `<rect transform="${original}"`));
    edit('rotate', '0');
    select();
    cy.inputValueCloseTo('#rotate', 0, 0.01);
    undo();
    cy.get('#piece').should('have.attr', 'transform', original);
  });

  it('keeps inherited dashes and opacity in the ungroup command', () => {
    select(
      '<g id="assembly" opacity=".5" stroke-dasharray="20 10" stroke-dashoffset="4">' +
        rect +
        '<rect id="other" x="100" y="1600" width="950" height="350" opacity=".8" stroke-dasharray="3 2"/></g>',
    );
    cy.get('#ungroup').click();
    cy.get('#piece').should('have.attr', 'stroke-dasharray', '20 10');
    cy.get('#piece').should('have.attr', 'stroke-dashoffset', '4');
    cy.get('#other').should('have.attr', 'stroke-dasharray', '3 2');
    cy.get('#other').should('have.attr', 'opacity', '0.4');
    undo();
    cy.get('#assembly #piece').should('not.have.attr', 'opacity');
    cy.get('#assembly #piece').should('not.have.attr', 'stroke-dasharray');
    cy.get('#assembly #other').should('have.attr', 'opacity', '.8');
    cy.get('[title^="Redo ("]').first().click();
    cy.get('#other').should('have.attr', 'opacity', '0.4');
  });

  it('keeps the scaled child in place when ungrouping a rotated assembly', () => {
    select(
      '<g id="assembly" transform="rotate(30 875 1500)">' +
        rect.replace('<rect', '<rect transform="scale(1.5)"') +
        '<rect id="other" x="100" y="1600" width="950" height="350"/></g>',
    );
    cy.get('#piece').then((pieces) => {
      const before = pieces[0].getBoundingClientRect();

      cy.get('#ungroup').click();
      cy.get('#assembly').should('not.exist');
      cy.get('#piece').should((moved) => {
        const after = moved[0].getBoundingClientRect();

        expect(after.left).to.be.closeTo(before.left, 0.05);
        expect(after.top).to.be.closeTo(before.top, 0.05);
      });
    });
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
