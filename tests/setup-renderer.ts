import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Sem isto, um teste enxerga o DOM deixado pelo anterior e passa por engano.
afterEach(() => {
  cleanup();
});
