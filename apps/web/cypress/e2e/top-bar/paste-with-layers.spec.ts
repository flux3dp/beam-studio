/// <reference lib="dom.iterable" />

describe('Paste with Layers', () => {
  const preview = '[data-testid="paste-layers-preview"]';
  const target = '#svgcontent > g.layer[data-canvas-id]';
  const edit = (name: string) => cy.getMenuItem(['Edit'], name).click();

  const copyToNewCanvas = () => {
    const modifier = Cypress.platform === 'darwin' ? 'meta' : 'ctrl';

    cy.get('body').type(`{${modifier}}a`);
    cy.get('body').type(`{${modifier}}c`);
    cy.get('button[aria-label^="Choose canvas:"]').click();
    cy.get('button[aria-label="New Canvas"]:visible').click();
    cy.get(target).should('have.length', 1);
  };

  beforeEach(() => {
    // Always render the actual bundled face. The Google Fonts network may be offline.
    cy.intercept('GET', 'https://fonts.googleapis.com/css2**', {
      body: '',
      headers: { 'content-type': 'text/css' },
    });
    cy.landingEditor({
      onBeforeLoad(win) {
        const key = 'beambox-preference';
        const prefs = JSON.parse(win.localStorage.getItem(key) || '{}');

        win.localStorage.setItem(
          'default-font',
          JSON.stringify({ family: 'Lobster', postscriptName: 'Lobster-Regular', style: 'Regular' }),
        );
        win.localStorage.setItem(key, JSON.stringify({ ...prefs, model: 'fbm1' }));
      },
    });
    cy.clickToolBtn('Rectangle');
    cy.get('#svgcontent').trigger('mousedown', 100, 100, { force: true, which: 1 });
    cy.get('#svgcontent').trigger('mousemove', 320, 260, { force: true, which: 1 });
    cy.get('#svgcontent').trigger('mouseup', { force: true });
    cy.get('#svgcontent g.layer > rect').should('have.length', 1);
  });

  it('previews and cancels, then pastes a frame and editable text in one undoable step', () => {
    cy.get('#add-layer-button').click({ force: true });
    cy.get('#power-input').clear().type('12{enter}');
    cy.get('#speed-input').clear().type('45{enter}');
    cy.get('#repeat').clear().type('3{enter}');
    cy.document().then(async (doc) => {
      const font = new FontFace('Lobster', `url(${doc.location.origin}/assets/fonts/Lobster-Regular.ttf)`);

      doc.fonts.add(await font.load());
    });
    cy.clickToolBtn('Text');
    cy.get('#svgcontent').realClick({ x: 160, y: 180 });
    cy.inputText('Nia');
    cy.get('#svgcontent g.layer text').should('contain.text', 'Nia');
    cy.clickToolBtn('Cursor');
    cy.get('#svgcontent').realClick({ x: 360, y: 300 });
    copyToNewCanvas();
    edit('Paste with Layers');
    cy.get(preview)
      .should('contain.text', 'Canvas 1')
      .and('contain.text', 'Canvas 2')
      .and('contain.text', 'Layer 1 copy');
    cy.get(preview).find('li').first().should('contain.text', 'Nia').find('summary').click();
    cy.get(preview).find('details[open]').should('contain.text', '12%').and('contain.text', '45 mm/s');
    cy.contains('.ant-modal button', 'Cancel').click();
    cy.get(preview).should('not.exist');
    cy.get(target).should('have.length', 1);
    edit('Paste with Layers');
    cy.get('.ant-modal .ant-btn-primary').should('contain.text', '(2)').click();
    cy.get(target).should('have.length', 3);
    cy.get('#svgcontent > [data-tempgroup] > text').should('contain.text', 'Nia');
    cy.get('#svgcontent').realClick({ x: 360, y: 300 });
    cy.get(target).first().should('have.attr', 'data-strength', '15');
    cy.get(target).first().find('rect, text').should('not.exist');
    cy.get(target).eq(1).should('have.attr', 'data-layer-verbal-name', 'Layer 1 copy');
    cy.get(target).eq(1).find('rect').should('have.length', 1);
    cy.get(target).last().find('text > tspan').should('have.text', 'Nia');
    cy.get('#svgcontent > g.layer:not([data-canvas-id])').then((sources) => {
      cy.get(target).then((layers) => {
        for (const attr of ['data-strength', 'data-speed', 'data-repeat', 'data-dpi', 'data-color']) {
          expect(layers[2].getAttribute(attr), attr).to.equal(sources[1].getAttribute(attr));
        }

        for (const [i, tag] of ['rect', 'text'].entries()) {
          const original = sources[i].querySelector(tag)!;
          const pasted = layers[i + 1].querySelector(tag)!;

          expect(pasted.id).not.to.equal(original.id);
          for (const attr of ['x', 'y', 'width', 'height', 'transform']) {
            expect(pasted.getAttribute(attr), attr).to.equal(original.getAttribute(attr));
          }
        }
      });
    });
    edit('Undo');
    cy.get(target).should('have.length', 1);
    edit('Redo');
    cy.get(target).should('have.length', 3);
    cy.get('#svgcontent text').should('have.length', 2);
  });

  it('keeps single-layer copy available after Escape and leaves Paste in Place unchanged', () => {
    copyToNewCanvas();
    edit('Paste with Layers');
    cy.get(preview).should('be.visible');
    cy.get('.ant-modal-title span').should('have.focus').type('{esc}');
    cy.get(preview).should('not.exist');
    cy.get(target).should('have.length', 1);
    edit('Paste in Place');
    cy.get(target).should('have.length', 1).find('rect').should('have.length', 1);
    edit('Paste with Layers');
    cy.get('.ant-modal .ant-btn-primary').should('contain.text', '(1)').click();
    cy.get(target).should('have.length', 2).find('rect').should('have.length', 2);
  });
});
