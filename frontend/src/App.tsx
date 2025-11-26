import { InfraCanvas } from "./components/Canvas/InfraCanvas";
import { ResourcePalette } from "./components/Canvas/ResourcePalette";
import "./App.css";

function App() {
  return (
    <div className="flex flex-col h-screen bg-gray-900 text-white">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-gray-800 bg-gray-950 px-6 py-3">
        <div>
          <h1 className="text-2xl font-bold text-primary-400">ArcForge</h1>
          <p className="text-xs text-gray-400">Visual Infrastructure Operations</p>
        </div>
        
        <div className="flex items-center gap-3">
          <button className="px-4 py-2 text-sm bg-gray-800 hover:bg-gray-700 rounded border border-gray-700 transition-colors">
            Export
          </button>
          <button className="px-4 py-2 text-sm bg-primary-600 hover:bg-primary-700 rounded transition-colors">
            Plan & Apply
          </button>
        </div>
      </header>
      
      {/* Main Content */}
      <div className="flex flex-1 overflow-hidden">
        <ResourcePalette />
        <InfraCanvas />
      </div>
    </div>
  );
}

export default App;
