// Se carga antes de cada archivo de test: matchers de DOM y limpieza entre tests.
import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => cleanup());
