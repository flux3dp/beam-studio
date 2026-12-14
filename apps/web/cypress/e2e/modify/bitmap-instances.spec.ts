// These assertions cross the SVG editor, the bitmap actions and the .beam reader.
// The original image block matters even when the rendered thumbnail looks correct.
const instances = '#svgcontent g.layer use[data-bitmap="1"]';
const sourceImage = '#svg_defs symbol[data-bitmap="1"] > image';

type BitmapCanvas = {
  getImageSource: () => Promise<Record<string, ArrayBuffer>>;
  getSvgString: (opts: { keepEditing: boolean }) => string;
};

const checkSnapshot = (count: number) => {
  cy.get(instances).should('have.length', count);
  cy.get(sourceImage).should('have.length', 1).and('have.attr', 'origImage');
  cy.window().then(async (win) => {
    const { svgCanvas } = win as unknown as { svgCanvas: BitmapCanvas };
    const snapshot = new DOMParser().parseFromString(svgCanvas.getSvgString({ keepEditing: true }), 'image/svg+xml');
    const sources = await svgCanvas.getImageSource();
    const original = snapshot.querySelector('symbol[data-bitmap="1"] image')!;

    expect(snapshot.querySelectorAll('image')).to.have.length(1);
    expect(Object.keys(sources)).to.deep.eq([original.id]);
    expect(sources[original.id].byteLength).to.be.greaterThan(0);
    const copies = snapshot.querySelectorAll('use[data-bitmap="1"]');
    expect(copies).to.have.length(count);
    copies.forEach((copy) => {
      expect(copy.getAttribute('xlink:href')).to.eq(`#${original.parentElement!.id}`);
      expect(copy.hasAttribute('origImage')).to.eq(false);
    });
  });
};

const duplicate = () => {
  // The first-edit prompt can cover the resized bitmap. Duplicate the selection via the Edit menu.
  cy.getMenuItem(['Edit'], 'Duplicate').click();
  cy.get(instances).should('have.length', 2);
};

describe('bitmap instances', () => {
  beforeEach(() => {
    cy.landingEditor();
    cy.uploadImage('flux.png');
    cy.showPanel('objects');
    cy.get('#w_size').clear().type('40{enter}');
    cy.get('#svg_1').should('have.attr', 'width', '400');
  });

  it('keeps sharing on resize and cancelled crop, then detaches just the inverted copy in one undo step', () => {
    duplicate();
    cy.get('#w_size').clear().type('48{enter}');
    cy.get('#svg_1').should('have.attr', 'width', '400');
    cy.get(instances).not('#svg_1').should('have.attr', 'width', '480');
    cy.get('#crop').click();
    cy.get('.point-se').should('be.visible');
    cy.contains('button', 'Cancel').click();
    cy.get('.point-se').should('not.exist');
    checkSnapshot(2);

    cy.get(sourceImage).then(($source) => {
      const original = $source.attr('origImage');
      cy.get('#invert').click();
      cy.waitForImageProcessing();
      cy.get('#svgcontent g.layer image').should('have.attr', 'origImage').and('not.eq', original);
      cy.get(instances).should('have.length', 1).and('have.id', 'svg_1');
      cy.get(sourceImage).should('have.attr', 'origImage', original);
      cy.get('[title^="Undo ("]').click();
      checkSnapshot(2);
      cy.get('[title^="Redo ("]').click();
      cy.get('#svgcontent g.layer image').should('have.attr', 'width', '480');
      cy.get(sourceImage).should('have.attr', 'origImage', original);
    });
  });

  it('preserves numeric-looking IDs and labels in both draft and explicit saves', () => {
    duplicate();
    cy.window().then(async (win) => {
      const { svgCanvas } = win as unknown as { svgCanvas: BitmapCanvas };
      const pixels = win.document.querySelector(sourceImage)!;

      pixels.parentElement!.id = '0007';
      pixels.id = '00101';
      win.document.querySelectorAll(instances).forEach((copy, index) => {
        copy.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', '#0007');
        copy.setAttribute('data-object-name', index ? 'pointer-events sample' : '003');
      });
      for (const keepEditing of [true, false]) {
        const snapshot = new DOMParser().parseFromString(svgCanvas.getSvgString({ keepEditing }), 'image/svg+xml');
        const original = snapshot.querySelector('symbol[data-bitmap="1"] image')!;

        expect(original.id).to.eq('00101');
        expect(original.parentElement!.id).to.eq('0007');
        expect(snapshot.querySelectorAll('use[data-bitmap="1"]')).to.have.length(2);
        snapshot.querySelectorAll('use[data-bitmap="1"]').forEach((copy, index) => {
          expect(copy.getAttribute('xlink:href')).to.eq('#0007');
          expect(copy.getAttribute('data-object-name')).to.eq(index ? 'pointer-events sample' : '003');
        });
      }
      expect(Object.keys(await svgCanvas.getImageSource())).to.deep.eq(['00101']);
    });
  });

  it('reopens the downloaded file with its original source and can delete the first placement', () => {
    const path = 'cypress/downloads/bitmap-instances.beam';
    cy.task('deleteFile', path, { log: false });
    duplicate();
    checkSnapshot(2);
    cy.get('button[data-tool="save"]').click();
    // The modal selects the entire name at the end of its opening animation.
    cy.get('.ant-modal input').should('be.focused').clear().type('bitmap-instances{enter}');
    cy.readFile(path, null).should((bytes) => {
      expect(bytes.length).to.be.greaterThan(0);
    });

    cy.landingEditor();
    cy.get('input[data-file-input="import_image"]').first().selectFile(path, { force: true });
    checkSnapshot(2);
    cy.get('#svg_1').click({ force: true });
    cy.get('button[data-tool="delete"]').click();
    cy.get('#svg_1').should('not.exist');
    checkSnapshot(1);
    cy.get(instances).should(($remaining) => {
      expect(($remaining[0] as unknown as SVGUseElement).getBBox().width).to.be.closeTo(400, 0.1);
    });
  });
});
