describe('show tutorial', () => {
  const openTutorial = (text: string) => {
    cy.getMenuItem(['Help'], text).click();
  };

  const tourCard = () => cy.get('[role="dialog"][aria-label="Interface Tour"]');

  const checkInterfaceStep = (progress: string, text: string, button = 'Next') => {
    tourCard().should('contain.text', progress).and('contain.text', text);
    tourCard().contains('button', button).click();
  };

  const checkGestureStep = (media: string, description: string, step: string, text: string) => {
    cy.get(media).should('exist');
    cy.get('.description').should('have.text', description);
    cy.get('.step').should('have.text', step);
    cy.get('button.ant-btn').contains(text).click();
  };

  const checkCanvas = () => {
    cy.clickToolBtn('Rectangle');
    cy.get('g#selectorParentGroup').should('have.css', 'cursor', 'crosshair');
    cy.get('svg#svgcontent').trigger('mousedown', 100, 100, { force: true });
    cy.get('svg#svgcontent').trigger('mousemove', 300, 200, { force: true });
    cy.get('svg#svgcontent').trigger('mouseup', { force: true });
    cy.get('g.layer>rect').should('exist');
    cy.get('g.layer>rect')
      .should('have.attr', 'stroke', '#333333')
      .should('have.attr', 'fill', 'none')
      .should('have.attr', 'fill-opacity', '0');
    cy.get('g.layer>rect').invoke('attr', 'x').then(parseInt).should('be.gt', 500);
    cy.get('g.layer>rect').invoke('attr', 'y').then(parseInt).should('be.gt', 500);
    cy.get('g.layer>rect').invoke('attr', 'width').then(parseInt).should('be.gt', 1000);
    cy.get('g.layer>rect').invoke('attr', 'height').then(parseInt).should('be.gt', 500);
  };

  beforeEach(() => {
    cy.landingEditor({
      onBeforeLoad(win) {
        Object.defineProperty(win.navigator, 'maxTouchPoints', { value: 5 });
      },
    });
  });

  it('skip and reopen the interface tour', () => {
    openTutorial('Interface Tour');
    tourCard().should('be.visible');
    tourCard().contains('button', 'Back').should('be.disabled');
    tourCard().contains('button', 'Skip tour').click();
    tourCard().should('not.exist');
    cy.contains('Tour skipped. Restart it from Help > Interface Tour.').should('be.visible');

    openTutorial('Interface Tour');
    tourCard().should('contain.text', 'Use Image to import artwork');
    cy.get('body').type('{esc}');
    tourCard().should('not.exist');
  });

  it('show the interface tour', () => {
    openTutorial('Interface Tour');
    checkInterfaceStep('Step 1 / 4', 'Use Image to import artwork, or add text with the Text tool.');
    checkInterfaceStep('Step 2 / 4', 'Put objects that use the same laser settings on one layer.');
    tourCard().should('contain.text', 'Step 3 / 4');
    tourCard().contains('button', 'Back').click();
    checkInterfaceStep('Step 2 / 4', 'Put objects that use the same laser settings on one layer.');
    checkInterfaceStep(
      'Step 3 / 4',
      'Preview shows the 3D result. Choose Paths to check the toolpath and estimated time.',
    );
    checkInterfaceStep('Step 4 / 4', 'Watch a FLUX 101 lesson or ask Beamy a question.', 'Done');
    tourCard().should('not.exist');
    // the tour created nothing on the canvas
    cy.get('g.layer>rect').should('not.exist');
    checkCanvas();
  });

  it('close and reopen gesture introduction', () => {
    openTutorial('Touch Gestures');
    cy.contains('Scroll the canvas with two fingers.').should('exist');
    cy.get('.ant-modal-close-icon').should('be.visible');
    cy.get('.ant-modal-close-icon').click();
    cy.contains('Scroll the canvas with two fingers.').should('not.exist');

    openTutorial('Touch Gestures');
    cy.contains('Scroll the canvas with two fingers.').should('exist');
  });

  it('show gesture introduction', () => {
    openTutorial('Touch Gestures');
    checkGestureStep('.media-container > img', 'Scroll the canvas with two fingers.', '1/5', 'Next');
    checkGestureStep('.media-container > img', 'Pinch with two fingers to zoom in/out the canvas.', '2/5', 'Next');
    checkGestureStep('video', 'Tap to select the object.', '3/5', 'Next');
    checkGestureStep('video', 'Drag to select the multiple objects.', '4/5', 'Next');
    checkGestureStep('video', 'Press and hold to open the context menu.', '5/5', 'Done');
    cy.get('.media-tutorial').should('not.exist');
    checkCanvas();
  });
});
