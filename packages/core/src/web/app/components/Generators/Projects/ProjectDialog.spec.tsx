import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { forgetAllSettings, getRememberedSettings } from '../rememberedSettings';

import type { Outcome } from './build';
import { projects } from './catalog';
import ProjectDialog from './ProjectDialog';

const mockImport = jest.fn();
const mockBuild = jest.fn();
const close = jest.fn();
const project = projects.find((row) => row.id === 'G09')!;
const result = (widthMm: number): Outcome => ({
  build: { cut: ['M0 0H100V100H0Z'], engrave: [], font: null, heightMm: 10, widthMm },
});

jest.mock('./Assembly', () => ({ label }: { label: string }) => <canvas aria-label={label} data-testid="assembled" />);
jest.mock('./build', () => ({ buildProject: (...args: unknown[]) => mockBuild(...args) }));
jest.mock('../../dialogs/RecipeGenerator/exportToCanvas', () => ({
  importRecipeBuild: (...args: unknown[]) => mockImport(...args),
}));
jest.mock('../../dialogs/RecipeGenerator/components/FontField', () => () => null);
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

beforeEach(() => {
  jest.clearAllMocks();
  forgetAllSettings();
  mockBuild.mockResolvedValue(result(200));
});
test('ignores a late preview, blocks oversize plans and only remembers a successful import', async () => {
  let complete!: (value: Outcome) => void;

  mockBuild
    .mockReturnValueOnce(
      new Promise<Outcome>((resolve) => {
        complete = resolve;
      }),
    )
    .mockResolvedValueOnce(result(301));
  render(<ProjectDialog onClose={close} project={project} />);
  await waitFor(() => expect(mockBuild).toHaveBeenCalledTimes(1));

  const width = screen.getByRole('textbox', { name: 'Outer width' });

  fireEvent.change(width, { target: { value: '90' } });
  expect(submit()).toBeDisabled();
  await screen.findByRole('alert');
  await act(async () => complete(result(150)));
  expect(submit()).toBeDisabled();
  expect(screen.getByRole('img', { name: /301 × 10/ })).toBeVisible();
  fireEvent.change(width, { target: { value: '80' } });
  await waitFor(() => expect(submit()).toBeEnabled());
  mockImport.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  fireEvent.click(submit());
  await screen.findByRole('alert');
  expect(close).not.toHaveBeenCalled();
  expect(getRememberedSettings('G09')).toBeUndefined();
  fireEvent.click(submit());
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
  expect(mockImport).toHaveBeenCalledWith({ title: 'Swivel lid box' }, expect.objectContaining({ widthMm: 200 }));
  expect(getRememberedSettings('G09')).toMatchObject({ dimensions: { width: '80' } });
});
test('cancel before editing leaves the document untouched', () => {
  render(<ProjectDialog onClose={close} project={project} />);
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(close).toHaveBeenCalledTimes(1);
  expect(mockImport).not.toHaveBeenCalled();
});

test('sweeps only appear on the material view when the clock hardware is measured', async () => {
  const dial = projects.find((p) => p.id === 'G21')!;

  render(<ProjectDialog onClose={close} project={dial} />);
  await waitFor(() => expect(submit()).toBeEnabled());

  const preview = () => screen.getByRole('img', { name: /Clock dial/ });

  expect(preview().querySelector('[data-clock-sweep]')).toBeNull();
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Movement fit' }));
  fireEvent.click(await screen.findByText('Measured'));
  await waitFor(() => expect(preview().querySelector('[data-clock-sweep] circle')).toHaveAttribute('r', '720'));
  fireEvent.click(screen.getByText('Cut paths'));
  expect(preview().querySelector('[data-clock-sweep]')).toBeNull();
  fireEvent.change(screen.getByRole('textbox', { name: 'Dial thickness' }), { target: { value: '6' } });
  expect(screen.getByText(/Thread is 1 mm short/)).toBeVisible();
});

test('the first sheet alone previews engraving and sheet navigation never changes the imported kit', async () => {
  const frame = projects.find((p) => p.id === 'G15')!;
  const kit = {
    cut: ['M0 0H50V50H0Z', 'M0 0H80V80H0Z'],
    engrave: ['M10 10H20V20H10Z'],
    engraveOnFirstPage: true,
    font: null,
    heightMm: 8,
    pages: [[0], [1]],
    widthMm: 8,
  };

  mockBuild.mockResolvedValueOnce({ build: kit });
  render(<ProjectDialog onClose={close} project={frame} />);
  await waitFor(() => expect(submit()).toBeEnabled());

  const preview = screen.getByRole('img', { name: /Arch photo frame/ });

  expect(preview.querySelector('[data-operation="engrave"]')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Sheet 2'));
  expect(preview.querySelector('[data-operation="engrave"]')).toBeNull();
  expect(preview.querySelector('[data-operation="cut"]')).toHaveAttribute('d', kit.cut[1]);
  mockImport.mockResolvedValueOnce(true);
  fireEvent.click(submit());
  await waitFor(() => expect(mockImport).toHaveBeenCalledWith({ title: frame.name[0] }, kit));
});

test('starts a kit in 3D and keeps explicit flat views on parameter changes', async () => {
  const build = {
    cut: ['M0 0H50V50H0Z', 'M0 0H80V80H0Z'],
    engrave: [],
    font: null,
    heightMm: 8,
    parts: [{ cuts: [0] }, { cuts: [1] }],
    widthMm: 8,
  };

  mockBuild.mockResolvedValue({ build });
  render(<ProjectDialog onClose={close} project={project} />);
  expect(await screen.findByTestId('assembled')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Cut paths'));
  expect(screen.queryByTestId('assembled')).toBeNull();
  fireEvent.change(screen.getByRole('textbox', { name: 'Outer width' }), { target: { value: '91' } });
  await waitFor(() => expect(submit()).toBeEnabled());
  expect(screen.queryByTestId('assembled')).toBeNull();
  fireEvent.click(screen.getByText('3D'));
  expect(screen.getByTestId('assembled')).toBeInTheDocument();
});
