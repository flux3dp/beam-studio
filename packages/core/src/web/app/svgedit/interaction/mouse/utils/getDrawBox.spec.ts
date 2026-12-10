import { getDrawBox, getDrawEllipse } from './getDrawBox';

const start = { x: 100, y: 100 };

describe('test getDrawBox (rectangle)', () => {
  test('corner to corner', () => {
    expect(getDrawBox(start, { x: 400, y: 200 })).toEqual({ height: 100, width: 300, x: 100, y: 100 });
    expect(getDrawBox({ x: 400, y: 200 }, { x: 100, y: 100 })).toEqual({ height: 100, width: 300, x: 100, y: 100 });
  });

  test('Shift makes a square growing toward the drag direction', () => {
    expect(getDrawBox(start, { x: 200, y: 400 }, { isSquare: true })).toEqual({
      height: 300,
      width: 300,
      x: 100,
      y: 100,
    });
    expect(getDrawBox(start, { x: 0, y: 50 }, { isSquare: true })).toEqual({ height: 100, width: 100, x: 0, y: 0 });
  });

  test('auto-align snaps the top-left corner and keeps the far edge', () => {
    const snap = jest.fn().mockReturnValue([90, 100]);

    expect(getDrawBox(start, { x: 400, y: 200 }, { snap })).toEqual({ height: 100, width: 310, x: 90, y: 100 });
    expect(snap).toHaveBeenCalledWith(100, 100);
  });

  test('Shift takes precedence over auto-align', () => {
    const snap = jest.fn();

    getDrawBox(start, { x: 400, y: 200 }, { isSquare: true, snap });
    getDrawBox(start, { x: 400, y: 200 }, { fromCenter: true, isSquare: true, snap });
    expect(snap).not.toHaveBeenCalled();
  });

  test('Alt draws from the centre', () => {
    expect(getDrawBox(start, { x: 130, y: 110 }, { fromCenter: true })).toEqual({
      height: 20,
      width: 60,
      x: 70,
      y: 90,
    });
    expect(getDrawBox(start, { x: 70, y: 90 }, { fromCenter: true })).toEqual({ height: 20, width: 60, x: 70, y: 90 });
  });

  test('Alt + Shift draws a square from the centre', () => {
    expect(getDrawBox(start, { x: 130, y: 110 }, { fromCenter: true, isSquare: true })).toEqual({
      height: 60,
      width: 60,
      x: 70,
      y: 70,
    });
  });

  test('Alt with auto-align snaps the moving corner', () => {
    const snap = jest.fn().mockReturnValue([140, 110]);

    expect(getDrawBox(start, { x: 130, y: 110 }, { fromCenter: true, snap })).toEqual({
      height: 20,
      width: 80,
      x: 60,
      y: 90,
    });
    expect(snap).toHaveBeenCalledWith(130, 110);
  });
});

describe('test getDrawEllipse (oval)', () => {
  test('corner to corner', () => {
    expect(getDrawEllipse(start, { x: 400, y: 200 })).toEqual({ cx: 250, cy: 150, rx: 150, ry: 50 });
  });

  test('reversed drag gives the same oval', () => {
    expect(getDrawEllipse({ x: 400, y: 200 }, { x: 100, y: 100 })).toEqual({ cx: 250, cy: 150, rx: 150, ry: 50 });
  });

  test('Shift makes a circle growing toward the drag direction', () => {
    expect(getDrawEllipse(start, { x: 200, y: 400 }, { isSquare: true })).toEqual({
      cx: 250,
      cy: 250,
      rx: 150,
      ry: 150,
    });
  });

  test('Alt draws from the centre', () => {
    expect(getDrawEllipse(start, { x: 400, y: 200 }, { fromCenter: true })).toEqual({
      cx: 100,
      cy: 100,
      rx: 300,
      ry: 100,
    });
  });

  test('Alt + Shift draws a circle from the centre', () => {
    expect(getDrawEllipse(start, { x: 400, y: 200 }, { fromCenter: true, isSquare: true })).toEqual({
      cx: 100,
      cy: 100,
      rx: 300,
      ry: 300,
    });
  });

  test('auto-align snaps the box corner in corner mode and the moving point with Alt', () => {
    const snap = jest.fn().mockReturnValue([90, 100]);

    expect(getDrawEllipse(start, { x: 400, y: 200 }, { snap })).toEqual({ cx: 245, cy: 150, rx: 155, ry: 50 });
    expect(snap).toHaveBeenLastCalledWith(100, 100);

    snap.mockReturnValue([410, 200]);
    expect(getDrawEllipse(start, { x: 400, y: 200 }, { fromCenter: true, snap })).toEqual({
      cx: 100,
      cy: 100,
      rx: 310,
      ry: 100,
    });
    expect(snap).toHaveBeenLastCalledWith(400, 200);
  });

  test('a click without drag gives a zero-size oval', () => {
    expect(getDrawEllipse(start, start)).toEqual({ cx: 100, cy: 100, rx: 0, ry: 0 });
    expect(getDrawEllipse(start, start, { fromCenter: true })).toEqual({ cx: 100, cy: 100, rx: 0, ry: 0 });
  });
});
