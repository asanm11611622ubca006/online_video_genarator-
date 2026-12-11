import { useEffect, useRef } from 'react';

interface Star {
  x: number;
  y: number;
  z: number;
  hue: number;
}

export function Scene3DBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const stars: Star[] = Array.from({ length: 55 }, (_, i) => ({
      x: (Math.random() - 0.5) * 1600,
      y: (Math.random() - 0.5) * 1000,
      z: Math.random() * 1000 + 120,
      hue: i % 2 === 0 ? 255 : 195,
    }));

    const render = () => {
      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);
      const cx = width / 2;
      const cy = height / 2;

      for (const star of stars) {
        star.z -= 0.9;
        if (star.z <= 25) {
          star.z = 1100;
          star.x = (Math.random() - 0.5) * 1600;
          star.y = (Math.random() - 0.5) * 1000;
        }
        const scale = 300 / star.z;
        const sx = cx + star.x * scale;
        const sy = cy + star.y * scale;
        const radius = Math.max(0.5, scale * 1.8);
        const alpha = Math.min(0.6, (1100 - star.z) / 1000);

        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${star.hue}, 90%, 72%, ${alpha})`;
        ctx.fill();
      }
      animId = window.requestAnimationFrame(render);
    };

    animId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#060818]">
      {/* Top-right neon blue/violet aura */}
      <div className="absolute -right-24 -top-28 h-[420px] w-[620px] rounded-full bg-gradient-to-br from-indigo-600/25 via-cyan-500/15 to-purple-600/25 blur-[110px]" />
      {/* Bottom-left neon purple glow */}
      <div className="absolute -bottom-24 -left-16 h-80 w-80 rounded-full bg-purple-600/25 blur-[110px]" />
      {/* Bottom-right emerald/cyan subtle glow */}
      <div className="absolute -bottom-20 right-12 h-72 w-72 rounded-full bg-emerald-500/10 blur-[110px]" />
      <canvas ref={canvasRef} className="h-full w-full opacity-75" />
    </div>
  );
}
