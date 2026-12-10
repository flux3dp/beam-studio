import { getDpiClearance } from './useDpiClearance';

const rect = (left: number, top: number, right: number, bottom: number) => ({ bottom, left, right, top });

describe('test getDpiClearance', () => {
  const container = rect(0, 0, 800, 600);

  test('reserves nothing without a DPI readout', () => {
    expect(getDpiClearance({ container, isColumn: false })).toEqual({ lift: 0, reserve: 0 });
  });

  test('reserves the DPI readout width plus 8px in the row layout', () => {
    expect(
      getDpiClearance({ container: rect(100, 0, 900, 600), dpi: rect(131, 561, 281, 580), isColumn: false }),
    ).toEqual({ lift: 0, reserve: 189 });
  });

  test('lifts the stacked button above the DPI readout when it is over it', () => {
    expect(
      getDpiClearance({
        active: rect(150, 550, 310, 580),
        container: rect(0, 0, 320, 600),
        dpi: rect(25, 526, 175, 545),
        isColumn: true,
        time: rect(160, 498, 310, 542),
      }),
    ).toEqual({ lift: 24, reserve: 183 });
  });

  test('does not lift the stacked button when it is clear of the DPI readout', () => {
    expect(
      getDpiClearance({
        active: rect(150, 550, 310, 580),
        container: rect(0, 0, 320, 600),
        dpi: rect(25, 526, 175, 545),
        isColumn: true,
        time: rect(200, 498, 310, 542),
      }),
    ).toEqual({ lift: 0, reserve: 183 });
  });

  test('does not lift when the active pill is already higher than the DPI readout', () => {
    expect(
      getDpiClearance({
        active: rect(150, 500, 310, 540),
        container: rect(0, 0, 320, 600),
        dpi: rect(25, 526, 175, 545),
        isColumn: true,
        time: rect(160, 448, 310, 492),
      }),
    ).toEqual({ lift: 0, reserve: 183 });
  });
});
