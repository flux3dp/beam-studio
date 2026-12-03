import { useEffect, useState } from 'react';

import fs from '@core/implementations/fileSystem';

import { recordFilePath } from './persistence';
import type { TestRecord } from './types';

/** Object URL of a file kept beside a record, for an <img>; undefined while there is none. */
const useRecordFile = (record: TestRecord, name: null | string | undefined): string | undefined => {
  const [url, setUrl] = useState<string>();

  useEffect(() => {
    if (!name) {
      setUrl(undefined);

      return;
    }

    let objectUrl: string | undefined;

    try {
      objectUrl = URL.createObjectURL(new Blob([new Uint8Array(fs.readFile(recordFilePath(record, name)) as Buffer)]));
      setUrl(objectUrl);
    } catch (error) {
      console.error('Failed to read', name, error);
      setUrl(undefined);
    }

    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // the record's folder never changes; the file name does
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [record.id, name]);

  return url;
};

export default useRecordFile;
