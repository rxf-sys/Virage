import { QueryClientProvider } from '@tanstack/react-query';
import { type ComponentProps, useEffect, useState } from 'react';
import { I18nProvider } from 'react-aria-components';
import { RouterProvider } from 'react-router';
import { DATA_CHANGED_EVENT } from '../lib/api';
import { createQueryClient } from '../lib/queryClient';

export function App({ router }: Pick<ComponentProps<typeof RouterProvider>, 'router'>) {
  const [queryClient] = useState(createQueryClient);

  // One change often shows in several places: a service entry completes reminders, raises the mileage
  // and the costs and appears in the history. So everything on screen reloads after each change.
  useEffect(() => {
    const onChange = () => void queryClient.invalidateQueries();
    window.addEventListener(DATA_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onChange);
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      {/* For the built-in texts of menus and dialogs, whatever the language of the browser. */}
      <I18nProvider locale="de-DE">
        <RouterProvider router={router} />
      </I18nProvider>
    </QueryClientProvider>
  );
}
