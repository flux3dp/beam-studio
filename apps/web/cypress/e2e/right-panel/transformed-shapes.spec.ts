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
    select(
      `<path id="piece" transform="${placement}" d="${rectangle} M600 800L900 800L900 1000Z" opacity=".4" stroke-width="8"/>`,
    );
    cy.get('#decompose_path').click();
    cy.get('#svgcanvas').click(600, 500, { force: true });
    const check = () =>
      cy
        .get('#svgcontent > g.layer > path')
        .should('have.length', 2)
        .each((part) => {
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

  it('preserves an external ellipse pivot while changing a diameter and replaying history', () => {
    select('<ellipse id="piece" transform="rotate(30 600 700)" cx="800" cy="900" rx="300" ry="200"/>');
    edit('rx_size', '85');
    const check = () => cy.get('#piece').should('have.attr', 'transform', 'rotate(30 600 700)');

    check();
    undo();
    check();
    cy.get('#piece').should('have.attr', 'rx', '300');
    redo();
    check();
    cy.get('#piece').should('have.attr', 'rx', '425');
  });

  it('leaves an imported rotation pivot alone after a full turn', () => {
    select(`<path id="piece" transform="rotate(30 600 700)" d="${rectangle}"/>`);
    cy.get('#rotate').type('{selectall}390');
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.get('#piece').should('have.attr', 'transform', 'rotate(30 600 700)');
    cy.get('#rotate').should('have.value', '30.00');
  });

  it('uses the endpoints of a rotated line when sizing a selection', () => {
    select(
      `<line ${line} transform="rotate(45 800 900)"/><rect id="other" x="100" y="1600" width="950" height="350"/>`,
    );
    cy.inputValueCloseTo('#w_size', 95, 0.01);
    cy.get('#lock').click();
    edit('w_size', '120');
    select();
    cy.inputValueCloseTo('#w_size', 120, 0.01);
    cy.get('#other').should((items) => expect(Number(items.attr('width'))).to.be.closeTo(1200, 0.01));
  });

  it('toggles a line constraint without moving its endpoints', () => {
    select(`<line ${line} transform="rotate(30 600 700)"/>`);
    cy.get('#lock').click();
    cy.get('#piece').should('have.attr', 'data-ratiofixed', 'true');
    cy.get('#piece').should('have.attr', 'transform', 'rotate(30 600 700)');
    undo();
    cy.get('#piece').should('have.attr', 'transform', 'rotate(30 600 700)');
  });

  it('aligns the leftmost painted member of a rotated group', () => {
    select(
      '<g id="piece" transform="rotate(30 800 900)">' +
        '<rect id="large" x="500" y="700" width="600" height="400"/>' +
        '<rect id="small" x="1100" y="1100" width="300" height="100"/></g>',
    );
    cy.get('#left_align').click();
    cy.get('#large').should((items) => {
      const rect = items[0] as unknown as SVGRectElement;
      const layer = rect.closest('g.layer') as SVGGElement;
      const matrix = layer.getScreenCTM()!.inverse().multiply(rect.getScreenCTM()!);
      const corner = new DOMPoint(rect.x.baseVal.value, rect.y.baseVal.value + rect.height.baseVal.value);

      expect(corner.matrixTransform(matrix).x).to.be.closeTo(0, 1);
    });
  });

  it('positions the edge of a sheared circle', () => {
    select('<circle id="piece" transform="matrix(1 0.25 0.5 1 100 200)" cx="800" cy="900" r="200"/>');
    edit('x_position', '100');
    select();
    cy.inputValueCloseTo('#x_position', 100, 0.01);
    cy.get('#piece').should((items) => {
      const cx = Number(items.attr('cx'));
      const cy = Number(items.attr('cy'));

      expect(cx + 0.5 * cy + 100 - 200 * Math.hypot(1, 0.5)).to.be.closeTo(1000, 0.01);
    });
  });

  it('restores a group with an external pivot after two flips', () => {
    select(
      '<g id="piece" transform="rotate(30 600 700)">' +
        '<rect id="large" x="500" y="700" width="600" height="400"/>' +
        '<rect id="small" x="1100" y="1100" width="300" height="100"/></g>',
    );
    cy.get('#large').then((items) => {
      const initial = items[0].getBoundingClientRect();

      cy.get('#horizontal_flip').click();
      cy.get('#piece')
        .should('have.attr', 'transform')
        .and('match', /^rotate\(-30/);
      cy.get('#horizontal_flip').click();
      cy.get('#large').should((elements) => {
        const current = elements[0].getBoundingClientRect();

        expect(current.left).to.be.closeTo(initial.left, 0.05);
        expect(current.top).to.be.closeTo(initial.top, 0.05);
      });
    });
  });

  it('uses SVG units for a locked rectangle and restores the original lengths', () => {
    select('<rect id="piece" x="440pt" y="540pt" width="360pt" height="300pt"/>');
    cy.inputValueCloseTo('#w_size', 48, 0.01);
    cy.get('#lock').click();
    edit('w_size', '90');
    cy.get('#piece').should('have.attr', 'height', '750');
    undo();
    cy.get('#piece').should('have.attr', 'width', '360pt');
    cy.get('#piece').should('have.attr', 'height', '300pt');
  });

  it('equalizes gaps at the projected corners of a rotated polygon', () => {
    select(
      '<rect id="first" x="50" y="400" width="250" height="200"/>' +
        '<polygon id="piece" transform="rotate(30 800 900)" points="500,700 1100,800 600,1100"/>' +
        '<rect id="last" x="1650" y="1450" width="350" height="225"/>',
    );
    cy.contains('button', 'More arrangement options').click();
    cy.contains('button', 'Equal horizontal gaps').click();
    cy.get('#piece').should((elements) => {
      const polygon = elements[0] as unknown as SVGPolygonElement;
      const layer = polygon.ownerDocument.querySelector('#svgcontent') as unknown as SVGSVGElement;
      const matrix = layer.getScreenCTM()!.inverse().multiply(polygon.getScreenCTM()!);
      const xs = [0, 1, 2].map((index) => polygon.points.getItem(index).matrixTransform(matrix).x);

      expect(Math.min(...xs) - 300).to.be.closeTo(1650 - Math.max(...xs), 0.1);
    });
  });

  it('aligns the members of one cross-layer group to the page as a unit', () => {
    select(
      '<rect id="piece" data-group-ids="one" x="500" y="700" width="600" height="400"/>' +
        '<rect id="other" data-group-ids="one" x="1600" y="1200" width="400" height="400"/>',
    );
    cy.get('#left_align').click();
    cy.get('#piece').should('have.attr', 'x', '0');
    cy.get('#other').should('have.attr', 'x', '1100');
    undo();
    cy.get('#piece').should('have.attr', 'x', '500');
    cy.get('#other').should('have.attr', 'x', '1600');
  });

  it('edits the rendered width of a rectangle with inline dimensions and restores its styling on undo', () => {
    select('<rect id="piece" x="500" y="700" width="600" height="400" style="width:640px;height:410px"/>');
    cy.inputValueCloseTo('#w_size', 64, 0.01);
    edit('w_size', '95');
    const check = () =>
      cy.get('#piece').should((elements) => {
        const rect = elements[0] as unknown as SVGRectElement;

        expect(rect.getBBox().width).to.equal(950);
        expect(rect.getBBox().height).to.equal(410);
      });

    check();
    undo();
    cy.get('#piece').should((elements) => {
      expect(elements[0].style.width).to.equal('640px');
      expect(elements[0].style.height).to.equal('410px');
    });
    cy.get('#piece').should('have.attr', 'width', '600');
    redo();
    check();
  });

  it('sizes a skewed polygon from its actual vertices', () => {
    select('<polygon id="piece" transform="skewX(20)" points="500,700 1100,800 600,1100"/>');
    edit('w_size', '80');
    select();
    cy.inputValueCloseTo('#w_size', 80, 0.01);
    cy.get('#piece').should((items) => {
      const polygon = items[0] as unknown as SVGPolygonElement;
      const root = polygon.ownerDocument.querySelector('#svgcontent') as unknown as SVGSVGElement;
      const matrix = root.getScreenCTM()!.inverse().multiply(polygon.getScreenCTM()!);
      const xs = [0, 1, 2].map((index) => polygon.points.getItem(index).matrixTransform(matrix).x);

      expect(Math.max(...xs) - Math.min(...xs)).to.be.closeTo(800, 0.01);
    });
    undo();
    cy.get('#piece').should('have.attr', 'transform', 'skewX(20)');
  });

  it('updates inline X without losing the independent Y declaration', () => {
    select('<rect id="piece" x="500" y="700" width="600" height="400" style="x:520px;y:710px"/>');
    cy.inputValueCloseTo('#x_position', 52, 0.01);
    edit('x_position', '100');
    cy.get('#piece').should((items) => {
      const rect = items[0] as unknown as SVGRectElement;

      expect(rect.getBBox().x).to.equal(1000);
      expect(rect.getBBox().y).to.equal(710);
    });
    undo();
    cy.get('#piece').should((items) => {
      expect(items[0].style.getPropertyValue('x')).to.equal('520px');
      expect(items[0].style.getPropertyValue('y')).to.equal('710px');
    });
  });

  it('reports a rotated anchor about the SVG transform origin', () => {
    select(
      '<path id="piece" transform="rotate(30)" transform-origin="800 900" d="M500 1100L500 700L1100 700L1100 1100"/>',
    );
    cy.get('#edit_path').click();
    cy.get('#pathpointgrip_1').click();
    cy.inputValueCloseTo('#path-node-x', 64.02, 0.01);
    cy.inputValueCloseTo('#path-node-y', 57.68, 0.01);
  });

  it('allows for a pixel-valued stroke when aligning a rectangle', () => {
    select('<rect id="piece" x="500" y="700" width="600" height="400" stroke-width="50px"/>');
    cy.get('#left_align').click();
    cy.get('#piece').should('have.attr', 'x', '25');
    undo();
    cy.get('#piece').should('have.attr', 'x', '500');
  });

  it('aligns the painted edge of a group without changing member spacing', () => {
    select(
      '<g><rect id="piece" x="500" y="700" width="600" height="400" stroke-width="50"/>' +
        '<rect id="other" x="1250" y="1000" width="190" height="170"/></g>',
    );
    cy.get('#left_align').click();
    cy.get('#piece').should('have.attr', 'x', '25');
    cy.get('#other').should('have.attr', 'x', '775');
  });

  it('retains the same coordinate reference when converting a stroked rectangle', () => {
    select('<rect id="piece" x="500" y="700" width="600" height="400" stroke-width="50"/>');
    cy.get('#to_path').click();
    select();
    cy.inputValueCloseTo('#x_position', 50, 0.01);
    cy.inputValueCloseTo('#y_position', 70, 0.01);
    edit('x_position', '50');
    cy.get('#svgcontent > g.layer > path').should((items) => {
      expect((items[0] as unknown as SVGPathElement).getBBox().x).to.equal(500);
    });
  });

  it('prevents scaling a vertical path along its collapsed axis only', () => {
    select('<path id="piece" d="M500 700V1100"/>');
    cy.get('#w_size').should('be.disabled');
    cy.get('#h_size').should('be.enabled');
  });

  it('fits a selection at its inline translated position', () => {
    select('<rect id="piece" x="500" y="700" width="600" height="400" style="transform:translate(2000px,150px)"/>');
    cy.get('button[aria-label="Zoom to Selection"]').click();
    cy.get('#piece').should((items) => {
      const frame = items[0].getBoundingClientRect();
      const viewport = items[0].ownerDocument.querySelector('#workarea-container')!.getBoundingClientRect();

      expect(frame.left).to.be.greaterThan(viewport.left);
      expect(frame.right).to.be.lessThan(viewport.right);
    });
  });

  it('aligns a nested rectangle after opposite rotations cancel out', () => {
    select(
      '<g transform="rotate(30 800 900)"><g>' +
        '<rect id="piece" x="500" y="700" width="600" height="400" transform="rotate(-30 800 900)"/></g></g>',
    );
    cy.get('#left_align').click();
    cy.get('#piece').should((items) => {
      const rect = items[0] as unknown as SVGRectElement;
      const layer = rect.closest('g.layer') as SVGGElement;
      const matrix = layer.getScreenCTM()!.inverse().multiply(rect.getScreenCTM()!);
      const corner = new DOMPoint(rect.x.baseVal.value, rect.y.baseVal.value);

      expect(corner.matrixTransform(matrix).x).to.be.closeTo(0, 1);
    });
  });

  it('rotates an inline translation in place and restores its CSS on undo', () => {
    select('<rect id="piece" x="500" y="700" width="600" height="400" style="transform:translate(200px,200px)"/>');
    const check = (angle: number) =>
      cy.get('#piece').should((items) => {
        const rect = items[0] as unknown as SVGRectElement;
        const layer = rect.closest('g.layer') as SVGGElement;
        const matrix = layer.getScreenCTM()!.inverse().multiply(rect.getScreenCTM()!);
        const center = new DOMPoint(800, 900).matrixTransform(matrix);

        expect(center.x).to.be.closeTo(1000, 0.01);
        expect(center.y).to.be.closeTo(1100, 0.01);
        expect((Math.atan2(matrix.b, matrix.a) * 180) / Math.PI).to.be.closeTo(angle, 0.01);
      });

    edit('rotate', '30');
    check(30);
    undo();
    cy.get('#piece').should('have.attr', 'style').and('include', 'translate');
    check(0);
    redo();
    check(30);
  });

  it('moves a CSS-rotated shape horizontally in canvas coordinates', () => {
    select(
      '<rect id="piece" x="500" y="700" width="600" height="400" style="transform:rotate(45deg);transform-origin:800px 900px"/>',
    );
    cy.get('#piece').then((items) => {
      const before = items[0].getBoundingClientRect();

      cy.get('#left_align').click();
      cy.get('#piece').should((elements) => {
        const rect = elements[0] as unknown as SVGRectElement;
        const layer = rect.closest('g.layer') as SVGGElement;

        expect(rect.getBoundingClientRect().top).to.be.closeTo(before.top, 0.05);
        expect(rect.getBoundingClientRect().left).to.be.closeTo(layer.getScreenCTM()!.e, 0.05);
      });
    });
    undo();
    cy.get('#piece').should('have.attr', 'style').and('include', 'rotate(45deg)');
  });

  it('aligns the last vertex of a rotated open polyline', () => {
    select('<polyline id="piece" transform="rotate(-30 800 900)" points="1100,700 1100,1100 500,1100"/>');
    cy.get('#left_align').click();
    cy.get('#piece').should((items) => {
      const polyline = items[0] as unknown as SVGPolylineElement;
      const layer = polyline.closest('g.layer') as SVGGElement;
      const matrix = layer.getScreenCTM()!.inverse().multiply(polyline.getScreenCTM()!);

      expect(polyline.points.getItem(2).matrixTransform(matrix).x).to.be.closeTo(0, 1);
    });
  });

  const ellipseFrame = (ellipse: SVGEllipseElement) => {
    const canvas = ellipse.ownerDocument.querySelector<SVGSVGElement>('#svgcontent')!;
    const { a, c, e } = canvas.getScreenCTM()!.inverse().multiply(ellipse.getScreenCTM()!);
    const radius = Math.hypot(a * ellipse.rx.baseVal.value, c * ellipse.ry.baseVal.value);

    return { width: 2 * radius, x: a * ellipse.cx.baseVal.value + c * ellipse.cy.baseVal.value + e - radius };
  };

  it('aligns a group by the tangent of its rotated ellipse', () => {
    select(
      '<g><ellipse id="piece" transform="rotate(30 800 900)" cx="800" cy="900" rx="300" ry="200"/>' +
        '<rect x="1300" y="1000" width="600" height="400"/></g>',
    );
    cy.get('#left_align').click();
    cy.get('#piece').should((items) => {
      expect(ellipseFrame(items[0] as unknown as SVGEllipseElement).x).to.be.closeTo(0, 1);
    });
  });

  it('matches the projected width of a sheared ellipse to a rectangle', () => {
    select(
      '<ellipse id="piece" transform="skewX(20)" cx="800" cy="900" rx="300" ry="200"/>' +
        '<rect x="100" y="1600" width="950" height="350"/>',
    );
    cy.get('#same-width').click();
    cy.get('#piece').should((items) => {
      expect(ellipseFrame(items[0] as unknown as SVGEllipseElement).width).to.be.closeTo(950, 1);
    });
    undo();
    cy.get('#piece').should('have.attr', 'transform', 'skewX(20)');
  });

  it('mirrors a skewed group around the outermost painted corners', () => {
    select(
      '<g transform="skewX(20)"><rect id="large" x="500" y="700" width="600" height="400"/>' +
        '<rect id="small" x="1200" y="700" width="200" height="250"/></g>',
    );
    cy.get('#large').then((items) => {
      const left = items[0].getBoundingClientRect().left;

      cy.get('#horizontal_flip').click();
      cy.get('#small').should((elements) => {
        expect(elements[0].getBoundingClientRect().left).to.be.closeTo(left, 0.05);
      });
    });
  });

  it('uses the grid pitch for rectangles positioned with inline SVG geometry', () => {
    select('<rect id="piece" x="500" y="700" width="600" height="400" style="x:700px;y:840px"/>');
    cy.get('#array').click();
    cy.findByTestId('column').clear().type('2').blur();
    cy.findByTestId('row').clear().type('1').blur();
    cy.findByTestId('dx').clear().type('100').blur();
    cy.get('button[aria-describedby="array-status"]').should('be.enabled').click();
    cy.findByTestId('column').should('not.exist');
    cy.get('g[data-tempgroup="true"] > rect').should((items) => {
      expect(items).to.have.length(2);
      const root = items[0].ownerDocument.querySelector<SVGSVGElement>('#svgcontent')!;
      const scale = root.getScreenCTM()!.a;
      const left = items[0].getBoundingClientRect().left;
      const right = items[1].getBoundingClientRect().left;

      expect(Math.abs(right - left) / scale).to.be.closeTo(1000, 1);
    });
  });

  it('writes a shared anchor coordinate in the translated canvas frame', () => {
    select('<path id="piece" style="transform:translate(200px,100px)" d="M500 1100L500 700L1100 700L1100 1100"/>');
    cy.get('#edit_path').click();
    cy.get('#pathpointgrip_1').click();
    cy.get('#pathpointgrip_2').click({ shiftKey: true });
    cy.get('#path-node-y').type('{selectall}60{enter}');
    cy.get('#piece').should((items) => {
      const path = items[0] as unknown as SVGPathElement;
      const layer = path.closest('g.layer') as SVGGElement;
      const matrix = layer.getScreenCTM()!.inverse().multiply(path.getScreenCTM()!);
      const box = path.getBBox();

      expect(new DOMPoint(box.x, box.y).matrixTransform(matrix).y).to.be.closeTo(600, 0.1);
    });
  });

  it('keeps inherited and explicit visibility separate through ungroup and undo', () => {
    select(
      '<g id="assembly" visibility="hidden"><rect id="piece" x="500" y="700" width="600" height="400"/>' +
        '<rect id="other" x="1200" y="700" width="200" height="250" visibility="visible"/></g>',
    );
    cy.get('#ungroup').click();
    cy.get('#piece').should('have.css', 'visibility', 'hidden');
    cy.get('#other').should('have.css', 'visibility', 'visible');
    undo();
    cy.get('#assembly #piece').should('not.have.attr', 'visibility');
    cy.get('#assembly #other').should('have.attr', 'visibility', 'visible');
  });

  it('preserves inline translation and size when distributing the group transform', () => {
    select(
      '<g id="assembly" transform="rotate(10 800 900) scale(1.2)">' +
        '<rect id="piece" x="500" y="700" width="600" height="400" style="transform:translate(200px,50px)"/>' +
        '<rect id="other" x="1200" y="700" width="200" height="250" style="width:420px"/></g>',
    );
    cy.get('#piece, #other').then((items) => {
      const before = new Map(Array.from(items, (item) => [item.id, item.getBoundingClientRect()] as const));
      cy.get('#ungroup').click();
      cy.get('#assembly').should('not.exist');
      cy.get('#piece, #other').should((members) => {
        expect(members).to.have.length(2);
        members.each((_, member) => {
          const box = member.getBoundingClientRect();

          for (const key of ['left', 'top', 'width', 'height'] as const)
            expect(box[key]).to.be.closeTo(before.get(member.id)![key], 0.05);
        });
      });
    });
  });

  it('edits the visible ellipse radius without disturbing the other inline radius', () => {
    select('<ellipse id="piece" cx="800" cy="900" rx="300" ry="200" style="rx:350px;ry:220px"/>');
    cy.inputValueCloseTo('#rx_size', 70, 0.01);
    edit('rx_size', '80');
    select();
    cy.inputValueCloseTo('#rx_size', 80, 0.01);
    cy.inputValueCloseTo('#ry_size', 44, 0.01);
    undo();
    cy.get('#piece').should((items) => {
      expect((items[0] as unknown as SVGEllipseElement).getBBox().width).to.equal(700);
    });
  });

  it('places an ellipse center relative to its rendered pivot', () => {
    select(
      '<ellipse id="piece" cx="800" cy="900" rx="300" ry="200" transform-origin="800 900" transform="rotate(30)"/>',
    );
    cy.inputValueCloseTo('#cx_position', 80, 0.01);
    edit('cx_position', '120');
    select();
    cy.inputValueCloseTo('#cx_position', 120, 0.01);
    cy.inputValueCloseTo('#cy_position', 90, 0.01);
    undo();
    cy.get('#piece').should('have.attr', 'transform', 'rotate(30)');
  });

  it('sets the second endpoint in canvas space and keeps the first fixed for a custom origin', () => {
    select(`<line ${line} transform-origin="800 900" transform="rotate(30)"/>`);
    edit('x2_position', '120');
    select();
    cy.inputValueCloseTo('#x2_position', 120, 0.01);
    cy.inputValueCloseTo('#x1_position', 64.02, 0.01);
    cy.inputValueCloseTo('#y1_position', 57.68, 0.01);
    undo();
    cy.get('#piece').should('have.attr', 'transform-origin', '800 900');
  });

  it('resizes an inline path and restores the original geometry on undo', () => {
    select(`<path id="piece" d="${rectangle}" style="d:path('M500 700H1400V1100H500Z');stroke:red"/>`);
    const check = (width: number) =>
      cy.get('#piece').should((items) => {
        const path = items[0] as unknown as SVGPathElement;

        expect(path.getBBox().width).to.be.closeTo(width, 0.01);
        expect(path.style.stroke).to.equal('red');
      });

    check(900);
    edit('w_size', '100');
    check(1000);
    undo();
    check(900);
    cy.get('#piece').should('have.attr', 'd', rectangle);
    redo();
    check(1000);
  });

  it('preserves the vertical span of a pivoted member on a group flip', () => {
    select(
      '<g transform="rotate(38 800 900)"><rect id="piece" x="500" y="700" width="600" height="400" transform-origin="800 900" transform="rotate(30)"/>' +
        '<rect x="1220" y="870" width="80" height="100"/></g>',
    );
    cy.get('#piece').then((items) => {
      const before = items[0].getBoundingClientRect();
      cy.get('#horizontal_flip').click();
      cy.get('#piece').should((members) => {
        const after = members[0].getBoundingClientRect();

        expect(after.top).to.be.closeTo(before.top, 0.05);
        expect(after.bottom).to.be.closeTo(before.bottom, 0.05);
      });
    });
    undo();
    cy.get('#piece').should('have.attr', 'transform-origin', '800 900');
  });

  it('rotates around the displayed center when an SVG origin is present', () => {
    select(
      '<rect id="piece" x="500" y="700" width="600" height="400" transform-origin="800 900" transform="rotate(25)"/>',
    );
    cy.get('#piece').then((items) => {
      const before = items[0].getBoundingClientRect();

      edit('rotate', '45');
      cy.get('#piece').should((members) => {
        const after = members[0].getBoundingClientRect();

        expect(after.left + after.width / 2).to.be.closeTo(before.left + before.width / 2, 0.05);
        expect(after.top + after.height / 2).to.be.closeTo(before.top + before.height / 2, 0.05);
        expect(after.height).to.be.greaterThan(before.height);
      });
    });
    undo();
    cy.get('#piece').should('have.attr', 'transform-origin', '800 900');
  });

  it('sizes a circle with a CSS radius', () => {
    select('<circle id="piece" cx="800" cy="900" r="250" style="r:290px"/>');
    edit('w_size', '80');
    select();
    cy.inputValueCloseTo('#w_size', 80, 0.01);
    undo();
    select();
    cy.inputValueCloseTo('#w_size', 58, 0.01);
  });

  it('retains a circle stretch preceding its local rotation', () => {
    select('<circle id="piece" transform="scale(1.5 0.5) rotate(45 800 900)" cx="800" cy="900" r="250"/>');
    edit('w_size', '80');
    select();
    cy.inputValueCloseTo('#w_size', 80, 0.01);
    cy.inputValueCloseTo('#h_size', 26.67, 0.01);
  });

  it('discards a pending radius on Escape', () => {
    select('<rect id="piece" x="500" y="700" width="600" height="400" rx="20"/>');
    cy.get('#rounded-corner').type('{selectall}10{esc}');
    cy.get('#piece').should('have.attr', 'rx', '20');
    select();
    cy.inputValueCloseTo('#rounded-corner', 2, 0.01);
  });

  it('rounds the visible CSS contour', () => {
    select(`<path id="piece" d="${rectangle}" style="d:path('M500 700H1300V1100H500Z');stroke:red"/>`);
    cy.get('.ant-select:visible').last().click();
    cy.contains('.ant-select-item-option-content:visible', 'Round').click();
    cy.get('input[aria-label="Radius"]:visible').last().type('{selectall}5{enter}');
    cy.get('#piece').should((items) => {
      const path = items[0] as unknown as SVGPathElement;

      expect(path.getTotalLength()).to.be.closeTo(2000 + 100 * Math.PI, 0.5);
      expect(path.style.stroke).to.equal('red');
    });
  });
});
