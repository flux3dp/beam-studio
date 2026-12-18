import BackClosed from './sensors/backlid-closed.svg';
import BackOpen from './sensors/backlid-opened.svg';
import BottomClosed from './sensors/bottom-closed.svg';
import BottomOpen from './sensors/bottom-opened.svg';
import DoorClosed from './sensors/door-closed.svg';
import DoorOpen from './sensors/door-opened.svg';

// Unmodified Ador-panel 5ab49ff6 src/assets/icon/sensor. The panel maps d0, d1 and d2
// in src/constants/sensorReport.tsx. The order of answers varies across guides.
const sensors = {
  901: {
    Closed: { hint: 'The lid lies flat.', Icon: DoorClosed },
    Open: { hint: 'The lid is tilted up.', Icon: DoorOpen },
  },
  903: {
    Closed: { hint: 'White bar inside the frame.', Icon: BottomClosed },
    Open: { hint: 'Gray bar below the frame.', Icon: BottomOpen },
  },
  920: {
    Closed: { hint: 'Top bar inside the outline.', Icon: BackClosed },
    Open: { hint: 'Top bar above the outline.', Icon: BackOpen },
  },
};

export function panelExample(code: number, step: string, label: string) {
  if (step !== 'status' && step !== 'baseStatus') return;

  if (code !== 901 && code !== 903 && code !== 920) return;

  if (label !== 'Open' && label !== 'Closed') return;

  return sensors[code][label];
}
