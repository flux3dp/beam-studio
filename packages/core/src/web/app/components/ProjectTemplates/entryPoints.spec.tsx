import React from 'react';

import { render } from '@testing-library/react';

jest.mock('./TemplateBrowser', () => ({ context, homeModel }: any) => (
  <div>
    browser context:{context} home:{homeModel}
  </div>
));

import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';

import EditorTemplates from './EditorTemplates';
import WelcomeTemplates from './WelcomeTemplates';

describe('project template entry points', () => {
  test('Welcome starts at the preferred model and opens projects in the editor', () => {
    useGlobalPreferenceStore.setState({ model: 'fbb2' });

    const { getByRole, getByText } = render(<WelcomeTemplates />);

    expect(getByRole('heading', { name: 'Templates' })).toBeInTheDocument();
    expect(getByText('browser context:welcome home:fbb2')).toBeInTheDocument();
  });

  test('the Elements drawer starts at the document work area, not the preferred model', () => {
    useGlobalPreferenceStore.setState({ model: 'fbm1' });
    useDocumentStore.setState({ workarea: 'ado1' });

    const { getByText } = render(<EditorTemplates />);

    expect(getByText('browser context:editor home:ado1')).toBeInTheDocument();
  });
});
