import React, { useCallback, useMemo, useState } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Controls,
  Background,
  BackgroundVariant,
  type Node,
  type Edge,
  type NodeTypes,
  MarkerType,
  useNodesState,
  useEdgesState,
  Handle,
  type NodeProps,
  Position,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type { WiringComponent, WiringConnection } from '../../../shared/types';

// ============================================================
// Custom Node — renders a component with labelled pins
// ============================================================

type WiringNodeData = {
  comp: WiringComponent;
  color: string;
} & Record<string, unknown>;

type WiringFlowNode = Node<WiringNodeData>;

const COMP_COLORS = [
  '#60A5FA', '#F59E0B', '#A78BFA', '#34D399', '#F472B6',
  '#FB923C', '#4ADE80', '#38BDF8', '#C084FC', '#FB7185',
];

function WiringNode({ data }: NodeProps<WiringFlowNode>) {
  const { comp, color } = data;
  const bw = comp.width * 6;
  const bh = comp.height * 12;
  const pinSpacing = bh / (comp.pins.length + 1);
  const halfW = bw / 2;

  return (
    <div
      style={{
        width: bw,
        minHeight: bh,
        border: `2px solid ${color}`,
        borderRadius: 8,
        background: 'rgba(30,41,59,0.92)',
        color: '#e2e8f0',
        fontFamily: 'system-ui, sans-serif',
        fontSize: 11,
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '4px 8px',
        boxShadow: `0 0 0 1px ${color}33, 0 4px 12px rgba(0,0,0,0.3)`,
      }}
    >
      <span style={{ fontWeight: 600, fontSize: 12, color }}>{comp.name}</span>

      {/* Pins — each gets a Handle at its relative Y position */}
      {comp.pins.map((pin, i) => {
        const top = pinSpacing * (i + 1);
        return (
          <React.Fragment key={pin.label}>
            {/* Left-side handle (target) */}
            <Handle
              type="target"
              position={Position.Left}
              id={`pin-${comp.id}-${pin.label}`}
              style={{
                top,
                left: -6,
                width: 10,
                height: 10,
                background: color,
                border: '2px solid #0f172a',
              }}
            />
            {/* Right-side handle (source) */}
            <Handle
              type="source"
              position={Position.Right}
              id={`pin-${comp.id}-${pin.label}`}
              style={{
                top,
                right: -6,
                width: 10,
                height: 10,
                background: color,
                border: '2px solid #0f172a',
              }}
            />
            {/* Pin label */}
            <div
              style={{
                position: 'absolute',
                left: -halfW - 28,
                top: top - 6,
                fontSize: 9,
                color: '#94a3b8',
                textAlign: 'right',
                width: 24,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {pin.label}
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
}

const nodeTypes: NodeTypes = { wiringNode: WiringNode };

// ============================================================
// Edge color / style per connection type
// ============================================================

type EdgeStyleConfig = {
  stroke: string;
  strokeWidth: number;
  dashed?: boolean;
  label: string;
  animated?: boolean;
};

function edgeStyle(conn: WiringConnection): EdgeStyleConfig {
  switch (conn.type) {
    case 'power':
      return { stroke: '#ef4444', strokeWidth: 3, animated: true, label: 'PWR' };
    case 'gnd':
      return { stroke: '#6b7280', strokeWidth: 2, label: 'GND' };
    case 'signal':
      return { stroke: '#22c55e', strokeWidth: 1.5, dashed: true, label: 'SIG' };
    default:
      return { stroke: '#60A5FA', strokeWidth: 2, label: 'WIRE' };
  }
}

// ============================================================
// Props
// ============================================================

export interface WiringFlowProps {
  components: WiringComponent[];
  connections: WiringConnection[];
  fitView?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

// ============================================================
// Main component
// ============================================================

export default function WiringFlow({
  components,
  connections,
  fitView = true,
  className,
  style,
}: WiringFlowProps) {
  // Build React Flow nodes from WiringComponent[]
  const initialNodes: Node<WiringNodeData>[] = useMemo(
    () =>
      components.map((comp, i) => {
        const color = COMP_COLORS[i % COMP_COLORS.length];
        return {
          id: comp.id,
          type: 'wiringNode',
          position: { x: 40 + (i % 4) * 180, y: 40 + Math.floor(i / 4) * 140 },
          data: { comp, color },
        };
      }),
    [components],
  );

  // Build edges from WiringConnection[]
  const initialEdges: Edge[] = useMemo(
    () =>
      connections.map((conn, i) => {
        const cfg = edgeStyle(conn);
        return {
          id: `e-${i}`,
          source: conn.from.split('.')[0],
          sourceHandle: `pin-${conn.from}`,
          target: conn.to.split('.')[0],
          targetHandle: `pin-${conn.to}`,
          type: 'smoothstep',
          markerEnd: { type: MarkerType.ArrowClosed, color: cfg.stroke },
          style: {
            stroke: cfg.stroke,
            strokeWidth: cfg.strokeWidth,
            ...(cfg.dashed ? { strokeDasharray: '4 2' } : {}),
          },
          label: cfg.label,
          animated: cfg.animated,
          labelStyle: { fill: '#94a3b8', fontSize: 10 },
        } as Edge;
      }),
    [connections],
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  // Reset layout helper
  const handleReset = useCallback(() => {
    setNodes(initialNodes);
    setEdges(initialEdges);
  }, [initialNodes, initialEdges, setNodes, setEdges]);

  return (
    <ReactFlowProvider>
      <div className={className} style={{ position: 'relative', width: '100%', height: '100%', ...style }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          nodeTypes={nodeTypes}
          fitView={fitView}
          colorMode="dark"
          style={{ background: '#0f172a' }}
        >
          <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#1e293b" />
          <Controls
            style={{
              background: 'rgba(30,41,59,0.9)',
              borderRadius: 8,
              border: '1px solid #334155',
              color: '#e2e8f0',
            }}
          />
        </ReactFlow>

        {/* Reset button overlay */}
        <button
          onClick={handleReset}
          style={{
            position: 'absolute',
            top: 8,
            right: 8,
            zIndex: 10,
            padding: '5px 12px',
            borderRadius: 6,
            border: '1px solid #334155',
            background: 'rgba(30,41,59,0.9)',
            color: '#e2e8f0',
            fontSize: 11,
            fontWeight: 600,
            cursor: 'pointer',
            fontFamily: 'system-ui, sans-serif',
          }}
        >
          ↺ Reset Layout
        </button>
      </div>
    </ReactFlowProvider>
  );
}