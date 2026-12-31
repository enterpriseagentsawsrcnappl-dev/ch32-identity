import type { CSSProperties } from 'react';
import { FLOW_STEPS } from './flowSteps';

/**
 * Animated SVG of one login and one protected call. Packets move with CSS only; the
 * stylesheet turns the motion off under prefers-reduced-motion.
 */
export function AuthFlow() {
  const nodeWidth = 150;
  const gap = 46;
  const y = 70;
  const nodes = FLOW_STEPS.map((step, i) => ({ ...step, x: 10 + i * (nodeWidth + gap) }));
  const width = nodes[nodes.length - 1].x + nodeWidth + 10;
  const span = nodeWidth + gap;

  return (
    <figure className="flow-figure enter" aria-label="Animated diagram of login and token checks">
      <svg viewBox={`0 0 ${width} 150`} role="img" aria-label="Client logs in, the token is issued and checked, then the route runs" className="flow-svg">
        {nodes.slice(0, -1).map((n, i) => (
          <line key={`l-${n.id}`} x1={n.x + nodeWidth} y1={y} x2={nodes[i + 1].x} y2={y} className="flow-line" />
        ))}
        {nodes.slice(0, -1).map((n, i) => (
          <circle
            key={`p-${n.id}`}
            r={6}
            cy={y}
            cx={n.x + nodeWidth}
            className="flow-packet"
            style={{ '--span': `${span}px`, animationDelay: `${i * 0.9}s` } as CSSProperties}
          />
        ))}
        {nodes.map((n, i) => (
          <g key={n.id} className="flow-node" style={{ animationDelay: `${i * 0.12}s` }}>
            <rect x={n.x} y={y - 40} width={nodeWidth} height={80} rx={14} className="flow-box" />
            <text x={n.x + nodeWidth / 2} y={y - 8} textAnchor="middle" className="flow-title">{n.title}</text>
            <text x={n.x + nodeWidth / 2} y={y + 12} textAnchor="middle" className="flow-sub">{n.sub}</text>
          </g>
        ))}
        <text x={10} y={140} className="flow-caption">Each arrow is one step the server performs. Nothing is trusted until the step passes.</text>
      </svg>
    </figure>
  );
}
