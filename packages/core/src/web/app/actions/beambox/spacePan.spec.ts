const mockIsFocusingOnInputs = jest.fn();

jest.mock('@core/helpers/shortcuts', () => ({
  isFocusingOnInputs: () => mockIsFocusingOnInputs(),
}));

import { shouldStartSpacePan } from './spacePan';

const pressSpaceOn = (target: Element, key = ' '): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { bubbles: true, key });

  Object.defineProperty(event, 'target', { value: target });

  return event;
};

describe('shouldStartSpacePan', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="workarea" tabindex="-1"></div>
      <div class="ant-modal" role="dialog"><button id="modal-btn">Skip</button><input type="checkbox" id="modal-check" /></div>
      <div role="alertdialog"><button id="alert-btn">OK</button></div>
      <dialog open><button id="native-btn">Close</button></dialog>
    `;
    mockIsFocusingOnInputs.mockReturnValue(false);
  });

  it('pans when Space is pressed on the canvas or the page', () => {
    expect(shouldStartSpacePan(pressSpaceOn(document.getElementById('workarea')!))).toBe(true);
    expect(shouldStartSpacePan(pressSpaceOn(document.body))).toBe(true);
  });

  it('leaves Space to the focused control inside a dialog', () => {
    for (const id of ['modal-btn', 'modal-check', 'alert-btn', 'native-btn']) {
      expect(shouldStartSpacePan(pressSpaceOn(document.getElementById(id)!))).toBe(false);
    }
  });

  it('ignores other keys and text fields', () => {
    expect(shouldStartSpacePan(pressSpaceOn(document.body, 'a'))).toBe(false);

    mockIsFocusingOnInputs.mockReturnValue(true);
    expect(shouldStartSpacePan(pressSpaceOn(document.body))).toBe(false);
  });
});
