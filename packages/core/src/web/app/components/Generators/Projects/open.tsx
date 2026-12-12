import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';

import ProjectDialog from './ProjectDialog';
import type { Project } from './types';

export const showProject = (project: Project) => {
  const id = 'generator-project';

  if (isIdExist(id)) {
    document.querySelector<HTMLElement>('[data-generator-project] input, [data-generator-project] textarea')?.focus();

    return;
  }

  addDialogComponent(id, <ProjectDialog onClose={() => popDialogById(id)} project={project} />);
};
