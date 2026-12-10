import type { IDialogBoxStyle } from '@core/interfaces/IDialog';

export interface IHintCircle {
  bottom?: number;
  height: number;
  left?: number;
  right?: number;
  top?: number;
  width: number;
}

export interface ITutorialDialog {
  callback?: string;
  dialogBoxStyles?: IDialogBoxStyle;
  /** Interface tour: the highlight ring surrounds these elements (default: `refElementId` alone). */
  highlightElementIds?: string[];
  hintCircle?: IHintCircle;
  holePosition?: {
    bottom?: number;
    left?: number;
    right?: number;
    top?: number;
  };
  holeSize?: {
    height?: number;
    width?: number;
  };
  id?: string;
  nextStepRequirement?: string;
  /** Interface tour: run each time the card is shown, before its target is measured. */
  onEnter?: () => void;
  /** Interface tour: the side of the target the card sits on. */
  placement?: 'bottom' | 'left' | 'right' | 'top';
  refElementId?: string;
  subElement?: React.JSX.Element;
  text: string;
}

/** How a tutorial ended: Done on its last card, or left early (Skip, end confirmation, nothing left to show). */
export type TutorialOutcome = 'completed' | 'skipped';

export interface ITutorial {
  dialogStylesAndContents: ITutorialDialog[];
  end_alert?: string;
  hasNextButton?: boolean;
  id: string;
}

export interface IMediaTutorial {
  description: string;
  isVideo?: boolean;
  mediaSources: Array<{
    src: string;
    type: string;
  }>;
}
