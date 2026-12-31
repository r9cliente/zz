interface QrMatrixProps {
  value: string;
  size?: number;
  label: string;
  className?: string;
}

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function QrMatrix({ value, size = 148, label, className = '' }: QrMatrixProps) {
  const cells = 21;
  const seed = hashSeed(value);

  const isFinder = (r: number, c: number) => {
    const inTopLeft = r < 7 && c < 7;
    const inTopRight = r < 7 && c >= cells - 7;
    const inBottomLeft = r >= cells - 7 && c < 7;
    if (!inTopLeft && !inTopRight && !inBottomLeft) return null;

    const lr = r >= cells - 7 ? r - (cells - 7) : r;
    const lc = c >= cells - 7 ? c - (cells - 7) : c;
    const border = lr === 0 || lr === 6 || lc === 0 || lc === 6;
    const center = lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4;
    return border || center;
  };

  const rects: Array<{ x: number; y: number }> = [];
  for (let r = 0; r < cells; r += 1) {
    for (let c = 0; c < cells; c += 1) {
      const finder = isFinder(r, c);
      let dark = false;
      if (finder !== null) {
        dark = finder;
      } else {
        const bit = ((seed ^ Math.imul(r + 11, 73856093) ^ Math.imul(c + 17, 19349663)) >>> 0) % 7;
        dark = bit < 3;
      }
      if (dark) {
        rects.push({ x: c, y: r });
      }
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${cells + 2} ${cells + 2}`}
      role="img"
      aria-label={label}
      className={`bg-white border border-slate-200 rounded-md p-1 shrink-0 ${className}`.trim()}
    >
      <rect x={0} y={0} width={cells + 2} height={cells + 2} fill="#ffffff" />
      {rects.map((cell) => (
        <rect
          key={`${cell.x}-${cell.y}`}
          x={cell.x + 1}
          y={cell.y + 1}
          width={1}
          height={1}
          fill="#0f172a"
        />
      ))}
    </svg>
  );
}
