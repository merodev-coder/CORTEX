import { copyFileSync, mkdirSync } from 'node:fs';

mkdirSync('out/native', { recursive: true });
copyFileSync('../visuals/friend.ico', 'out/native/friend.ico');
