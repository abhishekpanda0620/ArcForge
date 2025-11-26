import { FaServer, FaDatabase, FaNetworkWired, FaShieldAlt } from "react-icons/fa";
import { useCanvasStore } from "../../stores/canvasStore";
import type { CanvasNode, ResourceType } from "@arcforge/shared";

interface ResourceTemplate {
  type: ResourceType;
  icon: typeof FaServer;
  label: string;
  color: string;
  defaultConfig: Record<string, any>;
}

const resourceTemplates: ResourceTemplate[] = [
  {
    type: "ec2",
    icon: FaServer,
    label: "EC2 Instance",
    color: "bg-orange-500",
    defaultConfig: {
      name: "web-server",
      instance_type: "t3.micro",
    },
  },
  {
    type: "rds",
    icon: FaDatabase,
    label: "RDS Database",
    color: "bg-blue-500",
    defaultConfig: {
      name: "postgres-db",
      engine: "postgres",
      instance_class: "db.t3.micro",
    },
  },
  {
    type: "vpc",
    icon: FaNetworkWired,
    label: "VPC",
    color: "bg-purple-500",
    defaultConfig: {
      name: "main-vpc",
      cidr_block: "10.0.0.0/16",
    },
  },
  {
    type: "security_group",
    icon: FaShieldAlt,
    label: "Security Group",
    color: "bg-red-500",
    defaultConfig: {
      name: "web-sg",
    },
  },
];

export function ResourcePalette() {
  const { addNode } = useCanvasStore();
  
  const handleDragStart = (event: React.DragEvent, template: ResourceTemplate) => {
    event.dataTransfer.setData(
      "application/reactflow",
      JSON.stringify(template)
    );
    event.dataTransfer.effectAllowed = "move";
  };
  
  const handleAddNode = (template: ResourceTemplate) => {
    const newNode: CanvasNode = {
      id: `node_${template.type}_${Date.now()}`,
      type: template.type,
      position: { x: Math.random() * 400 + 100, y: Math.random() * 300 + 100 },
      data: {
        name: template.type,
        provider: "aws",
        config: template.defaultConfig,
      },
    };
    
    addNode(newNode);
  };
  
  return (
    <div className="w-64 bg-gray-900 border-r border-gray-800 p-4">
      <h2 className="text-lg font-semibold text-white mb-4">Resources</h2>
      
      <div className="space-y-2">
        {resourceTemplates.map((template) => {
          const Icon = template.icon;
          
          return (
            <div
              key={template.type}
              draggable
              onDragStart={(e) => handleDragStart(e, template)}
              onClick={() => handleAddNode(template)}
              className="flex items-center gap-3 p-3 rounded-lg bg-gray-800 hover:bg-gray-750 border border-gray-700 cursor-move transition-colors"
            >
              <div className={`p-2 rounded ${template.color}`}>
                <Icon className="text-white" size={18} />
              </div>
              
              <div className="flex-1">
                <div className="text-sm font-medium text-white">
                  {template.label}
                </div>
                <div className="text-xs text-gray-400">
                  AWS {template.type.toUpperCase()}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      
      <div className="mt-6 p-3 bg-gray-800 rounded-lg border border-gray-700">
        <p className="text-xs text-gray-400">
          <strong className="text-white">Tip:</strong> Click or drag resources onto the canvas
        </p>
      </div>
    </div>
  );
}
