describe('design and preview', () => {
  const openEditor = (enabled = true) => {
    cy.landingEditor({
      onBeforeLoad(win) {
        // Keep this test independent of discovery on the local network.
        win.localStorage.setItem('host', '127.0.0.1');
        win.localStorage.setItem('port', '1');
      },
    });
    // landingEditor restores the suite's explicit opt-out. Set the desired mode
    // after the editor has subscribed, just as a preference change in another tab would.
    cy.window().then((win) => {
      const key = 'beambox-preference';
      const prefs = JSON.parse(win.localStorage.getItem(key) || '{}');

      win.localStorage.setItem(key, JSON.stringify({ ...prefs, 'svg-preprocessing': enabled }));
      win.dispatchEvent(new win.StorageEvent('storage', { key }));
    });
    cy.document().then(function (doc) {
      if (!doc.createElement('canvas').getContext('webgl')) this.skip();
    });
  };

  it('excludes zero-power laser layers in 3D and restores them when power is raised', () => {
    openEditor();
    cy.get('#svgcontent g.layer')
      .first()
      .then(($layer) => {
        $layer[0].setAttribute('data-strength', '0.0');
        $layer[0].insertAdjacentHTML('beforeend', '<rect id="power-mark" width="300" height="200" fill="#333" />');
      });
    cy.get('#topbar-path-preview').click();
    cy.contains('No visible artwork on this canvas.').should('be.visible');
    cy.get('#preview-thickness').should('not.exist');
    cy.get('#topbar-design').click();
    cy.get('#power-mark').closest('g.layer').should('have.attr', 'data-strength', '0.0');
    cy.get('#power-mark').closest('g.layer').invoke('attr', 'data-strength', '0.1');
    cy.get('#topbar-path-preview').click();
    cy.get('#preview-thickness').should('be.enabled');
    cy.get('#topbar-design').click();
    cy.get('#power-mark').should('exist');
  });

  it('cuts straight and curved text with inner counters and keeps filled text on the surface', () => {
    openEditor();
    cy.get('#svgcontent > g.layer')
      .first()
      .then(({ 0: layer }) => {
        const font =
          'fill="none" stroke="#333" font-family="Montserrat" font-size="350" font-postscript="Montserrat-Medium"';

        layer.setAttribute('data-strength', '40');
        layer.setAttribute('data-configName', 'acrylic_5mm_cutting');
        layer.insertAdjacentHTML(
          'beforeend',
          '<rect x="300" y="350" width="1900" height="1100" stroke="#333" fill="none"/>' +
            '<text id="straight" ' +
            font +
            '><tspan x="825" y="750">O</tspan></text>' +
            '<g data-textpath-g="1" transform="matrix(1.2 0 0 1.08 120 20)">' +
            '<path id="guide" display="none" d="M150 1230Q1010 680 1700 1230"/>' +
            '<text id="bent" data-textpath="1" text-anchor="middle" ' +
            font +
            '>' +
            '<textPath href="#guide" startOffset="50%">O</textPath></text></g>',
        );
      });
    cy.get('#topbar-path-preview').click();
    cy.get('#preview-thickness').should('be.enabled');
    cy.get('#preview-engraving-relief').should('not.exist');
    // There is one stock piece and one island in each O.
    cy.get('#preview-piece').click({ force: true });
    cy.get('.ant-select-dropdown:visible .ant-select-item-option').should('have.length', 3);
    cy.get('#topbar-design').click();
    cy.get('#bent textPath').should('have.attr', 'href', '#guide');
    cy.get('#bent').invoke('attr', 'fill', '#333');
    cy.get('#topbar-path-preview').click();
    cy.get('#preview-thickness').should('be.enabled');
    cy.get('#preview-engraving-relief').should('exist');
    cy.get('#preview-piece').click({ force: true });
    cy.get('.ant-select-dropdown:visible .ant-select-item-option').should('have.length', 2);
    cy.get('#topbar-design').click();
  });

  it('shows reversible relief for filled artwork and skips a cut-only outline', () => {
    openEditor();
    cy.clickToolBtn('Rectangle');
    cy.get('#svgcontent').trigger('mousedown', 150, 150, { force: true, which: 1 });
    cy.get('#svgcontent').trigger('mousemove', 350, 350, { force: true, which: 1 });
    cy.get('#svgcontent').trigger('mouseup', { force: true });
    cy.get('#svg_1').should('exist');
    cy.get('#topbar-path-preview').click();
    cy.get('#preview-thickness').should('be.enabled');
    cy.get('#preview-engraving-relief').should('not.exist');
    cy.get('#topbar-design').click();
    cy.get<SVGGraphicsElement>('#svg_1').then(($shape) => {
      const doc = $shape[0].ownerDocument;
      const mark = doc.createElementNS('http://www.w3.org/2000/svg', 'circle');
      const box = $shape[0].getBBox();

      mark.setAttribute('id', 'engraved-circle');
      mark.setAttribute('cx', String(box.x + box.width / 2));
      mark.setAttribute('cy', String(box.y + box.height / 2));
      mark.setAttribute('r', String(box.width / 4));
      mark.setAttribute('fill', '#333333');
      $shape[0].parentElement!.append(mark);
    });
    cy.get('#topbar-path-preview').click();
    cy.get('#preview-engraving-relief').should('have.attr', 'aria-checked', 'true');
    cy.get('#preview-engraving-relief').click().should('have.attr', 'aria-checked', 'false');
    cy.get('#preview-layer-colors').click();
    cy.get('#preview-engraving-relief').should('have.attr', 'aria-checked', 'false');
    cy.get('#topbar-design').click();
    cy.get('#engraved-circle').should('have.attr', 'fill', '#333333');
  });

  it('keeps 3D available while explaining why Paths is disabled', () => {
    openEditor(false);
    cy.clickToolBtn('Rectangle');
    cy.get('#svgcontent').trigger('mousedown', 150, 150, { force: true, which: 1 });
    cy.get('#svgcontent').trigger('mousemove', 350, 350, { force: true, which: 1 });
    cy.get('#svgcontent').trigger('mouseup', { force: true });
    cy.get('#svg_1').should('exist');
    cy.get('#topbar-path-preview').click();
    cy.get('#preview-3d').should('have.attr', 'aria-pressed', 'true');
    cy.get('#preview-thickness').should('be.enabled');
    cy.get('#preview-layer-colors').click().should('have.attr', 'aria-checked', 'true');
    cy.get('#preview-paths').should('have.attr', 'aria-disabled', 'true');
    cy.get('#preview-paths').focus();
    cy.get('.ant-tooltip').should('contain.text', 'No machine found.');
    cy.get('#path-preview-panel').should('not.exist');
    cy.get('#topbar-design').click();
    cy.get('#svg_1').should('exist');
    cy.get('#preview-3d').should('not.exist');
  });

  it('switches by arrow or name, remembers acrylic per canvas, and returns to the selected artwork', () => {
    openEditor();
    const chooser = 'button[aria-label^="Choose canvas:"]';
    const addCanvas = () => {
      cy.get(chooser).click();
      cy.get('button[aria-label="New Canvas"]:visible').click();
      cy.get(chooser).should('have.attr', 'aria-expanded', 'false');
    };
    const plaque = (selector: string, preset: string) => {
      cy.get(selector)
        .first()
        .then(($layer) => {
          $layer[0].setAttribute('data-configName', preset);
          $layer[0].insertAdjacentHTML(
            'beforeend',
            '<rect x="100" y="100" width="500" height="300" fill="none" stroke="#333"/>' +
              '<text x="125" y="265" style="font-size: 46px; letter-spacing: 8px" fill="#333">BEAM</text>',
          );
        });
    };

    plaque('#svgcontent g.layer', 'acrylic_5mm_cutting');
    addCanvas();
    plaque('#svgcontent g.layer[data-canvas-id]', 'black_acrylic_3mm_cutting');
    cy.get('#topbar-path-preview').click();
    cy.get('#preview-next-canvas').should('be.disabled');
    cy.get('#preview-tint-black').should('have.attr', 'aria-pressed', 'true');
    cy.get('#preview-previous-canvas').click();
    cy.get('#preview-previous-canvas').should('be.disabled');
    cy.get('#preview-tint-aqua').should('have.attr', 'aria-pressed', 'true');
    cy.get('#preview-tint-clear').click();
    cy.get('#preview-transparency').should('have.value', '100');
    cy.get('#preview-tint-red').click();
    cy.get('#preview-transparency').should('have.value', '0').focus();
    cy.press(Cypress.Keyboard.Keys.END);
    cy.get('#preview-tint-clear').should('have.attr', 'aria-pressed', 'true');
    cy.get('#preview-canvas').select('Canvas 2');
    cy.get('#preview-transparency').should('be.enabled').and('have.value', '0');
    cy.get('#preview-tint-black').should('have.attr', 'aria-pressed', 'true');
    cy.get('#preview-previous-canvas').click();
    cy.get('#preview-transparency').should('be.enabled').and('have.value', '100');
    cy.get('#topbar-design').click();
    cy.get(chooser).should('contain.text', 'Canvas 1');
    cy.get('#svgcontent g.layer text').first().should('have.css', 'letter-spacing', '8px');

    addCanvas();
    cy.get(chooser).click();
    cy.get('.ant-popover [title="Canvas 1"]:visible').click();
    cy.get('#topbar-path-preview').click();
    cy.get('#preview-transparency').should('have.value', '0');
    cy.get('#preview-next-canvas').click();
    cy.contains('No visible artwork on this canvas.').should('be.visible');
    cy.get('#preview-thickness').should('not.exist');
    cy.get('#preview-next-canvas').click();
    cy.get('#preview-tint-black').should('be.enabled');
    cy.get('#topbar-design').click();
    cy.get(chooser).should('contain.text', 'Canvas 2');
  });

  it('replaces vector playback with the new canvas without going back to 3D', () => {
    openEditor();
    const square = (selector: string, side: number) => {
      cy.get(selector)
        .first()
        .then(($layer) => {
          $layer[0].insertAdjacentHTML(
            'beforeend',
            `<rect x="100" y="100" width="${side}" height="${side}" fill="none" stroke="#333"/>`,
          );
        });
    };
    const distance = (length: number) => {
      cy.get('#path-preview-legend-title').should('be.visible');
      cy.contains('dt', 'Cut Distance')
        .siblings('dd')
        .should(($distance) => {
          expect($distance.text().replace(/\s+/g, ' ')).to.equal(`${length} mm`);
        });
      cy.get('#preview-paths').should('have.attr', 'aria-pressed', 'true');
    };

    square('#svgcontent g.layer', 200);
    cy.get('button[aria-label^="Choose canvas:"]').click();
    cy.get('button[aria-label="New Canvas"]:visible').click();
    square('#svgcontent g.layer[data-canvas-id]', 400);
    cy.get('#topbar-path-preview').click();
    cy.get('#preview-paths').click();
    distance(160);
    cy.get('#preview-previous-canvas').click();
    distance(80);
    cy.get('#preview-next-canvas').click();
    distance(160);
    cy.get('#preview-3d').click();
    cy.get('#preview-thickness').should('be.enabled');
  });

  it('plays a fill and an outline offline, and reports their distances separately', () => {
    openEditor();
    cy.get('#svgcontent g.layer')
      .first()
      .then(($layer) => {
        $layer[0].setAttribute('data-dpi', 'medium');
        $layer[0].insertAdjacentHTML(
          'beforeend',
          '<path id="engraved" fill="#333" stroke="#333" d="M300 200h100v12h-100z"/>' +
            '<rect id="cut" x="250" y="160" width="200" height="100" fill="none" stroke="#333"/>',
        );
      });
    cy.get('#topbar-path-preview').click();
    cy.get('#preview-paths').click();
    cy.get('#path-preview-legend-title', { timeout: 20000 }).should('be.visible');
    cy.contains('dt', 'Engrave Distance').siblings('dd').should('have.text', '120\u00a0mm');
    cy.contains('dt', 'Cut Distance').siblings('dd').should('have.text', '60\u00a0mm');
    cy.contains('dt', 'Laser On Time').should('be.visible');
    cy.get('#topbar-design').click();
    cy.get('#svgcontent #engraved').should('have.attr', 'fill', '#333');
    cy.get('#svgcontent #cut').should('have.attr', 'fill', 'none');
  });
});
