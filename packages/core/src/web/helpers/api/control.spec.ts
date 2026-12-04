jest.mock('@core/helpers/websocket', () => jest.fn());
jest.mock('@core/helpers/rsa-key', () => jest.fn(() => 'rsa-key'));

import Control from './control';

/**
 * The device's control task takes one recv() per command (≤ 4096 bytes, one TCP segment over
 * a network), so `galvoExec` sends anything longer in 1024-character pieces behind a
 * `chunk_begin`, each piece acknowledged, the last answered by the command itself.
 */
describe('Control.galvoExec', () => {
  const makeControl = (answers: (command: string) => string) => {
    const control = new Control('uuid');
    const sent: string[] = [];

    (control as any).mode = 'control_task';
    jest.spyOn(control, 'useWaitAnyResponse').mockImplementation(async (command: string) => {
      sent.push(command);

      return { data: answers(command) };
    });

    return { control, sent };
  };

  test('a short command goes out as one message', async () => {
    const { control, sent } = makeControl(() => 'ok');

    await expect(control.galvoExec({ head: 12, op: 'frame' })).resolves.toBe('ok');
    expect(sent).toEqual(['galvo_exec {"head":12,"op":"frame"}']);
  });

  test('a long command is announced, cut into 1024-character pieces, and answered by its last piece', async () => {
    const paths = Array.from({ length: 400 }, (_, i) => [
      [i, i],
      [i + 1, i],
    ]);
    const payload = { head: 12, op: 'paths', paths };
    const command = `galvo_exec ${JSON.stringify(payload)}`;
    const { control, sent } = makeControl((cmd) =>
      cmd === command.slice(-(command.length % 1024)) ? 'fail BAD_ARGS' : 'ok',
    );

    expect(command.length).toBeGreaterThan(1024);

    await expect(control.galvoExec(payload)).resolves.toBe('fail BAD_ARGS');

    expect(sent[0]).toBe(`chunk_begin ${command.length} 1024`);

    const pieces = sent.slice(1);

    expect(pieces.join('')).toBe(command);
    expect(pieces.slice(0, -1).every((p) => p.length === 1024)).toBe(true);
    expect(pieces[pieces.length - 1].length).toBe(command.length % 1024 || 1024);
  });

  test('stops at the first piece the device refuses', async () => {
    const payload = {
      head: 12,
      op: 'paths',
      paths: Array.from({ length: 300 }, (_, i) => [
        [i, 0],
        [i, 1],
      ]),
    };
    const { control, sent } = makeControl((cmd) => (cmd.startsWith('chunk_begin') ? 'ok' : 'fail BAD_CHUNK'));

    await expect(control.galvoExec(payload)).resolves.toBe('fail BAD_CHUNK');
    expect(sent).toHaveLength(2);
  });

  test('refuses to chunk a command that is not ASCII', async () => {
    const payload = { head: 12, note: 'é'.repeat(1100), op: 'paths' };
    const { control, sent } = makeControl(() => 'ok');

    await expect(control.galvoExec(payload)).rejects.toThrow('ASCII');
    expect(sent).toEqual([]);
  });

  test('is refused outside the control task', async () => {
    const control = new Control('uuid');

    await expect(control.galvoExec({})).rejects.toThrow();
  });
});

describe('Control.addTask', () => {
  test('an overflowing queue drops the tasks still waiting, not the one in flight', async () => {
    const control = new Control('uuid');
    let finishInFlight: (value: string) => void = () => {};
    const inFlight = control.addTask(() => new Promise<string>((resolve) => (finishInFlight = resolve)));
    const ran: number[] = [];
    const waiting = Array.from({ length: 31 }, (_, i) =>
      control.addTask(async () => {
        ran.push(i);

        return i;
      }),
    );
    const late = control.addTask(async () => 'late');

    // the 32nd addTask found 31 waiting and dropped them
    await Promise.all(waiting.map((p) => expect(p).rejects.toThrow('TASK_QUEUE_OVERFLOW')));
    // the task in flight was not reset: the late one waits for it instead of going out on top of it
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(ran).toEqual([]);

    let lateDone = false;

    late.then(() => (lateDone = true));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(lateDone).toBe(false);

    finishInFlight('in flight');
    await expect(inFlight).resolves.toBe('in flight');
    await expect(late).resolves.toBe('late');
  });
});

describe('Control.rawReadSp100', () => {
  const makeControl = () => {
    const control = new Control('uuid');
    let listener: (response: any) => void = () => {};

    (control as any).mode = 'raw';
    jest.spyOn(control, 'on').mockImplementation(((event: string, cb: any) => {
      if (event === 'command-message') listener = cb;

      return control;
    }) as any);
    jest.spyOn(control, 'removeCommandListeners').mockImplementation(() => {});

    return { control, push: (text: string) => listener({ status: 'raw', text }) };
  };

  test('takes the lines the machine pushes by itself, in 0.1 mm, with the gantry position', async () => {
    const { control, push } = makeControl();
    const reading = control.rawReadSp100(2);

    push('[SP100:n=3,x=361.352,y=94.750,z=114.488,d=1838,s=0,t=30]\r\n');
    push('[SP100:n=3,x=361.352,y=94.750,z=114.488,d=1837,s=0,t=30]\r\n[SP100:n=3,x=1,y=2,z=3,d=1,s=0,t=30]');
    await expect(reading).resolves.toEqual([
      { distance: 183.8, x: 361.352, y: 94.75, z: 114.488 },
      { distance: 183.7, x: 361.352, y: 94.75, z: 114.488 },
    ]);
  });

  test('passes over failed readings and lines cut or merged in transit', async () => {
    const { control, push } = makeControl();
    const reading = control.rawReadSp100(2);

    push('[SP100:n=3,x=1,y=2,z=3,d=0,s=0,t=30]');
    push('[SP100:n=3,x=1,y=2,z=3,d=1800,s=4,t=30]');
    // two lines run together: the first lost its end, the second is whole
    push('[SP100:n=3,x=1,y=2,z=3,d=18[SP100:n=3,x=1,y=2,z=3,d=1900,s=0,t=30]');
    push('[SP100:n=3,x=1,y');
    push('=2,z=3,d=2012,s=0,t=30]');
    await expect(reading).resolves.toEqual([
      { distance: 190, x: 1, y: 2, z: 3 },
      { distance: 201.2, x: 1, y: 2, z: 3 },
    ]);
  });

  test('is refused outside raw mode', () => {
    const control = new Control('uuid');

    expect(() => control.rawReadSp100(1)).toThrow();
  });
});

describe('Control.rawIsQuiet', () => {
  const makeControl = () => {
    const control = new Control('uuid');
    let listener: (response: any) => void = () => {};

    (control as any).mode = 'raw';
    jest.spyOn(control, 'on').mockImplementation(((event: string, cb: any) => {
      if (event === 'command-message') listener = cb;

      return control;
    }) as any);
    jest.spyOn(control, 'removeCommandListeners').mockImplementation(() => {});

    return { control, push: (text: string) => listener({ status: 'raw', text }) };
  };

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('is quiet when nothing matching arrives in the time given', async () => {
    const { control, push } = makeControl();
    const quiet = control.rawIsQuiet(/SP100/, 400);

    push('ok\r\n');
    jest.advanceTimersByTime(400);
    await expect(quiet).resolves.toBe(true);
    expect(control.removeCommandListeners).toHaveBeenCalledTimes(1);
  });

  test('is not quiet as soon as a matching line arrives', async () => {
    const { control, push } = makeControl();
    const quiet = control.rawIsQuiet(/SP100/, 400);

    push('[SP100:n=3,x=1,y=2,z=3,d=1838,s=0,t=30]\r\n');
    await expect(quiet).resolves.toBe(false);
  });

  test('is refused outside raw mode', () => {
    expect(() => new Control('uuid').rawIsQuiet(/SP100/)).toThrow();
  });
});

describe('Control.getI2cSensorReport', () => {
  test('reads the json out of the "ok {...}" value', async () => {
    const control = new Control('uuid');

    jest
      .spyOn(control, 'useWaitOKResponse')
      .mockResolvedValue({ data: [], response: { status: 'ok', value: 'ok {"z_pos": 97.98, "sample_distance": 1836}' } });
    await expect(control.getI2cSensorReport()).resolves.toEqual({ sample_distance: 1836, z_pos: 97.98 });
    expect(control.useWaitOKResponse).toHaveBeenCalledWith('play get get_i2c_sensor_report');
  });
});

describe('Control device settings', () => {
  const makeControl = (mode: string) => {
    const control = new Control('uuid');

    (control as any).mode = mode;
    jest.spyOn(control, 'useWaitAnyResponse').mockResolvedValue({ status: 'ok', value: '1' } as any);

    return control;
  };

  test('are sent as before outside raw mode', async () => {
    const control = makeControl('');

    await expect(control.getDeviceSetting('toolhead_shift')).resolves.toEqual({ status: 'ok', value: '1' });
    await control.setDeviceSetting('toolhead_shift', '{}');
    await control.deleteDeviceSetting('toolhead_shift');
    expect((control.useWaitAnyResponse as jest.Mock).mock.calls).toEqual([
      ['config get toolhead_shift'],
      ['config set toolhead_shift {}'],
      ['config del toolhead_shift'],
    ]);
  });

  test('are refused in raw mode without anything going to the machine', async () => {
    const control = makeControl('raw');

    await expect(control.getDeviceSetting('toolhead_shift')).rejects.toThrow('raw mode');
    await expect(control.setDeviceSetting('toolhead_shift', '{}')).rejects.toThrow('raw mode');
    await expect(control.deleteDeviceSetting('toolhead_shift')).rejects.toThrow('raw mode');
    expect(control.useWaitAnyResponse).not.toHaveBeenCalled();
  });
});
