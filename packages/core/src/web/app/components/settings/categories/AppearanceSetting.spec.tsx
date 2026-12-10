import React, { act } from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

const mockStored: Record<string, unknown> = {};

// staged values over saved ones, like the real store
jest.mock('@core/app/components/settings/shared/hooks/useSettingStore', () => {
  const { create } = jest.requireActual('zustand');

  return {
    useSettingStore: create((set: any, get: any) => ({
      configChanges: {},
      getConfig: (key: string) => (key in get().configChanges ? get().configChanges[key] : mockStored[key]),
      setConfig: (key: string, value: unknown) => set({ configChanges: { ...get().configChanges, [key]: value } }),
    })),
  };
});

import { useAppearanceStore } from '@core/app/stores/appearanceStore';
import { useSettingStore } from '@core/app/components/settings/shared/hooks/useSettingStore';
import langEn from '@core/app/lang/en';

import { getAppearanceDescription } from './appearanceDescription';
import AppearanceSetting from './AppearanceSetting';

const t = langEn.appearance;

const setSaved = (choice: 'dark' | 'light' | 'system' | undefined, systemPrefersDark?: boolean) => {
  mockStored.appearance = choice;
  useAppearanceStore.setState({
    choice: choice ?? 'system',
    effective: choice === 'dark' || (choice !== 'light' && systemPrefersDark) ? 'dark' : 'light',
    isEnabled: true,
    systemPrefersDark,
  });
};

const getDescription = () => {
  const combobox = screen.getByRole('combobox');

  return document.getElementById(combobox.getAttribute('aria-describedby')!)!.textContent;
};

const getLiveRegion = (container: HTMLElement) => container.querySelector('[aria-live="polite"]')!;

describe('AppearanceSetting', () => {
  beforeEach(() => {
    delete mockStored.appearance;
    useSettingStore.setState({ configChanges: {} });
  });

  describe('description (PRD §7.1)', () => {
    test.each([
      ['system', 'system', false, t.system_light],
      ['system', 'system', true, t.system_dark],
      ['system', 'system', undefined, t.system_light],
      ['system', 'dark', true, t.system_pending],
      ['system', 'light', false, t.system_pending],
      ['dark', 'system', false, t.canvas_note],
      ['light', 'dark', true, t.canvas_note],
    ] as const)('staged %s, saved %s, system dark %s', (staged, saved, systemPrefersDark, expected) => {
      expect(getAppearanceDescription({ saved, staged, systemPrefersDark, t })).toBe(expected);
    });
  });

  test('a labelled field with System, Light and Dark, showing the saved choice (absent means System)', () => {
    setSaved(undefined, false);
    render(<AppearanceSetting />);

    const combobox = screen.getByRole('combobox');

    expect(combobox).toHaveAccessibleName(t.label);
    expect(document.querySelector('.ant-select-selection-item')).toHaveTextContent(t.system);
    // the saved choice and the palette it gives are told apart
    expect(getDescription()).toBe(t.system_light);
  });

  test('keyboard: open, arrow to a choice and Enter stages it; the app does not change before Apply', () => {
    setSaved('system', false);
    render(<AppearanceSetting />);

    const combobox = screen.getByRole('combobox');

    fireEvent.focus(combobox);
    fireEvent.keyDown(combobox, { key: 'ArrowDown', keyCode: 40, which: 40 });
    fireEvent.keyDown(combobox, { key: 'ArrowDown', keyCode: 40, which: 40 });
    fireEvent.keyDown(combobox, { key: 'ArrowDown', keyCode: 40, which: 40 });
    fireEvent.keyDown(combobox, { key: 'Enter', keyCode: 13, which: 13 });

    expect(useSettingStore.getState().configChanges).toEqual({ appearance: 'dark' });
    expect(document.querySelector('.ant-select-selection-item')).toHaveTextContent(t.dark);
    expect(getDescription()).toBe(t.canvas_note);
    expect(useAppearanceStore.getState().effective).toBe('light');
  });

  test('choosing System over a saved explicit choice says it follows the device on Apply', () => {
    setSaved('dark');
    render(<AppearanceSetting />);
    expect(getDescription()).toBe(t.canvas_note);

    act(() => useSettingStore.getState().setConfig('appearance', 'system'));
    expect(getDescription()).toBe(t.system_pending);
  });

  test('an OS change while Preferences is open updates the description and announces it politely', () => {
    setSaved('system', false);

    const { container } = render(<AppearanceSetting />);

    // nothing is announced on opening: the field's description already reads it
    expect(getLiveRegion(container)).toHaveTextContent('');

    act(() => useAppearanceStore.setState({ effective: 'dark', systemPrefersDark: true }));
    expect(getDescription()).toBe(t.system_dark);
    expect(getLiveRegion(container)).toHaveTextContent(t.system_dark);
  });
});
