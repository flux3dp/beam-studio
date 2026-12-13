type Revert = () => void;
export type RegisterRevert = (revert: null | Revert | undefined) => void;

/** Undo every completed step, even when one of the temporary nodes has already gone away. */
export const restoreExportChanges = (reverts: Revert[]): unknown[] => {
  const errors: unknown[] = [];

  for (const revert of reverts.reverse()) {
    try {
      revert();
    } catch (error) {
      console.error('Failed to restore temporary export changes', error);
      errors.push(error);
    }
  }

  return errors;
};

/** Register each change before starting the next one. Nullish results mean preparation stopped. */
export const withExportChanges = async <T>(prepare: (register: RegisterRevert) => Promise<T>): Promise<T> => {
  const reverts: Revert[] = [];
  let result: T;
  let errors: unknown[];

  try {
    result = await prepare((revert) => {
      if (revert) reverts.push(revert);
    });
  } finally {
    errors = restoreExportChanges(reverts);
  }

  // A cleanup error must neither replace the original failure nor allow upload of an incomplete scene.
  if (result != null && errors.length > 0) throw errors[0];

  return result;
};
