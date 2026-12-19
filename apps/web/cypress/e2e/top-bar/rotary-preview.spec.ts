import { fireCdpCommand } from 'cypress-real-events/fireCdpCommand';
import { getCypressElementCoordinates } from 'cypress-real-events/getCypressElementCoordinates';

describe('Rotary object preview', () => {
  const save = () => {
    cy.contains('button.ant-btn', 'Save').click();
    cy.get('#rotaryMaster').should('not.exist');
  };

  const fill = (key: string, value: number) => {
    cy.get('[data-testid="rotary-' + key + '"]')
      .clear()
      .type(String(value))
      .blur();
  };

  const reopen = (checkPath: boolean) => {
    const file = 'cypress/downloads/rotary-object.beam';

    cy.task('deleteFile', file, { log: false });
    cy.get('button[data-tool="save"]').click();
    cy.get('.ant-modal input').should('be.focused').clear().type('rotary-object{enter}');
    cy.readFile(file, null).should((bytes) => expect(bytes.length).to.be.greaterThan(0));
    cy.landingEditor();
    cy.get('input[data-file-input="import_image"]').first().selectFile(file, { force: true });
    if (checkPath) cy.get('#rotary-outline').should('have.attr', 'd').and('include', '1250');
    else cy.get('#rotary-outline').should('have.attr', 'x', '850');
    // A fresh web session defaults to a roller-only Beambox. Restore chuck capability.
    cy.changeWorkarea('Ador', false);
  };

  const preview = (stripes = false) => {
    cy.get('#svgcontent > g.layer')
      .first()
      .then(({ 0: layer }) => {
        layer.setAttribute('data-strength', '40');
        layer.insertAdjacentHTML(
          'beforeend',
          stripes
            ? '<path fill="#333" d="M850 700h800v45h-800zM850 1005h800v45h-800z"/>'
            : '<rect id="rotary-outline" x="850" y="700" width="800" height="350" stroke="#333" fill="none"/>' +
                '<path fill="#333" d="M900 740h700v40h-700zM900 970h700v40h-700zM970 830h300v80H970z"/>',
        );
      });
    cy.get('#topbar-path-preview').click();
    cy.get('#preview-layer-colors').should('be.enabled');
    cy.get('#preview-thickness,#preview-piece,#preview-assembly').should('not.exist');
  };

  beforeEach(() => {
    cy.landingEditor({
      onBeforeLoad(win) {
        win.localStorage.setItem('host', '127.0.0.1');
        win.localStorage.setItem('port', '1');
      },
    });
    cy.document().then(function (doc) {
      if (!doc.createElement('canvas').getContext('webgl2')) this.skip();
    });
  });

  it('sets a ring size by system, preserves the bore and switches local rotary views', () => {
    cy.viewport(1240, 628);
    cy.changeWorkarea('Ador', false);
    cy.get('#rotaryMaster').click();
    cy.contains('#rotaryModeSelect label', 'Chuck').click();
    cy.get('[data-testid="rotary-ring"]').click();
    cy.contains('#document-rotary-surface .ant-segmented-item-selected', 'Inner');
    cy.get('#document-rotary-tilt').should('have.value', '25.0');
    cy.get('#document-rotary-offset-note').should('contain', 'does not change the actual engraving position');
    cy.get('button[aria-label="About Band width"]').click().should('have.attr', 'aria-expanded', 'true');
    cy.get('.ant-popover:visible').should('contain', 'Measure between the two edges').find('svg').should('exist');
    cy.get('button[aria-label="About Band width"]').type('{esc}').should('have.attr', 'aria-expanded', 'false');
    cy.get('#document-rotary-width').should('have.value', '6.00');
    cy.contains('#document-rotary-entry .ant-segmented-item-selected', 'Left');
    cy.contains('#document-rotary-surface label', 'Outer').click();
    cy.get('#document-rotary-tilt').should('not.exist');
    cy.get('[data-testid="rotary-ring-size"] .ant-select-selector').click();
    cy.contains('.ant-cascader-menu-item', 'US / Canada').click();
    cy.contains('.ant-cascader-menu-item', '7 · Ø 17.30 mm').click();
    cy.get('#document-rotary-inner').should('have.value', '17.30');
    cy.get('#document-rotary-diameter').should('have.value', '20.30');
    fill('width', 7);
    save();

    cy.get('#svgcontent > g.layer')
      .first()
      .then(({ 0: layer }) => {
        layer.setAttribute('data-strength', '40');
        const motifs = Array.from(
          { length: 10 },
          (_, i) => 'M1250 ' + (600 + i * 50) + 'l21 23-21 23-21-23z m0 9l-13 14 13 14 13-14z m0 9l5 5-5 5-5-5z',
        ).join(' ');

        layer.insertAdjacentHTML(
          'beforeend',
          '<path id="rotary-outline" fill="#333" fill-rule="evenodd" d="' + motifs + '"/>',
        );
      });
    cy.get('#topbar-path-preview').click();
    cy.get('#preview-rotary-machining').should('have.attr', 'aria-pressed', 'true');
    cy.get('#preview-rotary-spin').should('have.attr', 'aria-checked', 'false');
    cy.get('#preview-rotary-chuck').should('have.attr', 'aria-checked', 'true');
    cy.inputValueCloseTo('#preview-rotary-width', 7, 0.01);
    cy.get('button[aria-label="About Inner diameter"]').focus().should('have.attr', 'aria-expanded', 'true');
    cy.get('.ant-popover:visible').find('svg[viewBox="0 0 240 88"]').should('be.visible');
    cy.get('button[aria-label="About Inner diameter"]').type('{esc}').should('have.attr', 'aria-expanded', 'false');
    cy.get('#preview-rotary-drag [role=slider]').should('have.attr', 'aria-describedby', 'preview-rotary-offset-note');
    cy.get('#preview-rotary-offset-note').should('contain', 'Preview only');
    cy.contains('span', /^Preview only$/).should('be.visible');
    cy.get('[data-testid="rotary-ring-size"] .ant-select-selector').click({ scrollBehavior: 'center' });
    cy.contains('.ant-cascader-menu-item', 'Japan · JIS').click({ scrollBehavior: false });
    cy.contains('.ant-cascader-menu-item', '13 · Ø 17.00 mm').click();
    cy.get('#preview-rotary-inner').should('have.value', '17.00');
    cy.get('#preview-rotary-perimeter').should('have.text', '62.83 mm');
    fill('diameter', 21);
    cy.get('#preview-rotary-thickness').should('have.value', '2.00');
    fill('width', 4);
    cy.contains('Artwork exceeds the band width').should('exist');
    cy.get('#preview-rotary-drag [role=slider]').should('have.attr', 'aria-disabled', 'true');
    fill('width', 7);
    cy.contains('Artwork exceeds the band width').should('not.exist');
    cy.get('#preview-rotary-display').click().should('have.attr', 'aria-pressed', 'true');
    cy.get('#preview-rotary-chuck').should('have.attr', 'aria-checked', 'false');
    cy.get('#preview-rotary-chuck').click().should('have.attr', 'aria-checked', 'true');
    cy.get('#preview-rotary-display').click();
    cy.get('#preview-rotary-chuck').should('have.attr', 'aria-checked', 'true');
    cy.get('#preview-rotary-chuck').click();
    cy.get('#preview-rotary-spin').click().should('have.attr', 'aria-checked', 'true');
    const rotation = '#preview-rotary-rotation [role=slider]';

    cy.get(rotation).should(($handle) => expect(Number($handle.attr('aria-valuenow'))).to.be.greaterThan(0));
    cy.get(rotation).focus().type('{end}');
    cy.get('#preview-rotary-spin').should('have.attr', 'aria-checked', 'false');
    cy.get(rotation).should('have.attr', 'aria-valuenow', '360');
    cy.get(rotation).type('{leftarrow}');
    cy.get('#preview-rotary-machining').click().should('have.attr', 'aria-pressed', 'true');
    cy.get('#preview-rotary-chuck').should('have.attr', 'aria-checked', 'true');
    cy.get(rotation).should('have.attr', 'aria-valuenow', '359');
    cy.get('#preview-rotary-zero').click();
    cy.get(rotation).should('have.attr', 'aria-valuenow', '0');
    cy.get('#preview-rotary-offset').should('have.value', '0.00');
    cy.contains('#preview-rotary-surface label', 'Inner').click();
    cy.get('#preview-rotary-perimeter').should('have.text', '53.41 mm');
    cy.get('#preview-rotary-tilt-dial').focus().type('{uparrow}');
    cy.get('#preview-rotary-tilt').should('have.value', '26.0');
    fill('tilt', 60);
    cy.get('#preview-rotary-ring-warp').should('have.attr', 'aria-checked', 'true').click();
    cy.contains('Artwork exceeds the band width').should('be.visible');
    cy.get('#preview-rotary-ring-warp').click();
    cy.contains('Artwork exceeds the band width').should('not.exist');
    fill('tilt', 10);
    cy.contains('The rim blocks').should('exist');
    fill('tilt', 30);
    cy.contains('The rim blocks').should('not.exist');
    fill('offset', 1);
    cy.contains('#preview-rotary-entry .ant-segmented-item-selected', 'Left');
    cy.contains('#preview-rotary-entry label', 'Right').click();
    fill('tilt', 17);
    cy.contains('The rim blocks').should('not.exist');
    cy.contains('#preview-rotary-entry label', 'Left').click();
    cy.contains('The rim blocks').should('be.visible');
    fill('tilt', 30);
    cy.contains('The rim blocks').should('not.exist');
    cy.get('#preview-rotary-center').click().should('be.disabled');
    cy.get('#preview-rotary-offset').should('have.value', '0.00');
    cy.get('#preview-rotary-display').click();
    cy.get('#preview-rotary-chuck').should('have.attr', 'aria-checked', 'false');
    cy.get('#topbar-design').click();
    cy.get('button[aria-label="Document Settings"]:visible').first().click();
    cy.contains('[data-testid="rotary-ring-size"]', 'Japan').should('exist');
    cy.get('#document-rotary-width').should('have.value', '7.00');
    cy.get('#document-rotary-diameter').should('have.value', '21.00');
    cy.get('#document-rotary-tilt').should('have.value', '30.0');
    cy.contains('#document-rotary-entry .ant-segmented-item-selected', 'Left');
    fill('inner', 18);
    cy.contains('[data-testid="rotary-ring-size"]', 'Custom size').should('exist');
    cy.get('#document-rotary-diameter').should('have.value', '22.00');
    cy.contains('button.ant-btn', 'Cancel').click();
    reopen(true);
    cy.contains('#document-rotary-surface .ant-segmented-item-selected', 'Inner');
    cy.contains('#document-rotary-entry .ant-segmented-item-selected', 'Left');
    cy.get('#document-rotary-tilt').should('have.value', '30.0');
    cy.contains('[data-testid="rotary-ring-size"]', 'Japan');
    cy.get('#document-rotary-inner').should('have.value', '17.00');
    cy.get('#document-rotary-thickness').should('have.value', '2.00');
  });

  it('accepts minimum ring thickness and initializes the taper from the cylinder', () => {
    cy.viewport(1220, 628);
    cy.changeWorkarea('Ador', false);
    cy.get('#rotaryMaster').click();
    cy.contains('#rotaryModeSelect label', 'Chuck').click();
    fill('diameter', 80);
    cy.get('[data-testid="rotary-ring"]').click();
    fill('diameter', 17.02);
    cy.get('#document-rotary-thickness').should('have.value', '0.01');
    cy.get('[data-testid="rotary-cone"]').click();
    cy.get('#document-rotary-diameter').should('have.value', '80.00');
    cy.get('#document-rotary-right').should('have.value', '60.00');
  });

  it('shares cone measurements and placement without editing source paths', () => {
    cy.viewport(1220, 628);
    cy.changeWorkarea('Ador', false);
    cy.get('#rotaryMaster').click();
    cy.contains('#rotaryModeSelect label', 'Chuck').click();
    cy.get('[data-testid="rotary-cylinder"]').should('have.attr', 'aria-pressed', 'true');
    cy.get('[data-testid="rotary-cone"]').click();
    fill('diameter', 80);
    fill('right', 40);
    fill('length', 10);
    cy.get('#document-rotary-level').should('be.disabled');
    fill('length', 120);
    cy.get('#document-rotary-level').should('contain', '+9.5°').click();
    cy.get('#document-rotary-cone-tilt').should('have.value', '9.5');
    cy.get('[data-testid="rotary-warp"]').should('have.attr', 'aria-checked', 'true');
    save();
    preview();
    cy.inputValueCloseTo('#preview-rotary-right', 40, 0.01);
    cy.get('#preview-rotary-cone-tilt').should('have.value', '9.5');
    cy.get('#preview-rotary-cone-tilt-dial')
      .realMouseDown()
      .then(($dial) => {
        const { x, y, frameScale } = getCypressElementCoordinates($dial, 'center', false);
        return fireCdpCommand('Input.dispatchMouseEvent', {
          type: 'mouseMoved',
          button: 'left',
          buttons: 1,
          x: x + 24 * frameScale,
          y: y + 9 * frameScale,
        });
      });
    cy.get('#preview-rotary-cone-tilt').should(($input) => expect(Number($input.val())).to.be.within(-24, -17));
    cy.get('#preview-rotary-cone-tilt-dial').realMouseUp();
    cy.get('#preview-rotary-cone-tilt-dial').should(($dial) =>
      expect(Number($dial.attr('aria-valuenow'))).to.be.within(-24, -17),
    );
    fill('cone-tilt', -12.3);
    cy.get('[data-testid="rotary-warp"]').click().should('have.attr', 'aria-checked', 'false');
    cy.get('#preview-rotary-drag [role=slider]').should('have.attr', 'aria-label', 'Preview X offset');
    cy.get('#preview-rotary-drag [role=slider]').focus();
    cy.realPress('ArrowRight');
    cy.get('#preview-rotary-offset').should('have.value', '0.01');
    cy.get('#preview-rotary-drag [role=slider]').type('{rightarrow}');
    cy.get('#preview-rotary-offset').should('have.value', '0.02');
    cy.get('#preview-rotary-drag [role=slider]')
      .realMouseDown()
      .then(($slider) => {
        // Preserve the pressed button while moving the slider handle.
        const { x, y, frameScale } = getCypressElementCoordinates($slider, 'center', false);

        return fireCdpCommand('Input.dispatchMouseEvent', {
          type: 'mouseMoved',
          button: 'left',
          buttons: 1,
          x: x + 55 * frameScale,
          y,
        });
      });
    cy.get('#preview-rotary-offset').should(($input) => expect(Number($input.val())).to.be.greaterThan(2));
    cy.get('#preview-rotary-drag').realMouseUp();
    cy.get('#preview-rotary-offset').should(($input) => expect(Number($input.val())).to.be.greaterThan(2));
    fill('offset', 10);
    cy.get('#preview-rotary-drag').should('be.visible');
    cy.get('[data-testid="rotary-warp"]').click();
    cy.get('[data-testid="rotary-sphere"]').click();
    cy.get('#preview-rotary-length').should('not.exist');
    cy.get('[data-testid="rotary-warp"]').should('have.attr', 'aria-checked', 'true');
    cy.contains('Artwork extends past the ends').should('exist');
    fill('diameter', 100);
    cy.contains('Move the artwork away from the poles').should('exist');
    fill('diameter', 120);
    cy.contains('Move the artwork away from the poles').should('not.exist');
    cy.get('[data-testid="rotary-warp"]').click().should('have.attr', 'aria-checked', 'false');
    cy.get('#topbar-design').click();
    cy.get('#rotary-outline').should('have.attr', 'x', '850');
    cy.get('button[aria-label="Document Settings"]:visible').first().click();
    cy.get('[data-testid="rotary-sphere"]').should('have.attr', 'aria-pressed', 'true');
    cy.inputValueCloseTo('#document-rotary-offset', 10, 0.01);
    cy.inputValueCloseTo('#document-rotary-diameter', 120, 0.01);
    cy.get('[data-testid="rotary-warp"]').should('have.attr', 'aria-checked', 'false');
    cy.get('[data-testid="rotary-cone"]').click();
    cy.contains('button.ant-btn', 'Cancel').click();
    cy.get('#topbar-path-preview').click();
    cy.get('[data-testid="rotary-sphere"]').should('have.attr', 'aria-pressed', 'true');
    cy.get('#topbar-design').click();

    reopen(false);
    cy.get('[data-testid="rotary-sphere"]').should('have.attr', 'aria-pressed', 'true');
    cy.inputValueCloseTo('#document-rotary-offset', 10, 0.01);
    cy.inputValueCloseTo('#document-rotary-diameter', 120, 0.01);
    cy.get('[data-testid="rotary-warp"]').should('have.attr', 'aria-checked', 'false');
    cy.get('[data-testid="rotary-cone"]').click();
    cy.inputValueCloseTo('#document-rotary-right', 40, 0.01);
    cy.inputValueCloseTo('#document-rotary-cone-tilt', -12.3, 0.01);
    cy.get('[data-testid="rotary-warp"]').should('have.attr', 'aria-checked', 'true');
  });

  it('renders clear stripe gaps, sphere compensation and downward X placement in display mode', () => {
    cy.viewport(1220, 628);
    cy.changeWorkarea('Ador', false);
    cy.get('#rotaryMaster').click();
    cy.contains('#rotaryModeSelect label', 'Chuck').click();
    fill('diameter', 120);
    save();

    // Preserve just this test's WebGL buffer to compare the actual rendered material.
    cy.window().then((win) => {
      const canvas = win.HTMLCanvasElement.prototype;

      canvas.getContext = new Proxy(canvas.getContext, {
        apply(target, element, args) {
          if (args[0] === 'webgl2') args[1] = { ...args[1], preserveDrawingBuffer: true };

          return Reflect.apply(target, element, args);
        },
      });
    });
    preview(true);
    // Isolate the workpiece at the fixed scale used by the pixel checks below.
    cy.get('#preview-rotary-chuck').click().should('have.attr', 'aria-checked', 'false');

    const column = (shift = 0) =>
      cy.get<HTMLCanvasElement>('canvas[aria-label="3D preview"]').then(
        ({ 0: canvas }) =>
          new Cypress.Promise<Uint8Array>((resolve) => {
            const win = canvas.ownerDocument.defaultView!;

            win.requestAnimationFrame(() =>
              win.requestAnimationFrame(() => {
                const gl = canvas.getContext('webgl2')!;
                const data = new Uint8Array(4 * canvas.height);

                gl.readPixels(
                  Math.floor(canvas.width / 2 + shift * canvas.height),
                  0,
                  1,
                  canvas.height,
                  gl.RGBA,
                  gl.UNSIGNED_BYTE,
                  data,
                );
                resolve(data);
              }),
            );
          }),
      );

    column().then((initial) => {
      cy.get('button[aria-label="Top view"]').click();
      column().then((top) => expect(initial).to.deep.equal(top));
      cy.get('#preview-rotary-rotation [role=slider]').focus().type('{end}');
      column().then((full) => expect(full).to.deep.equal(initial));
      cy.get('#preview-rotary-rotation').realClick();
      column().then((back) => expect(back).to.not.deep.equal(initial));
      cy.get('#preview-rotary-zero').click();
    });

    cy.get('#preview-engraving-relief').should('have.attr', 'aria-checked', 'true');
    column().then((on) => {
      cy.get('#preview-engraving-relief').click().should('have.attr', 'aria-checked', 'false');
      column().then((off) => {
        const mid = 4 * Math.floor(on.length / 8);

        expect(on[mid + 3]).to.eq(255);
        expect(on.slice(mid - 16, mid + 16)).to.deep.equal(off.slice(mid - 16, mid + 16));
        expect(on.some((value, i) => Math.abs(value - off[i]) > 3)).to.eq(true);
      });
    });

    cy.get('#preview-engraving-relief').click();
    cy.get('[data-testid="rotary-sphere"]').click();
    fill('offset', 14);
    cy.get('button[aria-label="Top view"]').click();

    // In the front view, the stripe ends move apart on the narrower part of the sphere.
    // Measure the span of dark pixels in the middle third of an off-centre column.
    const stripeRange = (pixels: Uint8Array, start = 1 / 3, end = 2 / 3) => {
      const h = pixels.length / 4;
      let first = h;
      let last = 0;

      for (let y = Math.floor(h * start); y < h * end; y++) {
        if (pixels[4 * y] > 135 || pixels[4 * y + 3] < 255) continue;
        first = Math.min(first, y);
        last = y;
      }

      expect(last).to.be.greaterThan(first);
      return { center: (first + last) / 2, span: last - first };
    };

    column(0.2).then((warped) => {
      cy.get('[data-testid="rotary-warp"]').click().should('have.attr', 'aria-checked', 'false');
      column(0.2).then((natural) => {
        expect(stripeRange(warped).span).to.be.greaterThan(1.15 * stripeRange(natural).span);
      });
    });

    // Look straight at one stripe on the upright cylinder. readPixels counts from
    // the bottom, so a positive X displacement must decrease its centre row.
    cy.get('[data-testid="rotary-cylinder"]').click();
    cy.get('#preview-rotary-display').click();
    cy.get('button[aria-label="Top view"]').click();
    fill('offset', 0);
    column(0.042).then((before) => {
      fill('offset', 30);
      column(0.042).then((after) => {
        expect(stripeRange(after, 0.2, 0.8).center).to.be.lessThan(stripeRange(before, 0.2, 0.8).center);
      });
    });
  });

  it('offers a diameter on a roller-only machine', () => {
    cy.changeWorkarea('Beambox', false);
    cy.get('#rotaryMaster').click();
    cy.get('[data-testid="rotary-cone"]').should('not.exist');
    fill('diameter', 60);
    save();
    preview();
    cy.inputValueCloseTo('#preview-rotary-circumference', Math.PI * 60, 0.01);
    fill('diameter', 30);
    cy.get('#preview-rotary-drag,#preview-rotary-chuck').should('not.exist');
    cy.get('#preview-rotary-rotation [role=slider]').focus().type('{rightarrow}');
    cy.get('#preview-rotary-rotation [role=slider]').should('have.attr', 'aria-valuenow', '1');
    cy.get('#topbar-design').click();
    cy.get('button[aria-label="Document Settings"]:visible').first().click();
    cy.inputValueCloseTo('#document-rotary-diameter', 30, 0.01);
  });
});
