import { observeDashDisplay } from './display';

test('physical preview rules follow edits and zoom without entering the saved SVG', async () => {
  document.body.innerHTML =
    '<div id="svgcanvas"><svg id="svgcontent"><line stroke-dasharray="20 10" stroke-dashoffset="-2"/></svg></div>';

  const canvas = document.getElementById('svgcanvas')!;
  const scene = document.getElementById('svgcontent')!;
  const original = scene.outerHTML;
  const css = Object.getOwnPropertyDescriptor(window, 'CSS');

  Object.defineProperty(window, 'CSS', {
    configurable: true,
    value: { escape: (text: string) => text.replace(/ /g, '\\ ') },
  });

  const stop = observeDashDisplay(canvas);
  const sheet = document.head.lastElementChild!;

  try {
    expect(sheet.textContent).toContain('calc(20px * var(--beam-dash-zoom');
    expect(sheet.textContent).toContain('calc(-2px * var(--beam-dash-zoom');
    canvas.style.setProperty('--beam-dash-zoom', '2');
    expect(scene.outerHTML).toBe(original);
    scene.firstElementChild!.setAttribute('stroke-dashoffset', '7px');
    await Promise.resolve();
    expect(sheet.textContent).toContain('calc(7px * var(--beam-dash-zoom');
    scene.firstElementChild!.setAttribute('stroke-dasharray', '1 10');
    await Promise.resolve();
    expect(sheet.textContent).toContain('calc(1px * var(--beam-dash-zoom');
    expect(sheet.textContent).not.toContain('calc(20px');
    scene.firstElementChild!.removeAttribute('stroke-dasharray');
    await Promise.resolve();
    expect(sheet.textContent).toBe('');
  } finally {
    stop();
    canvas.remove();

    if (css) Object.defineProperty(window, 'CSS', css);
    else Reflect.deleteProperty(window, 'CSS');
  }
  expect(sheet.isConnected).toBe(false);
});
