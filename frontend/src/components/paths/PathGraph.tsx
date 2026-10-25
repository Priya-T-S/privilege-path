import { useMemo } from 'react'
import { Background, Controls, MarkerType, ReactFlow } from '@xyflow/react'
import type { Edge, Node } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import type { DemoPath } from '../../types/iam'

export function PathGraph({ path }: { path: DemoPath }) {
  const nodes = useMemo<Node[]>(() => path.steps.map((step, index) => ({
    id: step.id,
    position: { x: index * 240, y: 40 },
    data: { label: <div className="graph-node"><span>{step.kind}</span><strong>{step.label}</strong><small>{step.status}</small></div> },
    className: `graph-node-shell graph-node-shell--${step.status}`,
  })), [path])

  const edges = useMemo<Edge[]>(() => path.steps.slice(0, -1).map((step, index) => ({
    id: `${step.id}-${path.steps[index + 1].id}`,
    source: step.id,
    target: path.steps[index + 1].id,
    label: step.status === 'blocked' ? 'blocked' : step.status === 'conditional' ? 'conditional' : 'potential',
    animated: step.status === 'potential' || step.status === 'conditional',
    markerEnd: { type: MarkerType.ArrowClosed, color: step.status === 'blocked' ? '#f06b6b' : '#22d3ee' },
    style: { stroke: step.status === 'blocked' ? '#f06b6b' : '#22d3ee' },
    labelStyle: { fill: '#9eafc0', fontSize: 10 },
    labelBgStyle: { fill: '#101a25', fillOpacity: 0.9 },
  })), [path])

  return (
    <div className="path-graph">
      <ReactFlow nodes={nodes} edges={edges} fitView fitViewOptions={{ padding: 0.25 }} nodesDraggable={false} nodesConnectable={false} proOptions={{ hideAttribution: true }}>
        <Background color="#213346" gap={24} size={1} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  )
}
