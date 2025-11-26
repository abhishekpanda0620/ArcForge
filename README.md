# ArcForge

**Visual Infrastructure Operations Platform with automatic IAM/SG generation**

> ⚠️ **Status**: MVP Development - Not production ready

## What is ArcForge?

ArcForge is a visual drag-and-drop platform for designing and deploying cloud infrastructure with **automatic security policy generation**. Draw connections on a canvas (e.g., EC2 → RDS), and ArcForge generates least-privilege IAM policies and security group rules for you.

### Key Features (Planned)

- 🎨 **Visual Canvas** - Drag-drop infrastructure design with React Flow
- 🔒 **Auto Security** - Automatic IAM policies + security groups with explainability
- 📋 **Plan/Apply** - Review changes before deployment (Terraform-like UX)
- 🌐 **Multi-Cloud** - AWS (MVP), GCP, Azure (roadmap)
- 📝 **Export** - Generate Terraform HCL or ArcForge DSL

### Competitive Advantage

Unlike Brainboard (manual security config) or Terraform (code-first), ArcForge **automatically generates** secure IAM/network rules and shows you **why** each permission was granted.

---

## Project Structure

```
arcforge/
├── frontend/       # React + Vite + React Flow + TailwindCSS
├── backend/        # Node.js + Express + Chevrotain parser
├── shared/         # Shared TypeScript types
└── docs/           # Research, architecture, planning
```

---

## Getting Started (MVP)

### Prerequisites

- Node.js 20+
- npm 10+
- AWS account (for testing deployments)

### Installation

```bash
# Install dependencies
npm install

# Start development servers (frontend + backend)
npm run dev
```

- **Frontend**: http://localhost:3000
- **Backend**: http://localhost:4000

### Development Commands

```bash
# Install all workspace dependencies
npm install

# Run frontend + backend concurrently
npm run dev

# Build all packages
npm run build

# Run tests
npm run test

# Lint all packages
npm run lint

# Format code
npm run format
```

---

## Architecture

See [`docs/architecture/technical-architecture.md`](./docs/architecture/technical-architecture.md) for details.

**Tech Stack**:
- Frontend: React 18, React Flow, Zustand, TailwindCSS
- Backend: Node.js, Express, Chevrotain (parser), AWS SDK v3
- State: JSON files (MVP) → PostgreSQL + S3 (production)

---

## Roadmap

### Phase 1: Foundation Research ✅
- [x] Market & competitor analysis
- [x] DSL grammar specification
- [x] IAM/SG auto-generation algorithms

### Phase 2: Project Setup (Current)
- [x] Monorepo structure
- [x] TypeScript configuration
- [ ] Docker Compose setup
- [ ] CI/CD pipeline

### Phase 3: MVP Development
- [ ] Canvas UI (React Flow with custom nodes)
- [ ] DSL parser (Chevrotain)
- [ ] IAM/SG generator
- [ ] Plan/Apply engine
- [ ] AWS provider integration
- [ ] End-to-end EC2 + RDS demo

---

## Documentation

- [Research Phase](./docs/research/) - Market analysis, DSL spec, security algorithms
- [Architecture](./docs/architecture/) - Technical design, component diagrams, API contracts

---

## License

TBD (deciding between OSS or proprietary)

---

## Contributing

Project is in early MVP stage. Not accepting external contributions yet.

---

**Built with ❤️ by the ArcForge team**
