import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
}

interface ParticleFieldProps {
  isDark: boolean;
  accent?: string;
  density?: number;
  className?: string;
}

export function ParticleField({
  isDark,
  accent = 'blue',
  density = 38,
  className = '',
}: ParticleFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = (canvas.width = canvas.offsetWidth * (window.devicePixelRatio || 1));
    let height = (canvas.height = canvas.offsetHeight * (window.devicePixelRatio || 1));
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const viewW = canvas.offsetWidth || 1200;
    const viewH = canvas.offsetHeight || 800;

    const particles: Particle[] = Array.from({ length: density }, () => ({
      x: Math.random() * viewW,
      y: Math.random() * viewH,
      vx: (Math.random() - 0.5) * 0.22,
      vy: (Math.random() - 0.5) * 0.18 - 0.05,
      r: Math.random() * 1.9 + 0.6,
      alpha: Math.random() * 0.35 + 0.12,
    }));

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = canvas.offsetWidth * dpr;
      height = canvas.height = canvas.offsetHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    window.addEventListener('resize', handleResize);

    const drawFrame = () => {
      const cw = width / dpr;
      const ch = height / dpr;
      ctx.clearRect(0, 0, cw, ch);
      const cssRgb = getComputedStyle(document.documentElement)
        .getPropertyValue('--vk-particle-rgb')
        .trim();
      const color = cssRgb || (isDark ? '131, 216, 255' : '2, 132, 199');

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!prefersReduced) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < -10) p.x = cw + 10;
          if (p.x > cw + 10) p.x = -10;
          if (p.y < -10) p.y = ch + 10;
          if (p.y > ch + 10) p.y = -10;
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${color}, ${p.alpha})`;
        ctx.fill();

        // Subtle connecting threads between nearby particles
        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 115) {
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.strokeStyle = `rgba(${color}, ${(1 - dist / 115) * (isDark ? 0.09 : 0.06)})`;
            ctx.lineWidth = 0.7;
            ctx.stroke();
          }
        }
      }
    };

    drawFrame();
    if (prefersReduced) {
      return () => {
        window.removeEventListener('resize', handleResize);
      };
    }

    let rafId = 0;
    const loop = () => {
      drawFrame();
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
    };
  }, [isDark, accent, density]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    />
  );
}
