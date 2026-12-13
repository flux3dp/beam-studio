import React from 'react';

import { render } from '@testing-library/react';

import { DialogContext } from '@core/app/contexts/DialogContext';

import Dialog from './Dialog';

test('should render correctly', () => {
  const { container } = render(
    <DialogContext
      value={{
        dialogComponents: [
          { component: <div>Hello World</div>, id: 'world' },
          { component: <span>Hello Flux</span>, id: 'flux' },
        ],
      }}
    >
      <Dialog className="flux" />
    </DialogContext>,
  );

  expect(container).toMatchSnapshot();
});
