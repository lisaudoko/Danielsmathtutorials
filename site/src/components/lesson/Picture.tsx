import type { Figure } from '../../lib/lessons';

// Named in the lesson files. The colors are in tokens.css, for light and dark.
const colors: Record<string, string> = {
  gold: 'var(--pic-gold)',
  teal: 'var(--pic-teal)',
  coral: 'var(--pic-coral)',
  green: 'var(--pic-green)',
  violet: 'var(--pic-violet)',
  soft: 'var(--pic-soft)',
  ink: 'var(--pic-ink)',
  white: 'var(--pic-white)',
  panel: 'var(--pic-panel)',
};
const fillColor = (name: string) => (name === 'soft' || name === 'gold' ? `var(--pic-${name}-fill)` : colors[name]);
const textColor = (name: string) => (name === 'gold' ? colors.teal : colors[name]);

export default function Picture({ figure }: { figure: Figure }) {
  const [x, y, width, height] = figure.box;
  // On a phone, shrink until the smallest words reach 11px, then scroll sideways.
  const smallest = Math.min(...figure.shapes.map((shape) => ('t' in shape ? shape.s : 99)));
  return (
    <figure className="picture">
      <div className="scroll" tabIndex={0} role="group" aria-label="Picture">
        <svg
          viewBox={`${x - 6} ${y - 6} ${width + 12} ${height + 12}`}
          style={{ minWidth: `${Math.round((width * 11) / smallest)}px`, maxWidth: `${Math.round(width * 0.95)}px` }}
          role="img"
          aria-label={figure.alt}
        >
          {figure.shapes.map((shape, i) =>
            't' in shape ? (
              <text key={i} x={shape.x} y={shape.y} fontSize={shape.s} fontWeight={shape.b ? 700 : 500} fill={textColor(shape.c)}>
                {shape.t}
              </text>
            ) : (
              <path
                key={i}
                d={shape.d}
                fill={shape.f ? fillColor(shape.f) : 'none'}
                fillOpacity={shape.o}
                stroke={shape.l ? colors[shape.l] : 'none'}
                strokeWidth={shape.w}
                strokeDasharray={shape.k ? '9 7' : undefined}
                strokeLinejoin="round"
              />
            ),
          )}
        </svg>
      </div>
      <figcaption>{figure.caption}</figcaption>
    </figure>
  );
}
