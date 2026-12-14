import React from 'react';
import fs from 'node:fs';
import path from 'node:path';

import { fireEvent, render } from '@testing-library/react';

import { getScheduleForModel, modelsWithSchedule } from '@core/app/constants/maintenance';
import i18n from '@core/helpers/i18n';

const mockData = jest.fn();
const mockMark = jest.fn();

jest.mock('../useMaintenanceData', () => ({ useMaintenanceData: () => mockData() }));
jest.mock('../useMaintenanceActions', () => ({
  useMaintenanceActions: () => ({ markTask: mockMark, setMaterial: jest.fn() }),
}));
jest.mock('@core/helpers/confetti', () => ({ popConfetti: jest.fn() }));
jest.mock('../optical', () => () => <div>Guide</div>);

import Body from './Body';

describe('illustrated task list', () => {
  beforeEach(() => jest.clearAllMocks());
  test.each(modelsWithSchedule)('matches the %s catalog and gates the guide', async (model) => {
    const schedule = getScheduleForModel(model)!;

    mockData.mockReturnValue({ material: 'paper', schedule, selection: { key: 'machine', model } });

    const { container, findByText, queryByRole } = render(<Body />);
    const icons = [...container.querySelectorAll('img')].map((img) => img.getAttribute('src'));

    expect(icons).toHaveLength(schedule.tasks.length);
    for (const task of schedule.tasks) {
      const file = `maintenance/${task.langKey === 'optical_unboxing' ? 'optical_inspection' : task.langKey}.webp`;

      expect(icons).toContain(`core-img/${file}`);
      expect(fs.existsSync(path.resolve(__dirname, '../../../../../assets/img', file))).toBe(true);
    }

    const button = queryByRole('button', { name: i18n.lang.maintenance.actions.run });

    if (model === 'fbm2') {
      expect(button!.parentElement!.parentElement).toHaveTextContent(
        i18n.lang.maintenance.tasks.optical_inspection.name,
      );
      fireEvent.click(button!);
      expect(await findByText('Guide')).toBeInTheDocument();
      expect(mockMark).not.toHaveBeenCalled();
    } else {
      expect(button).toBeNull();
    }
  });
});
