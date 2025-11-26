import { type FC } from "react";
import { Handle, Position } from "reactflow";
import { FaServer, FaDatabase, FaNetworkWired, FaShieldAlt, FaKey } from "react-icons/fa";
import type { CanvasNode } from "@arcforge/shared";

interface ResourceNodeProps {
  data: CanvasNode["data"];
  selected?: boolean;
}

const iconMap = {
  ec2: FaServer,
  rds: FaDatabase,
  vpc: FaNetworkWired,
  security_group: FaShieldAlt,
  iam_role: FaKey,
  subnet: FaNetworkWired,
};

const colorMap = {
  ec2: "bg-orange-500",
  rds: "bg-blue-500",
  vpc: "bg-purple-500",
  security_group: "bg-red-500",
  iam_role: "bg-green-500",
  subnet: "bg-indigo-500",
};

export const ResourceNode: FC<ResourceNodeProps> = ({ data, selected }) => {
  const Icon = iconMap[data.name as keyof typeof iconMap] || FaServer;
  const colorClass = colorMap[data.name as keyof typeof colorMap] || "bg-gray-500";
  
  return (
    <div
      className={`
        relative px-4 py-3 rounded-lg border-2 min-w-[180px]
        ${selected ? "border-primary-500 shadow-lg" : "border-gray-600"}
        bg-gray-800 transition-all
      `}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="w-3 h-3 !bg-primary-500"
      />
      
      <div className="flex items-center gap-3">
        <div className={`p-2 rounded ${colorClass}`}>
          <Icon className="text-white" size={20} />
        </div>
        
        <div className="flex-1">
          <div className="text-sm font-semibold text-white">
            {data.config.name || data.name}
          </div>
          <div className="text-xs text-gray-400 capitalize">
            {data.name.replace(/_/g, " ")}
          </div>
        </div>
      </div>
      
      {data.provider && (
        <div className="mt-2 text-xs text-gray-500 uppercase">
          {data.provider}
        </div>
      )}
      
      <Handle
        type="source"
        position={Position.Bottom}
        className="w-3 h-3 !bg-primary-500"
      />
    </div>
  );
};
