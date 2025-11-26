# ArcForge Technical Architecture

**Version:** 1.0  
**Status:** MVP Architecture  
**Target:** AWS-only, EC2 + RDS with auto IAM/SG

---

## System Overview

```mermaid
graph TB
    subgraph "Frontend (React + TypeScript)"
        Canvas[Canvas UI<br/>React Flow]
        Props[Property Inspector]
        Plan[Plan View]
        Apply[Apply View]
    end
    
    subgraph "Backend (Node.js + TypeScript)"
        API[REST API<br/>Express]
        Parser[DSL Parser<br/>Chevrotain]
        Planner[Plan Engine]
        IAMGen[IAM Generator]
        SGGen[SG Generator]
        Executor[Apply Engine]
    end
    
    subgraph "Storage"
        State[(State Store<br/>JSON -> PostgreSQL)]
        Artifacts[(Artifacts<br/>S3/Local)]
    end
    
    subgraph "Cloud Providers"
        AWS[AWS SDK<br/>EC2/RDS/IAM]
    end
    
    Canvas --> API
    Props --> API
    Plan --> API
    Apply --> API
    
    API --> Parser
    API --> Planner
    API --> Executor
    
    Parser --> IAMGen
    Parser --> SGGen
    
    Planner --> State
    Executor --> AWS
    Executor --> State
    Executor --> Artifacts
```

---

## Technology Stack

### Frontend

| Component | Technology | Rationale |
|-----------|-----------|-----------|
| UI Framework | **React 18** + TypeScript | Industry standard, rich ecosystem |
| Canvas Library | **React Flow** | Production-grade flow diagrams, customizable nodes |
| State Management | **Zustand** | Lightweight, TypeScript-native, no boilerplate |
| Styling | **TailwindCSS** | Rapid prototyping, consistent design system |
| Build Tool | **Vite** | Fast HMR, modern bundler |
| HTTP Client | **Axios** | Request/response interceptors, TypeScript support |

**Alternative Considered**: Konva (lower-level, more control) → Rejected: React Flow has built-in connection handling

### Backend

| Component | Technology | Rationale |
|-----------|-----------|-----------|
| Runtime | **Node.js 20** + TypeScript | Same language as frontend, async I/O |
| Web Framework | **Express** | Minimal, flexible, well-documented |
| Parser | **Chevrotain** | Production-grade LL(k) parser for TS |
| Validation | **Zod** | TypeScript-first schema validation |
| Testing | **Vitest** | Fast, Vite-native, modern API |
| AWS SDK | **@aws-sdk/client-*** v3 | Modular, tree-shakeable |

### Storage (MVP → Production Evolution)

| Layer | MVP | Production |
|-------|-----|------------|
| State | JSON files (local) | PostgreSQL + S3 |
| Artifacts (logs, plans) | Local filesystem | S3 with versioning |
| Secrets | Environment vars | AWS Secrets Manager / KMS |

### Infrastructure

| Component | MVP | Production |
|-----------|-----|------------|
| Deployment | Docker Compose | Kubernetes / ECS |
| CI/CD | GitHub Actions | GitHub Actions + ArgoCD |
| Observability | Console logs | OpenTelemetry + Grafana |

---

## Component Architecture

### 1. Frontend Canvas (`frontend/src/components/Canvas`)

```typescript
// Core types
interface CanvasNode {
  id: string;
  type: "ec2" | "rds" | "vpc" | "subnet" | "sg" | "iam_role";
  position: { x: number; y: number };
  data: {
    name: string;
    provider: "aws";
    config: Record<string, any>;
  };
}

interface CanvasEdge {
  id: string;
  source: string;  // node.id
  target: string;
  type: "connection";
  data: {
    protocol?: "tcp" | "http" | "https";
    port?: number;
    permissions: {
      network: "allow" | "deny";
      iam?: "readonly" | "readwrite" | "connect";
    };
  };
}

interface CanvasState {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}
```

**React Flow Integration**:
```tsx
import ReactFlow, { Node, Edge } from 'reactflow';

export function InfraCanvas() {
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  
  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      onNodesChange={handleNodesChange}
      onEdgesChange={handleEdgesChange}
      onConnect={handleConnect}
      nodeTypes={customNodeTypes}
    />
  );
}
```

### 2. DSL Parser (`backend/src/parser`)

```typescript
// Chevrotain lexer + parser
import { createToken, Lexer, CstParser } from "chevrotain";

class ArcForgeLexer {
  static tokens = [/* ... */];
  static lexer = new Lexer(ArcForgeLexer.tokens);
}

class ArcForgeParser extends CstParser {
  constructor() {
    super(ArcForgeLexer.tokens);
    this.performSelfAnalysis();
  }
  
  arcforgeFile = this.RULE("arcforgeFile", () => {
    // Grammar rules from spec
  });
}

// Visitor to convert CST → AST
class ArcForgeVisitor extends BaseVisitor {
  visit(cst: CstNode): ArcForgeAST {
    // Transform CST to typed AST
  }
}
```

### 3. Security Auto-Generator (`backend/src/security`)

```typescript
interface ResourceManifest {
  resourceType: string;
  provider: "aws" | "gcp" | "azure";
  networkAccess: {
    defaultPort?: number;
    protocols: string[];
  };
  iamPermissions: {
    readonly: string[];
    readwrite: string[];
    admin: string[];
    connect?: string[];
  };
  dependentResources?: Array<{
    type: string;
    permissions: string[];
  }>;
}

class IAMPolicyGenerator {
  generate(connection: Connection): IAMPolicy {
    const manifest = this.getManifest(connection.to.type);
    const permissions = manifest.iamPermissions[connection.permissions.iam];
    
    return {
      Version: "2012-10-17",
      Statement: [{
        Effect: "Allow",
        Action: permissions,
        Resource: connection.to.arn,
        Comment: `Auto-generated: ${connection.from.name} -> ${connection.to.name}`,
      }],
    };
  }
}

class SecurityGroupGenerator {
  generate(connection: Connection): { ingress: Rule; egress: Rule } {
    return {
      egress: {
        protocol: connection.protocol || "tcp",
        port: connection.port || this.getDefaultPort(connection.to.type),
        destination: connection.to.securityGroupId,
      },
      ingress: {
        protocol: connection.protocol || "tcp",
        port: connection.port || this.getDefaultPort(connection.to.type),
        source: connection.from.securityGroupId,
      },
    };
  }
}
```

### 4. Plan Engine (`backend/src/planner`)

```typescript
interface PlanResult {
  operations: Operation[];
  generatedResources: Resource[];
  securityChanges: {
    iamPolicies: IAMPolicy[];
    securityGroups: SecurityGroup[];
  };
}

interface Operation {
  action: "create" | "update" | "delete";
  resourceType: string;
  resourceId: string;
  changes: any;
}

class Planner {
  async plan(canvas: CanvasState): Promise<PlanResult> {
    // 1. Convert canvas to DSL
    const dsl = this.canvasToDSL(canvas);
    
    // 2. Parse DSL to AST
    const ast = this.parser.parse(dsl);
    
    // 3. Auto-generate security resources
    const securityResources = this.securityGenerator.generate(ast.connections);
    
    // 4. Load current state
    const currentState = await this.stateStore.load();
    
    // 5. Diff: current vs desired
    const operations = this.diff(currentState, ast.resources.concat(securityResources));
    
    return {
      operations,
      generatedResources: securityResources,
      securityChanges: {
        iamPolicies: securityResources.filter(r => r.type === "iam_policy"),
        securityGroups: securityResources.filter(r => r.type === "security_group"),
      },
    };
  }
}
```

### 5. Apply Engine (`backend/src/executor`)

```typescript
class ApplyEngine {
  async apply(plan: PlanResult): Promise<ApplyResult> {
    const results: OperationResult[] = [];
    
    // Topological sort for dependencies
    const sortedOps = this.topologicalSort(plan.operations);
    
    for (const op of sortedOps) {
      try {
        const result = await this.executeOperation(op);
        results.push(result);
        
        // Update state incrementally
        await this.stateStore.update(op.resourceId, result.metadata);
      } catch (error) {
        // Rollback on failure
        await this.rollback(results);
        throw error;
      }
    }
    
    return { results, state: await this.stateStore.load() };
  }
  
  private async executeOperation(op: Operation): Promise<OperationResult> {
    const provider = this.getProvider(op.resourceType);
    
    switch (op.action) {
      case "create":
        return await provider.create(op);
      case "update":
        return await provider.update(op);
      case "delete":
        return await provider.delete(op);
    }
  }
}
```

### 6. AWS Provider (`backend/src/providers/aws`)

```typescript
interface Provider {
  create(operation: Operation): Promise<OperationResult>;
  update(operation: Operation): Promise<OperationResult>;
  delete(operation: Operation): Promise<OperationResult>;
  describe(resourceId: string): Promise<Resource>;
}

class AWSProvider implements Provider {
  private ec2 = new EC2Client({});
  private rds = new RDSClient({});
  private iam = new IAMClient({});
  
  async create(op: Operation): Promise<OperationResult> {
    switch (op.resourceType) {
      case "ec2":
        return await this.createEC2Instance(op);
      case "rds":
        return await this.createRDSInstance(op);
      case "security_group":
        return await this.createSecurityGroup(op);
      case "iam_policy":
        return await this.createIAMPolicy(op);
      // ...
    }
  }
  
  private async createEC2Instance(op: Operation) {
    const command = new RunInstancesCommand({
      ImageId: op.changes.config.ami,
      InstanceType: op.changes.config.instance_type,
      SubnetId: op.changes.config.subnet_id,
      SecurityGroupIds: op.changes.config.security_group_ids,
      IamInstanceProfile: {
        Name: op.changes.config.iam_instance_profile,
      },
    });
    
    const result = await this.ec2.send(command);
    
    return {
      resourceId: result.Instances![0].InstanceId!,
      arn: `arn:aws:ec2:${region}:${accountId}:instance/${result.Instances![0].InstanceId}`,
      metadata: result.Instances![0],
    };
  }
}
```

---

## API Contracts

### REST API Endpoints

```yaml
# Canvas operations
POST   /api/canvas             # Create new canvas
GET    /api/canvas/:id         # Get canvas state
PUT    /api/canvas/:id         # Update canvas
DELETE /api/canvas/:id         # Delete canvas

# Planning
POST   /api/plan               # Generate plan from canvas
GET    /api/plan/:id           # Get plan details

# Apply
POST   /api/apply/:planId      # Execute plan
GET    /api/apply/:id/status   # Get apply status
POST   /api/apply/:id/rollback # Rollback changes

# Resources
GET    /api/resources          # List all managed resources
GET    /api/resources/:id      # Get resource details

# Export
GET    /api/export/terraform   # Export canvas as Terraform HCL
GET    /api/export/dsl         # Export canvas as ArcForge DSL
```

### Request/Response Examples

**POST /api/plan**
```json
{
  "canvasId": "canvas_abc123",
  "canvas": {
    "nodes": [
      {
        "id": "node_ec2_1",
        "type": "ec2",
        "data": {
          "name": "web_server",
          "config": {
            "instance_type": "t3.micro",
            "ami": "ami-12345"
          }
        }
      }
    ],
    "edges": [
      {
        "id": "edge_1",
        "source": "node_ec2_1",
        "target": "node_rds_1",
        "data": {
          "protocol": "tcp",
          "port": 5432,
          "permissions": { "network": "allow", "iam": "connect" }
        }
      }
    ]
  }
}
```

**Response**:
```json
{
  "planId": "plan_xyz789",
  "operations": [
    {
      "action": "create",
      "resourceType": "vpc",
      "resourceId": "arcforge-main-vpc",
      "autoGenerated": true
    },
    {
      "action": "create",
      "resourceType": "security_group",
      "resourceId": "arcforge-ec2-sg",
      "autoGenerated": true,
      "reason": "Connection: web_server -> postgres_db"
    }
  ],
  "securityChanges": {
    "iamPolicies": [
      {
        "name": "arcforge-ec2-db-access",
        "statements": [
          {
            "Effect": "Allow",
            "Action": ["rds:DescribeDBInstances"],
            "Resource": "arn:aws:rds:*:*:db:postgres_db",
            "Reason": "Connection: web_server -> postgres_db (connect)"
          }
        ]
      }
    ]
  }
}
```

---

## State Management

### State Schema

```typescript
interface StateFile {
  version: string;
  timestamp: string;
  resources: Record<string, ManagedResource>;
  canvases: Record<string, CanvasSnapshot>;
}

interface ManagedResource {
  id: string;
  type: string;
  provider: "aws";
  arn: string;
  metadata: any;  // Provider-specific metadata
  dependencies: string[];  // Resource IDs this depends on
  autoGenerated: boolean;
  createdBy: string;  // Canvas ID or connection ID
  createdAt: string;
  updatedAt: string;
}
```

### State Store Interface

```typescript
interface StateStore {
  load(): Promise<StateFile>;
  save(state: StateFile): Promise<void>;
  update(resourceId: string, update: Partial<ManagedResource>): Promise<void>;
  lock(): Promise<void>;
  unlock(): Promise<void>;
}

// MVP: JSON file implementation
class LocalFileStateStore implements StateStore {
  private filePath = "./state/arcforge.state.json";
  
  async load(): Promise<StateFile> {
    return JSON.parse(await fs.readFile(this.filePath, "utf-8"));
  }
  
  async save(state: StateFile): Promise<void> {
    await fs.writeFile(this.filePath, JSON.stringify(state, null, 2));
  }
}
```

---

## Project Structure (Monorepo)

```
arcforge/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Canvas/
│   │   │   │   ├── InfraCanvas.tsx
│   │   │   │   ├── CustomNodes/
│   │   │   │   │   ├── EC2Node.tsx
│   │   │   │   │   ├── RDSNode.tsx
│   │   │   │   └── ConnectionModal.tsx
│   │   │   ├── PropertyInspector/
│   │   │   ├── PlanView/
│   │   │   └── ApplyView/
│   │   ├── stores/
│   │   │   └── canvasStore.ts  (Zustand)
│   │   ├── api/
│   │   │   └── client.ts  (Axios)
│   │   └── App.tsx
│   ├── package.json
│   └── vite.config.ts
├── backend/
│   ├── src/
│   │   ├── api/
│   │   │   ├── routes/
│   │   │   └── server.ts  (Express)
│   │   ├── parser/
│   │   │   ├── lexer.ts
│   │   │   ├── parser.ts
│   │   │   └── visitor.ts
│   │   ├── security/
│   │   │   ├── iam-generator.ts
│   │   │   ├── sg-generator.ts
│   │   │   └── manifests/
│   │   │       ├── ec2.ts
│   │   │       └── rds.ts
│   │   ├── planner/
│   │   │   └── planner.ts
│   │   ├── executor/
│   │   │   └── apply-engine.ts
│   │   ├── providers/
│   │   │   └── aws/
│   │   │       ├── ec2.ts
│   │   │       ├── rds.ts
│   │   │       └── iam.ts
│   │   ├── state/
│   │   │   └── store.ts
│   │   └── index.ts
│   ├── package.json
│   └── tsconfig.json
├── shared/
│   └── types/  (Shared TypeScript types)
├── docs/
│   ├── research/  (Already created)
│   └── architecture/  (This document)
├── docker-compose.yml
├── package.json  (Root workspace)
└── README.md
```

---

## Deployment Architecture (MVP)

```mermaid
graph LR
    User[User Browser] --> Frontend[Frontend Container<br/>Vite + React]
    Frontend --> Backend[Backend Container<br/>Node.js + Express]
    Backend --> State[State Volume<br/>JSON files]
    Backend --> AWS[AWS Services<br/>EC2/RDS/IAM]
```

**docker-compose.yml** (MVP):
```yaml
services:
  frontend:
    build: ./frontend
    ports:
      - "3000:3000"
    environment:
      - VITE_API_URL=http://localhost:4000
  
  backend:
    build: ./backend
    ports:
      - "4000:4000"
    volumes:
      - ./state:/app/state
    environment:
      - AWS_REGION=us-east-1
      - AWS_ACCESS_KEY_ID=${AWS_ACCESS_KEY_ID}
      - AWS_SECRET_ACCESS_KEY=${AWS_SECRET_ACCESS_KEY}
```

---

## Security Considerations

| Concern | MVP Approach | Production Approach |
|---------|--------------|---------------------|
| AWS Credentials | Env vars in Docker | IAM roles (IRSA/IRSA) |
| State Encryption | None | Encrypt at rest (KMS) |
| API Authentication | None (localhost) | OAuth2 + JWT |
| HTTPS | None | TLS with Let's Encrypt |
| Secrets Management | Env vars | AWS Secrets Manager |

---

## Next Steps

1. ✅ Architecture design complete
2. **Next**: Initialize monorepo structure
3. Then: Implement Chevrotain parser
4. Then: Build React Flow canvas
5. Then: Integrate IAM/SG generators
6. Finally: End-to-end EC2 + RDS demo

---

**Document Owner**: ArcForge Engineering Team  
**Last Updated**: November 2025
