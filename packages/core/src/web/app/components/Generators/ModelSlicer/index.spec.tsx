import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { BUILD_QUIET_MS } from '../../dialogs/RecipeGenerator/constants';

import ModelSlicer from './index';
import { labels } from './labels';
import { sampleMesh } from './mesh';
import { compare } from './slice';
import type { Request, Response } from './types';

const close = jest.fn();
const mockPopup = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopup(...args) }));

const mockImport = jest.fn();
const mockSpawn = jest.fn();
const t = labels[0];

jest.mock('./createWorker', () => ({ createWorker: () => mockSpawn() }));
jest.mock('../../dialogs/RecipeGenerator/exportToCanvas', () => ({
  importRecipeBuild: (...args: unknown[]) => mockImport(...args),
}));
jest.mock('../../dialogs/RecipeGenerator/useWorkareaSize', () => () => ({ height: 2000, width: 3000 }));
jest.mock(
  '@core/app/widgets/DraggableModal',
  () =>
    ({ children, footer }: { children: React.ReactNode; footer: React.ReactNode }) => (
      <div>
        {children}
        {footer}
      </div>
    ),
);

const submit = () => screen.getByRole('button', { name: 'Import to Canvas' });
const tick = () =>
  act(() => {
    jest.advanceTimersByTime(BUILD_QUIET_MS);
  });
const spawn = () => {
  const worker = {
    onmessage: (_: { data: Response }) => {},
    postMessage: jest.fn<void, [Request]>(),
    terminate: jest.fn(),
  };

  mockSpawn.mockReturnValueOnce(worker);
  tick();
  expect(worker.postMessage).toHaveBeenCalledTimes(1);

  const request = worker.postMessage.mock.calls[0][0];
  const respond = (data: Response) => act(() => worker.onmessage({ data }));

  return { request, respond, worker };
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

it('shows the same sample plan that is imported and guards a pending insert against repeated clicks', async () => {
  let finish!: (done: boolean) => void;

  mockImport.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  render(<ModelSlicer onClose={close} />);
  expect(submit()).toBeDisabled();

  const { request, respond } = spawn();
  const result = compare(sampleMesh(), request.settings, jest.fn());

  expect(request.file).toBeNull();
  respond(result);
  expect(submit()).toBeEnabled();
  fireEvent.click(screen.getByText(t.layer));
  expect(screen.getByRole('slider', { name: t.layer })).toHaveValue('1');
  fireEvent.click(screen.getByRole('button', { name: '+ ' + t.layer }));
  expect(screen.getByRole('slider')).toHaveValue('2');
  fireEvent.click(screen.getByText(t.sheet));
  expect(screen.getByRole('img', { name: new RegExp(t.sheet) })).toBeVisible();

  const button = submit();

  fireEvent.click(button);
  expect(button).toBeDisabled();
  fireEvent.click(button);
  expect(mockImport).toHaveBeenCalledTimes(1);
  expect(mockImport).toHaveBeenCalledWith(
    { title: t.title },
    'build' in result.selected ? result.selected.build : null,
  );
  await act(async () => finish(true));
  expect(close).toHaveBeenCalledTimes(1);
});

it('terminates obsolete workers, ignores late replies and requires scale confirmation after every edit', () => {
  const { unmount } = render(<ModelSlicer onClose={close} />);
  const first = spawn();
  const input = screen.getByRole('textbox', { name: t.height });

  first.respond({ axis: 'Z', count: 20, layer: 9 });
  expect(screen.getByRole('status')).toHaveTextContent('9/20');
  fireEvent.change(input, { target: { value: '61' } });
  expect(first.worker.terminate).toHaveBeenCalled();

  const next = spawn();

  first.respond(compare(sampleMesh(), first.request.settings, jest.fn()));
  expect(submit()).toBeDisabled();
  next.respond(compare(sampleMesh(), next.request.settings, jest.fn()));
  expect(submit()).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: new RegExp(t.adjust) }));
  expect(submit()).toBeEnabled();
  fireEvent.change(input, { target: { value: '62' } });
  expect(submit()).toBeDisabled();

  const pending = spawn();

  unmount();
  expect(pending.worker.terminate).toHaveBeenCalled();
  expect(mockImport).not.toHaveBeenCalled();
});

it('waits for an explicit source unit, rejects invalid work areas and reports worker failures without import', () => {
  render(<ModelSlicer onClose={close} />);

  const file = new File(['broken'], 'test.stl');

  fireEvent.change(screen.getByLabelText(t.upload), { target: { files: [file] } });
  tick();
  expect(mockSpawn).not.toHaveBeenCalled();
  expect(submit()).toBeDisabled();
  fireEvent.click(screen.getByRole('radio', { name: 'in' }));

  const { request, respond } = spawn();

  expect(request).toMatchObject({ file, settings: { height: null, unit: 'in' } });
  respond({ error: 'mesh' });
  expect(screen.getByRole('alert')).toHaveTextContent(t.error.mesh);
  expect(submit()).toBeDisabled();
  fireEvent.change(screen.getByRole('textbox', { name: t.width }), { target: { value: '301' } });
  tick();
  expect(mockSpawn).toHaveBeenCalledTimes(1);
  expect(submit()).toBeDisabled();
  expect(mockImport).not.toHaveBeenCalled();
});

it('protects an invalid draft from discarding or changing direction without dimensions', () => {
  render(<ModelSlicer onClose={close} />);

  const first = spawn();

  first.respond(compare(sampleMesh(), first.request.settings, jest.fn()));
  fireEvent.change(screen.getByRole('textbox', { name: t.width }), { target: { value: '301' } });
  expect(screen.getByText('X').closest('button')).toBeDisabled();
  fireEvent.click(screen.getByText('Cancel'));
  expect(close).not.toHaveBeenCalled();
  expect(mockPopup).toHaveBeenCalledWith(expect.objectContaining({ id: 'model-slicer-discard' }));
});

it('keeps the same layer count across axis switches and fits every number to its own piece', () => {
  const { container } = render(<ModelSlicer onClose={close} />);
  const slice = () => {
    const { request, respond } = spawn();
    const result = compare(sampleMesh(), request.settings, jest.fn());

    respond(result);

    if (!('build' in result.selected)) throw new Error('No plan');

    return result.selected;
  };
  const input = screen.getByRole('textbox', { name: t.height });

  fireEvent.change(input, { target: { value: '76.5' } });
  expect(slice().count).toBe(26);
  fireEvent.click(screen.getByText('X'));

  const horizontal = slice();

  fireEvent.click(screen.getByText(t.sheet));

  const pieces = horizontal.labels.filter((l) => l.page === 0);
  const labels = container.querySelectorAll('svg text');

  expect(labels).toHaveLength(pieces.length);
  labels.forEach((el, i) => {
    const { height, name, width } = pieces[i];
    const size = Number(el.getAttribute('font-size'));

    expect(el.textContent).toBe(name);
    expect(size).toBeGreaterThan(0);
    expect(size * 1.3).toBeLessThan(height);
    expect(size * name.length * 0.7).toBeLessThan(width);
  });
  fireEvent.click(screen.getByText('Z'));
  expect(input).toHaveValue('76.5');
  expect(slice().count).toBe(26);
  fireEvent.change(input, { target: { value: '60' } });
  slice();
  fireEvent.click(screen.getByText('X'));
  expect(input).toHaveValue('51.121');
});
