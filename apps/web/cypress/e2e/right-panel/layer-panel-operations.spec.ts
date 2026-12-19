const layerListClassPrefix =
  '_-_-packages-core-src-web-app-components-beambox-RightPanel-LayerPanel-LayerList-module__';
const addLayerBtnPrefix = '_-_-packages-core-src-web-app-components-beambox-RightPanel-AddLayerButton-module__btn';
const layerColorPickerPrefix = '_-_-packages-core-src-web-app-widgets-ColorPicker-module__';

describe('manipulate layers (operations)', () => {
  beforeEach(() => {
    cy.landingEditor();
  });

  it('duplicate the layer', () => {
    cy.get(`div[class*="${layerListClassPrefix}item"]`).rightclick();
    cy.get('.ant-dropdown')
      .should('be.visible')
      .within(() => {
        cy.contains('.ant-dropdown-menu-item', 'Duplicate').click({ force: true });
      });
    cy.get(`div[class*="${layerListClassPrefix}item"]`).should('have.length', 2);
    cy.get(`div[class*="${layerListClassPrefix}item"]`)
      .eq(0)
      .find('[id^="layerdoubleclick-"]')
      .should('have.text', 'Layer 1 copy');
    cy.get(`div[class*="${layerColorPickerPrefix}color"]`).should('have.attr', 'style', 'background: rgb(51, 51, 51);');
  });

  it('keeps nested group members on their copy when ungrouped', () => {
    cy.get('#svgcontent > g.layer').then(($layer) => {
      $layer[0].insertAdjacentHTML(
        'beforeend',
        '<g id="outer"><g id="inner" data-original-layer="Layer 1"><rect id="part" width="30" height="90" data-original-layer="Layer 1"/></g></g>',
      );
    });
    cy.findByTestId('Layer 1').rightclick();
    cy.contains('.ant-dropdown-menu-item', 'Duplicate').click();
    cy.findByTestId('Layer 1 copy').should('exist');
    cy.get('#svgcontent > g.layer rect').should('have.length', 2);
    cy.get('#part').should('have.attr', 'data-original-layer', 'Layer 1');
    cy.get('#svgcontent > g.layer rect:not(#part)').should('not.have.attr', 'data-original-layer');
    cy.get('#svgcontent > g.layer rect:not(#part)').parent().should('not.have.attr', 'data-original-layer');
  });

  it('cancels a layer drag when it ends without a drop', () => {
    cy.get(`button[class*="${addLayerBtnPrefix}"]`).click();
    cy.findByTestId('Layer 2').trigger('dragstart');
    cy.get(`div[class*="${layerListClassPrefix}drag-sensor-area"][data-index="0"]`).trigger('dragenter');
    cy.findByTestId('Layer 2').trigger('dragend');
    cy.get(`div[class*="${layerListClassPrefix}item"]`)
      .first()
      .find('[id^="layerdoubleclick-"]')
      .should('have.text', 'Layer 2');
  });

  it('drag the layer ', () => {
    cy.get(`button[class*="${addLayerBtnPrefix}"]`).click({ force: true });
    cy.get(`div[class*="${layerListClassPrefix}item"][data-testid="Layer 2"]`).trigger('dragstart');
    cy.get(`div[class*="${layerListClassPrefix}drag-sensor-area"][data-index="0"]`)
      .trigger('dragenter')
      .trigger('drop');
    cy.get(`div[class*="${layerListClassPrefix}item"][data-testid="Layer 2"]`).trigger('dragend');
    cy.get(`div[class*="${layerListClassPrefix}item"]`)
      .eq(1)
      .find('[id^="layerdoubleclick-"]')
      .should('have.text', 'Layer 2');
  });

  it('lock the layer ', () => {
    cy.get(`div[class*="${layerListClassPrefix}item"]`).eq(0).rightclick();
    cy.get('.ant-dropdown')
      .should('be.visible')
      .within(() => {
        cy.contains('.ant-dropdown-menu-item', 'Lock').click({ force: true });
      });
    cy.get('#layerlock-0 > img').should('have.css', 'display', 'block');
    cy.get('#layerlock-0 > img').should('be.visible');
    cy.clickToolBtn('Rectangle');
    cy.get('svg#svgcontent').trigger('mousedown', 200, 200, { force: true });
    cy.get('svg#svgcontent').trigger('mousemove', 300, 300, { force: true });
    cy.get('svg#svgcontent').trigger('mouseup', { force: true });
    cy.get('g.layer').should('have.attr', 'data-lock', 'true');
    cy.get('g.layer > rect').should('not.exist');
    cy.clickToolBtn('Cursor');
    cy.get('svg#svgcontent').trigger('mousedown', -10, -10, { force: true });
    cy.get('svg#svgcontent').trigger('mousemove', 400, 400, { force: true });
    cy.get('svg#svgcontent').trigger('mouseup', { force: true });
    cy.getElementTitle().should('not.exist');
  });

  it('hide the layer ', () => {
    cy.clickToolBtn('Rectangle');
    cy.get('svg#svgcontent').trigger('mousedown', 200, 200, { force: true });
    cy.get('svg#svgcontent').trigger('mousemove', 300, 300, { force: true });
    cy.get('svg#svgcontent').trigger('mouseup', { force: true });
    cy.showPanel('layers');
    cy.get('#layervis-0').click();
    cy.get('#svg_1').should('be.hidden');
  });

  it('merge all layer', () => {
    for (let n = 0; n < 9; n += 1) {
      cy.get(`button[class*="${addLayerBtnPrefix}"]`).click({ force: true });
    }
    cy.get(`div[class*="${layerListClassPrefix}item"]`).should('have.length', 10);
    cy.get(`div[class*="${layerListClassPrefix}item"]`).eq(0).rightclick();
    cy.get('.ant-dropdown')
      .should('be.visible')
      .within(() => {
        cy.contains('.ant-dropdown-menu-item', 'Merge All').click({ force: true });
      });
    cy.get(`div[class*="${layerListClassPrefix}item"]`).should('have.length', 1);
    cy.get(`div[class*="${layerListClassPrefix}item"]`)
      .eq(0)
      .find('[id^="layerdoubleclick-"]')
      .should('have.text', 'Layer 1');
  });

  it('merge down one layer', () => {
    cy.get(`button[class*="${addLayerBtnPrefix}"]`).click({ force: true });
    cy.get(`div[class*="${layerListClassPrefix}item"]`).should('have.length', 2);
    cy.get(`div[class*="${layerListClassPrefix}item"]`).eq(0).scrollIntoView();
    cy.get(`div[class*="${layerListClassPrefix}item"]`).eq(0).rightclick();
    cy.get('.ant-dropdown')
      .should('be.visible')
      .within(() => {
        cy.contains('.ant-dropdown-menu-item', 'Merge Down').click({ force: true });
      });
    cy.get(`div[class*="${layerListClassPrefix}item"]`).should('have.length', 1);
    cy.get(`div[class*="${layerListClassPrefix}item"]`)
      .eq(0)
      .find('[id^="layerdoubleclick-"]')
      .should('have.text', 'Layer 1');
  });

  it('merge the layer selected', () => {
    for (let n = 0; n < 3; n += 1) {
      cy.get(`button[class*="${addLayerBtnPrefix}"]`).click({ force: true });
    }
    cy.get(`div[class*="${layerListClassPrefix}item"]`).should('have.length', 4);
    cy.get(`div[class*="${layerListClassPrefix}item"]`)
      .eq(0)
      .find('[id^="layerdoubleclick-"]')
      .should('have.text', 'Layer 4');
    cy.get(`div[class*="${layerListClassPrefix}item"]`).eq(0).click();
    // Ctrl/Cmd + click to multi-select (use both modifiers to cover all platforms)
    cy.get(`div[class*="${layerListClassPrefix}item"]`).eq(1).click({ metaKey: true, ctrlKey: true });
    // Wait for both layers to be selected before opening context menu
    cy.get(`div[class*="${layerListClassPrefix}item"][class*="${layerListClassPrefix}selected"]`).should(
      'have.length',
      2,
    );
    cy.get(`div[class*="${layerListClassPrefix}item"]`).eq(1).rightclick();
    // Wait for dropdown to be visible, then find and click the menu item
    cy.get('.ant-dropdown')
      .should('be.visible')
      .then(($dropdown) => {
        cy.wrap($dropdown).within(() => {
          cy.contains('.ant-dropdown-menu-item', 'Merge Selected Layers')
            .should('not.have.class', 'ant-dropdown-menu-item-disabled')
            .click({ force: true });
        });
      });
    cy.get(`div[class*="${layerListClassPrefix}item"]`).should('have.length', 3);
    cy.get(`div[class*="${layerListClassPrefix}item"]`)
      .eq(0)
      .find('[id^="layerdoubleclick-"]')
      .should('have.text', 'Layer 3');
    cy.get(`div[class*="${layerListClassPrefix}item"]`)
      .eq(1)
      .find('[id^="layerdoubleclick-"]')
      .should('have.text', 'Layer 2');
    cy.get(`div[class*="${layerColorPickerPrefix}color"]`).should(
      'have.attr',
      'style',
      'background: rgb(215, 26, 41);',
    );
  });
});

export {};
