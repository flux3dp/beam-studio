export {};

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="40mm" height="20mm" viewBox="0 0 40 20">
  <style>.score { fill:none; stroke:#ff0000; stroke-width:.2 }</style>
  <defs><symbol id="mark" overflow="visible"><path d="M1 2L5 2"/></symbol></defs>
  <g class="score" id="Board"><rect x="1" y="1" width="36" height="16"/></g>
  <g class="score" id="Tag"><path stroke-dasharray="2 1" d="M5 10H35"/><use href="#mark" y="4"/></g>
</svg>`;

const openOffline = (url: string) => {
  const workers: string[] = [];

  cy.landingEditor({
    onBeforeLoad(win) {
      const prefs = JSON.parse(win.localStorage.getItem('beambox-preference') || '{}');

      prefs['svg-preprocessing'] = true;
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
  return workers;
};

const importSource = (source: string) => {
  cy.get('input[data-file-input="import_image"]')
    .first()
    .selectFile(
      { contents: Cypress.Buffer.from(source), fileName: 'board.svg', mimeType: 'image/svg+xml' },
      { force: true },
    );
  cy.contains('.ant-modal-content', 'Choose how to layer the artwork').within(() => {
    cy.contains('By source layer').click();
    cy.contains('button', 'OK').click();
  });
};

describe('Local SVG division and unified Paths', () => {
  it('loads on first use, preserves source layers and history, and plays the estimate without a device', () => {
    const workers = openOffline('svg-preprocessing/worker.mjs');

    cy.get('#topbar-go')
      .should('exist')
      .then(() => expect(workers).to.be.empty);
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
    cy.contains('Some text was traced using fonts on this device.').should('be.visible');
    cy.get('#svgcontent use[data-svg]').should('have.length', 1);
    cy.then(() => expect(workers).to.have.length(1));
    cy.get('[title^="Undo ("]').click();
    cy.get('#svgcontent use[data-svg]').should('not.exist');
  });
});
