export {};

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="40mm" height="20mm" viewBox="0 0 40 20">
  <style>.score { fill:none; stroke:#ff0000; stroke-width:.2 }</style>
  <defs><symbol id="mark" overflow="visible"><path d="M1 2L5 2"/></symbol></defs>
  <g class="score" id="Board"><rect x="1" y="1" width="36" height="16"/></g>
  <g class="score" id="Tag"><path stroke-dasharray="2 1" d="M5 10H35"/><use href="#mark" y="4"/></g>
</svg>`;

const openOffline = (url: string, useDefault = false) => {
  const workers: string[] = [];

  cy.landingEditor({
    onBeforeLoad(win) {
      const prefs = JSON.parse(win.localStorage.getItem('beambox-preference') || '{}');

      if (useDefault) delete prefs['svg-preprocessing'];
      win.localStorage.setItem('beambox-preference', JSON.stringify(prefs));
      win.localStorage.setItem('host', '127.0.0.1');
      win.localStorage.setItem('port', '1');
      win.Worker = new Proxy(win.Worker, {
        construct(target, args) {
          if (String(args[0]).includes(url)) workers.push(String(args[0]));

          return Reflect.construct(target, args);
        },
      });
    },
  });
  cy.get('#svgcontent g.layer').should('exist');
  // landingEditor seeds an explicit off preference for ordinary tests.
  // Exercise the fresh default in the preload case and enable subsequent
  // imports once Cypress has finished restoring that test's storage.
  if (!useDefault) {
    cy.window().then((win) => {
      const key = 'beambox-preference';
      const prefs = JSON.parse(win.localStorage.getItem(key) || '{}');

      win.localStorage.setItem(key, JSON.stringify({ ...prefs, 'svg-preprocessing': true }));
      win.dispatchEvent(new win.StorageEvent('storage', { key }));
    });
  }
  return workers;
};

const openLayering = (source: string) => {
  cy.get('input[data-file-input="import_image"]')
    .first()
    .selectFile(
      { contents: Cypress.Buffer.from(source), fileName: 'board.svg', mimeType: 'image/svg+xml' },
      { force: true },
    );
  return cy.contains('.ant-modal-content', 'Choose how to layer the artwork');
};

const importSource = (source: string) => {
  openLayering(source).within(() => {
    cy.contains('By source layer').click();
    cy.contains('button', 'Import').click();
  });
};

describe('Local SVG division and unified Paths', () => {
  it('previews grouping and outlines, discards a cancelled choice and imports both colors offline', () => {
    openOffline('svg-preprocessing/worker.mjs');
    const artwork = `<svg xmlns="http://www.w3.org/2000/svg" width="40mm" height="20mm" viewBox="0 0 40 20">
      <g id="Board" fill="#ff0000">
        <rect x="2" y="2" width="12" height="16"/>
        <circle cx="30" cy="10" r="6" fill="#0000ff"/>
      </g>
    </svg>`;

    openLayering(artwork).within(() => {
      cy.contains('label', 'By source layer').should('contain.text', '1 layer');
      cy.contains('label', 'By color').should('contain.text', '2 colors').click();
      cy.get('input[value="color"]').should('be.checked').and('have.focus');
      cy.get<HTMLImageElement>('figure img')
        .should('be.visible')
        .should(($images) => expect($images[0].naturalWidth).to.be.greaterThan(0))
        .then(($images) => {
          const filled = $images[0].src;

          cy.realPress('ArrowDown');
          cy.get('input[value="nolayer"]').should('be.checked');
          cy.get<HTMLImageElement>('figure img').should(($outlines) => {
            const outline = $outlines[0];

            expect(outline.src).not.to.equal(filled);
            expect(outline.naturalWidth).to.be.greaterThan(0);
          });
        });
      cy.contains('button', 'Cancel').click();
    });
    cy.get('[role="radiogroup"] input[value="nolayer"]').should('not.exist');
    cy.get('#svgcontent use[data-svg]').should('not.exist');

    openLayering(artwork).within(() => {
      cy.get('input[value="layer"]').should('be.checked');
      cy.contains('label', 'By color').click();
      cy.contains('button', 'Import').click();
    });
    cy.get('#svgcontent g.layer > title').should(($titles) => {
      expect(Array.from($titles, (el) => el.textContent)).to.have.members(['#FF0000', '#0000FF']);
    });
  });

  it('reuses color layers but gives every instance and file an independent group', () => {
    openOffline('svg-preprocessing/worker.mjs');
    const artwork = `<svg xmlns="http://www.w3.org/2000/svg" width="50mm" height="20mm" viewBox="0 0 50 20">
      <defs><g id="Badge" data-source-groups="91" data-group-ids="xg_fake">
        <rect x="1" y="1" width="18" height="16" stroke="red" fill="none"/>
        <circle cx="10" cy="9" r="6" fill="blue"/>
      </g></defs>
      <use href="#Badge"/><use href="#Badge" x="24"/>
    </svg>`;
    const check = (files: number) => {
      cy.get('#svgcontent use[data-svg]').should('have.length', files * 4);
      cy.get('#svgcontent g.layer').should('have.length', 2);
      cy.get('#svgcontent [data-source-groups]').should('not.exist');
      cy.get('#svgcontent use[data-group-ids]').should(($members) => {
        const counts = new Map<string, number>();

        for (const member of Array.from($members)) {
          const ids = member.getAttribute('data-group-ids')!.split(' ');

          expect(ids).to.have.length(2);
          expect(ids[0]).to.match(/^xg_/);
          expect(ids).not.to.include('xg_fake');
          counts.set(ids[0], (counts.get(ids[0]) ?? 0) + 1);
        }

        expect(counts.size).to.equal(files * 2);
        expect(Array.from(counts.values())).to.deep.equal(Array(files * 2).fill(2));
      });
    };

    for (const files of [1, 2]) {
      openLayering(artwork).within(() => {
        cy.contains('label', 'By color').click();
        cy.contains('button', 'Import').click();
      });
      check(files);
    }

    cy.get('[title^="Undo ("]').click();
    check(1);
    cy.get('[title^="Redo ("]').click();
    check(2);
  });

  it('preloads by default, preserves source layers and history, and plays the estimate without a device', () => {
    const workers = openOffline('svg-preprocessing/worker.mjs', true);

    cy.get('#topbar-go').should('exist');
    cy.wrap(workers).should('have.length', 1);
    importSource(svg);
    cy.get('#svgcontent g.layer > title').should(($titles) => {
      expect(Array.from($titles, (el) => el.textContent)).to.have.members(['Board', 'Tag']);
      expect(workers).to.have.length(1);
    });
    cy.get('[title^="Undo ("]').click();
    cy.get('#svgcontent use[data-svg]').should('not.exist');
    cy.get('[title^="Redo ("]').click();
    cy.get('#svgcontent use[data-svg]').should('have.length', 2);
    cy.get('#topbar-path-preview').click();
    cy.get('#preview-local-vectors').should('not.exist');
    cy.get('#preview-paths').click();
    cy.get('#preview-paths').should('have.attr', 'aria-pressed', 'true');
    cy.get('#path-preview-legend-title').should('be.visible');
    cy.contains('dt', 'Cut Distance').siblings('dd').should('contain.text', 'mm');
    cy.contains('button', 'Send to Machine…').should('not.exist');
    cy.get('#preview-3d').click();
    cy.get('#preview-paths').should('have.attr', 'aria-pressed', 'false');
    cy.then(() => expect(workers).to.have.length(1));
  });

  it('keeps blank frames and locally traced text offline, without partial objects', () => {
    const workers = openOffline('svg-glyph.worker');

    const load = (body: string) => {
      const source = `<svg xmlns="http://www.w3.org/2000/svg" width="40mm" height="20mm" viewBox="0 0 40 20">${body}</svg>`;

      importSource(source);
    };

    load('<!-- blank stamp frame -->');
    cy.contains('.ant-modal-content', 'This SVG has no artwork to import.').within(() => {
      cy.contains('button', 'OK').click();
    });
    cy.get('#svgcontent use[data-svg]').should('not.exist');
    cy.then(() => expect(workers).to.have.length(0));

    load('<text x="3" y="12" font-size="6">Beam<tspan dx="2">SVG</tspan></text>');
    cy.get('#svgcontent text').should('have.length', 2);
    cy.then(() => expect(workers).to.have.length(0));
    cy.get('[title^="Undo ("]').click();
    cy.get('#svgcontent text').should('not.exist');

    load(
      '<defs><clipPath id="clip"><rect width="39" height="19"/></clipPath></defs><text clip-path="url(#clip)" x="3" y="12" font-size="6">Beam</text>',
    );
    cy.contains('Some text was traced using fonts on this device.').should('be.visible');
    cy.get('#svgcontent use[data-svg]').should('have.length', 1);
    cy.then(() => expect(workers).to.have.length(1));
    cy.get('[title^="Undo ("]').click();
    cy.get('#svgcontent use[data-svg]').should('not.exist');
  });

  it('imports static artwork, keeps labels editable and warns once for missing links without Ghost', () => {
    const workers = openOffline('svg-glyph.worker');

    importSource(`<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="150mm" viewBox="0 0 100 150">
      <style>text {font: bold 8px Arial} text:hover {fill:red}</style>
      <script>throw new Error("unexpected script execution")</script>
      <g id="Labels">
        <rect onclick="void(0)" width="8" height="6"><animate attributeName="x" to="50"/></rect>
        <image href="missing.png" width="10" height="10"/>
        <image href="missing.png" width="10" height="10"/>
        <use href="external.svg#mark"/>
        <text x="15" y="100">Beam</text>
      </g>
    </svg>`);
    cy.contains('Skipped 2 linked image(s)').should('be.visible');
    cy.contains('missing.png').should('be.visible');
    cy.contains('external.svg').should('be.visible');
    cy.get('#svgcontent image, #svgcontent script, #svgcontent [onclick], #svgcontent animate').should('not.exist');
    cy.document().should((doc) => {
      const label = doc.querySelector('#svgcontent text');

      expect(label?.textContent).to.equal('Beam');
      expect(label?.getAttribute('font-weight')).to.equal('700');
    });
    cy.get('#svgcontent use[data-svg]').should('have.length', 1);
    cy.get('[title^="Undo ("]').click();
    cy.get('#svgcontent text, #svgcontent use[data-svg]').should('not.exist');
    cy.get('[title^="Redo ("]').click();
    cy.get('#svgcontent text tspan').should('exist').dblclick();
    cy.get('#text').should('have.focus').type('{selectAll}Edited{esc}', { force: true });
    cy.document().should((doc) => expect(doc.querySelector('#svgcontent text')?.textContent).to.equal('Edited'));
    cy.then(() => expect(workers).to.have.length(0));
  });

  it('previews an arc, cancels cleanly and exposes its guide at zero power only on Edit Path', () => {
    openOffline('svg-preprocessing/worker.mjs');
    cy.clickToolBtn('Text');
    cy.get('#svgcontent').realClick({ x: 150, y: 150 });
    cy.get('#svgcontent text').should('exist');
    cy.inputText('Curve');
    cy.showPanel('objects');
    cy.get('#curve-text').click();
    cy.get('#text-curve-preview textPath').should('have.text', 'Curve');
    cy.contains('#text-curve-panel button', 'Cancel').click();
    cy.get('#text-curve-preview, #svgcontent textPath').should('not.exist');
    cy.get('#curve-text').click();
    cy.contains('#text-curve-panel button', 'Down').click();
    cy.get('#curve-diameter').clear().type('125{enter}');
    cy.contains('#text-curve-panel button', 'Apply').click();
    cy.get('#svgcontent textPath').should('have.text', 'Curve');
    cy.get('[data-text-guide-layer]').should('not.exist');
    cy.get('#edit_path').click();
    cy.get('[data-text-guide-layer]').should('have.attr', 'data-strength', '0');
    cy.get('[data-text-guide-layer] path').should('have.length', 1);
    cy.get('[title^="Undo ("]').click();
    cy.get('[data-text-guide-layer]').should('not.exist');
    cy.get('#svgcontent textPath').should('have.text', 'Curve');
  });

  it('plays welded paths for an editable scaled script on a hidden arc with em spacing', () => {
    openOffline('svg-preprocessing/worker.mjs');
    cy.get('#svgcontent > g.layer')
      .first()
      .then(({ 0: layer }) => {
        layer.insertAdjacentHTML(
          'beforeend',
          '<g transform="matrix(2 0 0 2 -500 -500)" data-textpath-g="1" id="arc">' +
            '<path id="guide" d="M500 1200A720 720 0 0 1 1760 1200" display="none" fill="none"/>' +
            '<text id="label" data-textpath="1" font-family="Lobster" font-postscript="Lobster-Regular" font-size="160" letter-spacing="-0.05em" text-anchor="middle" stroke="#333" fill="none">' +
            '<textPath href="#guide" startOffset="50%" vector-effect="non-scaling-stroke">Helloworld</textPath></text></g>',
        );
      });
    cy.get('#label').then(({ 0: text }) => {
      const original = text.outerHTML;

      cy.get('#topbar-path-preview').click();
      cy.get('#preview-paths').click();
      cy.get('#path-preview-legend-title').should('be.visible');
      cy.contains('dt', 'Cut Distance')
        .siblings('dd')
        .invoke('text')
        .then((value) => expect(parseFloat(value)).to.be.greaterThan(0));
      cy.get('#topbar-design').click();
      cy.get('#label').should(({ 0: after }) => expect(after.outerHTML).to.equal(original));
    });
  });

  it('keeps two labels linked to one visible path across SVG source layers and history', () => {
    openOffline('svg-preprocessing/worker.mjs');
    importSource(`<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="160mm" viewBox="0 0 2100 1600">
      <g id="Labels" font-family="Lobster" text-anchor="middle" font-size="145">
        <text text-decoration="underline"><textPath href="#curve" startOffset="25%">One</textPath></text>
        <text><textPath href="#curve" startOffset="75%">Two</textPath></text>
      </g>
      <g id="Lines"><path stroke="red" fill="none" id="curve" d="M200 900Q1000 40 1900 900"/></g>
    </svg>`);
    const check = () => {
      cy.get('#svgcontent textPath').should('have.length', 2);
      cy.get('#svgcontent [text-decoration="underline"]').should('have.length', 1);
      cy.get('#svgcontent [data-guide-index], #svgcontent use[data-svg], [data-text-guide-layer]').should('not.exist');
      cy.document().should((doc) => {
        const guides = doc.querySelectorAll('#svgcontent path[data-text-guide]');
        const path = doc.getElementById(guides[0]?.getAttribute('data-text-guide') || '');

        expect(guides).to.have.length(2);
        expect(path?.localName).to.equal('path');
        expect(path?.getAttribute('display')).not.to.equal('none');
        for (const guide of Array.from(guides)) {
          expect(guide.getAttribute('data-text-guide')).to.equal(path?.id);
          expect(guide.getAttribute('d')).to.equal(path?.getAttribute('d'));
          // Rebinding a guide must not apply the import origin a second time.
          const painted = (path as unknown as SVGPathElement).getScreenCTM()!;
          const parent = (guide.parentNode as SVGGElement).getScreenCTM()!;
          const mapping = painted.inverse().multiply(parent);

          expect(mapping.e).to.be.closeTo(0, 0.01);
          expect(mapping.f).to.be.closeTo(0, 0.01);
        }
      });
    };

    check();
    cy.get('[title^="Undo ("]').click();
    cy.get('#svgcontent textPath, #svgcontent path[data-text-guide]').should('not.exist');
    cy.get('[title^="Redo ("]').click();
    check();
  });

  it('warns about estimated sizes and incomplete geometry while retaining usable local artwork', () => {
    openOffline('svg-preprocessing/worker.mjs');
    importSource(`<svg xmlns="http://www.w3.org/2000/svg" width="50%" height="25%">
      <path stroke="red" fill="none" d="M5 10L50 15L30"/>
      <rect x="5" y="5" width="24" height="12"/>
    </svg>`);
    cy.contains('600 × 375 mm').should('be.visible');
    cy.contains('Some paths or polygons have invalid coordinates').should('be.visible');
    cy.get('#svgcontent use[data-svg]').should('exist');
  });

  it('keeps the text guide and rasterizes only the patterned artwork through undo and redo', () => {
    openOffline('svg-preprocessing/worker.mjs');
    importSource(`<svg xmlns="http://www.w3.org/2000/svg" width="160mm" height="105mm" viewBox="0 0 160 105">
      <defs>
        <path id="arch" d="M10 74 Q80 10 150 74"/>
        <pattern id="stripe" width="8" height="8" patternUnits="userSpaceOnUse">
          <rect width="3" height="8"/>
        </pattern>
      </defs>
      <rect x="20" y="8" width="100" height="25" fill="url(#stripe)" stroke="red"/>
      <text font-size="11" font-family="Lobster" text-anchor="middle"><textPath href="#arch" startOffset="50%">Beam Studio</textPath></text>
    </svg>`);
    cy.get('#svgcontent image').should('have.length', 1);
    cy.get('#svgcontent use[data-svg]').should('exist');
    cy.get('[title^="Undo ("]').click();
    cy.get('#svgcontent image,#svgcontent text,#svgcontent use[data-svg]').should('not.exist');
    cy.get('[title^="Redo ("]').click();
    cy.document().should((doc) => {
      const label = doc.querySelector('#svgcontent textPath');

      expect(label?.textContent).to.equal('Beam Studio');
      expect(label?.parentElement?.getAttribute('font-postscript')).to.equal('Lobster-Regular');
      expect(label?.getAttribute('startOffset')).to.equal('50%');
      const guide = doc.getElementById(label?.getAttribute('href')?.slice(1) ?? '');

      expect(guide?.localName).to.equal('path');
      expect(guide?.getAttribute('display')).to.equal('none');
    });
  });
});
