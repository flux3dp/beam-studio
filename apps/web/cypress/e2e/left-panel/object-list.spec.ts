describe('Object list with many independent paths', () => {
  const count = 3000;
  const tree = '[role="tree"][aria-label="Objects by layer"]';
  const search = 'input[aria-label="Search objects"]';
  const first = `${tree} [aria-level="2"][aria-posinset="1"]`;
  const last = `${tree} [aria-level="2"][aria-posinset="${count}"]`;

  it('scrolls through many windows, restores the offset after search and acts on the last path', () => {
    cy.landingEditor();
    // Exercise the list on independent paths, without measuring the importer or a single wrapper group.
    cy.get('#svgcontent > g.layer')
      .first()
      .then(($layer) => {
        const paths = Array.from({ length: count }, (_, i) => {
          const x = 36 + (i % 100) * 38;
          const y = 40 + Math.floor(i / 100) * 35;

          return `<path id="trace_${i}" d="M${x} ${y}l8 -2 5 3 4 -2 6 4 3 -1 2 9 -2 4 2 4 -6 3 -1 4 -8 -2 -5 2 -3 -3 -7 -1 2 -6 -3 -4 1 -3 -2 -4Z" fill="none" stroke="#111"/>`;
        });

        $layer[0].insertAdjacentHTML('beforeend', paths.join(''));
      });
    cy.get('#left-ObjectList').click();
    cy.get(`${tree} [aria-level="2"]`).first().should('have.attr', 'aria-setsize', String(count));
    // Jump by more than a mounted window every frame. Mounting a Dropdown for each row used to
    // exhaust React's nested update limit and replace the entire editor with its error page.
    cy.get(tree).then({ timeout: 15000 }, ($tree) => {
      const el = $tree[0];
      const win = el.ownerDocument.defaultView!;
      const bottom = el.scrollHeight - el.clientHeight;
      let frame = 0;

      return new Cypress.Promise<void>((resolve, reject) => {
        const step = () => {
          const bounds = el.getBoundingClientRect();
          const covered = Array.from(el.querySelectorAll('[role="treeitem"]')).some((row) => {
            const { bottom: end, top } = row.getBoundingClientRect();

            return top < bounds.bottom && end > bounds.top;
          });

          if (!el.isConnected || !covered) {
            reject(new Error(`Missing visible rows at frame ${frame} (scrollTop ${el.scrollTop})`));

            return;
          }

          if (frame === 100) {
            resolve();

            return;
          }

          frame += 1;
          el.scrollTop = (bottom * frame) / 100;
          win.requestAnimationFrame(step);
        };

        win.requestAnimationFrame(step);
      });
    });
    cy.get(last).should('be.visible').and('contain.text', 'trace_0');
    cy.get(`${tree} [role="treeitem"]`).its('length').should('be.lte', 50);
    cy.get(search).type('trace_2999');
    cy.contains('Matches: 1 of 3000').should('be.visible');
    cy.get(search).clear();
    cy.get(last).should('be.visible');
    cy.get(search).type('absent');
    cy.get(tree).should('not.exist');
    cy.get(search).clear();
    cy.get(last).should('be.visible').click();
    cy.get(last).should('have.attr', 'aria-selected', 'true');
    cy.get(`${last} button`).click();
    cy.contains('[role="menuitem"]', 'Rename').click();
    cy.get(`${last} input`).clear().type('Coastline{enter}');
    cy.get('#trace_0').should('have.attr', 'data-object-name', 'Coastline');

    // Selecting across unmounted rows and releasing the temporary group must preserve every path.
    cy.get(tree).scrollTo('top');
    cy.get(first).click({ shiftKey: true });
    cy.get('#svgcontent g[data-tempgroup="true"] path').should('have.length', count);
    cy.get(first).click();
    cy.get('#svgcontent g[data-tempgroup="true"]').should('not.exist');
    cy.get('#svgcontent > g.layer > path').should('have.length', count);
  });
});
