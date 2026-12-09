import type { KeyboardEvent } from 'react';

import { openCollapseWithSpace } from './collapseKeys';

const createEvent = (key: string, className: string) => {
  const target = document.createElement('div');

  target.className = className;
  target.click = jest.fn();

  return { key, preventDefault: jest.fn(), target } as unknown as KeyboardEvent<HTMLElement>;
};

describe('test openCollapseWithSpace', () => {
  test('opens a collapse header on Space', () => {
    const event = createEvent(' ', 'ant-collapse-header');

    openCollapseWithSpace(event);
    expect((event.target as HTMLElement).click).toHaveBeenCalledTimes(1);
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
  });

  test('leaves Enter to antd', () => {
    const event = createEvent('Enter', 'ant-collapse-header');

    openCollapseWithSpace(event);
    expect((event.target as HTMLElement).click).not.toHaveBeenCalled();
  });

  test('leaves Space alone elsewhere', () => {
    const event = createEvent(' ', 'ant-collapse-content');

    openCollapseWithSpace(event);
    expect((event.target as HTMLElement).click).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });
});
