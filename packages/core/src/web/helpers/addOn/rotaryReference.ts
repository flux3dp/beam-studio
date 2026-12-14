/** Pass the effective Job Origin flag for the current model. */
export const getRotaryReference = (rotary: boolean, jobOrigin: boolean): 'axis' | 'job-origin' | null => {
  if (!rotary) return null;

  return jobOrigin ? 'job-origin' : 'axis';
};
