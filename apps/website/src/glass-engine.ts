export * from '../../visuals/controls/engine';
import type { GlassEngine } from '../../visuals/controls/engine';

// Reserve WebGL for the full-screen scene and let the controls use their CSS fallback.
export function getGlassEngine():GlassEngine|null { return null; }
