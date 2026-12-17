/**
 * Covers the release-test row 圖像編輯「確認圖像編輯的功能是否可正常使用」 — the standalone
 * "Edit Image" (Bitmap Image Editing) full-window panel opened from the object panel's
 * `#imageEditPanel` button (dialog-caller `showImageEditPanel`, component
 * packages/core/src/web/app/components/ImageEditPanel).
 *
 * This window is DISTINCT from the individual object-panel operations exercised in
 * left-panel/image.spec.ts (gradient toggle, replace, grading, crop, invert). The window
 * hosts three tools — Eraser, Magic Wand, Rounded Corner — plus zoom/undo/redo, and on OK
 * rewrites the canvas image's `xlink:href` / `origImage` via handle-finish. All processing is
 * client-side (Konva canvas), so the spec runs everywhere including CI (no FLUXGhost needed).
 */

const TAB = { cornerRadius: 2, eraser: 0, magicWand: 1 } as const;

/** Input scoped to the currently visible tab — Ant keeps inactive panels mounted but hidden. */
const activeInput = () => cy.get('.ant-tabs-tabpane-active .ant-input-number-input');

const uploadAndSelect = () => {
  cy.disableImageDownSampling();
  cy.uploadFile('flux.png', 'image/png');
  cy.waitForImageProcessing();
  cy.get('#svg_1').click({ force: true });
  cy.showPanel('objects');
};

const openImageEditPanel = () => {
  cy.get('#imageEditPanel').click();
  // FullWindowPanel header mounts immediately; the Konva stage <canvas> appears after the
  // 1s init timeout + init progress clears.
  cy.contains('Edit Image', { timeout: 30000 }).should('exist');
  cy.waitForProgress(30000);
  cy.get('.konvajs-content canvas', { timeout: 30000 }).should('exist');
};

/** Switch to one of the three tool tabs by its index and confirm it is active. */
const selectTab = (tab: keyof typeof TAB) => {
  cy.get('.ant-tabs-tab').eq(TAB[tab]).click();
  cy.get('.ant-tabs-tab').eq(TAB[tab]).should('have.class', 'ant-tabs-tab-active');
};

/**
 * Draw across the Konva stage canvas: mousedown -> mousemove -> mouseup records one op.
 *
 * Allow React and Konva to paint the live stroke between pointer events.
 */
const stage = () => cy.get('.konvajs-content').first();

const flushFrame = () =>
  cy.window().then((win) => new Cypress.Promise<void>((resolve) => win.requestAnimationFrame(() => resolve())));

const strokeStage = (from: [number, number], to: [number, number]) => {
  const mid: [number, number] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];

  // Konva binds its native pointer listeners to the `.konvajs-content` div (the canvas child
  // is just the render surface). Fire on the div so the events reach Konva's dispatcher.
  stage().trigger('mousedown', { button: 0, buttons: 1, clientX: from[0], clientY: from[1], force: true });
  flushFrame();
  stage().trigger('mousemove', { button: 0, buttons: 1, clientX: mid[0], clientY: mid[1], force: true });
  stage().trigger('mousemove', { button: 0, buttons: 1, clientX: to[0], clientY: to[1], force: true });
  flushFrame();
  stage().trigger('mouseup', { button: 0, buttons: 0, clientX: to[0], clientY: to[1], force: true });
};

const undoBtn = () => cy.get('[class*="ZoomableTopBar-index-module__top-bar"] button[title^="Undo"]');
const redoBtn = () => cy.get('[class*="ZoomableTopBar-index-module__top-bar"] button[title^="Redo"]');
const okBtn = () => cy.contains('button.ant-btn', 'OK');
const backBtn = () => cy.contains('button', 'Back to Beam Studio');

// The panel is closed once its Konva stage is gone. (Do NOT assert on the text "Edit Image":
// the object panel's own `#imageEditPanel` button carries that same label and reappears after
// the window closes.)
const assertPanelClosed = () => cy.get('.konvajs-content', { timeout: 30000 }).should('not.exist');

const getHref = () => cy.get('#svg_1').invoke('attr', 'xlink:href');

describe('Edit Image panel (bitmap image editing window)', () => {
  beforeEach(() => {
    cy.landingEditor();
  });

  it('opens the window with the three tools and zoom/undo controls', () => {
    uploadAndSelect();
    openImageEditPanel();

    // Three tool tabs: Eraser, Magic Wand, Rounded Corner.
    cy.get('.ant-tabs-tab').should('have.length', 3);
    // Eraser is the default active tool.
    cy.get('.ant-tabs-tab').eq(TAB.eraser).should('have.class', 'ant-tabs-tab-active');
    cy.contains('Eraser').should('exist');
    cy.contains('Brush Size').should('exist');

    // Undo/redo start disabled; OK footer button present.
    undoBtn().should('be.disabled');
    redoBtn().should('be.disabled');
    okBtn().should('exist');

    // Each tool tab reveals its own control.
    selectTab('magicWand');
    cy.contains('Tolerance').should('exist');
    selectTab('cornerRadius');
    cy.contains('Radius').should('exist');
  });

  it('Eraser: drawing a stroke records history (undo/redo become enabled)', () => {
    uploadAndSelect();
    openImageEditPanel();
    selectTab('eraser');

    // Adjust brush size via the input number and assert the value changed.
    activeInput().clear().type('60').blur();
    activeInput().should('have.value', '60');

    // Draw an eraser stroke over the image; this pushes an eraser op to history.
    undoBtn().should('be.disabled');
    strokeStage([850, 350], [950, 420]);
    undoBtn().should('not.be.disabled');

    // Undo removes the stroke and enables redo; redo restores it.
    undoBtn().click();
    undoBtn().should('be.disabled');
    redoBtn().should('not.be.disabled');
    redoBtn().click();
    redoBtn().should('be.disabled');
    undoBtn().should('not.be.disabled');
  });

  it('restores only the selected part of an erasure, including original alpha and wand exclusions', () => {
    // Small enough to display at 1:1. Sample two opaque marks, a transparent
    // gap, a half-transparent stripe and a red wand target on the centre row.
    const bitmap = document.createElement('canvas');
    const context = bitmap.getContext('2d')!;

    bitmap.width = 260;
    bitmap.height = 120;
    context.fillStyle = '#204080';
    context.fillRect(0, 0, 120, 120);
    context.fillStyle = '#20408080';
    context.fillRect(140, 0, 40, 120);
    context.fillStyle = '#ff0000';
    context.fillRect(190, 0, 40, 120);

    const contents = Cypress.Buffer.from(bitmap.toDataURL().split(',')[1], 'base64');
    const sample = (canvas: HTMLCanvasElement) =>
      [50, 110, 130, 160, 210].map((x) => {
        const scale = canvas.width / (canvas.clientWidth || canvas.width);
        const px = Math.floor(canvas.width / 2 + (x - 130) * scale);

        return canvas.getContext('2d')!.getImageData(px, Math.floor(canvas.height / 2), 1, 1).data[3];
      });
    const check = (values: number[]) =>
      stage()
        .find('canvas')
        .first()
        .should(($canvas) => {
          expect(sample($canvas[0] as HTMLCanvasElement)).to.deep.equal(values);
        });
    const draw = (from: number, to = from, dy = 0) => {
      stage().then(($stage) => {
        const { height, left, top, width } = $stage[0].getBoundingClientRect();
        const y = top + height / 2 + dy;

        strokeStage([left + width / 2 + from - 130, y], [left + width / 2 + to - 130, y]);
      });
    };

    cy.get('input[data-file-input="import_image"]')
      .first()
      .selectFile({ contents, fileName: 'restore.png', mimeType: 'image/png' }, { force: true });
    cy.waitForImageProcessing();
    cy.get('#svg_1').click({ force: true });
    cy.showPanel('objects');
    cy.get('#svg_1').invoke('attr', 'origImage').as('beforeRestore', { type: 'static' });
    openImageEditPanel();
    check([255, 255, 0, 128, 255]);
    cy.get('input[name="image-eraser-mode"][value="restore"]').should('be.disabled');
    selectTab('magicWand');
    draw(210);
    check([255, 255, 0, 128, 0]);
    selectTab('eraser');
    activeInput().clear().type('8').blur();
    draw(50);
    check([0, 255, 0, 128, 0]);
    undoBtn().click();
    check([255, 255, 0, 128, 0]);

    // Missing the source, the transparent gap, and the removed wand target
    // must all preserve Redo and leave Restore disabled.
    draw(-20);
    draw(130);
    draw(210);
    cy.get('input[name="image-eraser-mode"][value="restore"]').should('be.disabled');
    redoBtn().should('be.enabled');
    activeInput().clear().type('50').blur();
    draw(50, 210);
    check([0, 0, 0, 0, 0]);
    cy.contains('label', 'Restore').click();
    activeInput().should('have.value', '36');
    draw(110, 210);
    check([0, 255, 0, 128, 0]);
    undoBtn().click();
    check([0, 0, 0, 0, 0]);
    draw(110, 110, -48);
    cy.contains('Nothing erased here to restore.').should('be.visible');
    redoBtn().click();
    check([0, 255, 0, 128, 0]);
    okBtn().click();
    assertPanelClosed();
    cy.get('#svg_1').then(async ($image) => {
      const image = $image[0].ownerDocument.createElement('img');

      image.src = $image.attr('origImage')!;
      await image.decode();
      context.clearRect(0, 0, 260, 120);
      context.drawImage(image, 0, 0);
      expect(sample(bitmap)).to.deep.equal([0, 255, 0, 128, 0]);
    });
    cy.get('[title^="Undo ("]').click();
    cy.get('#svg_1').should(function ($image) {
      expect($image.attr('origImage')).to.equal(this.beforeRestore);
    });
  });

  it('Magic Wand: only visible pixels form a region, and previewing exclusions does not change history', () => {
    // Three islands of the same colour, with a transparent gap between each pair.
    const bitmap = document.createElement('canvas');

    bitmap.width = 240;
    bitmap.height = 120;
    const ctx = bitmap.getContext('2d')!;

    ctx.fillStyle = '#173f67';
    for (const x of [0, 90, 180]) ctx.fillRect(x, 0, 60, 120);

    const contents = Cypress.Buffer.from(bitmap.toDataURL().split(',')[1], 'base64');

    cy.get('input[data-file-input="import_image"]')
      .first()
      .selectFile({ contents, fileName: 'regions.png', mimeType: 'image/png' }, { force: true });
    cy.waitForImageProcessing();
    cy.get('#svg_1').click({ force: true });
    cy.showPanel('objects');
    openImageEditPanel();
    selectTab('magicWand');
    activeInput().clear().type('80').blur();
    activeInput().should('have.value', '80');

    const clickAt = (x: number) => {
      stage().then(($stage) => {
        const bounds = $stage[0].getBoundingClientRect();
        const point: [number, number] = [bounds.left + bounds.width / 2 + x, bounds.top + bounds.height / 2];

        strokeStage(point, point);
      });
    };
    const assertPixels = (...expected: number[]) => {
      stage()
        .find('canvas')
        .first()
        .should(($canvas) => {
          const canvas = $canvas[0] as HTMLCanvasElement;
          const scale = canvas.width / canvas.clientWidth;
          const alpha = [-90, -45, 0, 90].map(
            (x) => canvas.getContext('2d')!.getImageData(canvas.width / 2 + x * scale, canvas.height / 2, 1, 1).data[3],
          );

          expect(alpha).to.deep.equal(expected);
        });
    };

    assertPixels(255, 0, 255, 255);
    clickAt(-45);
    undoBtn().should('be.disabled');
    clickAt(-90);
    assertPixels(0, 0, 255, 255);
    undoBtn().should('not.be.disabled').click();
    assertPixels(255, 0, 255, 255);

    cy.get('#wand-preview').click();
    cy.contains('#wand-scope label', 'All matches').click();
    clickAt(-90);
    cy.get('#wand-apply').should('be.disabled');
    clickAt(90);
    cy.get('#wand-apply').should('contain', '2').and('not.be.disabled');
    assertPixels(255, 0, 255, 255);
    cy.get('#wand-cancel').click();
    undoBtn().should('be.disabled');
    assertPixels(255, 0, 255, 255);

    cy.get('#wand-preview').click();
    cy.contains('#wand-scope label', 'All matches').click();
    clickAt(-90);
    clickAt(90);
    cy.get('#wand-apply').should('contain', '2').click();
    assertPixels(0, 0, 0, 255);
    undoBtn().click();
    assertPixels(255, 0, 255, 255);
  });

  it('Rounded Corner: changing radius records history and can be undone', () => {
    uploadAndSelect();
    openImageEditPanel();
    selectTab('cornerRadius');

    // Set a rounded-corner radius; onBlur commits it to history.
    undoBtn().should('be.disabled');
    activeInput().clear().type('40').blur();
    activeInput().should('have.value', '40');
    undoBtn().should('not.be.disabled');

    // Undo restores radius 0.
    undoBtn().click();
    activeInput().should('have.value', '0');
    undoBtn().should('be.disabled');
  });

  it('applying (OK) rewrites the canvas image href', () => {
    uploadAndSelect();

    getHref().then((before) => {
      openImageEditPanel();
      selectTab('cornerRadius');

      // Make a meaningful edit.
      activeInput().clear().type('50').blur();
      undoBtn().should('not.be.disabled');

      // Apply.
      okBtn().click();
      cy.waitForProgress(30000);
      assertPanelClosed();
      cy.waitForImageProcessing();

      // The image element still exists and its href payload changed.
      cy.get('#svg_1').should('exist');
      getHref().should((after) => {
        expect(after).to.be.a('string');
        expect(after).not.to.equal(before);
      });
    });
  });

  it('cancelling (Back) leaves the canvas image unchanged', () => {
    uploadAndSelect();

    getHref().then((before) => {
      openImageEditPanel();
      selectTab('cornerRadius');

      // Make an edit but do NOT apply.
      activeInput().clear().type('50').blur();
      undoBtn().should('not.be.disabled');

      // Leave via the back button (cancel path).
      backBtn().click();
      cy.contains('button', 'Discard').click();
      assertPanelClosed();

      // Href is untouched.
      getHref().should('equal', before);
    });
  });
});
