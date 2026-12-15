import { join } from 'node:path';

const srcOrDistDir = import.meta.dirname ?? process.cwd();

/** Folder apps/api (induk dari src/ saat dev atau dist/ saat produksi). */
export const API_ROOT = join(srcOrDistDir, '..');

export const ENV_FILE_PATHS = [
  join(API_ROOT, '.env'),
  join(process.cwd(), '.env'),
  join(API_ROOT, '.env.example'),
];
