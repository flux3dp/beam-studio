import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import en from '@core/app/lang/en';

import type { ChecklistMachine } from '../useChecklistMachine';

import TaskRow from './TaskRow';

const machine: ChecklistMachine = { availability: 'live', key: 'serial:FAKESN0001', model: 'fbm2', name: 'Lab A' };

const renderRow = (props: Partial<React.ComponentProps<typeof TaskRow>> = {}) =>
  render(
    <ul>
      <TaskRow
        machine={machine}
        onPrimary={jest.fn()}
        onStatusChange={jest.fn()}
        primary={{ available: true }}
        status="todo"
        task="test-engraving"
        unsaved={false}
        {...props}
      />
    </ul>,
  );

describe('TaskRow', () => {
  test('a machine that makes the example offers it first and reading beside it', () => {
    const onPrimary = jest.fn();
    const onReadGuide = jest.fn();

    renderRow({ onPrimary, onReadGuide, primary: { available: true, firstProject: true } });

    const buttons = screen.getAllByRole('button').map((button) => button.textContent);

    expect(buttons).toEqual([
      en.first_project_guide.make_example,
      en.first_project_guide.title_read,
      en.machine_checklist.already_done,
      en.machine_checklist.skip,
    ]);

    fireEvent.click(screen.getByText(en.first_project_guide.title_read));
    expect(onReadGuide).toHaveBeenCalledTimes(1);
    expect(onPrimary).not.toHaveBeenCalled();
  });

  test('other machines keep View steps and no separate reading action', () => {
    renderRow();

    expect(screen.getByText(en.machine_checklist.view_steps)).toBeInTheDocument();
    expect(screen.queryByText(en.first_project_guide.title_read)).toBeNull();
  });

  test('a Done arriving from elsewhere shows the check at rest; another machine’s list starts at rest too', () => {
    const { rerender } = renderRow();
    const rowProps = {
      onPrimary: jest.fn(),
      onStatusChange: jest.fn(),
      primary: { available: true },
      task: 'test-engraving' as const,
      unsaved: false,
    };

    fireEvent.click(screen.getByText(en.machine_checklist.already_done));
    rerender(
      <ul>
        <TaskRow {...rowProps} machine={machine} status="done" />
      </ul>,
    );
    expect(screen.getByTestId('check-medallion')).toHaveClass('settle');

    // the same row component, now showing another machine that is already done
    rerender(
      <ul>
        <TaskRow {...rowProps} machine={{ ...machine, key: 'serial:FAKESN0002' }} status="done" />
      </ul>,
    );
    expect(screen.getByTestId('check-medallion')).not.toHaveClass('settle');
  });
});
