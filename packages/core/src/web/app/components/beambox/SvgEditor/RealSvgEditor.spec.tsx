import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { getSVGAsync, notifySVGEditorInited, waitForSVGEditor } from '@core/helpers/svg-editor-helper';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import RealSvgEditor from './RealSvgEditor';

jest.mock('@core/app/svgedit/workarea', () => ({ resetView: jest.fn() }));

const mockHandler = jest.fn();

describe('test RealSvgEditor', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = `<div id="safe-editor-container"><svg id="mock-canvas" style="pointer-events:none; opacity: 1;"/><div id="test"/></div>`;
    document.querySelector('#test')!.addEventListener('click', mockHandler);
  });

  it('should move elements correctly', () => {
    const { unmount } = render(<RealSvgEditor />);

    expect(document.body).toMatchSnapshot();
    expect(mockHandler).toHaveBeenCalledTimes(0);

    fireEvent.click(document.querySelector('#test')!);
    expect(mockHandler).toHaveBeenCalledTimes(1);

    unmount();
    expect(document.body).toMatchSnapshot();
    fireEvent.click(document.querySelector('#test')!);
    expect(mockHandler).toHaveBeenCalledTimes(2);
  });
});

test('a desktop open during a dock reload resumes when the same editor is moved back', async () => {
  document.body.replaceChildren();

  const safe = document.createElement('div');
  const content = document.createElement('div');
  const canvas = { getContentElem: () => content } as unknown as ISVGCanvas;
  const updateModule = jest.fn();

  safe.id = 'safe-editor-container';
  document.body.append(safe);
  safe.append(content);
  window.svgCanvas = canvas;
  window.svgEditor = { handleFile: jest.fn() } as typeof window.svgEditor;
  getSVGAsync(updateModule);
  notifySVGEditorInited();

  // Dockview has removed the old host. React moves the editor through the hidden container.
  content.remove();

  const ready = jest.fn();

  void waitForSVGEditor().then(({ Canvas }) => ready(Canvas));
  await Promise.resolve();
  expect(ready).not.toHaveBeenCalled();
  safe.append(content);

  const host = render(<RealSvgEditor />);

  expect(host.container.contains(content)).toBe(true);
  await Promise.resolve();
  expect(ready).toHaveBeenCalledWith(canvas);
  expect(ready).toHaveBeenCalledTimes(1);
  expect(updateModule).toHaveBeenCalledTimes(1);
  host.unmount();
  safe.remove();
});
