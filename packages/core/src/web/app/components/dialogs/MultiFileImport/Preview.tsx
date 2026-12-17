import React, { useState } from 'react';

import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { Button, Progress, Select } from 'antd';
import { sprintf } from 'sprintf-js';

import type { MultiFileOptions } from '@core/app/svgedit/operations/import/multiFile/types';
import useI18n from '@core/helpers/useI18n';

import styles from './index.module.scss';
import type usePreview from './usePreview';

interface PreviewProps {
  files: File[];
  options: MultiFileOptions | null;
  view: ReturnType<typeof usePreview>;
}

export default function Preview({ files, options, view }: PreviewProps) {
  const {
    beambox,
    global,
    multi_file_import: t,
    welcome_page: { banner },
  } = useI18n();
  const { canvas_panel: canvas } = beambox.right_panel;
  const { error, finish, index, percent, preview, ready, setPage, url } = view;
  const [fileView, setFileView] = useState<MultiFileOptions | null>();
  // After a settings change, return to the preview so the user can inspect the result.
  const showFiles = fileView === options;
  const pages = preview?.pages;
  const selected = pages?.[index];
  const message = error || (!options && canvas.preview_unavailable);
  const title = selected?.name || sprintf(canvas.default_name, index + 1);

  return (
    <div className={styles.pane}>
      <div className={styles.views}>
        <button aria-pressed={!showFiles} onClick={() => setFileView(undefined)} type="button">
          {global.preview}
        </button>
        <button aria-pressed={showFiles} onClick={() => setFileView(options)} type="button">
          {t.files} <span>{files.length}</span>
        </button>
      </div>
      {showFiles && <FileList files={files} />}
      <div className={styles.preview} hidden={showFiles}>
        <div className={styles.workspace}>
          {url && options && !message && (
            <img
              alt={title}
              className={styles.paper}
              key={url}
              onError={() => finish(false)}
              onLoad={() => finish(true)}
              src={url}
              style={{
                aspectRatio: options.width + ' / ' + options.height,
                visibility: ready ? 'visible' : 'hidden',
                width: 'min(100%, ' + (100 * options.width) / options.height + 'cqh)',
              }}
            />
          )}
          {message ? (
            <div className={styles.error} role="alert">
              {message}
            </div>
          ) : (
            !ready && (
              <div className={styles.loading} role="status">
                {beambox.path_preview.preparing_preview}
                <Progress percent={percent} status="active" />
              </div>
            )
          )}
        </div>
        <div aria-live="polite" className={styles.metadata}>
          {options && (
            <span>
              {options.width} × {options.height} mm
            </span>
          )}
          {selected && (
            <span>
              {t.designs} <strong>{selected.count}</strong>
            </span>
          )}
        </div>
        <div className={styles.navigation}>
          {pages && (
            <>
              <Button
                aria-label={beambox.preview_modes?.canvas_previous ?? banner.previous}
                disabled={index === 0}
                icon={<LeftOutlined />}
                onClick={() => setPage(index - 1)}
              />
              <Select<number>
                aria-label={canvas.switch_canvas}
                className={styles.pageSelect}
                onChange={setPage}
                options={pages.map((page, i) => ({
                  label: page.name || sprintf(canvas.default_name, i + 1),
                  value: i,
                }))}
                value={index}
              />
              <span>
                {index + 1} / {pages.length}
              </span>
              <Button
                aria-label={beambox.preview_modes?.canvas_next ?? banner.next}
                disabled={index === pages.length - 1}
                icon={<RightOutlined />}
                onClick={() => setPage(index + 1)}
              />
            </>
          )}
        </div>
      </div>
      {showFiles && message && (
        <div className={styles.error} role="alert">
          {message}
        </div>
      )}
      {showFiles && !message && !ready && <Progress percent={percent} status="active" />}
    </div>
  );
}

function FileList({ files }: { files: File[] }) {
  const { files: label } = useI18n().multi_file_import;

  return (
    <ul aria-label={label} className={styles.files} tabIndex={0}>
      {files.map(({ name }, index) => {
        // Keep trailing serial numbers visible when several files share a long prefix.
        const characters = Array.from(name);
        const extension = name.match(/\.([a-z\d]{1,4})$/i)?.[1].toUpperCase();

        return (
          <li key={index} title={name}>
            {extension && (
              <span aria-hidden="true" className={styles.extension}>
                {extension}
              </span>
            )}
            <bdi>
              <span>{characters.slice(0, -9).join('')}</span>
              {characters.slice(-9).join('')}
            </bdi>
          </li>
        );
      })}
    </ul>
  );
}
