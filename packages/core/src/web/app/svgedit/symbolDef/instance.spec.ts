jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/app/svgedit/layer/layerManager', () => ({}));

const mockChangeElementCommand = jest.fn();

jest.mock('@core/app/svgedit/history/history', () => ({
  ChangeElementCommand: class {
    constructor(...args: any[]) {
      mockChangeElementCommand(...args);
    }
  },
}));

jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGAsync: jest.fn() }));

import { removeGroupIds } from './instance';

describe('removeGroupIds', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = `
      <svg>
        <g id="root" data-group-ids="xg_outer" data-group-angles="30">
          <rect id="plain" />
          <g id="nested" data-group-ids="xg_inner xg_outer"><path id="leaf" data-group-angles="0 0" /></g>
        </g>
      </svg>`;
  });

  test('clears the ids and angles of the element and its descendants, recording the old values', () => {
    const root = document.getElementById('root')!;
    const addSubCommand = jest.fn();

    removeGroupIds(root, { addSubCommand } as any);

    expect(document.querySelectorAll('[data-group-ids], [data-group-angles]')).toHaveLength(0);
    expect(addSubCommand).toHaveBeenCalledTimes(3);
    expect(mockChangeElementCommand).toHaveBeenCalledWith(root, {
      'data-group-angles': '30',
      'data-group-ids': 'xg_outer',
    });
    expect(mockChangeElementCommand).toHaveBeenCalledWith(document.getElementById('nested'), {
      'data-group-ids': 'xg_inner xg_outer',
    });
    expect(mockChangeElementCommand).toHaveBeenCalledWith(document.getElementById('leaf'), {
      'data-group-angles': '0 0',
    });
  });

  test('without a batch command it records nothing', () => {
    removeGroupIds(document.getElementById('root')!);

    expect(document.querySelectorAll('[data-group-ids], [data-group-angles]')).toHaveLength(0);
    expect(mockChangeElementCommand).not.toHaveBeenCalled();
  });
});
