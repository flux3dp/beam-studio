import React, { useId } from 'react';

import { ArrowRightOutlined, FolderOpenOutlined, LockOutlined, UploadOutlined } from '@ant-design/icons';
import { Button, Spin } from 'antd';

import type { Translate } from './project';
import styles from './Start.module.scss';

// An exploded PCB stack, drawn with the same pad/trace vocabulary as the workspace.
function BoardStack() {
  const id = useId();
  const pads = [
    [13, 14],
    [13, 32],
    [13, 50],
    [13, 68],
    [13, 86],
    [147, 14],
    [147, 32],
    [147, 50],
    [147, 68],
    [147, 86],
  ];
  const outline = 'M7 0H148L160 12V93Q160 100 153 100H7Q0 100 0 93V7Q0 0 7 0Z';
  const traces =
    'M13 14H39L52 27H70V41 M13 32H33L44 43H62 M13 50H62 M13 68H34L45 57H62 M13 86H42L53 75H70V59 M147 14H130L117 27H98L90 35V41 M147 32H122L111 43H97 M147 50H96 M147 68H127L116 57H95 M147 86H126L112 72H91V61';

  return (
    <svg aria-hidden="true" className={styles.stack} fill="none" viewBox="0 0 320 212">
      <defs>
        <linearGradient id={id + 'mask'} x1="0" x2="1" y1="0" y2=".95">
          <stop stopColor="#386879" />
          <stop offset=".56" stopColor="#214551" />
          <stop offset="1" stopColor="#183542" />
        </linearGradient>
        <linearGradient id={id + 'foil'} x1="0" x2="1" y1="0" y2=".4">
          <stop stopColor="#ffdda1" />
          <stop offset=".38" stopColor="#eda262" />
          <stop offset=".72" stopColor="#fbc787" />
          <stop offset="1" stopColor="#f2ae69" />
        </linearGradient>
        <filter height="200%" id={id + 'blur'} width="180%" x="-40%" y="-50%">
          <feGaussianBlur stdDeviation="8" />
        </filter>
      </defs>
      <g transform="translate(130 57) matrix(.94 .48 -.94 .48 0 0)">
        <path d={outline} fill="#142332" filter={'url(#' + id + 'blur)'} opacity=".26" transform="translate(10 10)" />
        <path d={outline} fill="#1a2c42" stroke="#192e41" strokeWidth="5" />
        <path d={outline} fill="#36526f" stroke="#80a1bc" strokeWidth="1.5" transform="translate(-3 -3)" />
        <path d={traces} stroke="#a8d3ff" strokeWidth="2.4" transform="translate(-3 -3)" />
      </g>
      <g transform="translate(130 36) matrix(.94 .48 -.94 .48 0 0)">
        <path d={outline} fill="#a96138" stroke="#a96138" strokeWidth="5" />
        <path
          d={outline}
          fill={'url(#' + id + 'foil)'}
          stroke="#ffdea3"
          strokeWidth="1.5"
          transform="translate(-3 -3)"
        />
        {pads.map(([x, y], i) => (
          <circle cx={x} cy={y} fill="#965b37" key={i} r="3.5" />
        ))}
      </g>
      <g transform="translate(130 12) matrix(.94 .48 -.94 .48 0 0)">
        <path d={outline} fill="#122936" stroke="#122936" strokeWidth="5" transform="translate(2 2)" />
        <path d={outline} fill={'url(#' + id + 'mask)'} stroke="#618996" strokeWidth="1.5" />
        <path d="M27 9H57L64 16H105M133 91H99L90 82H80M24 80H39L49 70H55" stroke="#60909a" strokeWidth="1.4" />
        <path d={traces} stroke={'url(#' + id + 'foil)'} strokeLinejoin="round" strokeWidth="2.4" />
        {pads.map(([x, y], i) => (
          <g key={i}>
            <circle cx={x} cy={y} fill="#ffca85" r="5.5" />
            <circle cx={x} cy={y} fill="#0b202c" r="3" />
          </g>
        ))}
        <rect height="44" rx="4" stroke="#c4d6d1" strokeWidth="1" width="44" x="58" y="28" />
        {[0, 90, 180, 270].map((d) => (
          <g key={d} transform={'rotate(' + d + ' 80 50)'}>
            {Array.from({ length: 5 }, (_, i) => (
              <rect fill="#ffcf8c" height="9" key={i} rx="1" width="3" x={65 + i * 6.75} y="30" />
            ))}
          </g>
        ))}
        <rect fill="#edac6c" height="22" rx="2" stroke="#ffd097" strokeWidth="1.6" width="22" x="69" y="39" />
        <path d="M28 22h9M124 78h9M73 19h12M76 78h6" stroke="#d7ebe5" strokeWidth="3" />
        {[
          [39, 22],
          [53, 65],
          [94, 17],
          [123, 78],
          [43, 91],
          [104, 81],
        ].map(([x, y], i) => (
          <circle cx={x} cy={y} key={i} r="2" stroke="#c8e0da" strokeWidth="1.2" />
        ))}
      </g>
      <path d="M130 12v46M280 90v45M36 61v45M186 136v48" opacity=".42" stroke="currentColor" strokeDasharray="2 4" />
    </svg>
  );
}

interface StartProps {
  busy: boolean;
  dragging: boolean;
  onImport: () => void;
  onSample: () => void;
  t: Translate;
}
export function Start({ busy, dragging, onImport, onSample, t }: StartProps) {
  return (
    <div className={styles.start}>
      <div className={styles.drop} data-over={dragging}>
        <BoardStack />
        <h2>
          {busy
            ? t('Reading board files…', '正在讀取板件檔案…')
            : dragging
              ? t('Release to import', '放開以匯入')
              : t('Drop PCB files here', '將 PCB 檔案拖到這裡')}
        </h2>
        <p>
          {t(
            'Use a Gerber ZIP or select the copper, outline and drill files together.',
            '匯入 Gerber ZIP，或一起選取銅層、板框與鑽孔檔案。',
          )}
        </p>
        {busy ? (
          <Spin />
        ) : (
          <div className={styles.choices}>
            <Button icon={<UploadOutlined />} onClick={onImport} type="primary">
              {t('Import files', '匯入檔案')}
            </Button>
            <Button onClick={onSample}>
              {t('Try sample board', '試用範例板')}
              <ArrowRightOutlined />
            </Button>
          </div>
        )}
      </div>
      <footer>
        <button disabled={busy} onClick={onImport} type="button">
          <FolderOpenOutlined />
          {t('Open .beampcb project', '開啟 .beampcb 專案')}
        </button>
        <span>
          <LockOutlined />
          {t('Local processing · 64 files · 10 MiB expanded', '本機處理 · 64 個檔案 · 解壓後 10 MiB')}
        </span>
      </footer>
    </div>
  );
}
