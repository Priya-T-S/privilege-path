import { Background, Controls, MarkerType, Position, ReactFlow } from '@xyflow/react'
import type { Edge, Node } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useMemo } from 'react'
import { relationshipLabel } from '../../lib/format'
import { useTheme } from '../../lib/theme'
import type { AttackPath } from '../../types/api'

const EDGE_COLORS = {
  light: { default: '#71717a', blocked: '#a1a1aa', grid: '#e4e4e7' },
  dark: { default: '#a8a8b0', blocked: '#5c5c64', grid: '#26262a' },
}

export function pathNodeIds(path: AttackPath): string[] {
  if (path.evidence.path?.length) return path.evidence.path
  const ordered = [...path.steps].sort((a, b) => a.order - b.order)
  return ordered.length ? [ordered[0].from_id, ...ordered.map((step) => step.to_id)] : [path.target_id]
}

function nodeKind(index: number, total: number): string {
  if (index === 0) return 'Start identity'
  if (index === total - 1) return 'Target'
  return 'Intermediate role'
}

export function PathGraph({ path }: { path: AttackPath }) {
  const { theme } = useTheme()
  const colors = EDGE_COLORS[theme]

  const nodes = useMemo<Node[]>(() => {
    const ids = pathNodeIds(path)
    return ids.map((id, index) => ({
      id,
      position: { x: index * 320, y: 0 },
      draggable: false,
      connectable: false,
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      data: {
        label: (
          <div className={`graph-node${index === ids.length - 1 ? ' graph-node--target' : ''}`}>
            <div className="graph-node__kind">{nodeKind(index, ids.length)}</div>
            <div className="graph-node__label">{id}</div>
          </div>
        ),
      },
    }))
  }, [path])

  const edges = useMemo<Edge[]>(
    () =>
      [...path.steps]
        .sort((a, b) => a.order - b.order)
        .map((step) => {
          const color = step.status === 'blocked' ? colors.blocked : colors.default
          return {
            id: `${step.from_id}->${step.to_id}`,
            source: step.from_id,
            target: step.to_id,
            label: relationshipLabel(step.relationship),
            style: { stroke: color, strokeWidth: 1.5, strokeDasharray: step.status === 'blocked' ? '4 4' : undefined },
            markerEnd: { type: MarkerType.ArrowClosed, color, width: 16, height: 16 },
            labelStyle: { fontSize: 11, fontFamily: 'var(--font-mono)', fill: 'var(--text-secondary)' },
            labelBgStyle: { fill: 'var(--surface-subtle)' },
            labelBgPadding: [6, 3] as [number, number],
          }
        }),
    [path, colors],
  )

  return (
    <div className="path-graph">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        colorMode={theme}
        fitView
        fitViewOptions={{ padding: 0.3, maxZoom: 1.1 }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={20} size={1} color={colors.grid} />
        <Controls showInteractive={false} position="bottom-right" />
      </ReactFlow>
    </div>
  )
}
