/**
 * What the job notifications know about a run started from this app, by machine uuid: the file name
 * and when it started. Kept from a new start until its completed/aborted notification is handled.
 * A job started elsewhere (another app, before Beam Studio was reopened) has no entry.
 */
export interface JobRunInfo {
  fileName?: string;
  /** `Date.now()` when the start succeeded */
  startedAt: number;
}

const jobRunInfos = new Map<string, JobRunInfo>();

export const setJobRunInfo = (uuid: string, info: JobRunInfo): void => {
  jobRunInfos.set(uuid, info);
};

export const getJobRunInfo = (uuid: string): JobRunInfo | undefined => jobRunInfos.get(uuid);

export const clearJobRunInfo = (uuid: string): void => {
  jobRunInfos.delete(uuid);
};
