import express from "express";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

// Middleware
app.use(cors());
app.use(express.json());

// Health check
app.get("/health", (req, res) => {
  res.json({ status: "ok", service: "arcforge-backend", version: "0.1.0" });
});

// Placeholder routes
app.get("/api/canvas", (req, res) => {
  res.json({ canvases: [] });
});

app.post("/api/plan", (req, res) => {
  res.json({ 
    planId: "plan_demo",
    message: "Plan generation not yet implemented" 
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 ArcForge backend running on http://localhost:${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);
});
