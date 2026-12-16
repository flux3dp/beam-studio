import { md5 } from './utils';

// A hash-only visit can reuse the previous editor. Reload with the preference
// already persisted so both viewports exercise the same original pixel data.
export const openFullResolutionEditor = () => {
  cy.landingEditor();
  cy.disableImageDownSampling();
  cy.reload();
  cy.get('#topbar-go', { timeout: 30000 }).should('be.visible');
  cy.window().its('svgCanvas').should('exist');
};

export const assertExteriorContours = (mobile = false) => {
  cy.get('input[data-file-input="import_image"]').then(($input) => {
    const canvas = document.createElement('canvas');

    canvas.width = 200;
    canvas.height = 100;
    const ctx = canvas.getContext('2d')!;

    ctx.fillRect(10, 10, 80, 80);
    ctx.clearRect(20, 20, 60, 60);
    ctx.fillRect(40, 40, 20, 20);
    ctx.fillRect(130, 20, 50, 50);

    const bytes = Cypress.Buffer.from(canvas.toDataURL().split(',')[1], 'base64');

    cy.wrap($input)
      .first()
      .selectFile({ contents: bytes, fileName: 'ring.png', mimeType: 'image/png' }, { force: true });
  });
  cy.get('#svgcontent g.layer > image').should('have.length', 1);
  if (!mobile) cy.showPanel('objects');
  cy.get('#potrace').click({ force: mobile });
  cy.get('#svgcontent g.layer > image + path').should(($path) => {
    const d = $path.attr('d')!;

    expect(d.match(/M/g)).to.have.length(2);
    expect(d.match(/Z/g)).to.have.length(2);
    const ink = new Path2D(d);
    const ctx = document.createElement('canvas').getContext('2d')!;

    expect(ctx.isPointInPath(ink, 30, 30, 'evenodd')).to.equal(true);
    expect(ctx.isPointInPath(ink, 100, 30, 'evenodd')).to.equal(false);
    expect(ctx.isPointInPath(ink, 155, 35, 'evenodd')).to.equal(true);
  });
};

const hashes = {
  brightness: 'd78e1a3526ebbb0696c197bea8a94238',
  grading: '3c43c5b5ec5a8f24d2eb35a508d4b85d',
  invert: 'de1073c40f0c095297d9d87af6b74dc3',
  replaceImage: 'e59a96bc7ce83dc615a14b503e080d22',
  tracePath: '9c6e096c1a33a5b6695317a14ef9324d',
  withGradient: 'ab08bb3b784e10e362dd1cc108f97c36',
  withoutGradient: '44c7aef7101817040441dc40638417b9',
};

export const assertImageHash = (selector: string, operation: keyof typeof hashes) => {
  const attribute = operation === 'tracePath' ? 'd' : 'xlink:href';

  cy.get(selector).should(($element) => {
    const data = $element.attr(attribute);

    expect(data).to.be.a('string').and.not.be.empty;
    expect(md5(data!)).to.equal(hashes[operation]);
  });
};

// The same drag removes a different number of pixels on desktop and phone. Compare
// the committed bitmap with the top of the original at the size shown by the cropper.
export const cropFromBottom = (deltaY: number) => {
  // The SVG element can be inserted before its first display PNG is ready.
  cy.get('#svg_1')
    .should('have.attr', 'xlink:href')
    .and('match', /^data:image\/png/)
    .as('beforeCrop', { type: 'static' });
  cy.get('#crop').click({ force: true });
  cy.get('.ant-modal output').should('have.text', '300.00 × 210.00 mm');
  // The initial resize can replace the drag handles while the modal is opening.
  cy.get('.ant-modal:visible').should('not.have.class', 'ant-zoom-appear-active');
  cy.get('.point-se').should('be.visible').move({ deltaX: 0, deltaY });
  cy.get('.ant-modal output')
    .should('not.have.text', '300.00 × 210.00 mm')
    .invoke('text')
    .then((size) => {
      const [width, height] = size.split(' × ').map(parseFloat);

      expect(width).to.equal(300);
      expect(height).to.be.within(100, 150);
      cy.contains('.ant-modal button', 'OK').click();
      cy.waitForProgress(10000);
      cy.get('.ant-modal-body').should('not.exist');
      cy.waitForImageProcessing();
      cy.get('#svg_1').then(async function ($image) {
        const original = new Image();
        const cropped = new Image();

        original.src = this.beforeCrop;
        cropped.src = $image.attr('xlink:href')!;
        await Promise.all([original.decode(), cropped.decode()]);
        expect(cropped.width).to.equal(original.width);
        expect(cropped.height).to.equal(Math.round((original.height * height) / 210));

        const canvas = document.createElement('canvas');
        canvas.width = cropped.width;
        canvas.height = cropped.height;
        const ctx = canvas.getContext('2d')!;
        const digest = (image: HTMLImageElement) => {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(image, 0, 0);
          return md5(canvas.toDataURL());
        };

        expect(digest(cropped)).to.equal(digest(original));
      });
    });
};
