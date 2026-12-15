/**
 * @rc-component/qrcode draws one unit-high rectangle per run of dark modules.
 * Count those rows and columns directly. A viewBox alone can include a quiet zone.
 */
export const readQrMatrixSize = (svg: null | SVGSVGElement | undefined, isInvert: boolean): null | number => {
  if (
    !svg ||
    svg.children.length !== 2 ||
    svg.hasAttribute('transform') ||
    svg.getAttribute('width') !== svg.getAttribute('height')
  ) {
    return null;
  }

  const [background, foreground] = Array.from(svg.children);
  const path = foreground.getAttribute('d');

  if (
    !path ||
    [background, foreground].some((el) => el.localName !== 'path' || el.hasAttribute('transform')) ||
    background.getAttribute('fill') !== (isInvert ? 'black' : 'transparent') ||
    foreground.getAttribute('fill') !== (isInvert ? 'white' : 'black')
  ) {
    return null;
  }

  // The renderer writes "Mx yh…" within a row and "Mx,y h…" at the right edge.
  const run = /M(\d+)[ ,](\d+) ?h([1-9]\d*)v1H\1z/y;
  let rows = 0;
  let columns = 0;
  let right = 0;

  while (run.lastIndex < path.length) {
    const match = run.exec(path);

    if (!match) return null;

    const x = Number(match[1]);
    const row = Number(match[2]) + 1;

    // An entirely light row has no runs (e.g. the eighth row of the code for "1").
    if (row > rows) {
      rows = row;
      right = 0;
    }

    if (row < rows || x < right) return null;

    right = x + Number(match[3]);
    columns = Math.max(columns, right);
  }

  // Standard QR versions run from 21 to 177 in steps of four. All three
  // seven-module finder patterns must meet the edges used for import.
  if (
    rows !== columns ||
    rows < 21 ||
    rows > 177 ||
    (rows - 21) % 4 !== 0 ||
    !path.startsWith('M0 0h7v1H0z') ||
    !path.includes(`M${rows - 7},0 h7v1H${rows - 7}z`) ||
    !path.includes(`M0 ${rows - 1}h7v1H0z`) ||
    svg.getAttribute('viewBox') !== `0 0 ${rows} ${rows}` ||
    background.getAttribute('d') !== `M0,0 h${rows}v${rows}H0z`
  ) {
    return null;
  }

  return rows;
};
