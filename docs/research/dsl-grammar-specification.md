# ArcForge DSL Grammar & Parser Specification

**Document Version:** 1.0  
**Date:** November 2025  
**Status:** Design Phase

---

## Executive Summary

ArcForge DSL is a **TypeScript-native declarative language** for infrastructure and configuration. It is designed to be:

1. **Human-readable** - Clear syntax for audit and review
2. **Multi-cloud by design** - Abstract provider-specific details
3. **Security-first** - Explicit connection semantics trigger auto-IAM/SG generation
4. **Visual-native** - Direct 1:1 mapping from canvas to DSL
5. **Export-friendly** - Transpiles to Terraform HCL, CloudFormation, or cloud SDK calls

This spec defines the grammar, parser implementation (Chevrotain in TypeScript), and code generation examples.

---

## Design Principles

### 1. Visual Canvas Parity
Every visual element on the canvas has a direct DSL equivalent:
- **Node** → Resource declaration
- **Arrow/Connection** → Dependency + permission grant
- **Property panel** → Resource configuration

### 2. Multi-Cloud Abstraction
Resources use a **provider-agnostic schema** with provider-specific "flavors":

```arcforge
resource "compute" "web_server" {
  provider = "aws"
  type = "ec2"
  
  config {
    instance_type = "t3.micro"
    ami = "ami-12345678"
  }
}
```

Equivalent GCP version:
```arcforge
resource "compute" "web_server" {
  provider = "gcp"
  type = "compute_engine"
  
  config {
    machine_type = "e2-micro"
    image = "debian-11"
  }
}
```

### 3. Connection Semantics Drive Security
Connections are **first-class citizens** that declare intent:

```arcforge
connection "app_to_db" {
  from = resource.compute.web_server
  to = resource.database.postgres_db
  
  protocol = "tcp"
  port = 5432
  
  permissions {
    network = "allow"  // Generates SG rule
    iam = "connect"    // Generates IAM policy if needed
  }
}
```

This **automatically generates**:
- Security group rule: `web_server SG → postgres_db SG on port 5432`
- IAM policy (if EC2 uses role to access RDS secrets): `rds:DescribeDBInstances`, `secretsmanager:GetSecretValue` for specific secret ARN

---

## Grammar Specification

### Top-Level Structure

```bnf
<arcforge_file> ::= <metadata>? <resource>* <connection>* <task>*

<metadata> ::= "metadata" "{" <key_value>* "}"

<key_value> ::= <identifier> "=" <value>
```

### Resources

```bnf
<resource> ::= "resource" <resource_category> <resource_name> "{" <resource_body> "}"

<resource_category> ::= STRING  // "compute", "database", "network", "storage", "iam"

<resource_name> ::= STRING  // unique identifier

<resource_body> ::= 
  "provider" "=" STRING
  "type" "=" STRING
  ("region" "=" STRING)?
  "config" "{" <key_value>* "}"
  ("tags" "{" <key_value>* "}")?
```

**Resource Categories (cloud-agnostic)**:
- `compute` - VMs, containers, serverless functions
- `database` - RDS, DynamoDB, Cloud SQL, Cosmos DB
- `network` - VPC, subnets, security groups, load balancers
- `storage` - S3, GCS, Blob Storage
- `iam` - Roles, policies, service accounts

### Connections

```bnf
<connection> ::= "connection" <connection_name> "{" <connection_body> "}"

<connection_body> ::=
  "from" "=" <resource_ref>
  "to" "=" <resource_ref>
  ("protocol" "=" STRING)?  // "tcp", "http", "https"
  ("port" "=" NUMBER)?
  "permissions" "{" <permission>* "}"

<resource_ref> ::= "resource" "." <category> "." <name>

<permission> ::=
  "network" "=" ("allow" | "deny")
  ("iam" "=" STRING)?  // "readonly", "readwrite", "admin", "connect"
```

### Tasks (Config Management)

```bnf
<task> ::= "task" <task_name> "{" <task_body> "}"

<task_body> ::=
  "target" "=" <resource_ref>
  "module" "=" STRING  // "shell", "package", "file", "service"
  "params" "{" <key_value>* "}"
  ("depends_on" "=" <task_ref_list>)?

<task_ref_list> ::= "[" <task_ref> ("," <task_ref>)* "]"
<task_ref> ::= "task" "." <task_name>
```

---

## Example: EC2 → RDS Connection

### Visual Canvas Actions
1. User drags **EC2 instance** node to canvas
2. User drags **RDS PostgreSQL** node to canvas
3. User draws **arrow** from EC2 → RDS
4. ArcForge prompts: "Allow EC2 to connect to RDS on port 5432?" → User confirms
5. ArcForge auto-generates VPC, subnets, security groups, IAM role

### Generated ArcForge DSL

```arcforge
metadata {
  version = "1.0"
  created_by = "visual_canvas"
  cloud = "aws"
}

// Auto-generated network infrastructure
resource "network" "main_vpc" {
  provider = "aws"
  type = "vpc"
  region = "us-east-1"
  
  config {
    cidr_block = "10.0.0.0/16"
    enable_dns_hostnames = true
  }
  
  tags {
    Name = "arcforge-main-vpc"
    ManagedBy = "ArcForge"
  }
}

resource "network" "public_subnet" {
  provider = "aws"
  type = "subnet"
  region = "us-east-1"
  
  config {
    vpc_id = resource.network.main_vpc.id
    cidr_block = "10.0.1.0/24"
    availability_zone = "us-east-1a"
    map_public_ip_on_launch = true
  }
  
  tags {
    Name = "arcforge-public-subnet"
  }
}

resource "network" "private_subnet" {
  provider = "aws"
  type = "subnet"
  region = "us-east-1"
  
  config {
    vpc_id = resource.network.main_vpc.id
    cidr_block = "10.0.2.0/24"
    availability_zone = "us-east-1a"
  }
  
  tags {
    Name = "arcforge-private-subnet"
  }
}

// Security groups (auto-generated from connection)
resource "network" "ec2_sg" {
  provider = "aws"
  type = "security_group"
  region = "us-east-1"
  
  config {
    vpc_id = resource.network.main_vpc.id
    description = "Security group for web_server (auto-generated)"
    
    egress_rules = [
      {
        protocol = "tcp"
        port = 5432
        destination = resource.network.db_sg.id  // Reference to RDS SG
        description = "Allow outbound to postgres_db (connection: app_to_db)"
      }
    ]
  }
  
  tags {
    Name = "arcforge-ec2-sg"
    AutoGenerated = "true"
  }
}

resource "network" "db_sg" {
  provider = "aws"
  type = "security_group"
  region = "us-east-1"
  
  config {
    vpc_id = resource.network.main_vpc.id
    description = "Security group for postgres_db (auto-generated)"
    
    ingress_rules = [
      {
        protocol = "tcp"
        port = 5432
        source = resource.network.ec2_sg.id
        description = "Allow inbound from web_server (connection: app_to_db)"
      }
    ]
  }
  
  tags {
    Name = "arcforge-rds-sg"
    AutoGenerated = "true"
  }
}

// IAM role for EC2 (auto-generated)
resource "iam" "ec2_role" {
  provider = "aws"
  type = "iam_role"
  region = "us-east-1"
  
  config {
    assume_role_policy = jsonencode({
      Version = "2012-10-17"
      Statement = [{
        Effect = "Allow"
        Principal = { Service = "ec2.amazonaws.com" }
        Action = "sts:AssumeRole"
      }]
    })
  }
  
  tags {
    Name = "arcforge-ec2-role"
    AutoGenerated = "true"
  }
}

resource "iam" "ec2_policy" {
  provider = "aws"
  type = "iam_policy"
  region = "us-east-1"
  
  config {
    policy = jsonencode({
      Version = "2012-10-17"
      Statement = [
        {
          Effect = "Allow"
          Action = [
            "rds:DescribeDBInstances"
          ]
          Resource = resource.database.postgres_db.arn
          Comment = "Auto-generated: Allow EC2 to describe RDS instance (connection: app_to_db)"
        },
        {
          Effect = "Allow"
          Action = [
            "secretsmanager:GetSecretValue"
          ]
          Resource = resource.database.postgres_db.master_secret_arn
          Comment = "Auto-generated: Allow EC2 to retrieve DB credentials (connection: app_to_db)"
        }
      ]
    })
  }
  
  tags {
    Name = "arcforge-ec2-db-access"
    AutoGenerated = "true"
  }
}

resource "iam" "policy_attachment" {
  provider = "aws"
  type = "iam_role_policy_attachment"
  
  config {
    role = resource.iam.ec2_role.name
    policy_arn = resource.iam.ec2_policy.arn
  }
}

// User-defined resources
resource "compute" "web_server" {
  provider = "aws"
  type = "ec2"
  region = "us-east-1"
  
  config {
    instance_type = "t3.micro"
    ami = "ami-0c55b159cbfafe1f0"  // Amazon Linux 2
    subnet_id = resource.network.public_subnet.id
    security_group_ids = [resource.network.ec2_sg.id]
    iam_instance_profile = resource.iam.ec2_role.name
    
    user_data = <<-EOF
      #!/bin/bash
      yum update -y
      yum install -y postgresql
    EOF
  }
  
  tags {
    Name = "ArcForge Web Server"
    Role = "web"
  }
}

resource "database" "postgres_db" {
  provider = "aws"
  type = "rds_postgres"
  region = "us-east-1"
  
  config {
    engine = "postgres"
    engine_version = "15.3"
    instance_class = "db.t3.micro"
    allocated_storage = 20
    
    db_name = "appdb"
    username = "dbadmin"
    manage_master_user_password = true  // Use AWS Secrets Manager
    
    subnet_group_name = "arcforge-db-subnet-group"
    vpc_security_group_ids = [resource.network.db_sg.id]
    
    backup_retention_period = 7
    skip_final_snapshot = false
    final_snapshot_identifier = "postgres-db-final-snapshot"
  }
  
  tags {
    Name = "ArcForge PostgreSQL DB"
  }
}

// Connection definition (drives auto-generation above)
connection "app_to_db" {
  from = resource.compute.web_server
  to = resource.database.postgres_db
  
  protocol = "tcp"
  port = 5432
  
  permissions {
    network = "allow"
    iam = "connect"  // Read DB metadata + retrieve secrets
  }
  
  metadata {
    description = "Allow web server to connect to PostgreSQL database"
    created_by = "visual_canvas"
  }
}
```

### Code Generation Flow

```
Canvas Action (EC2 → RDS arrow)
    ↓
DSL Parser generates connection block
    ↓
Security Analyzer (IAM/SG Generator)
    ├─> Generates ec2_sg with egress rule
    ├─> Generates db_sg with ingress rule
    ├─> Generates IAM role + policy
    └─> Injects resource blocks into DSL
    ↓
User reviews in Plan UI
    ↓
User approves
    ↓
Transpiler (DSL → Terraform HCL or cloud SDK)
    ↓
Apply Engine executes
```

---

## Multi-Cloud Example: GCP Equivalent

### GCP Compute Engine → Cloud SQL

```arcforge
resource "network" "main_vpc" {
  provider = "gcp"
  type = "vpc_network"
  region = "us-central1"
  
  config {
    auto_create_subnetworks = false
  }
}

resource "network" "public_subnet" {
  provider = "gcp"
  type = "subnet"
  region = "us-central1"
  
  config {
    network = resource.network.main_vpc.id
    ip_cidr_range = "10.0.1.0/24"
  }
}

resource "network" "vm_firewall" {
  provider = "gcp"
  type = "firewall_rule"
  
  config {
    network = resource.network.main_vpc.id
    direction = "EGRESS"
    
    allow {
      protocol = "tcp"
      ports = ["5432"]
    }
    
    destination_ranges = ["10.0.2.0/24"]  // Cloud SQL private IP range
    source_tags = ["web-server"]
  }
}

resource "iam" "vm_service_account" {
  provider = "gcp"
  type = "service_account"
  
  config {
    account_id = "arcforge-vm-sa"
    display_name = "ArcForge VM Service Account"
  }
}

resource "iam" "cloudsql_client_role" {
  provider = "gcp"
  type = "iam_member_binding"
  
  config {
    service_account = resource.iam.vm_service_account.email
    role = "roles/cloudsql.client"
    member = "serviceAccount:${resource.iam.vm_service_account.email}"
  }
}

resource "compute" "web_server" {
  provider = "gcp"
  type = "compute_engine"
  region = "us-central1"
  zone = "us-central1-a"
  
  config {
    machine_type = "e2-micro"
    
    boot_disk {
      image = "debian-cloud/debian-11"
    }
    
    network_interface {
      network = resource.network.main_vpc.id
      subnetwork = resource.network.public_subnet.id
      access_config {}  // Ephemeral external IP
    }
    
    service_account {
      email = resource.iam.vm_service_account.email
      scopes = ["cloud-platform"]
    }
    
    tags = ["web-server"]
  }
}

resource "database" "postgres_db" {
  provider = "gcp"
  type = "cloud_sql_postgres"
  region = "us-central1"
  
  config {
    database_version = "POSTGRES_15"
    tier = "db-f1-micro"
    
    ip_configuration {
      ipv4_enabled = false
      private_network = resource.network.main_vpc.id
    }
  }
}

connection "app_to_db" {
  from = resource.compute.web_server
  to = resource.database.postgres_db
  
  protocol = "tcp"
  port = 5432
  
  permissions {
    network = "allow"
    iam = "connect"
  }
}
```

---

## Parser Implementation (Chevrotain)

### Technology Choice: Chevrotain
- **Production-grade** LL(k) parser library for TypeScript/JavaScript
- **Performance**: Fastest pure-JS parser (benchmarked vs PEG.js, ANTLR4-JS)
- **Error recovery**: Excellent syntax error messages
- **Tree rewriting**: Easy AST manipulation for code generation
- **Ecosystem**: Used by VSCode, Prettier, TypeScript

### Lexer (Tokenization)

```typescript
import { createToken, Lexer } from "chevrotain";

// Keywords
const Metadata = createToken({ name: "Metadata", pattern: /metadata/ });
const Resource = createToken({ name: "Resource", pattern: /resource/ });
const Connection = createToken({ name: "Connection", pattern: /connection/ });
const Task = createToken({ name: "Task", pattern: /task/ });
const From = createToken({ name: "From", pattern: /from/ });
const To = createToken({ name: "To", pattern: /to/ });
const Permissions = createToken({ name: "Permissions", pattern: /permissions/ });

// Literals
const StringLiteral = createToken({
  name: "StringLiteral",
  pattern: /"(?:[^"\\]|\\.)*"/,
});

const NumberLiteral = createToken({
  name: "NumberLiteral",
  pattern: /\d+(\.\d+)?/,
});

const Identifier = createToken({
  name: "Identifier",
  pattern: /[a-zA-Z_][a-zA-Z0-9_]*/,
});

// Symbols
const LCurly = createToken({ name: "LCurly", pattern: /{/ });
const RCurly = createToken({ name: "RCurly", pattern: /}/ });
const LSquare = createToken({ name: "LSquare", pattern: /\[/ });
const RSquare = createToken({ name: "RSquare", pattern: /]/ });
const Equals = createToken({ name: "Equals", pattern: /=/ });
const Dot = createToken({ name: "Dot", pattern: /\./ });
const Comma = createToken({ name: "Comma", pattern: /,/ });

// Whitespace (skipped)
const WhiteSpace = createToken({
  name: "WhiteSpace",
  pattern: /\s+/,
  group: Lexer.SKIPPED,
});

// Comments (skipped)
const Comment = createToken({
  name: "Comment",
  pattern: /\/\/[^\n]*/,
  group: Lexer.SKIPPED,
});

const allTokens = [
  WhiteSpace,
  Comment,
  Metadata,
  Resource,
  Connection,
  Task,
  From,
  To,
  Permissions,
  LCurly,
  RCurly,
  LSquare,
  RSquare,
  Equals,
  Dot,
  Comma,
  StringLiteral,
  NumberLiteral,
  Identifier,
];

const ArcForgeLexer = new Lexer(allTokens);
```

### Parser (Grammar Rules)

```typescript
import { CstParser } from "chevrotain";

class ArcForgeParser extends CstParser {
  constructor() {
    super(allTokens);
    this.performSelfAnalysis();
  }

  public arcforgeFile = this.RULE("arcforgeFile", () => {
    this.OPTION(() => this.SUBRULE(this.metadata));
    this.MANY(() => this.SUBRULE(this.resourceDecl));
    this.MANY1(() => this.SUBRULE(this.connectionDecl));
    this.MANY2(() => this.SUBRULE(this.taskDecl));
  });

  private resourceDecl = this.RULE("resourceDecl", () => {
    this.CONSUME(Resource);
    this.CONSUME(StringLiteral, { LABEL: "category" });
    this.CONSUME1(StringLiteral, { LABEL: "name" });
    this.CONSUME(LCurly);
    this.SUBRULE(this.resourceBody);
    this.CONSUME(RCurly);
  });

  private resourceBody = this.RULE("resourceBody", () => {
    this.MANY(() => this.SUBRULE(this.keyValue));
  });

  private connectionDecl = this.RULE("connectionDecl", () => {
    this.CONSUME(Connection);
    this.CONSUME(StringLiteral, { LABEL: "name" });
    this.CONSUME(LCurly);
    this.SUBRULE(this.connectionBody);
    this.CONSUME(RCurly);
  });

  private connectionBody = this.RULE("connectionBody", () => {
    this.CONSUME(From);
    this.CONSUME(Equals);
    this.SUBRULE(this.resourceRef, { LABEL: "from" });

    this.CONSUME1(To);
    this.CONSUME1(Equals);
    this.SUBRULE1(this.resourceRef, { LABEL: "to" });

    this.OPTION(() => {
      this.CONSUME(Identifier, { LABEL: "protocolKey" });
      this.CONSUME2(Equals);
      this.CONSUME(StringLiteral, { LABEL: "protocol" });
    });

    this.CONSUME(Permissions);
    this.CONSUME(LCurly);
    this.MANY(() => this.SUBRULE(this.keyValue));
    this.CONSUME(RCurly);
  });

  private resourceRef = this.RULE("resourceRef", () => {
    this.CONSUME(Resource);
    this.CONSUME(Dot);
    this.CONSUME(Identifier, { LABEL: "category" });
    this.CONSUME1(Dot);
    this.CONSUME1(Identifier, { LABEL: "name" });
  });

  private keyValue = this.RULE("keyValue", () => {
    this.CONSUME(Identifier, { LABEL: "key" });
    this.CONSUME(Equals);
    this.OR([
      { ALT: () => this.CONSUME(StringLiteral) },
      { ALT: () => this.CONSUME(NumberLiteral) },
      { ALT: () => this.CONSUME1(Identifier) },
    ]);
  });

  // ... other rules (metadata, taskDecl, etc.)
}

const parser = new ArcForgeParser();
```

### AST Visitor (Code Generation)

```typescript
import { BaseArcForgeVisitor } from "./generated/BaseVisitor";

interface Resource {
  category: string;
  name: string;
  provider: string;
  type: string;
  config: Record<string, any>;
  tags?: Record<string, string>;
}

interface Connection {
  name: string;
  from: string;
  to: string;
  protocol?: string;
  port?: number;
  permissions: {
    network: "allow" | "deny";
    iam?: string;
  };
}

class ArcForgeASTVisitor extends BaseArcForgeVisitor {
  private resources: Resource[] = [];
  private connections: Connection[] = [];

  visitArcforgeFile(ctx: any) {
    if (ctx.metadata) {
      this.visit(ctx.metadata);
    }

    ctx.resourceDecl?.forEach((res: any) => {
      this.visit(res);
    });

    ctx.connectionDecl?.forEach((conn: any) => {
      this.visit(conn);
    });

    return {
      resources: this.resources,
      connections: this.connections,
    };
  }

  visitResourceDecl(ctx: any) {
    const category = ctx.category[0].image.slice(1, -1); // Remove quotes
    const name = ctx.name[0].image.slice(1, -1);

    const resource: Resource = {
      category,
      name,
      provider: "",
      type: "",
      config: {},
    };

    this.resources.push(resource);

    this.visit(ctx.resourceBody, resource);
  }

  visitConnectionDecl(ctx: any) {
    const name = ctx.name[0].image.slice(1, -1);
    const from = `${ctx.from[0].children.category[0].image}.${ctx.from[0].children.name[0].image}`;
    const to = `${ctx.to[0].children.category[0].image}.${ctx.to[0].children.name[0].image}`;

    const connection: Connection = {
      name,
      from,
      to,
      permissions: { network: "allow" },
    };

    if (ctx.protocol) {
      connection.protocol = ctx.protocol[0].image.slice(1, -1);
    }

    this.connections.push(connection);
  }

  // ... other visitor methods
}
```

---

## Transpilation Targets

### Target 1: Terraform HCL

```typescript
function transpileToTerraform(ast: ArcForgeAST): string {
  let hcl = "";

  ast.resources.forEach((resource) => {
    hcl += `resource "${resource.provider}_${resource.type}" "${resource.name}" {\n`;

    Object.entries(resource.config).forEach(([key, value]) => {
      hcl += `  ${key} = ${JSON.stringify(value)}\n`;
    });

    if (resource.tags) {
      hcl += `  tags = {\n`;
      Object.entries(resource.tags).forEach(([key, value]) => {
        hcl += `    ${key} = "${value}"\n`;
      });
      hcl += `  }\n`;
    }

    hcl += `}\n\n`;
  });

  return hcl;
}
```

**Output Example**:
```hcl
resource "aws_instance" "web_server" {
  instance_type = "t3.micro"
  ami = "ami-0c55b159cbfafe1f0"
  subnet_id = aws_subnet.public_subnet.id
  security_groups = [aws_security_group.ec2_sg.id]
  iam_instance_profile = aws_iam_role.ec2_role.name
  
  tags = {
    Name = "ArcForge Web Server"
    Role = "web"
  }
}
```

### Target 2: AWS SDK Calls (Direct Deployment)

```typescript
async function deployToAWS(resource: Resource) {
  const ec2 = new AWS.EC2();

  if (resource.type === "ec2") {
    const params = {
      ImageId: resource.config.ami,
      InstanceType: resource.config.instance_type,
      SubnetId: resolveReference(resource.config.subnet_id),
      SecurityGroupIds: [resolveReference(resource.config.security_group_ids[0])],
      IamInstanceProfile: {
        Name: resolveReference(resource.config.iam_instance_profile),
      },
      TagSpecifications: [
        {
          ResourceType: "instance",
          Tags: Object.entries(resource.tags || {}).map(([Key, Value]) => ({
            Key,
            Value,
          })),
        },
      ],
    };

    const result = await ec2.runInstances(params).promise();
    return result.Instances![0].InstanceId;
  }
}
```

---

## Editor Tooling (Future)

### VSCode Extension
- Syntax highlighting
- Auto-completion for resource types
- Inline error detection
- "Jump to definition" for resource references
- Visualize connections as graph

### LSP (Language Server Protocol)
- Real-time validation
- Hover tooltips (show resource details)
- Refactoring support (rename resource)

---

## Next Steps

- [x] Grammar design complete
- [ ] Implement full Chevrotain parser with all production rules
- [ ] Build AST → Terraform transpiler
- [ ] Build AST → AWS SDK executor
- [ ] Add GCP/Azure provider adapters
- [ ] Implement IAM/SG auto-generator (see Security Spec)
- [ ] Write parser unit tests (>95% coverage)
- [ ] Create VSCode syntax highlighting extension

---

## Appendix: Full BNF Grammar

```bnf
<arcforge_file> ::= <metadata>? <resource>* <connection>* <task>*

<metadata> ::= "metadata" "{" <key_value>* "}"

<resource> ::= "resource" STRING STRING "{" <resource_body> "}"

<resource_body> ::=
  "provider" "=" STRING
  "type" "=" STRING
  ("region" "=" STRING)?
  "config" "{" <config_item>* "}"
  ("tags" "{" <key_value>* "}")?

<config_item> ::= IDENTIFIER "=" <value>

<value> ::= STRING | NUMBER | BOOLEAN | <list> | <object> | <resource_ref>

<list> ::= "[" <value> ("," <value>)* "]"

<object> ::= "{" <key_value>* "}"

<key_value> ::= IDENTIFIER "=" <value>

<resource_ref> ::= "resource" "." IDENTIFIER "." IDENTIFIER ("." IDENTIFIER)?

<connection> ::= "connection" STRING "{" <connection_body> "}"

<connection_body> ::=
  "from" "=" <resource_ref>
  "to" "=" <resource_ref>
  ("protocol" "=" STRING)?
  ("port" "=" NUMBER)?
  "permissions" "{" <permission>* "}"
  ("metadata" "{" <key_value>* "}")?

<permission> ::=
  "network" "=" ("allow" | "deny")
  ("iam" "=" STRING)?

<task> ::= "task" STRING "{" <task_body> "}"

<task_body> ::=
  "target" "=" <resource_ref>
  "module" "=" STRING
  "params" "{" <key_value>* "}"
  ("depends_on" "=" "[" <task_ref> ("," <task_ref>)* "]")?

<task_ref> ::= "task" "." IDENTIFIER
```

---

**Document Owner**: ArcForge Architecture Team  
**Next Review**: December 2025
