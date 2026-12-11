import React from 'react';

import { match } from 'ts-pattern';

import AttendPage from './pages/AttendPage';
import ExamplePage from './pages/ExamplePage';
import FocusPage from './pages/FocusPage';
import InspectPage from './pages/InspectPage';
import PlacePage from './pages/PlacePage';
import ProjectPage from './pages/ProjectPage';
import ReviewPage from './pages/ReviewPage';
import SuccessPage from './pages/SuccessPage';
import { useFirstProjectGuideStore } from './store';

/** The current page's content; both editions share the seven pages, each page shows its edition's part */
const StepBody = (): React.ReactNode => {
  const step = useFirstProjectGuideStore((state) => state.step);

  return match(step)
    .with('project', () => <ProjectPage />)
    .with('example', () => <ExamplePage />)
    .with('focus', () => <FocusPage />)
    .with('place', () => <PlacePage />)
    .with('review', () => <ReviewPage />)
    .with('attend', () => <AttendPage />)
    .with('inspect', () => <InspectPage />)
    .with('success', () => <SuccessPage />)
    .exhaustive();
};

export default StepBody;
