import React from 'react';

import { Button, Modal } from 'antd';

import browser from '@core/implementations/browser';

import type { Action, GuideState, SheetId } from './guide';
import styles from './index.module.scss';
import { STAGES } from './profile';
import type { Copy } from './text';
import { spotName } from './text';

interface HelpProps {
  c: Copy;
  dispatch: (action: Action) => void;
  state: GuideState;
}

export function Help({ c, dispatch, state }: HelpProps) {
  const { scr, sheet } = state;

  if (!sheet) return null;

  const location = 'st' in scr ? spotName(c, STAGES[scr.st].tape) : '';
  const copy: Record<SheetId, [string, string]> = {
    adv: [
      c('The centre and corner do not both pass', '中央和右下角無法同時合格'),
      c(
        'Tighten the third mirror nuts. Contact FLUX for advanced alignment.',
        '先鎖緊第三鏡螺帽，請聯絡 FLUX 客服協助進階校正。',
      ),
    ],
    esc: [
      c('Still misaligned', '仍未對準'),
      c(
        'The mount or holder may need service. Contact FLUX for help.',
        '鏡座或固定片可能需要檢修，建議聯絡 FLUX 客服。',
      ),
    ],
    help: [
      c('Alignment help', '校正說明'),
      c(
        'Check tape placement and remove the previous strip. If the marks are hard to distinguish, replace the tape before trying again. Stop if you cannot loosen the hardware.',
        '確認膠帶貼在指定位置，並撕掉上一張。分不出深淺時，先換新膠帶再試一次。螺絲或螺帽轉不動時，請先停止並聯絡客服。',
      ),
    ],
    stuck: [
      c('The dot has not moved', '印痕沒有移動'),
      c(
        'Check that you are adjusting the indicated mirror, that the holder or nuts are loose, and that you are using new tape.',
        '確認調整的是圖中標示的鏡座，已取下固定片或鬆開螺帽，並換上新膠帶。',
      ),
    ],
    support: [
      c('Contact FLUX support', '聯絡 FLUX 客服'),
      c(
        'Photograph each strip and note its position. Include the machine model and serial number.',
        '拍下每輪的膠帶，註明各自的位置，並附上機型與序號。',
      ),
    ],
    tips: [
      c('No mark visible', '沒有看到印痕'),
      c(
        `Check the tape on the ${location}. Remove any previous strip and use fresh tape.`,
        `確認膠帶貼在${location}，並已撕掉上一張。換新膠帶後再試一次。`,
      ),
    ],
    tube: [
      c('Check the laser tube', '光斑異常'),
      c(
        'Refit the back cover. The tube or power supply may need service. Contact FLUX before further adjustments.',
        '請先裝回後蓋。雷射管或電源可能需要檢修，請先聯絡 FLUX 客服。',
      ),
    ],
  };

  return (
    <Modal centered footer={null} onCancel={() => dispatch({ type: 'closeSheet' })} open title={copy[sheet][0]}>
      <p>{copy[sheet][1]}</p>
      <div className={styles.choices}>
        {(sheet === 'tips' || sheet === 'tube') && (
          <Button onClick={() => dispatch({ type: 'again' })}>{c('Replace tape and retry', '換新膠帶再試')}</Button>
        )}
        {['adv', 'esc', 'stuck'].includes(sheet) && (
          <Button onClick={() => dispatch({ type: 'retry' })}>{c('Try another round', '再試一輪')}</Button>
        )}
        {sheet === 'stuck' && 'st' in scr && (scr.st === 'm3' || scr.st === 'm3b') && (
          <Button onClick={() => dispatch({ type: 'recheck' })}>
            {c('Recheck mirrors 1 and 2', '回頭檢查第一、二鏡')}
          </Button>
        )}
        {sheet === 'support' ? (
          <Button
            onClick={() => browser.open(`https://support.flux3dp.com/hc/${c('en-us', 'zh-tw')}/requests/new`)}
            type="primary"
          >
            {c('Open support form', '開啟客服表單')}
          </Button>
        ) : (
          <Button onClick={() => dispatch({ type: 'support' })} type="primary">
            {copy.support[0]}
          </Button>
        )}
      </div>
    </Modal>
  );
}
