import { copyFileSync, mkdirSync } from 'node:fs';

mkdirSync('out/native', { recursive: true });
copyFileSync('../visuals/cortex.ico', 'out/native/cortex.ico');
