import type { ChangeElementCommand } from '../history/history';

// Reflow may move the baseline and the pivot even when only size was edited.
export function recordReflow(text: SVGTextElement) {
  const keys = ['x', 'y', 'transform'];
  const before = keys.map((key) => text.getAttribute(key));

  return (command: ChangeElementCommand) => {
    keys.forEach((key, index) => {
      const after = text.getAttribute(key);

      if (after !== before[index] || key in command.oldValues || (key === 'transform' && after)) {
        command.oldValues[key] = before[index];
        command.newValues[key] = after;
      }
    });
  };
}
