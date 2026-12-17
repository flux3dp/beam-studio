import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import en from '@core/app/lang/en';
import { useScreenStore } from '@core/app/stores/screenStore';

import { BUILD_QUIET_MS } from '../../dialogs/RecipeGenerator/constants';
import { forgetAllSettings, getRememberedSettings, rememberSettings } from '../rememberedSettings';

import type { Outcome } from './build';
import { projects } from './catalog';
import { defaultForm } from './form';
import ProjectDialog from './ProjectDialog';

const mockImport = jest.fn();
const mockBuild = jest.fn();
const mockPopUp = jest.fn();
const close = jest.fn();
const project = projects.find((row) => row.id === 'G09')!;
const result = (widthMm: number): Outcome => ({
  build: { cut: ['M0 0H100V100H0Z'], engrave: [], font: null, heightMm: 10, widthMm },
});

jest.mock('./Assembly', () => ({ label }: { label: string }) => <canvas aria-label={label} data-testid="assembled" />);
jest.mock('./build', () => ({ buildProject: (...args: unknown[]) => mockBuild(...args) }));
jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));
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
const resetLabel = en.generators.general.reset_to_default;

// Drive the preview debounce and flush the mocked build before reading the rendered controls.
const advancePreview = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(BUILD_QUIET_MS);
  });

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  forgetAllSettings();
  useScreenStore.setState({ isMobile: false });
  mockBuild.mockResolvedValue(result(200));
});

afterEach(() => {
  jest.useRealTimers();
});

test('reset is explicit and restores focus to the first setting instead of the preview mode', async () => {
  const rack = projects.find((p) => p.id === 'G24')!;

  render(<ProjectDialog onClose={close} project={rack} />);

  const tubes = screen.getByRole('textbox', { name: rack.fields[0].label[0] });
  const reset = screen.getByRole('button', { name: resetLabel });

  expect(reset).toBeDisabled();
  expect(reset).toHaveTextContent(resetLabel);
  fireEvent.change(tubes, { target: { value: '5' } });
  expect(reset).toBeEnabled();
  fireEvent.click(reset);
  expect(mockPopUp).toHaveBeenCalledWith(expect.objectContaining({ message: en.generators.general.confirm_reset }));
  act(() => mockPopUp.mock.calls[0][0].buttons[0].onClick());
  expect(reset).toHaveFocus();
  expect(tubes).toHaveValue('5');
  fireEvent.click(reset);
  act(() => mockPopUp.mock.calls[1][0].buttons[1].onClick());
  expect(tubes).toHaveValue(defaultForm(rack).dimensions.tubes);
  expect(reset).toBeDisabled();
  await waitFor(() => expect(tubes).toHaveFocus());
  expect(mockImport).not.toHaveBeenCalled();
});

test('the compact reset keeps its accessible name and locks during import of remembered settings', async () => {
  const saved = defaultForm(project);
  let complete!: (ok: boolean) => void;

  saved.dimensions.width = '80';
  rememberSettings(project.id, saved);
  useScreenStore.setState({ isMobile: true });
  mockImport.mockReturnValueOnce(
    new Promise<boolean>((resolve) => {
      complete = resolve;
    }),
  );
  render(<ProjectDialog onClose={close} project={project} />);

  const reset = screen.getByRole('button', { name: resetLabel });

  expect(reset).toHaveAttribute('title', resetLabel);
  expect(reset).toBeEnabled();
  await advancePreview();
  expect(submit()).toBeEnabled();
  fireEvent.click(submit());
  expect(reset).toBeDisabled();
  fireEvent.click(reset);
  expect(mockPopUp).not.toHaveBeenCalled();
  await act(async () => complete(true));
  expect(close).toHaveBeenCalledTimes(1);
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
  await advancePreview();
  expect(mockBuild).toHaveBeenCalledTimes(1);

  const width = screen.getByRole('textbox', { name: 'Outer width' });

  fireEvent.change(width, { target: { value: '90' } });
  expect(submit()).toBeDisabled();
  await advancePreview();
  expect(screen.getByRole('alert')).toBeInTheDocument();
  await act(async () => complete(result(150)));
  expect(submit()).toBeDisabled();
  expect(screen.getByRole('img', { name: /301 × 10/ })).toBeVisible();
  fireEvent.change(width, { target: { value: '80' } });
  await advancePreview();
  expect(submit()).toBeEnabled();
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
  await advancePreview();
  expect(submit()).toBeEnabled();

  const preview = () => screen.getByRole('img', { name: /Clock dial/ });

  expect(preview().querySelector('[data-clock-sweep]')).toBeNull();
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Movement fit' }));
  fireEvent.click(await screen.findByText('Measured'));
  await advancePreview();
  expect(preview().querySelector('[data-clock-sweep] circle')).toHaveAttribute('r', '720');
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
  await advancePreview();
  expect(submit()).toBeEnabled();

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
  await advancePreview();
  expect(screen.getByTestId('assembled')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Cut paths'));
  expect(screen.queryByTestId('assembled')).toBeNull();
  fireEvent.change(screen.getByRole('textbox', { name: 'Outer width' }), { target: { value: '91' } });
  await advancePreview();
  expect(submit()).toBeEnabled();
  expect(screen.queryByTestId('assembled')).toBeNull();
  fireEvent.click(screen.getByText('3D'));
  expect(screen.getByTestId('assembled')).toBeInTheDocument();
});

test('reports missing glyphs at their original line in the multiline input', async () => {
  const family = projects.find((row) => row.id === 'G02')!;

  mockBuild.mockResolvedValue({ fontIssue: { characters: ['山'], code: 'missing_glyphs' } });

  const { container } = render(<ProjectDialog onClose={close} project={family} />);

  fireEvent.change(container.querySelector('#project-text')!, { target: { value: 'Family\n\nMia\n\n山\nLeo' } });
  await advancePreview();
  expect(container).toHaveTextContent('Line 5 ·');
  expect(submit()).toBeDisabled();
});
