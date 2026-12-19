import React, { memo } from 'react';

import classNames from 'classnames';

import { getVisibleTemplates } from '../templates';
import type { TemplateCategory } from '../types';

import { ImpressionCanvas } from './PaperProof';
import styles from './TemplatePicker.module.scss';

interface TemplatePickerProps {
  category?: TemplateCategory;
  currentTemplateId?: string;
  onSelect: (templateId: string) => void;
}

const TemplatePicker = ({ category, currentTemplateId, onSelect }: TemplatePickerProps): React.JSX.Element => {
  return (
    <div className={styles.picker}>
      {getVisibleTemplates()
        .filter((template) => template.category === category)
        .map((template) => {
          return (
            <button
              aria-label={template.id}
              aria-pressed={template.id === currentTemplateId}
              className={classNames(styles.item, { [styles.active]: template.id === currentTemplateId })}
              key={template.id}
              onClick={() => onSelect(template.id)}
              type="button"
            >
              <img alt="" src={template.thumbnail} />
              {template.id === currentTemplateId && <ImpressionCanvas thumbnail />}
            </button>
          );
        })}
    </div>
  );
};

TemplatePicker.displayName = 'TemplatePicker';

export default memo(TemplatePicker);
