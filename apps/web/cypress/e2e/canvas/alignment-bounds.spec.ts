interface AlignmentCanvas {
  addSvgElementFromJson: (shape: { attr: Record<string, number | string>; element: string }) => SVGRectElement;
  alignSelectedElements: (direction: 'b' | 'c' | 'm' | 'r', relativeTo: 'selected') => void;
  selectAll: () => void;
  undoMgr: { undo: () => boolean };
}

describe('selection bounds outside the page', () => {
  beforeEach(() => {
    cy.landingEditor();
    cy.window().its('svgCanvas').should('exist');
  });

  for (const [start, end] of [
    [-460, -230],
    [130, 360],
    [-200, 30],
  ]) {
    it(`aligns two 10 mm squares at ${start / 10} and ${end / 10} mm and undoes each move`, () => {
      cy.window().then((win) => {
        const { svgCanvas } = win as unknown as { svgCanvas: AlignmentCanvas };
        const squares = [start, end].map((x, i) =>
          svgCanvas.addSvgElementFromJson({
            attr: { fill: 'black', height: 100, id: `square-${i}`, stroke: 'none', width: 100, x, y: x },
            element: 'rect',
          }),
        );

        for (const direction of ['r', 'b', 'c', 'm'] as const) {
          svgCanvas.selectAll();
          svgCanvas.alignSelectedElements(direction, 'selected');

          const axis = direction === 'r' || direction === 'c' ? 'x' : 'y';
          const offset = direction === 'r' || direction === 'b' ? 100 : 50;
          const expected = offset === 100 ? end + 100 : (start + end + 100) / 2;

          squares.forEach((rect) => expect(rect.getBBox()[axis] + offset).to.be.closeTo(expected, 0.01));
          expect(svgCanvas.undoMgr.undo()).to.eq(true);
          expect(squares.map((rect) => rect.getBBox()[axis])).to.deep.eq([start, end]);
        }
      });
    });
  }

  for (const fullColor of [false, true]) {
    it(`keeps grouped squares together on a ${fullColor ? 'full-color' : 'standard'} layer`, () => {
      cy.window().then((win) => {
        const { svgCanvas } = win as unknown as { svgCanvas: AlignmentCanvas };
        const squares = [-460, -360, -230].map((x, i) =>
          svgCanvas.addSvgElementFromJson({
            attr: {
              ...(i < 2 ? { 'data-group-ids': 'group-one' } : {}),
              height: 100,
              id: `square-${i}`,
              stroke: 'black',
              'stroke-width': i < 2 ? 4 : 10,
              width: 100,
              x,
              y: 0,
            },
            element: 'rect',
          }),
        );

        // Ungrouping the temporary selection removes stroke widths on standard layers.
        // A full-color layer preserves them, so its rightmost edge includes half the stroke.
        if (fullColor) squares[0].closest('g.layer')!.setAttribute('data-fullcolor', '1');

        svgCanvas.selectAll();
        svgCanvas.alignSelectedElements('r', 'selected');
        const expected = fullColor ? [-327, -227, -230] : [-330, -230, -230];

        expect(squares.map((rect) => rect.getBBox().x)).to.deep.eq(expected);
        expect(svgCanvas.undoMgr.undo()).to.eq(true);
        expect(squares.map((rect) => rect.getBBox().x)).to.deep.eq([-460, -360, -230]);
      });
    });
  }
});
