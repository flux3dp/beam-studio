// The editor adds pointer-events to selectable artwork. Keep the other
// declarations intact, including CSS values containing quotes or semicolons.
export function serializedStyle(value: string): string {
  if (value === 'pointer-events:inherit') return '';

  return value.replace(/^\s*pointer-events\s*:\s*[-\w]+\s*(?:!important\s*)?(?:;\s*|$)/i, '');
}
