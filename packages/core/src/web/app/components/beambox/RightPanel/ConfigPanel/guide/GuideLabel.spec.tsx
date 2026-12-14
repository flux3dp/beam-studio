import React from 'react';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { langs, supportedLangs } from '@core/app/lang';

import { artwork, type GuideTopic } from './topics';
import { getGuideText } from './getGuideText';
import GuideLabel from './GuideLabel';

describe('illustrated layer help', () => {
  const topics = Object.keys(artwork) as GuideTopic[];

  it.each(Object.keys(supportedLangs))('has a description and section names for every illustration in %s', (locale) => {
    const lang = langs[locale];
    const copy = getGuideText(lang);
    const { groups, offset } = lang.beambox.right_panel.laser_panel.guide;

    expect(Object.keys(copy).sort()).toEqual([...topics].sort());
    expect(Object.keys(groups)).toEqual(Object.keys(langs.en.beambox.right_panel.laser_panel.guide.groups));
    expect([offset, ...Object.values(groups), ...Object.values(copy)].every((text) => text.trim().length > 0)).toBe(
      true,
    );

    if (locale !== 'en') {
      const english = getGuideText(langs.en);

      expect(topics.filter((key) => copy[key] === english[key])).toEqual([]);
    }
  });

  it('keeps a separate question button after the parameter and opens help across its hit area', () => {
    const title = langs.en.beambox.right_panel.laser_panel.kerf;
    const { container } = render(<GuideLabel title={title} topic="kerf" />);
    const button = screen.getByRole('button');

    expect(button).toContainElement(container.querySelector('svg[data-icon="question-circle"]'));
    expect(button.previousElementSibling).toHaveTextContent(title);
    expect(button.previousElementSibling?.previousElementSibling).toHaveAttribute('viewBox', '0 0 24 24');
    fireEvent.mouseEnter(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(button);
    fireEvent.mouseLeave(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
  });

  it('shows a diagram on label hover or keyboard focus, pins independently and dismisses before the dialog', async () => {
    const onKeyDown = jest.fn();
    const title = langs.en.beambox.right_panel.laser_panel.cross_hatch;

    render(
      <div onKeyDown={onKeyDown}>
        <GuideLabel htmlFor="fill" title={title} topic="crossHatch" />
        <input id="fill" type="checkbox" />
      </div>,
    );

    const button = screen.getByRole('button');
    const label = screen.getByText(title);
    const input = screen.getByRole('checkbox');

    expect(button).toHaveAccessibleDescription(getGuideText(langs.en).crossHatch);
    fireEvent.mouseEnter(label);
    await waitFor(() =>
      expect(document.querySelector('[id$="-popover"] svg')).toHaveAttribute('viewBox', '0 0 240 88'),
    );
    fireEvent.click(button);
    fireEvent.mouseLeave(label);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(input).not.toBeChecked();
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(onKeyDown).not.toHaveBeenCalled();
    fireEvent.blur(button);
    fireEvent.focus(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(label);
    expect(input).toBeChecked();
  });
});
