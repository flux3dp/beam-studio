export const colors = {
  board: '#28323e',
  bottom: '#88bcff',
  foil: { bottom: '#405f85', top: '#895a38' },
  hole: '#6de1e7',
  protected: '#bcf673',
  removal: '#f4816c',
  top: '#ffbf6b',
};

export function drillColor(route?: string) {
  return route === 'existing' ? '#8aee8f' : route === 'uv' ? '#de9dff' : route === 'exclude' ? '#f49797' : colors.hole;
}
