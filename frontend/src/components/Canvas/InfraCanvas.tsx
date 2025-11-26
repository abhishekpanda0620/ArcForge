import { useCallback } from "react";
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  Node,
  Edge,
  Connection,
  addEdge,
  useNodesState,
  useEdgesState,
  BackgroundVariant,
} from "reactflow";
import "reactflow/dist/style.css";
import { ResourceNode } from "./ResourceNode";
import { useCanvasStore } from "../../stores/canvasStore";
import type { CanvasNode, CanvasEdge } from "@arcforge/shared";

const nodeTypes = {
  resource: ResourceNode,
};

export function InfraCanvas() {
  const { nodes: storeNodes, edges: storeEdges, setNodes, setEdges } = useCanvasStore();
  
  // Convert ArcForge nodes to ReactFlow nodes
  const reactFlowNodes: Node[] = storeNodes.map((node) => ({
    id: node.id,
    type: "resource",
    position: node.position,
    data: node.data,
  }));
  
  // Convert ArcForge edges to ReactFlow edges
  const reactFlowEdges: Edge[] = storeEdges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    type: "smoothstep",
    animated: true,
    style: { stroke: "#3b82f6", strokeWidth: 2 },
  }));
  
  const [nodes, , onNodesChange] = useNodesState(reactFlowNodes);
  const [edges, setLocalEdges, onEdgesChange] = useEdgesState(reactFlowEdges);
  
  const onConnect = useCallback(
    (connection: Connection) => {
      const newEdge: CanvasEdge = {
        id: `edge_${Date.now()}`,
        source: connection.source!,
        target: connection.target!,
        type: "connection",
        data: {
          permissions: {
            network: "allow",
          },
        },
      };
      
      setEdges([...storeEdges, newEdge]);
      setLocalEdges((eds) => addEdge(connection, eds));
    },
    [storeEdges, setEdges, setLocalEdges]
  );
  
  return (
    <div className="w-full h-full bg-gray-950">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        nodeTypes={nodeTypes}
        fitView
        className="bg-gray-950"
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={16}
          size={1}
          color="#374151"
        />
        <Controls className="bg-gray-800 border border-gray-700" />
        <MiniMap
          className="bg-gray-800 border border-gray-700"
          nodeColor="#3b82f6"
          maskColor="rgba(0, 0, 0, 0.6)"
        />
      </ReactFlow>
    </div>
  );
}
