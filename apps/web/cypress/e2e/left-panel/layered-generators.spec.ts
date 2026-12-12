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

  it('inspects individual cuts, prevents invalid imports and assembles the hidden sheets', () => {
    cy.get(search).type('layered cutting{enter}');
    const group = '[data-generator-project="layered-cutting"]';

    cy.get(group + ' svg[role="img"] path').should('have.length', 5);
    cy.get(group + ' button[aria-label="Sheet 3/5"]').click();
    cy.get(group + ' svg[role="img"] path')
      .should('have.length', 1)
      .and('have.attr', 'fill', 'none');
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
    cy.contains('.ant-segmented-item', 'Assembly').click();
    cy.get('[data-plan="G17"] canvas').should('be.visible');
    cy.get('[data-plan="G17"] [role="alert"]').should('not.exist');
    cy.get(submit).click();
    inspect(2);
  });

  it('rejects an oversized ruler and imports the dual-scale guide at full size', () => {
    cy.get(search).type('G51{enter}');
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
