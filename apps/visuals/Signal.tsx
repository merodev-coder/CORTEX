import { useEffect, useRef } from 'react';

export function Mark() {
  return <svg width="48" height="42" viewBox="0 0 48 42" aria-hidden="true">
    <path fill="currentColor" d="M0 19V0h22v6H6v13zM48 23v19H26v-6h16V23z"/>
    <path fill="#dcf64c" d="M17 14h14v14H17z"/>
  </svg>;
}

export function Signal({ paused = false }: { paused?: boolean } = {}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0, last = -100, visible = true;
    const draw = (now: number) => {
      if (!visible || document.hidden) return;
      if (!paused && !reduced.matches) frame = requestAnimationFrame(draw);
      if (now - last < 30 && !reduced.matches) return;
      last = now;
      const t = reduced.matches ? 0 : now / 1000;
      ctx.clearRect(0,0,1000,700);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 108; i++) {
        const u = i / 108, phase = u * Math.PI * 2;
        ctx.beginPath();
        for (let x = 0; x <= 1000; x += 5) {
          const p = x / 1000;
          const envelope = Math.sin(p * 2.15) * (230 + 24 * Math.sin(t * 1.7 + phase));
          const twist = 11*p - t*.7 + phase + .65*Math.sin(phase + 5*p + t*.6);
          const y = 350 + envelope * (Math.sin(twist) + .28*Math.cos(17*p + phase - t))
            + 35*Math.sin(16*p - t + phase) + 3*Math.sin(i*71+x*.14+t);
          ctx.lineTo(x,y);
        }
        ctx.strokeStyle = i%4 ? 'rgba(224,240,38,.42)' : 'rgba(255,249,102,.8)';
        ctx.lineWidth = i%5 ? 1 : 1.7;
        ctx.stroke();
      }
    };
    function reset() {
      cancelAnimationFrame(frame);
      const scale = Math.min(1.6, devicePixelRatio, Math.max(.55,canvas.clientWidth*1.6/1000));
      canvas.width = Math.round(1000*scale);
      canvas.height = Math.round(700*scale);
      ctx!.setTransform(scale,0,0,scale,0,0);
      last = -100;
      draw(performance.now());
    }
    const resize = new ResizeObserver(reset);
    resize.observe(canvas);
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; reset(); });
    observer.observe(canvas);
    document.addEventListener('visibilitychange', reset);
    reduced.addEventListener('change', reset);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      observer.disconnect();
      reduced.removeEventListener('change', reset);
      document.removeEventListener('visibilitychange', reset);
    };
  }, [paused]);
  return <canvas ref={ref} aria-hidden="true" className="signal" />;
}
