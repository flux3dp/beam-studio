export {};

const label = '#curve-label';
const guide = '#svgcontent g[data-textpath-g] > path';
const selector = '#selectedBox_curve-label';
const bounds = (el: Element) => el.getBoundingClientRect();

function sameBox(actual: DOMRect, expected: DOMRect) {
  for (const key of ['x', 'y', 'width', 'height'] as const) {
    expect(actual[key], key).to.be.closeTo(expected[key], 1);
  }
}

function startEditor() {
  cy.landingEditor({
    onBeforeLoad(win) {
      win.localStorage.setItem('host', '127.0.0.1');
      win.localStorage.setItem('port', '1');
    },
  });
}

function openCurve(mode: 'down' | 'linked' | 'up') {
  startEditor();
  cy.get('#svgcontent > g.layer')
    .first()
    .then(({ 0: layer }) => {
      layer.insertAdjacentHTML(
        'beforeend',
        '<text id="curve-label" font-family="Arial" font-postscript="ArialMT" fill="#333" font-size="180" x="1200" y="1600"><tspan x="1200" y="1600">Welcome</tspan></text>' +
          '<path id="curve-source" d="M500 2650Q1500 1700 3200 2200" transform="translate(10 15)" fill="none" stroke="#333"/>',
      );
    });
  cy.get(label).click();
  cy.showPanel('objects');
  cy.get('#curve-text').click();
  if (mode === 'linked') cy.contains('#text-curve-panel label', 'Paths').click();
  if (mode === 'down') cy.contains('#text-curve-panel button', 'Down').click();
  cy.contains('#text-curve-panel button', 'Apply').click();
  cy.get(label + ' textPath').should('have.text', 'Welcome');
}

// Use actual client coordinates so this also covers transformed grips and changes in editor zoom.
function drag(target: string, dx: number, dy: number, resizing = true) {
  cy.get(target)
    .first()
    .then(({ 0: el }) => {
      const doc = el.ownerDocument;
      const win = doc.defaultView!;
      const text = doc.querySelector(label)!;
      const before = bounds(text);
      const grip = bounds(el);
      const fire = (type: string, progress: number) => {
        el.dispatchEvent(
          new win.MouseEvent(type, {
            bubbles: true,
            buttons: type === 'mouseup' ? 0 : 1,
            clientX: grip.x + grip.width / 2 + dx * progress,
            clientY: grip.y + grip.height / 2 + dy * progress,
            view: win,
          }),
        );
      };

      fire('mousedown', 0);
      fire('mousemove', 0.5);
      fire('mousemove', 1);
      const live = bounds(text);

      if (resizing) expect(live.width).to.be.greaterThan(before.width + 8);
      else expect(Math.abs(live.x - before.x)).to.be.greaterThan(8);
      fire('mouseup', 1);
      cy.get(label).should(({ 0: after }) => sameBox(bounds(after), live));
    });
}

describe('editable text curves', () => {
  for (const transformed of [false, true]) {
    it('tracks nodes while editing a ' + (transformed ? 'transformed' : 'plain') + ' inline guide', () => {
      startEditor();
      cy.get('#svgcontent > g.layer')
        .first()
        .then(({ 0: layer }) => {
          const pose = transformed ? ' transform="rotate(15 1650 1550) matrix(1.3 0 0 1.14 -430 -210)"' : '';

          layer.insertAdjacentHTML(
            'beforeend',
            '<g data-textpath-g="1" id="inline"' +
              pose +
              '>' +
              '<path id="base" stroke="#333" fill="none" d="M600 1800 Q1400 1000 2600 1600"/>' +
              '<text data-textpath="1" id="curve-label" fill="#333" font-family="Arial" font-postscript="ArialMT" font-size="150" text-anchor="middle">' +
              '<textPath href="#base" startOffset="50%">Beam</textPath></text></g>',
          );
        });
      cy.get(label).click({ force: true });
      cy.showPanel('objects');
      cy.get('#edit_path').click();
      const checkNode = () =>
        cy.get('#pathpointgrip_0').should(({ 0: grip }) => {
          const path = grip.ownerDocument.querySelector<SVGPathElement>('#base')!;
          const point = path.getPointAtLength(0).matrixTransform(path.getScreenCTM()!);
          const box = bounds(grip);

          expect(box.x + box.width / 2).to.be.closeTo(point.x, 1);
          expect(box.y + box.height / 2).to.be.closeTo(point.y, 1);
        });

      checkNode().then(({ 0: grip }) => {
        const box = bounds(grip);
        const win = grip.ownerDocument.defaultView!;
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;

        for (const type of ['mousedown', 'mousemove', 'mouseup']) {
          const clientX = type === 'mousedown' ? x : x + 50;
          const clientY = type === 'mousedown' ? y : y - 30;

          grip.dispatchEvent(
            new win.MouseEvent(type, {
              bubbles: true,
              buttons: type === 'mouseup' ? 0 : 1,
              clientX,
              clientY,
              view: win,
            }),
          );
        }
        checkNode().should(({ 0: after }) => {
          expect(bounds(after).x - box.x).to.be.closeTo(50, 2);
          expect(bounds(after).y - box.y).to.be.closeTo(-30, 2);
        });
      });
    });
  }

  for (const mode of ['up', 'down'] as const) {
    it('retains the dragged ' + mode + ' arc through repeated resize, move and history replay', () => {
      openCurve(mode);
      cy.get(guide).then(({ 0: path }) => {
        const d = path.getAttribute('d')!;

        drag('#selectorGrip_resize_se', 54, 30);
        drag('#selectorGrip_resize_nw', -35, -20);
        cy.get(label).then(({ 0: text }) => {
          const resized = bounds(text);

          drag(label + ' textPath', 42, -36, false);
          cy.get('[title^="Undo ("]').click();
          cy.get(label).should(({ 0: after }) => sameBox(bounds(after), resized));
          cy.get('[title^="Redo ("]').click();
          cy.get(label).should(({ 0: after }) => expect(bounds(after).x).to.be.greaterThan(resized.x + 8));
        });
        cy.get(guide).should('have.attr', 'd', d);
        cy.get(label).should('have.attr', 'font-size', '180');
      });
    });
  }

  it('edits the transformed label in place and restores it after an independent source edit', () => {
    openCurve('linked');
    cy.get(guide).should('have.attr', 'data-text-guide', 'curve-source');
    drag(label + ' textPath', 39, -27, false);
    cy.get('#curve-source').should('have.attr', 'd', 'M500 2650Q1500 1700 3200 2200');
    drag('#selectorGrip_resize_se', 65, 35);
    cy.get(label + ' textPath').dblclick({ force: true });
    cy.get('#text').should('have.focus').type('{selectAll}Beam', { force: true });
    cy.get(label).should('have.text', 'Beam');
    cy.get(selector).should(({ 0: frame }) =>
      sameBox(bounds(frame), bounds(frame.ownerDocument.querySelector(label)!)),
    );
    cy.get('#text').type('{esc}', { force: true });
    cy.get(label).then(({ 0: text }) => {
      const edited = bounds(text);
      const local = text.ownerDocument.querySelector(guide)!.getAttribute('d')!;

      cy.get('#edit_path').click();
      cy.window().then((win) => {
        const { svgCanvas } = win as unknown as {
          svgCanvas: { changeSelectedAttribute: (name: string, value: string) => void };
        };

        svgCanvas.changeSelectedAttribute('d', 'M500 2650Q1500 2300 3200 2200');
      });
      cy.get(guide).should('not.have.attr', 'd', local);
      cy.get('[title^="Undo ("]').click();
      cy.get(guide).should('have.attr', 'd', local);
      cy.get(label).should(({ 0: after }) => sameBox(bounds(after), edited));
    });
  });

  it('reports the scaled dimensions after another field is edited and the label is reselected', () => {
    openCurve('linked');
    cy.get('#w_size').type('{selectall}{backspace}120{enter}');
    cy.get('#h_size').type('{selectall}{backspace}53{enter}');
    cy.inputValueCloseTo('#w_size', 120, 0.02);
    cy.get('#svgcontent').click(28, 28, { force: true });
    cy.get(label + ' textPath').click({ force: true });
    cy.inputValueCloseTo('#w_size', 120, 0.02);
    cy.inputValueCloseTo('#h_size', 53, 0.02);
    cy.get(label).should(({ 0: text }) => {
      const canvas = text.ownerDocument.querySelector<SVGSVGElement>('#svgcontent')!;
      const pixelsPerMm = canvas.getScreenCTM()!.a * 10;
      const box = bounds(text);

      expect(box.width / pixelsPerMm).to.be.closeTo(120, 0.02);
      expect(box.height / pixelsPerMm).to.be.closeTo(53, 0.02);
    });
  });

  it('keeps the selection on the visible letters when the string overflows both ends', () => {
    openCurve('up');
    cy.get(label + ' textPath').dblclick({ force: true });
    cy.get('#text').should('have.focus').type('{selectAll}WWWWelcomeWWW', { force: true });
    cy.get(label).should('have.text', 'WWWWelcomeWWW');
    cy.get(selector).should(({ 0: frame }) => {
      const rect = bounds(frame);
      const text = frame.ownerDocument.querySelector<SVGTextElement>(label)!;
      const origin = text.getScreenCTM()!;

      expect(text.getExtentOfChar(0).width).to.equal(0);
      expect(rect.left).to.be.greaterThan(origin.e + 100 * origin.a);
      expect(rect.top).to.be.greaterThan(origin.f + 100 * origin.d);
      expect(rect.width).to.be.greaterThan(200 * origin.a);
    });
    cy.get('#text').type('{selectAll}Short{esc}', { force: true });
    cy.get(label + ' textPath').should('have.text', 'Short');
  });
});
