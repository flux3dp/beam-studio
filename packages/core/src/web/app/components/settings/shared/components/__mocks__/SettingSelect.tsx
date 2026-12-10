import React from 'react';

function SettingSelect({ description, id, label, onChange, options, tooltip, url }: any) {
  return (
    <div>
      mock-select-control id:{id}
      label:{label}
      url:{url}
      {tooltip && `tooltip:${tooltip}`}
      {description && `description:${description}`}
      options:{JSON.stringify(options)}
      <input
        className="select-control"
        id={id}
        onChange={(e) =>
          onChange(['false', 'true'].includes(e.target.value) ? e.target.value === 'true' : e.target.value)
        }
      />
    </div>
  );
}

export default SettingSelect;
