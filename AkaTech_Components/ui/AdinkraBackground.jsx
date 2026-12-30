import React, { useEffect, useState } from "react";

/**
 * Authentic textured golden Adinkra symbol sprites extracted from the real
 * metallic gold reference artwork in /public/adinkra/.
 */
export const ADINKRA_SYMBOLS = [
  { slug: "sankofa", name: "Sankofa" },
  { slug: "nkyinkyim-spiral", name: "Nkyinkyim (Spiral)" },
  { slug: "duafe", name: "Duafe" },
  { slug: "nkyinkyim-zigzag", name: "Nkyinkyim" },
  { slug: "akoma-ntoso", name: "Akoma Ntoso" },
  { slug: "akoma", name: "Akoma" },
];

export const AdinkraBackground = ({ seedKey = "landing" }) => {
  const [symbols, setSymbols] = useState([]);

  useEffect(() => {
    const generateSymbols = () => {
      if (typeof window === "undefined") return;
      const width = window.innerWidth || 1280;
      const height = window.innerHeight || 800;

      // Balanced traditional density (~1 realistic gold symbol per 65,000 px^2, capped cleanly)
      const area = width * height;
      const targetCount = Math.min(28, Math.max(8, Math.floor(area / 65000)));

      const newSymbols = [];
      const minDistance = 95;
      let attempts = 0;
      const maxAttempts = targetCount * 60;

      while (newSymbols.length < targetCount && attempts < maxAttempts) {
        attempts++;

        const size = Math.floor(Math.random() * (92 - 44 + 1)) + 44; // 44px to 92px
        const pad = Math.ceil(size * 0.6);
        const x = pad + Math.random() * Math.max(40, width - pad * 2);
        const y = pad + Math.random() * Math.max(40, height - pad * 2);

        let collision = false;
        for (const s of newSymbols) {
          const dx = x - s.x;
          const dy = y - s.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < minDistance + (s.size + size) / 2) {
            collision = true;
            break;
          }
        }

        if (!collision) {
          const sym =
            ADINKRA_SYMBOLS[Math.floor(Math.random() * ADINKRA_SYMBOLS.length)];
          newSymbols.push({
            id: `${seedKey}-${attempts}`,
            ...sym,
            size,
            x: Math.round(x - size / 2),
            y: Math.round(y - size / 2),
            rotation: Math.round((Math.random() * 52 - 26) * 10) / 10,
            opacity: Number((0.14 + Math.random() * 0.1).toFixed(2)),
            duration: Number((15 + Math.random() * 11).toFixed(1)),
            delay: Number((-Math.random() * 18).toFixed(1)),
            dx1: Math.round((Math.random() * 2 - 1) * 12) || 7,
            dy1: -Math.round(8 + Math.random() * 10),
            dx2: Math.round((Math.random() * 2 - 1) * 12) || -6,
            dy2: Math.round(6 + Math.random() * 9),
          });
        }
      }

      setSymbols(newSymbols);
    };

    generateSymbols();

    let resizeTimer;
    const handleResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(generateSymbols, 300);
    };

    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
      clearTimeout(resizeTimer);
    };
  }, [seedKey]);

  return (
    <div
      data-testid="adinkra-background"
      className="fixed inset-0 z-[1] pointer-events-none overflow-hidden select-none"
      aria-hidden="true"
    >
      {symbols.map((s) => (
        <picture
          key={s.id}
          className="adinkra-float"
          style={{
            position: "absolute",
            left: `${s.x}px`,
            top: `${s.y}px`,
            width: `${s.size}px`,
            height: `${s.size}px`,
            opacity: s.opacity,
            transform: `rotate(${s.rotation}deg)`,
            filter: "drop-shadow(0 3px 8px rgba(130, 92, 24, 0.25))",
            "--adinkra-duration": `${s.duration}s`,
            "--adinkra-delay": `${s.delay}s`,
            "--adinkra-dx-1": `${s.dx1}px`,
            "--adinkra-dy-1": `${s.dy1}px`,
            "--adinkra-dx-2": `${s.dx2}px`,
            "--adinkra-dy-2": `${s.dy2}px`,
          }}
        >
          <source
            type="image/webp"
            srcSet={`/adinkra/${s.slug}.webp 1x, /adinkra/${s.slug}-2x.webp 2x`}
          />
          <img
            src={`/adinkra/${s.slug}.png`}
            srcSet={`/adinkra/${s.slug}.png 1x, /adinkra/${s.slug}-2x.png 2x`}
            alt=""
            width={s.size}
            height={s.size}
            loading="lazy"
            decoding="async"
            fetchPriority="low"
            draggable={false}
            className="w-full h-full object-contain"
          />
        </picture>
      ))}
    </div>
  );
};

export default AdinkraBackground;
