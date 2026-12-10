import React, { useEffect, useRef } from 'react';

import { Alert } from 'antd';

import { useAiGenerateStore } from '../useAiGenerateStore';

/** Why an image from the canvas was not added; sits under the style selector and takes focus */
const ReferenceNotice = (): null | React.JSX.Element => {
  const notice = useAiGenerateStore((state) => state.referenceNotice);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (notice) ref.current?.focus();
  }, [notice]);

  if (!notice) return null;

  return (
    <div ref={ref} style={{ marginTop: 8 }} tabIndex={-1}>
      <Alert
        closable
        message={notice}
        onClose={() => useAiGenerateStore.getState().setState({ referenceNotice: null })}
        showIcon
        type="warning"
      />
    </div>
  );
};

export default ReferenceNotice;
