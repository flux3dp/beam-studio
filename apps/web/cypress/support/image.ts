import { md5 } from './utils';

// The editor reads this setting at startup. Otherwise the viewport determines the PNG dimensions.
export const openFullResolutionEditor = () =>
  cy.landingEditor({
    onBeforeLoad(win) {
      const key = 'beambox-preference';
      const preferences = JSON.parse(win.localStorage.getItem(key) || '{}');
      win.localStorage.setItem(key, JSON.stringify({ ...preferences, image_downsampling: false }));
    },
  });

const hashes = {
  brightness: 'd78e1a3526ebbb0696c197bea8a94238',
  grading: '3c43c5b5ec5a8f24d2eb35a508d4b85d',
  invert: 'de1073c40f0c095297d9d87af6b74dc3',
  replaceImage: 'e59a96bc7ce83dc615a14b503e080d22',
  tracePath: 'de99510ff9f5ecf06d6743c5a802b835',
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
  cy.get('#svg_1').invoke('attr', 'xlink:href').as('beforeCrop', { type: 'static' });
  cy.get('#crop').click({ force: true });
  cy.get('.ant-modal output').should('have.text', '300.00 × 210.00 mm');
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
