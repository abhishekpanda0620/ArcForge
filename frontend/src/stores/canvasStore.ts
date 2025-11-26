import { create } from "zustand";
import type { CanvasNode, CanvasEdge, CanvasState as CanvasStateType } from "@arcforge/shared";

interface CanvasStore {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  selectedNode: CanvasNode | null;
  
  // Actions
  setNodes: (nodes: CanvasNode[]) => void;
  setEdges: (edges: CanvasEdge[]) => void;
  addNode: (node: CanvasNode) => void;
  updateNode: (id: string, updates: Partial<CanvasNode>) => void;
  removeNode: (id: string) => void;
  selectNode: (node: CanvasNode | null) => void;
  
  // Canvas management
  loadCanvas: (canvas: CanvasStateType) => void;
  clearCanvas: () => void;
}

export const useCanvasStore = create<CanvasStore>((set) => ({
  nodes: [],
  edges: [],
  selectedNode: null,
  
  setNodes: (nodes) => set({ nodes }),
  setEdges: (edges) => set({ edges }),
  
  addNode: (node) => set((state) => ({
    nodes: [...state.nodes, node],
  })),
  
  updateNode: (id, updates) => set((state) => ({
    nodes: state.nodes.map((node) =>
      node.id === id ? { ...node, ...updates } : node
    ),
  })),
  
  removeNode: (id) => set((state) => ({
    nodes: state.nodes.filter((node) => node.id !== id),
    edges: state.edges.filter((edge) => edge.source !== id && edge.target !== id),
  })),
  
  selectNode: (node) => set({ selectedNode: node }),
  
  loadCanvas: (canvas) => set({
    nodes: canvas.nodes,
    edges: canvas.edges,
  }),
  
  clearCanvas: () => set({
    nodes: [],
    edges: [],
    selectedNode: null,
  }),
}));
