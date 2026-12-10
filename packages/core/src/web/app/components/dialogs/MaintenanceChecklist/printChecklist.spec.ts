import { getScheduleForModel } from '@core/app/constants/maintenance';
import type { MachineMaintenanceRecord } from '@core/helpers/maintenance/records';

import printChecklist from './printChecklist';

const readPrintedHtml = async (record: MachineMaintenanceRecord): Promise<string> => {
  let printed: Blob | undefined;

  URL.createObjectURL = jest.fn((blob: Blob) => {
    printed = blob;

    return 'blob:print';
  });
  URL.revokeObjectURL = jest.fn();
  printChecklist({ machineLabel: 'Lab', material: 'paper', record, schedule: getScheduleForModel('fbb2')! });
  document.querySelectorAll('iframe').forEach((iframe) => iframe.remove());

  return new Promise((resolve) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result as string);
    reader.readAsText(printed!);
  });
};

const rowOf = (html: string, name: string) => html.split('<tr>').find((row) => row.includes(name)) ?? '';

describe('printChecklist usage rows (Must not change: print the reason, not a fabricated date)', () => {
  const record: MachineMaintenanceRecord = {
    machineKey: 'FBB2TEST0007',
    model: 'fbb2',
    tasks: {
      chassis: {
        lastDoneAt: '2026-12-09T02:00:00.000Z',
        usage: { dueSince: '2026-12-10T04:00:00.000Z', jobsBaseline: 0 },
      },
      honeycomb: { lastDoneAt: '2026-12-10T05:00:00.000Z', usage: { jobsBaseline: 1 } },
      screen: { lastDoneAt: '2026-12-10T02:00:00.000Z' },
    },
    usage: {
      completedJobs: 1,
      operatingDays: 1,
      runningSeconds: 60,
      trackingSince: '2026-12-01T00:00:00.000Z',
      version: 2,
    },
  };

  it('prints the event a per-operation row waits for, and keeps calendar dates', async () => {
    const html = await readPrintedHtml(record);

    expect(rowOf(html, 'Chassis Cleaning')).toContain('Due since Dec 10');
    expect(rowOf(html, 'Chassis Cleaning')).toContain('Overdue');
    expect(rowOf(html, 'Honeycomb Table Cleaning')).toContain('After the next completed job');
    expect(rowOf(html, 'Screen Cleaning')).toContain('2026-12-24');
  });
});
