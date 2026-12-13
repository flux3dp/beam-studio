describe('Layered generators', () => {
  const search = 'input[aria-label="Search tools or projects"]';
  const submit = '.ant-modal-footer .ant-btn-primary';
  const kit = '#svgcontent g.layer[data-recipe-kit]';

  beforeEach(function () {
    cy.landingEditor({
      onBeforeLoad(win) {
        win.localStorage.setItem('host', '127.0.0.1');
        win.localStorage.setItem('port', '1');
      },
    });
    cy.document().then((doc) => {
      if (!doc.createElement('canvas').getContext('webgl2')) this.skip();
    });
    cy.clickToolBtn('Generator', false);
  });

  const inspect = (count: number) => {
    cy.get('#topbar-path-preview').click();
    cy.get('#preview-assembly', { timeout: 30000 }).click();
    cy.get('#assembly-lab [data-instance]', { timeout: 30000 }).should('have.length', count);
    cy.get('#assembly-fit-status', { timeout: 30000 }).should('have.text', 'No interference');
  };

  it('previews distinct scenes, preserves dimensions and keeps a custom prompt when changing the sheet count', () => {
    cy.contains('.ant-segmented-item', 'By project').click();
    cy.get('[data-special] img').should(($icons) => {
      expect($icons).to.have.length(2);
      for (const icon of $icons.toArray()) expect((icon as HTMLImageElement).naturalWidth).to.be.greaterThan(0);
    });
    cy.get('[data-special="layered-cutting"]').click();
    const preview = '[data-generator-project="layered-cutting"] svg[role="img"] path';

    cy.get('#layered-width').type('{selectall}164');
    cy.get(preview).should('have.length', 5);
    cy.get(preview)
      .last()
      .invoke('attr', 'd')
      .then((river) => {
        cy.contains('button', 'Lighthouse').click();
        cy.get('#layered-width').should('have.value', '164');
        cy.get(preview).should('have.length', 5).last().should('not.have.attr', 'd', river);
      });
    cy.contains('.ant-segmented-item', 'AI image').click();
    cy.contains('button', 'Garden').click();
    cy.contains('summary', 'Full prompt').click();
    cy.get('#layered-prompt').should('be.enabled');
    cy.get('#layered-prompt').invoke('val').should('contain', 'fern garden');
    cy.get(submit).should('be.disabled');
    cy.get('#layered-prompt').clear().type('Silhouette on a hill');
    cy.get('#layered-count').contains('6').click();
    cy.get('#layered-prompt').should('have.value', 'Silhouette on a hill');
    cy.contains('.ant-segmented-item', 'Examples').click();
    cy.contains('button', 'Lighthouse').should('have.attr', 'aria-pressed', 'true');
    cy.get(preview).should('have.length', 6);
    cy.get(submit).should('be.enabled').click();
    cy.get(kit).should('have.length', 6);
    inspect(6);
  });

  it('inspects individual cuts, prevents invalid imports and assembles the hidden sheets', () => {
    cy.get(search).type('layered cutting{enter}');
    const group = '[data-generator-project="layered-cutting"]';

    cy.get(group + ' svg[role="img"] path').should('have.length', 5);
    cy.get(group + ' button[aria-label="Sheet 3/5"]').click();
    cy.get(group + ' svg[role="img"] path')
      .should('have.length', 1)
      .and('have.attr', 'fill', 'none');
    cy.contains('.ant-segmented-item', 'Cut setup').click();
    cy.get('#layered-pin').click().type('{selectall}7').should('have.value', '7');
    cy.get(group + ' [role="alert"]').should('contain.text', '1.5 mm');
    cy.get(submit).should('be.disabled');
    cy.get('#layered-pin').click().type('{selectall}3').should('have.value', '3');
    cy.get(submit).should('be.enabled').click();
    cy.get(kit).should('have.length', 5);
    cy.get(kit + '[display="none"]').should('have.length', 4);
    cy.get('[title^="Undo ("]').click();
    cy.get(kit).should('not.exist');
    cy.get('[title^="Redo ("]').click();
    inspect(5);
  });

  it('guides a custom subject using depth without submitting an image request', () => {
    cy.intercept('POST', '**/api/ai-image/text-to-image', () => {
      throw new Error('Editing a brief should not start a paid job');
    });
    cy.get(search).type('layered cutting{enter}');
    cy.contains('.ant-segmented-item', 'AI image').click();
    cy.contains('[data-generator-project="layered-cutting"] button', 'Custom').click();
    cy.get('#layered-subject').type('山中的一座小屋');
    cy.contains('#layered-form button', 'Eagle').click();
    cy.contains('summary', 'Full prompt').click();
    cy.get('#layered-prompt').invoke('val').should('contain', '山中的一座小屋').and('not.contain', 'winged');
    cy.get('#layered-count').contains('3').click();
    cy.get('#layered-prompt').invoke('val').should('contain', '3 flat fills');
    cy.get('#layered-prompt').clear().type('custom silhouette');
    cy.get('#layered-count').contains('4').click();
    cy.get('#layered-prompt').should('have.value', 'custom silhouette');
    cy.contains('button', 'Restore guide').click();
    cy.get('#layered-prompt').invoke('val').should('contain', '山中的一座小屋').and('contain', '4 flat fills');
    cy.get(submit).should('be.disabled');
  });

  it('keeps the village prompt identical across local frames including an uploaded shape', () => {
    cy.intercept('POST', '**/api/ai-image/text-to-image', () => {
      throw new Error('Frame selection must not generate a new image');
    });
    cy.get(search).type('layered cutting{enter}');
    cy.contains('.ant-segmented-item', 'AI image').click();
    cy.contains('button', 'Village').click();
    cy.contains('summary', 'Full prompt').click();
    cy.get('#layered-prompt')
      .invoke('val')
      .then((prompt) => {
        expect(prompt).to.match(/village.*houses.*bell tower.*steeple/i);
        expect(prompt).not.to.match(/bear|eagle|winged/i);
        for (const shape of ['Bear', 'Eagle', 'Rounded', 'Rectangle']) {
          cy.contains('#layered-form button', shape).click();
          cy.get('#layered-prompt').should('have.value', prompt);
        }
        const upload = (d: string) =>
          cy.get('#layered-form input[type=file]').selectFile(
            {
              contents: Cypress.Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><path d="' + d + '"/></svg>'),
              fileName: 'bear.svg',
              mimeType: 'image/svg+xml',
            },
            { force: true },
          );
        upload('M0 0h80v50h-80Z M10 10h10v10h-10z');
        cy.contains('#layered-form button', 'bear.svg').should('have.attr', 'aria-pressed', 'true');
        cy.get('#layered-form').should('contain.text', 'largest closed contour');
        cy.get('#layered-prompt').should('have.value', prompt);
        upload('M0 0L120 80');
        cy.get('#layered-form [role=alert]').should('contain.text', 'closed vector');
        cy.contains('#layered-form button', 'bear.svg').should('have.attr', 'aria-pressed', 'true');
      });
    cy.contains('.ant-segmented-item', 'Examples').click();
    cy.get('[data-generator-project="layered-cutting"] [role=status]').should('contain.text', '148 × 92.5');
    cy.get(submit).should('be.enabled');
  });

  it('picks an Element perimeter without inserting its source and assembles the resulting kit', () => {
    cy.get(search).type('layered cutting{enter}');
    cy.contains('#layered-form button', 'Canvas').click();
    cy.get('#layered-form').should('contain.text', 'No visible vector');
    cy.contains('#layered-form button', 'Elements').click();
    cy.get('[data-tile-key="basic/icon-heart1"] button').first().click();
    cy.contains('#layered-form button', 'Custom shape').should('have.attr', 'aria-pressed', 'true');
    cy.get('[data-generator-project="layered-cutting"] [role=status]').should('contain.text', '148 × 135.3');
    cy.contains('#layered-form button', 'Elements').click();
    cy.get('[data-tile-key="basic/icon-hexagon"] button').first().click();
    cy.contains('#layered-form button', 'Hexagon').should('have.attr', 'aria-pressed', 'true');
    cy.get('#svgcontent g.layer polygon').should('not.exist');
    cy.get(submit).should('be.enabled').click();
    cy.get(kit).should('have.length', 5);
    inspect(5);
  });

  it('picks a visible canvas object and preserves the original when importing', () => {
    cy.get(search).type('{esc}');
    cy.clickToolBtn('Rectangle');
    cy.get('svg#svgcontent').trigger('mousedown', 100, 100, { force: true });
    cy.get('svg#svgcontent').trigger('mousemove', 400, 300, { force: true });
    cy.get('svg#svgcontent').trigger('mouseup', { force: true });
    cy.get('#svg_1')
      .invoke('attr', 'width')
      .then((original) => {
        cy.clickToolBtn('Generator', false);
        cy.get(search).type('layered cutting{enter}');
        cy.contains('#layered-form button', 'Canvas').click();
        cy.contains('#layered-form button', 'svg_1').click();
        cy.contains('#layered-form button', 'svg_1').should('have.attr', 'aria-pressed', 'true');
        cy.contains('#layered-form button', 'Bear').click();
        cy.contains('#layered-form button', 'svg_1').click();
        cy.get(submit).should('be.enabled').click();
        cy.get(kit).should('have.length', 5);
        cy.get('#svg_1').should('have.attr', 'width', original);
      });
  });

  it('recolors an animal silhouette without retracing and carries the finish into the kit', () => {
    cy.get(search).type('layered cutting{enter}');
    const group = '[data-generator-project="layered-cutting"]';
    const paths = group + ' svg[role="img"] path';

    cy.contains('#layered-form button', 'Rounded').click();
    cy.get('#layered-radius').clear().type('15');
    cy.get(submit).should('be.enabled');
    cy.contains('#layered-form button', 'Bear').click();
    cy.get(submit).should('be.enabled');
    cy.contains('summary', 'Fit artwork').click();
    cy.get('#layered-panX').focus();
    cy.press(Cypress.Keyboard.Keys.RIGHT);
    cy.get('#layered-panX').should('have.value', '1');
    cy.get('#layered-zoom').focus();
    cy.press(Cypress.Keyboard.Keys.LEFT);
    cy.get('#layered-zoom').should('have.value', '99');
    cy.contains('button', 'Reset position').click();
    cy.get('#layered-zoom').should('have.value', '100');
    cy.get('#layered-panX').should('have.value', '0');
    cy.get(submit).should('be.enabled');
    cy.get(paths)
      .should('have.length', 5)
      .last()
      .invoke('attr', 'd')
      .then((cut) => {
        cy.contains('.ant-segmented-item', 'Colors').click();
        cy.get('[role="group"][aria-label="Preview colors"] button').should('have.length', 16);
        cy.contains('button', 'Jade').click();
        cy.contains('button', 'Reverse').click();
        cy.get(group + ' button[aria-label="Sheet 5/5"]').click();
        cy.get(group + ' input[aria-label="Hex color"]')
          .type('{selectall}#ab38cf')
          .blur();
        cy.get(paths).should('have.length', 5).last().should('have.attr', 'd', cut);
        cy.get(paths).last().invoke('attr', 'fill').should('contain', '#ab38cf');
      });
    cy.contains('.ant-segmented-item', 'Cut setup').click();
    cy.get('#layered-pin').should('not.exist');
    cy.contains(group, 'Alignment holes are off').should('exist');
    cy.get(submit).should('be.enabled').click();
    cy.get(kit)
      .should('have.length', 5)
      .should(($sheets) => {
        const records = $sheets.toArray().map((sheet) => JSON.parse(sheet.getAttribute('data-recipe-kit')!));

        expect(records.find((entry) => entry.page === 4).parts[0].color).to.equal('#ab38cf');
      });
    inspect(5);
  });

  it('slices the example in a real worker and recovers all twenty sections', () => {
    cy.get(search).type('STL{enter}');
    cy.get('[data-generator-project="model-slicer"]').should('contain.text', 'Fluted spindle');
    cy.get(submit, { timeout: 30000 }).should('be.enabled').click();
    cy.get(kit).should('exist');
    inspect(20);
  });

  const choose = (field: string, label: string) => {
    const selector = '#project-' + field;

    cy.get('.ant-modal:visible').should('not.have.class', 'ant-zoom-appear-active');
    cy.get(selector).closest('.ant-select').click({ scrollBehavior: 'center' });
    cy.get(selector).should('have.attr', 'aria-expanded', 'true');
    cy.contains('.ant-select-dropdown:visible .ant-select-item-option', label).click({ scrollBehavior: false });
    cy.get(selector).closest('.ant-select').should('contain.text', label);
  };

  it('keeps a reference photo off three printable frame sheets while preserving their poses', () => {
    cy.get(search).type('G15{enter}');
    cy.get('#project-text').should('have.focus');
    choose('layout', 'Photo print');
    choose('back', 'Slide-in');
    choose('separate', 'One per sheet');
    cy.get(submit).should('be.enabled');
    cy.contains('[data-generator-project="G15"] .ant-segmented-item', 'Material').click();
    cy.get('[data-generator-project="G15"] input[type="file"]').selectFile('cypress/fixtures/flux.png', {
      force: true,
    });
    cy.get('[data-plan="G15"] image').should('have.attr', 'width', '1016');
    cy.contains('.ant-segmented-item', 'Sheet 2').click();
    cy.get('[data-plan="G15"] image').should('not.exist');
    cy.get(submit).should('be.enabled').click();
    cy.get(kit).should('have.length', 3);
    cy.get('#svgcontent image').should('not.exist');
    inspect(3);
    cy.get('#topbar-design').click();
    cy.clickToolBtn('Generator', false);
    cy.get(search).type('{selectall}G17{enter}');
    cy.contains('button', 'Use last frame size').click();
    cy.get('#project-phone').should('have.value', '9');
    cy.get('#project-width').should('have.value', '72');
    cy.get('#project-height').should('have.value', '102');
    cy.get(submit).should('be.enabled');
  });

  it('keeps engravings paired with their own sheets and assembles repeated names side by side', () => {
    cy.get(search).type('G08{enter}');
    cy.get('#project-text')
      .should('have.focus')
      .type('{selectall}Mia{enter}Joe{enter}Mia')
      .should('have.value', 'Mia\nJoe\nMia');
    cy.get('#project-perSheet').click().type('{selectall}2');
    cy.get(submit).should('be.enabled');
    cy.contains('[data-generator-project="G08"] .ant-segmented-item', 'Material').click();
    cy.get('[data-plan="G08"] [data-operation="engrave"]').should('have.length', 6);
    cy.contains('.ant-segmented-item', 'Sheet 2').click();
    cy.get('[data-plan="G08"] [data-operation="engrave"]').should('have.length', 3);
    cy.get(submit).should('be.enabled').click();
    cy.get(kit).should('have.length', 2);
    cy.get(kit + '[display="none"]').should('have.length', 1);
    cy.contains('#svgcontent g.layer > title', 'Engrave 2/2').parent().should('have.attr', 'display', 'none');
    cy.get('[title^="Undo ("]').click();
    cy.get('#svgcontent g.layer path').should('not.exist');
    cy.get('[title^="Redo ("]').click();
    inspect(6);
  });

  it('shows a two-piece stand in the read-only assembly view, then places both parts in the lab', () => {
    cy.get(search).type('G17{enter}');
    choose('mode', 'Phone · two pieces');
    cy.get(submit).should('be.enabled');
    cy.contains('[data-generator-project="G17"] .ant-segmented-item', '3D').click();
    cy.get('[data-plan="G17"] canvas').should('be.visible');
    cy.get('[data-plan="G17"] [role="alert"]').should('not.exist');
    cy.get(submit).click();
    inspect(2);
  });

  it('rejects an oversized ruler and imports the dual-scale guide at full size', () => {
    cy.get(search).type('G51{enter}');
    cy.get(submit).should('be.enabled');
    cy.contains('[data-generator-project="G51"] .ant-segmented-item', 'Material').click();
    cy.get('[data-plan="G51"] svg').should('be.visible');
    cy.get('#project-length').click().type('{selectall}600').should('have.value', '600');
    cy.get('[data-generator-project="G51"] [role="alert"]').should('be.visible');
    cy.get(submit).should('be.disabled');
    cy.get('#project-length').click().type('{selectall}150').should('have.value', '150');
    choose('system', 'Both');
    choose('reading', 'Reading guide');
    cy.get('[data-generator-project="G51"]').should('contain.text', '160 × 36 mm');
    cy.get(submit).should('be.enabled').click();
    // The editor temporarily groups the new selection across its two layers.
    cy.get('#svgcontent path[fill="none"]').should('have.length', 2);
    cy.get('#svgcontent path:not([fill="none"])').its('length').should('be.greaterThan', 240);
  });

  it('checks clock thread depth without exporting the sweep guide', () => {
    cy.get(search).type('G21{enter}');
    cy.get('#project-diameter').should('have.focus');
    choose('marks', 'Roman');
    choose('hardware', 'Measured');
    cy.get(submit).should('be.enabled');
    cy.contains('[data-generator-project="G21"] .ant-segmented-item', 'Material').click();
    cy.get('[data-plan="G21"] [data-clock-sweep]').should('exist');
    cy.get('#project-stock').click().type('{selectall}6');
    cy.get('#project-thread').should('have.attr', 'aria-invalid', 'true');
    cy.get(submit).should('be.disabled');
    cy.get('#project-stock').click().type('{selectall}3');
    cy.get('[data-generator-project="G21"]').should('contain.text', '2 mm of thread left');
    cy.contains('.ant-segmented-item', 'Cut paths').click();
    cy.get('[data-plan="G21"] [data-clock-sweep]').should('not.exist');
    cy.get(submit).should('be.enabled').click();
    cy.get('#svgcontent [data-clock-sweep]').should('not.exist');
    cy.get('#svgcontent path[fill="none"]').should('have.length', 2);
  });
});
