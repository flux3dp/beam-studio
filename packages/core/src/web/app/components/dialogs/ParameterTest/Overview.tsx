import React, { useState } from 'react';

import { Button, InputNumber, Modal, Tag } from 'antd';

import { couponSpecFor, PARAMETER_LABELS, STAGE_NAMES } from './constants';
import type { TestDefinition } from './constants';
import styles from './index.module.scss';
import { useParameterTestStore } from './store';
import type { TestRecord } from './types';
import type { TestStatus } from './utils/status';
import { testsOf, testStatus } from './utils/status';

const STATUS_TAG: Record<TestStatus, { color: string; text: string }> = {
  chosen: { color: 'green', text: '已選' },
  invalid: { color: 'red', text: '無效' },
  locked: { color: 'default', text: '未解鎖' },
  review: { color: 'orange', text: '待覆核' },
  skipped: { color: 'purple', text: '跳過' },
  todo: { color: 'blue', text: '未開始' },
  unavailable: { color: 'default', text: '尚未提供' },
};

const describeValue = (key: string, value: number): string => {
  const { label = key, unit = '' } = PARAMETER_LABELS[key] ?? {};

  return `${label} ${value}${unit ? ` ${unit}` : ''}`;
};

const resultText = (record: TestRecord, test: TestDefinition, status: TestStatus): string => {
  const entry = record.tests[test.id];

  if (status === 'skipped') {
    return `固定 ${Object.entries(entry?.fixedValues ?? {})
      .map(([k, v]) => describeValue(k, v))
      .join('、')}`;
  }

  if (status === 'chosen') {
    return test.outputs
      .filter((key) => record.parameters[key])
      .map((key) => describeValue(key, record.parameters[key].value))
      .join('、');
  }

  if (status === 'review') return '選了「分不出來」，等負責人覆核';

  if (status === 'invalid') {
    return record.coupons[entry?.coupons.at(-1) ?? '']?.run?.abortReason || '上一張試片無效，請重打';
  }

  return '';
};

interface Props {
  onJudge: (couponId: string) => void;
  onShowSheet: () => void;
  onStart: (testId: string) => void;
  record: TestRecord;
}

const Overview = ({ onJudge, onShowSheet, onStart, record }: Props): React.JSX.Element => {
  const { skipTest, unskipTest } = useParameterTestStore();
  const [skipping, setSkipping] = useState<null | TestDefinition>(null);
  const [fixed, setFixed] = useState<Record<string, null | number>>({});
  const used = record.board.slots.filter((s) => s.state !== 'free').length;
  /** a coupon that was engraved but not judged yet */
  const pendingCoupon = (testId: string): string | undefined =>
    record.tests[testId]?.coupons.findLast((id) => record.coupons[id]?.run?.state === 'done' && !record.coupons[id].judgement);

  return (
    <>
      <div className={styles['title-row']}>
        <div className={styles.title}>
          {record.head === 'GALVO_CO2' ? 'CO₂ 振鏡' : 'MOPA 振鏡'} × {record.material.name} {record.material.thicknessMm} mm
        </div>
        <Button onClick={onShowSheet}>參數表</Button>
      </div>
      <div className={styles.facts}>
        <div>
          <div className={styles.label}>機器</div>
          <div>{record.machine.name}</div>
        </div>
        <div>
          <div className={styles.label}>目前的板子</div>
          <div>
            第 {record.board.index} 片，格位已用 {used}／{record.board.slots.length}
          </div>
        </div>
        <div>
          <div className={styles.label}>板子左上角放在（床面座標）</div>
          <div>
            X {record.board.origin.x}、Y {record.board.origin.y} mm
          </div>
        </div>
        <div>
          <div className={styles.label}>板子大小</div>
          <div>
            {record.board.widthMm} × {record.board.heightMm} mm
          </div>
        </div>
      </div>
      <div className={styles.table}>
        <div className={`${styles.row} ${styles.head}`}>
          <span>階段</span>
          <span>測試</span>
          <span>狀態</span>
          <span>結果</span>
          <span />
        </div>
        {testsOf(record).map((test) => {
          const status = testStatus(record, test.id);
          const pending = pendingCoupon(test.id);
          // parameters an earlier test of the same stage has to supply first
          const missing = couponSpecFor(record, test.id).missing;
          const waiting = missing.length > 0 && ['invalid', 'todo'].includes(status);

          return (
            <div className={styles.row} key={test.id}>
              <span>
                {test.stage} {STAGE_NAMES[test.stage]}
              </span>
              <span>
                {test.id}　{test.name}
                {test.optional && '（可選）'}
              </span>
              <span>
                <Tag color={STATUS_TAG[status].color}>{STATUS_TAG[status].text}</Tag>
              </span>
              <span>
                {waiting
                  ? `需要先有：${missing.map((key) => PARAMETER_LABELS[key]?.label ?? key).join('、')}`
                  : resultText(record, test, status)}
              </span>
              <span className={styles.actions}>
                {pending && (
                  <Button onClick={() => onJudge(pending)} size="small" type="primary">
                    判讀
                  </Button>
                )}
                {!pending && ['invalid', 'todo'].includes(status) && (
                  <Button disabled={waiting} onClick={() => onStart(test.id)} size="small" type="primary">
                    {status === 'invalid' ? '重打' : '開始'}
                  </Button>
                )}
                {!pending && ['chosen', 'review'].includes(status) && (
                  <Button disabled={missing.length > 0} onClick={() => onStart(test.id)} size="small">
                    再打一張
                  </Button>
                )}
                {status === 'skipped' ? (
                  <Button onClick={() => unskipTest(test.id)} size="small">
                    改為測試
                  </Button>
                ) : (
                  test.outputs.length > 0 &&
                  status !== 'chosen' && (
                    <Button
                      onClick={() => {
                        setFixed({});
                        setSkipping(test);
                      }}
                      size="small"
                    >
                      跳過
                    </Button>
                  )
                )}
              </span>
            </div>
          );
        })}
      </div>
      <div className={styles.hint}>
        由上往下做。前一階段的測試都有結果（已選、待覆核或跳過）之後，下一階段才解鎖。「尚未提供」的項目這一版還沒有試片，不會擋住後面的測試；標成「可選」的項目也不會，但需要它的結果的測試仍要等它。
      </div>
      <Modal
        cancelText="取消"
        okButtonProps={{ disabled: !skipping?.outputs.every((key) => typeof fixed[key] === 'number') }}
        okText="跳過並使用這些值"
        onCancel={() => setSkipping(null)}
        onOk={() => {
          skipTest(skipping!.id, fixed as Record<string, number>);
          setSkipping(null);
        }}
        open={Boolean(skipping)}
        title={`跳過「${skipping?.name}」`}
      >
        <p>不打試片，直接使用固定值。參數表會標成「跳過」。</p>
        {skipping?.outputs.map((key) => (
          <div className={styles.kv} key={key}>
            <label className={styles.k} htmlFor={`fixed-${key}`}>
              {PARAMETER_LABELS[key]?.label ?? key}
            </label>
            <InputNumber
              addonAfter={PARAMETER_LABELS[key]?.unit}
              id={`fixed-${key}`}
              onChange={(value) => setFixed((prev) => ({ ...prev, [key]: value }))}
              value={fixed[key]}
            />
          </div>
        ))}
      </Modal>
    </>
  );
};

export default Overview;
