describe('Model and box generators', () => {
  const submit = '.ant-modal-footer .ant-btn-primary';
  const kit = '#svgcontent g.layer[data-recipe-kit]';
  const open = (id: string) => {
    cy.clickToolBtn('Generator', false);
    cy.get('input[aria-label="Search tools or projects"]').type(id + '{enter}');
    cy.get(`[data-generator-project="${id}"]`).should('be.visible');
    cy.get(submit).should('be.enabled');
  };
  const insert = (parts: number) => {
    cy.get(submit).should('be.enabled').click();
    cy.get('[data-generator-project]').should('not.exist');
    cy.get(kit).should(($kit) => {
      expect($kit).to.have.length(1);
      const record = JSON.parse($kit.attr('data-recipe-kit')!);

      expect(record.parts).to.have.length(parts);
      expect(record.parts.every((part: object) => !('spread' in part))).to.equal(true);
    });
  };
  const undo = () => {
    cy.get('[title^="Undo ("]').click();
    cy.get(kit).should('not.exist');
    cy.get('#svgcontent path').should('not.exist');
  };

  beforeEach(() => {
    cy.landingEditor();
  });

  it('keeps stock calibration when fitting a lidded jewelry organizer', () => {
    open('G53');
    cy.get('#project-stock').clear().type('3.2');
    cy.contains('button', 'Rings & earrings').click();
    cy.get('#project-stock').should('have.value', '3.2');
    cy.get('#project-columns').should('have.value', '4');
    cy.get('[data-style-picker] input:checked').should('have.value', '1');
    cy.get('[data-generator-project] summary').click();
    cy.get('[data-generator-project] details').should('contain.text', '3.3 mm');
    insert(14);
    undo();
  });

  it('keeps custom folds editable on a separate layer, with the whole drawer in one history step', () => {
    open('G54');
    cy.contains('[data-style-picker] label', 'Sliding drawer').click();
    cy.get('#project-tab').clear().type('18').should('have.attr', 'aria-invalid', 'true');
    cy.get(submit).should('be.disabled');
    cy.get('#project-tab').clear().type('8');
    cy.get('#project-dash').clear().type('1.3');
    cy.get('#project-gap').clear().type('0.6');
    cy.get('[data-operation="score"]').should('have.attr', 'stroke-dasharray', '13 6');
    insert(2);
    cy.get('#svgcontent g > title')
      .should('contain.text', 'Sliding drawer - Score')
      .and('contain.text', 'Sliding drawer - Cut');
    cy.get('#svgcontent path[stroke-dasharray="13 6"]').should('have.length', 12);
    cy.get('#svgcontent path[data-recipe-cut]').should('have.length', 7);
    undo();
    cy.get('[title^="Redo ("]').click();
    cy.get('#svgcontent path[stroke-dasharray="13 6"]').should('have.length', 12);
  });

  it('folds an octagonal gift box with an independent lid and restores a valid net after an error', () => {
    open('G54');
    cy.get('[data-style-picker] label').should('have.length', 8);
    cy.contains('[data-style-picker] label', 'Polygon box').click();
    cy.get('#project-width').should('not.exist');
    cy.get('#project-sides').clear().type('8');
    cy.get('#project-diameter').clear().type('24').should('have.attr', 'aria-invalid', 'true');
    cy.get(submit).should('be.disabled');
    cy.get('#project-diameter').clear().type('66');
    cy.get('[data-generator-project]').should('contain.text', '8 sides');
    cy.get('[data-operation="score"]').should(($folds) => {
      expect($folds.attr('d')?.match(/M/g)).to.have.length(32);
    });
    insert(2);
    cy.get('#svgcontent path[stroke-dasharray]').should('have.length', 32);
    cy.get('#svgcontent path[data-recipe-cut]').should('have.length', 3);
    undo();
  });

  it('rebuilds the wheelbase and imports paired engraved vehicle skins and wheels', () => {
    open('G55');
    cy.contains('[data-style-picker] label', 'Surf camper').click();
    cy.get('#project-inset').clear().type('20');
    cy.get('[data-generator-project]').should('contain.text', '70 mm wheelbase').and('contain.text', '116 mm overall');
    insert(23);
    cy.get(kit).should(($kit) => {
      const { parts } = JSON.parse($kit.attr('data-recipe-kit')!);

      expect(parts.map((piece: { name: string }) => piece.name)).to.include.members([
        'Front fascia',
        'Front window',
        'Rear fascia',
        'Rear window',
        'Surfboard',
      ]);
    });
    cy.get('#svgcontent g > title')
      .should('contain.text', 'Surf camper - Engrave')
      .and('contain.text', 'Surf camper - Cut');
    undo();
  });

  it('loads both sets of vehicle thumbnails and wraps through three rows in the same column', () => {
    open('G55');
    const checkCards = (prefix: string) => {
      cy.get('[data-style-picker] img').should(($images) => {
        expect($images).to.have.length(12);
        $images.each((index, image) => {
          const card = image as HTMLImageElement;

          expect(card.src.endsWith(`/${prefix}${index ? '-' + index : ''}.webp`)).to.equal(true);
          expect(card.naturalWidth).to.be.greaterThan(0);
        });
      });
    };
    const move = (key: string, expected: number) => {
      cy.get('[data-style-picker] input:checked').focus().type(key, { force: true });
      cy.get('[data-style-picker] input:checked').should('have.value', String(expected)).and('have.focus');
    };

    checkCards('G55');
    move('{uparrow}', 8);
    move('{downarrow}', 0);
    move('{downarrow}', 4);
    move('{downarrow}', 8);
    move('{uparrow}', 4);
    cy.get('[data-construction] label').last().click();
    checkCards('G55-layered');
    cy.get('[data-style-picker] input:checked').should('have.value', '4');
    insert(16);
    cy.get('#svgcontent g > title').should('contain.text', 'Police car - Cut');
    undo();
  });

  it('changes the excavator pose without recutting its parts and saves the selected joint angles', () => {
    open('G55');
    cy.contains('[data-style-picker] label', 'Excavator').click();
    cy.contains('[data-generator-project] label', 'Cut paths').click();
    const cuts = '[data-plan="G55"] [data-operation="cut"]';

    cy.get(cuts).then(($path) => {
      const drawing = $path.attr('d');

      cy.get('#project-boom').clear().type('46').should('have.attr', 'aria-invalid', 'true');
      cy.get(submit).should('be.disabled');
      cy.get('#project-boom').clear().type('45');
      cy.get('#project-bucket').clear().type('20');
      cy.get(submit).should('be.enabled');
      cy.get(cuts).should('have.attr', 'd', drawing);
    });
    insert(20);
    cy.get(kit).should(($kit) => {
      const { parts } = JSON.parse($kit.attr('data-recipe-kit')!);
      const angle = (name: string) => {
        const { rotation } = parts.find((piece: { name: string }) => piece.name === name);

        return (360 * Math.atan2(rotation[2], rotation[3])) / Math.PI;
      };

      expect(angle('Boom left')).to.be.closeTo(45, 0.001);
      expect(angle('Bucket left')).to.be.closeTo(20, 0.001);
    });
    undo();
    cy.get('[title^="Redo ("]').click();
    cy.get(kit).should('have.attr', 'data-recipe-kit').and('contain', 'Bucket blade');
  });

  it('replaces cargo panels with four passenger window cuts and hides unrelated controls', () => {
    open('G55');
    cy.contains('[data-style-picker] label', 'Excavator').click();
    cy.get('#project-boom').should('exist');
    cy.contains('[data-style-picker] label', 'Van').click();
    cy.get('#project-boom, #project-bucket').should('not.exist');
    cy.contains('[data-generator-project] label', 'Cut paths').click();
    const cuts = '[data-plan="G55"] [data-operation="cut"]';

    cy.get(cuts).then(($path) => {
      const cargo = $path.attr('d')!.match(/M/g)!.length;

      cy.get('#project-passenger').closest('.ant-select').click();
      cy.contains('.ant-select-item-option', 'Passenger').click();
      cy.get(cuts).should(($passenger) => {
        expect($passenger.attr('d')!.match(/M/g)).to.have.length(cargo + 4);
      });
    });
    cy.contains('[data-style-picker] label', 'SUV').click();
    cy.get('#project-passenger').should('not.exist');
    cy.contains('[data-style-picker] label', 'Van').click();
    insert(20);
    cy.get('#svgcontent g > title').should('contain.text', 'Passenger van - Cut');
    undo();
  });

  it('switches between keyed and laminated bodies with the keyboard and preserves width', () => {
    open('G55');
    cy.get('#project-width').clear().type('42');
    cy.get('[data-construction] input:checked').should('have.value', '0').focus();
    cy.press(Cypress.Keyboard.Keys.RIGHT);
    cy.get('[data-construction] input:checked').should('have.value', '1');
    cy.get('#project-width').should('not.exist');
    cy.get('[data-generator-project]').should('contain.text', '18 mm body');
    cy.get('[data-style-picker] img').first().should('have.attr', 'src').and('contain', 'layered');
    cy.get('[data-construction] label').first().click();
    cy.get('#project-width').should('have.value', '42');
    cy.get('[data-construction] label').last().click();
    insert(20);
    cy.get(kit).should(($kit) => {
      const record = JSON.parse($kit.attr('data-recipe-kit')!);
      const names = record.parts.map((part: { name: string }) => part.name);

      expect(names.filter((name: string) => name.startsWith('Body '))).to.have.length(6);
      expect(names).to.include.members(['Grille', 'Tail']);
    });
    undo();
  });

  it('navigates the architecture rows and preserves a custom size equal to an intermediate preset', () => {
    open('G56');
    cy.get('[data-style-picker] img')
      .should('have.length', 8)
      .each(($img) => {
        cy.wrap($img).should('have.prop', 'naturalWidth').and('be.greaterThan', 0);
      });
    cy.get('[data-style-picker] input:checked').focus().type('{downarrow}', { force: true });
    cy.get('#project-width').should('have.value', '86');
    cy.get('#project-storeys').should('have.value', '1');
    cy.contains('[data-style-picker] label', 'Moon pavilion').click();
    cy.get('#project-width').clear().type('56');
    cy.get('#project-stock').clear().type('3.2');
    cy.contains('[data-style-picker] label', 'Tudor cottage').click();
    cy.contains('[data-style-picker] label', 'Kyoto machiya').click();
    cy.get('#project-width').should('have.value', '56');
    cy.get('#project-depth').should('have.value', '40');
    cy.get('#project-stock').should('have.value', '3.2');
    cy.contains('[data-style-picker] label', 'American mansion').click();
    cy.get('#project-width').should('have.value', '56');
    cy.contains('button', 'Restore style sizes').click();
    cy.get('#project-width').should('have.value', '88');
    cy.get('#project-stock').should('have.value', '3.2');
    cy.focused().should('have.value', '5');
    insert(21);
    cy.get(kit).should(($kit) => {
      const page = JSON.parse($kit.attr('data-recipe-kit')!);
      expect(page.viewDirection).to.have.length(3);
      expect(page.parts.every((part: { interior?: unknown }) => !!part.interior)).to.equal(true);
    });
    undo();
  });

  it('builds a three-storey Tudor house and rejects a stale oversized drawing', () => {
    open('G56');
    cy.contains('[data-style-picker] label', 'Tudor cottage').click();
    cy.get('#project-storeys').clear().type('3');
    cy.get('#project-width').clear().type('120');
    cy.get('#project-depth').clear().type('100');
    // The compact layout now fits the full footprint at the preset wall height.
    cy.get(submit).should('be.enabled');
    cy.get('#project-height').clear().type('64');
    cy.get('[data-generator-project] [role="alert"]').should('be.visible');
    cy.get(submit).should('be.disabled');
    cy.get('#project-height').clear().type('26');
    cy.get('#project-width').clear().type('52');
    cy.get('#project-depth').clear().type('40');
    insert(21);
    undo();
  });
});
