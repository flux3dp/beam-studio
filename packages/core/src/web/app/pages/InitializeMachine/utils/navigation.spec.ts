import { backToConnectionTypes, backToGuide } from './navigation';

describe('test setup navigation', () => {
  beforeEach(() => {
    window.location.hash = '';
  });

  test('a guide goes back to the connection types of its model', () => {
    backToConnectionTypes('fbb2');
    expect(window.location.hash).toBe('#/initialize/connect/select-connection-type?model=fbb2');
  });

  test('Promark and an unknown model go back to the model list', () => {
    backToConnectionTypes('fpm1');
    expect(window.location.hash).toBe('#/initialize/connect/select-machine-model');

    window.location.hash = '';
    backToConnectionTypes('');
    expect(window.location.hash).toBe('#/initialize/connect/select-machine-model');
  });

  test.each(['wi-fi', 'wired', 'ethernet', 'usb'])('the connection test goes back to the %s guide', (via) => {
    backToGuide('ado1', via);
    expect(window.location.hash).toBe(`#/initialize/connect/connect-${via}?model=ado1`);
  });

  test('the connection test falls back to the connection types without a known guide', () => {
    backToGuide('ado1', null);
    expect(window.location.hash).toBe('#/initialize/connect/select-connection-type?model=ado1');

    window.location.hash = '';
    backToGuide('ado1', 'somewhere-else');
    expect(window.location.hash).toBe('#/initialize/connect/select-connection-type?model=ado1');
  });

  test('goes back to the machine picker from a machine picked off the found list', () => {
    backToGuide('fbb2', 'found');
    expect(window.location.hash).toBe('#/initialize/connect/select-machine-model');
  });
});
