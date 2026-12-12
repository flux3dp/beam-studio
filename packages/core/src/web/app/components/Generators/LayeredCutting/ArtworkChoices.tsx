import React, { memo } from 'react';

import { EditOutlined } from '@ant-design/icons';

import { SCENE_PER_MM } from '../../dialogs/RecipeGenerator/constants';

import { buildStack, defaults } from './build';
import type { Labels } from './labels';
import styles from './Layered.module.scss';
import { scene } from './scenes';
import type { Scene } from './scenes';

const scenes: Scene[] = ['alpine', 'coast', 'village'];
const themes = ['coast', 'garden', 'village'];

export function ThemeImage({ index }: { index: number }) {
  return <img alt="" draggable={false} src={`core-img/generators/themes/${themes[index]}.webp`} />;
}

// Keep just three immutable sets of paths across settings tabs and dialog opens.
const examples = new Map<Scene, ReturnType<typeof buildStack>>();
const Example = memo(function Example({ colors, id }: { colors: string[]; id: Scene }) {
  const stack = examples.get(id) ?? buildStack(scene(id), defaults, '');

  if (typeof stack === 'string') return null;

  examples.set(id, stack);

  return (
    <svg aria-hidden viewBox={`0 0 ${stack.widthMm * SCENE_PER_MM} ${stack.heightMm * SCENE_PER_MM}`}>
      {stack.pages.map((cuts, i) => (
        <path
          d={cuts.map((k) => stack.cut[k]).join(' ')}
          fill={colors[Math.round((i * (colors.length - 1)) / (stack.pages.length - 1))]}
          fillRule="evenodd"
          key={cuts[0]}
        />
      ))}
    </svg>
  );
});

interface ArtworkChoicesProps {
  disabled: boolean;
  t: Labels;
}

type Choices = ArtworkChoicesProps &
  (
    | { colors: string[]; kind: 'example'; onChange: (id: Scene) => void; value: Scene }
    | { kind: 'ai'; onChange: (index: number) => void; value: number }
  );

export default function ArtworkChoices(props: Choices) {
  const { disabled, t } = props;
  const ai = props.kind === 'ai';

  return (
    <div aria-label={ai ? t.ai : t.example} className={styles.themes} role="group">
      {(ai ? t.themes : t.examples).map((name, i) => (
        <button
          aria-pressed={ai ? props.value === i : props.value === scenes[i]}
          disabled={disabled}
          key={name}
          onClick={() => (ai ? props.onChange(i) : props.onChange(scenes[i]))}
          type="button"
        >
          {ai ? <ThemeImage index={i} /> : <Example colors={props.colors} id={scenes[i]} />}
          {name}
        </button>
      ))}
      {ai && (
        <button aria-pressed={props.value === -1} disabled={disabled} onClick={() => props.onChange(-1)} type="button">
          <EditOutlined />
          {t.custom}
        </button>
      )}
    </div>
  );
}
