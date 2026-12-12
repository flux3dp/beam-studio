import React, { memo, useMemo } from 'react';

import { SCENE_PER_MM } from '../../dialogs/RecipeGenerator/constants';

import { buildStack, defaults, palettes } from './build';
import type { Labels } from './labels';
import styles from './Layered.module.scss';
import { scene } from './scenes';
import type { Scene } from './scenes';

const scenes: Scene[] = ['alpine', 'coast', 'village'];
const themes = ['coast', 'garden', 'village'];

export function ThemeImage({ index }: { index: number }) {
  return <img alt="" draggable={false} src={`core-img/generators/themes/${themes[index]}.webp`} />;
}

// The small previews use the same five physical sheets as the default build.
// Changing the palette only repaints them, without tracing the contours again.
const Example = memo(function Example({ id, palette }: { id: Scene; palette: number }) {
  const stack = useMemo(() => buildStack(scene(id), defaults, ''), [id]);

  if (typeof stack === 'string') return null;

  const colors = palettes[palette];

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
    | { kind: 'ai'; onChange: (index: number) => void; value: number }
    | { kind: 'example'; onChange: (id: Scene) => void; palette: number; value: Scene }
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
          {ai ? <ThemeImage index={i} /> : <Example id={scenes[i]} palette={props.palette} />}
          {name}
        </button>
      ))}
    </div>
  );
}
