export {};

const images = '#svgcontent g.layer > image';
const panel = '[data-testid="gradient-apply"]';
const commit = '[data-testid="gradient-commit"]';
const pass = (index: number) => `[data-testid="gradient-pass-${index}"]`;
const edit = (id: string, value: string) => cy.get(`#gradient-${id}`).type(`{selectall}${value}`).blur();
const undo = () => cy.get('[title^="Undo ("]').first().click();
const redo = () => cy.get('[title^="Redo ("]').first().click();
const open = () => {
  cy.clickToolBtn('Generator', false);
  cy.get('#generator-gradient-calibration-title').should('contain.text', 'Gradient Calibration').click();
  cy.get('#gradient-material').should('be.visible');
};
const configure = () => {
  edit('material', 'Beech');
  cy.get('#gradient-columns').select('32');
  edit('size', '2');
  edit('power-0', '35');
  edit('speed-0', '100');
  edit('power-1', '15');
  edit('speed-1', '40');
};

const canvas = (width: number, height: number) => {
  const surface = document.createElement('canvas');

  surface.width = width;
  surface.height = height;

  return surface.getContext('2d')!;
};

const upload = (selector: string, ctx: CanvasRenderingContext2D) => {
  const contents = Cypress.Buffer.from(ctx.canvas.toDataURL().split(',')[1], 'base64');

  cy.get(selector).first().selectFile({ contents, fileName: 'sample.png', mimeType: 'image/png' }, { force: true });
};

const read = async (url: string) => {
  const image = new Image();

  image.src = url;
  await image.decode();

  const ctx = canvas(image.width, image.height);

  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, image.width, image.height);
  ctx.drawImage(image, 0, 0);

  return ctx.getImageData(0, 0, image.width, image.height);
};

const pixels = async (image: SVGImageElement) => {
  const display = await read(image.href.baseVal);
  // At high resolution the exporter repaints using origImage.
  const source = await read(image.getAttribute('origImage')!);

  expect([display.width, display.height]).to.deep.equal([source.width, source.height]);
  expect(display.data.every((value, i) => value === source.data[i])).to.equal(true);

  return display;
};

const assertSettings = (image: SVGImageElement, power: number, speed: number) => {
  const layer = image.parentElement!;

  expect(Number(layer.getAttribute('data-strength'))).to.equal(power);
  expect(Number(layer.getAttribute('data-speed'))).to.equal(speed);
  expect(Number(layer.getAttribute('data-repeat'))).to.equal(1);
  expect(image.getAttribute('data-shading')).to.equal('true');
  expect(image.getAttribute('data-pwm')).to.equal('1');
  expect(image.getAttribute('data-threshold')).to.equal('255');
};

const checkChart = () =>
  cy
    .get<SVGImageElement>(images)
    .should('have.length', 2)
    .then(async ($images) => {
      for (let strip = 0; strip < 2; strip++) {
        const power = strip ? 15 : 35;
        const image = Array.from($images).find((img) => Number(img.parentElement!.dataset.strength) === power)!;

        assertSettings(image, power, strip ? 40 : 100);
        expect(image.parentElement!.querySelector('title')!.textContent).to.include('Beech');
        expect(image.width.baseVal.value).to.be.closeTo(760, 0.01);
        expect(image.height.baseVal.value).to.be.closeTo(680, 0.01);

        const { data, height, width } = await pixels(image);
        // Two 8-row strips, in chart cell coordinates. Check untouched reference bands too.
        const at = (x: number, y: number) =>
          data[4 * (Math.floor((y * height) / 34) * width + Math.floor((x * width) / 38))];

        for (let i = 0; i < 256; i++) {
          const x = 3.5 + (i % 32);
          const y = 3.875 + 1.75 * (Math.floor(i / 32) + 8 * strip);

          expect(at(x, y), `strip ${strip} tone ${i}`).to.equal(255 - i);
          expect(at(x, y - 0.75)).to.equal(255);
          expect(at(x, y + 0.75)).to.equal(255);
          expect(at(x, y + (strip ? -14 : 14))).to.equal(255);
        }

        for (const x of [1.5, 36.5]) {
          for (const y of [1.5, 32.5]) {
            expect(at(x + 0.8, y)).to.equal(strip ? 255 : 0);
            expect(at(x, y)).to.equal(strip === 0 && x === y && x === 1.5 ? 0 : 255);
          }
        }
      }
    });

describe('Offline gradient calibration', () => {
  beforeEach(() => {
    cy.intercept(/^https?:/, (request) => {
      if (new URL(request.url).origin !== new URL(Cypress.config('baseUrl')!).origin) request.destroy();
    });
    cy.landingEditor({
      onBeforeLoad(win) {
        // Isolate startup from any remembered backend. The chart analysis must use local assets.
        win.localStorage.setItem('host', '127.0.0.1');
        win.localStorage.setItem('port', '1');
      },
    });
    cy.get('#svgcontent > g.layer').should('exist');
    open();
    configure();
  });

  it('rejects oversized and duplicate strips, then inserts all 256 levels and the fiducials atomically', () => {
    edit('size', '10');
    cy.get('#gradient-columns').select('256');
    cy.get('#gradient-insert').should('be.disabled');
    edit('size', '2');
    cy.get('#gradient-columns').select('32');
    edit('power-1', '35');
    edit('speed-1', '100');
    cy.get('#gradient-insert').should('be.disabled');
    cy.get(images).should('not.exist');
    edit('power-1', '15');
    edit('speed-1', '40');
    cy.get('#gradient-insert').click();
    checkChart();
    undo();
    cy.get(images).should('not.exist');
    redo();
    checkChart();
    open();
    cy.get('#gradient-material').should('have.value', 'Beech');
    cy.get('#gradient-power-1').should('have.value', '15');
  });

  it('recovers from a missing chart, measures real PNG pixels and rejects damaged imports without overwriting data', () => {
    cy.get('#gradient-analyze').click();
    cy.get('#gradient-camera').should('be.disabled');
    const photo = canvas(912, 816);

    photo.fillStyle = 'white';
    photo.fillRect(0, 0, 912, 816);
    upload('#gradient-file', photo);
    cy.contains('Could not locate the chart').should('be.visible');
    // Independently painted response. The second strip darkens twice as much on the same board.
    photo.scale(24, 24);
    for (const x of [1.5, 36.5]) {
      for (const y of [1.5, 32.5]) {
        photo.lineWidth = 0.4;
        photo.strokeRect(x - 0.8, y - 0.8, 1.6, 1.6);
      }
    }
    photo.fillStyle = 'black';
    photo.fillRect(1.28, 1.28, 0.44, 0.44);
    for (let i = 0; i < 512; i++) {
      const gray = 255 - Math.round((i % 256) * (i < 256 ? 0.4 : 0.8));

      photo.fillStyle = `rgb(${gray},${gray},${gray})`;
      photo.fillRect(3 + (i % 32), 3.375 + 1.75 * Math.floor(i / 32), 1, 1);
    }
    upload('#gradient-file', photo);
    cy.contains('40.0%').should('be.visible');
    edit('name', 'Reference board');
    cy.get('#gradient-save').should('be.disabled');
    cy.get('#gradient-confirm').check();
    cy.get('#gradient-save').click();
    cy.contains('Reference board').should('be.visible');
    const file = 'cypress/downloads/Reference board.gradient.json';

    cy.task('deleteFile', file);
    cy.get('#gradient-export').click();
    cy.readFile(file).then(({ profile }) => {
      expect(profile.source).to.equal('file');
      expect(profile.rows[0].contrast).to.be.closeTo(0.4, 0.01);
      expect(profile.rows[1].contrast).to.be.closeTo(0.8, 0.01);
      expect(JSON.stringify(profile)).not.to.contain('data:image');
    });
    cy.get('#gradient-rename').click();
    edit('new-name', 'Renamed');
    cy.get('#gradient-save-name').click();
    cy.contains('Renamed').should('be.visible');
    cy.get('#gradient-import').selectFile(file, { force: true });
    cy.contains('Reference board').should('be.visible');
    cy.get('#gradient-import').selectFile(
      { contents: Cypress.Buffer.from('{"rows":[]}'), fileName: 'broken.json', mimeType: 'application/json' },
      { force: true },
    );
    cy.contains('valid calibration JSON').should('be.visible');
    cy.get('#gradient-close').click();
    open();
    cy.get('#gradient-profiles').click();
    cy.contains('Reference board').should('be.visible');
    cy.contains('Renamed').should('be.visible');
    cy.get('#gradient-delete').click();
    cy.contains('.ant-popconfirm button', 'Delete').click();
    cy.contains('.ant-modal-content strong', 'Reference board').should('not.exist');
    cy.contains('Renamed').should('be.visible');
    cy.get(images).should('not.exist');
  });

  it('keeps preview non-destructive and applies four registered passes without exposing a pixel twice', () => {
    cy.get('#gradient-add').click();
    cy.get('#gradient-add').click();
    cy.get('#gradient-add').should('be.disabled');
    edit('power-2', '25');
    edit('speed-2', '70');
    edit('power-3', '40');
    edit('speed-3', '50');
    cy.get('#gradient-analyze').click();
    cy.get('#gradient-demo').click();
    edit('name', 'Four passes');
    cy.get('#gradient-confirm').check();
    cy.get('#gradient-save').click();
    cy.contains('Four passes').should('be.visible');
    cy.get('#gradient-close').click();

    const ramp = canvas(256, 48);

    for (let i = 0; i < 256; i++) {
      ramp.fillStyle = `rgb(${i},${i},${i})`;
      ramp.fillRect(i, 0, 1, 32);
    }
    upload('input[data-file-input="import_image"]', ramp);
    cy.get(images).should('have.attr', 'xlink:href');
    cy.get(images).first().click({ force: true });
    cy.showPanel('objects');

    const frame = (img: SVGImageElement) =>
      ['x', 'y', 'width', 'height', 'transform'].map((attribute) => img.getAttribute(attribute));
    let source: SVGImageElement;
    let original: string;
    let placement: Array<null | string>;
    let mapped: ImageData;

    cy.get<SVGImageElement>(images).then(($images) => {
      source = $images[0];
      original = source.href.baseVal;
      placement = frame(source);
      source.parentElement!.insertAdjacentHTML(
        'beforeend',
        '<rect id="neighbor" x="20" y="10" width="40" height="20"/>',
      );
    });
    cy.get('#apply-gradient-profile').click();
    cy.get(panel).should('contain.text', 'Four passes');
    for (let i = 0; i < 4; i++) {
      cy.get(pass(i)).then(($pass) => {
        if (!$pass.is(':checked') && !$pass.find(':checked').length) cy.wrap($pass).click();
      });
    }
    cy.get(commit).should('be.enabled');
    for (const view of ['original', 'mapped', 'before', 'after']) {
      cy.get<HTMLCanvasElement>(`[data-testid="gradient-${view}"]`)
        .should('be.visible')
        .then(($canvas) => {
          const surface = $canvas[0];
          expect(surface.width).to.equal(256);
          if (view === 'mapped') mapped = surface.getContext('2d')!.getImageData(0, 0, 256, 48);
        });
    }
    cy.get(images).should('have.length', 1);
    cy.get(commit).click();

    const check = () =>
      cy
        .get<SVGImageElement>(images)
        .should('have.length', 4)
        .then(async ($images) => {
          const settings = [
            [35, 100],
            [15, 40],
            [25, 70],
            [40, 50],
          ];
          const passes = await Promise.all(
            settings.map(async ([power, speed]) => {
              const image = Array.from($images).find((img) => Number(img.parentElement!.dataset.strength) === power)!;

              assertSettings(image, power, speed);
              expect(frame(image)).to.deep.equal(placement);
              const output = await pixels(image);

              expect([output.width, output.height]).to.deep.equal([256, 48]);
              return output;
            }),
          );

          for (let i = 0; i < 256 * 48; i++) {
            const gray = passes.map(({ data }) => data[i * 4]);

            if (gray.filter((value) => value < 255).length > 1) throw new Error(`Repeated exposure at ${i}`);
            if (Math.min(...gray) !== mapped.data[i * 4]) throw new Error(`Preview differs at ${i}`);
            if (i >= 256 * 32 && Math.min(...gray) !== 255) throw new Error('Transparent area exposed');
          }
          expect(mapped.data[0]).to.be.lessThan(255);
        });

    check();
    cy.get('#svgcontent > g.layer:not([display="none"]) > #neighbor').should('exist');
    undo();
    cy.get<SVGImageElement>(images)
      .should('have.length', 1)
      .then(($images) => {
        const image = $images[0];
        expect(image).to.equal(source);
        expect(image.nextElementSibling?.id).to.equal('neighbor');
        expect(image.href.baseVal).to.equal(original);
        expect(frame(image)).to.deep.equal(placement);
      });
    redo();
    check();
  });
});
