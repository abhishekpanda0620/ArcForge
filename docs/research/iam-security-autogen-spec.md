# IAM & Security Auto-Generation Specification

**Document Version:** 1.0  
**Date:** November 2025  
**Status:** Design Phase

---

## Executive Summary

ArcForge's **security auto-generator** is the core differentiator that sets it apart from competitors. When users draw connections on the canvas (e.g., EC2 → RDS), the system automatically generates:

1. **Network security rules** (Security Groups, Firewall Rules) with least-privilege access
2. **IAM policies** granting minimal required permissions
3. **Human-readable explanations** linking policies to canvas connections
4. **Review gates** requiring user approval before deployment

This specification defines the **algorithm, data structures, policy templates, and UX patterns** for secure-by-default infrastructure.

---

## Design Principles

### 1. Least Privilege by Default
- **Deny all** → Allow only what's explicitly needed
- No wildcard (`*`) resources unless absolutely necessary
- Time-bound credentials where supported (e.g., STS temporary tokens)

### 2. Explainability
Every generated policy statement includes:
- **What**: The permission granted (e.g., `rds:DescribeDBInstances`)
- **Why**: The canvas connection that triggered it (e.g., "Connection: ec2_web → postgres_db")
- **Scope**: The exact resource ARN (no wildcards)

### 3. Human Review Gate
- **Plan phase** shows all generated IAM/SG rules in human-readable format
- User must explicitly approve before apply
- "Explain" button traces policy back to canvas connection

### 4. Auditability
- All generated policies tagged with `ManagedBy: ArcForge`
- Immutable audit log of policy changes
- Git-friendly output (export to Terraform for version control)

---

## Connection Types & Security Implications

### Connection Type 1: Network-Only (e.g., EC2 → RDS)

**Canvas Action**: User draws arrow EC2 → RDS, selects protocol=TCP, port=5432

**Auto-Generated Resources**:

| Resource | Provider | Description |
|----------|----------|-------------|
| Security Group (EC2) | AWS | Egress rule: allow TCP 5432 to RDS SG |
| Security Group (RDS) | AWS | Ingress rule: allow TCP 5432 from EC2 SG |
| IAM Policy (EC2 Role) | AWS | `rds:DescribeDBInstances` on RDS ARN (for metadata) |
| IAM Policy (EC2 Role) | AWS | `secretsmanager:GetSecretValue` on RDS secret ARN (for credentials) |

**GCP Equivalent**:

| Resource | Provider | Description |
|----------|----------|-------------|
| Firewall Rule | GCP | Egress from VM tag `web-server` to Cloud SQL IP range, port 5432 |
| Service Account Binding | GCP | Grant VM service account `roles/cloudsql.client` |

---

### Connection Type 2: Storage Access (e.g., Lambda → S3)

**Canvas Action**: User draws arrow Lambda → S3 bucket, selects permission=read

**Auto-Generated Resources**:

| Resource | Provider | Description |
|----------|----------|-------------|
| IAM Policy (Lambda Role) | AWS | `s3:GetObject`, `s3:ListBucket` on specific bucket ARN |

**Permission Modes**:
- `read`: `s3:GetObject`, `s3:ListBucket`
- `write`: `s3:PutObject`, `s3:PutObjectAcl`
- `readwrite`: All above
- `admin`: `s3:*` (warn user: overly permissive)

---

### Connection Type 3: Service-to-Service (e.g., EC2 → SQS)

**Canvas Action**: EC2 → SQS queue, permission=send

**Auto-Generated Resources**:

| Resource | Provider | Description |
|----------|----------|-------------|
| IAM Policy (EC2 Role) | AWS | `sqs:SendMessage` on specific queue ARN |

---

### Connection Type 4: Cross-Account (e.g., EC2 in Account A → S3 in Account B)

**Canvas Action**: EC2 (Account A) → S3 (Account B)

**Auto-Generated Resources**:

| Resource | Provider | Description |
|----------|----------|-------------|
| IAM Policy (EC2 Role, Acct A) | AWS | `sts:AssumeRole` to read-only role in Account B |
| IAM Role (Account B) | AWS | Trust policy allowing Account A, grants `s3:GetObject` |

**Complexity Warning**: "Cross-account access detected. Review trust relationships carefully."

---

## Algorithm: Connection → IAM Policy Mapping

### Step 1: Analyze Connection Semantics

```typescript
interface Connection {
  id: string;
  from: ResourceRef;  // e.g., resource.compute.ec2_web
  to: ResourceRef;    // e.g., resource.database.rds_postgres
  protocol?: "tcp" | "http" | "https";
  port?: number;
  permissions: {
    network: "allow" | "deny";
    iam?: "readonly" | "readwrite" | "admin" | "connect";
  };
}
```

### Step 2: Lookup Provider Metadata

Each resource type has a **permission manifest**:

```typescript
interface ResourcePermissionManifest {
  resourceType: string;  // "rds_postgres", "s3_bucket"
  provider: "aws" | "gcp" | "azure";
  
  networkAccess: {
    defaultPort?: number;
    protocols: string[];
  };
  
  iamPermissions: {
    readonly: string[];     // e.g., ["rds:DescribeDBInstances"]
    readwrite: string[];    // e.g., ["rds:ModifyDBInstance"]
    admin: string[];
    connect: string[];      // Special: for DB connections
  };
  
  dependentResources?: {
    // e.g., RDS stores credentials in Secrets Manager
    type: "secretsmanager";
    permissions: string[];  // ["secretsmanager:GetSecretValue"]
  }[];
}
```

**Example: RDS PostgreSQL Manifest**

```typescript
const rdsPostgresManifest: ResourcePermissionManifest = {
  resourceType: "rds_postgres",
  provider: "aws",
  
  networkAccess: {
    defaultPort: 5432,
    protocols: ["tcp"],
  },
  
  iamPermissions: {
    readonly: [
      "rds:DescribeDBInstances",
      "rds:DescribeDBClusters",
      "rds:ListTagsForResource",
    ],
    readwrite: [
      "rds:ModifyDBInstance",
      "rds:RebootDBInstance",
    ],
    admin: ["rds:*"],
    connect: [
      "rds:DescribeDBInstances",  // Get connection endpoint
      "rds-db:connect",            // IAM database authentication (if enabled)
    ],
  },
  
  dependentResources: [
    {
      type: "secretsmanager",
      permissions: [
        "secretsmanager:GetSecretValue",
        "secretsmanager:DescribeSecret",
      ],
    },
  ],
};
```

### Step 3: Generate IAM Policy Statements

```typescript
function generateIAMPolicy(connection: Connection): PolicyStatement[] {
  const statements: PolicyStatement[] = [];
  
  const targetResource = resolveResource(connection.to);
  const manifest = getResourceManifest(targetResource.type, targetResource.provider);
  
  // Main resource permissions
  const permissionLevel = connection.permissions.iam || "readonly";
  const actions = manifest.iamPermissions[permissionLevel];
  
  statements.push({
    Effect: "Allow",
    Action: actions,
    Resource: targetResource.arn,
    Condition: {},  // Can add IP restrictions, MFA, time-based, etc.
    Comment: `Auto-generated: ${connection.from.name} → ${connection.to.name} (${permissionLevel})`,
  });
  
  // Dependent resource permissions (e.g., Secrets Manager for RDS)
  manifest.dependentResources?.forEach((dep) => {
    const depResourceArn = targetResource.metadata[`${dep.type}_arn`];
    
    statements.push({
      Effect: "Allow",
      Action: dep.permissions,
      Resource: depResourceArn,
      Comment: `Auto-generated: Access ${dep.type} for ${targetResource.name}`,
    });
  });
  
  return statements;
}
```

**Output Example**:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "rds:DescribeDBInstances",
        "rds-db:connect"
      ],
      "Resource": "arn:aws:rds:us-east-1:123456789012:db:postgres-db",
      "Comment": "Auto-generated: ec2_web → postgres_db (connect)"
    },
    {
      "Effect": "Allow",
      "Action": [
        "secretsmanager:GetSecretValue",
        "secretsmanager:DescribeSecret"
      ],
      "Resource": "arn:aws:secretsmanager:us-east-1:123456789012:secret:rds!db-abc123",
      "Comment": "Auto-generated: Access secretsmanager for postgres_db"
    }
  ]
}
```

---

## Algorithm: Connection → Network Security Rules

### AWS Security Groups

```typescript
function generateSecurityGroupRules(connection: Connection): {
  egressRule: SecurityGroupRule;
  ingressRule: SecurityGroupRule;
} {
  const sourceResource = resolveResource(connection.from);
  const targetResource = resolveResource(connection.to);
  
  const protocol = connection.protocol || "tcp";
  const port = connection.port || getDefaultPort(targetResource.type);
  
  return {
    egressRule: {
      securityGroupId: sourceResource.securityGroupId,
      type: "egress",
      protocol,
      fromPort: port,
      toPort: port,
      destinationSecurityGroupId: targetResource.securityGroupId,
      description: `Allow ${sourceResource.name} → ${targetResource.name} on port ${port} (connection: ${connection.id})`,
    },
    
    ingressRule: {
      securityGroupId: targetResource.securityGroupId,
      type: "ingress",
      protocol,
      fromPort: port,
      toPort: port,
      sourceSecurityGroupId: sourceResource.securityGroupId,
      description: `Allow ${sourceResource.name} → ${targetResource.name} (connection: ${connection.id})`,
    },
  };
}
```

### GCP Firewall Rules

```typescript
function generateGCPFirewallRule(connection: Connection): FirewallRule {
  const sourceResource = resolveResource(connection.from);
  const targetResource = resolveResource(connection.to);
  
  return {
    name: `arcforge-${connection.id}`,
    network: targetResource.vpcId,
    direction: "INGRESS",
    priority: 1000,
    sourceRanges: [sourceResource.internalIpRange],  // Or source tags
    allowed: [
      {
        protocol: connection.protocol || "tcp",
        ports: [String(connection.port || getDefaultPort(targetResource.type))],
      },
    ],
    targetTags: [targetResource.networkTag],
    description: `Auto-generated: ${sourceResource.name} → ${targetResource.name}`,
  };
}
```

---

## Policy Composition & Deduplication

### Problem: Multiple Connections → Same Resource

**Scenario**: 
- Connection 1: `ec2_web` → `s3_assets` (read)
- Connection 2: `ec2_web` → `s3_logs` (write)

**Naive Approach** (bad): Create 2 separate IAM policies

**ArcForge Approach** (good): Merge into single policy with multiple statements

```typescript
function composePolicies(connections: Connection[]): IAMPolicy {
  const statementMap = new Map<string, PolicyStatement>();
  
  connections.forEach((conn) => {
    const statements = generateIAMPolicy(conn);
    
    statements.forEach((stmt) => {
      const key = `${stmt.Resource}-${stmt.Action.join(",")}`;
      
      if (!statementMap.has(key)) {
        statementMap.set(key, stmt);
      } else {
        // Merge comments to track all connections
        const existing = statementMap.get(key)!;
        existing.Comment += `; ${stmt.Comment}`;
      }
    });
  });
  
  return {
    Version: "2012-10-17",
    Statement: Array.from(statementMap.values()),
  };
}
```

---

## Explainability UX: Policy Viewer

### Plan UI: Policy Preview Table

| Resource | Permission | Scope | Reason | Actions |
|----------|-----------|-------|--------|---------|
| **RDS: postgres_db** | Read metadata | Specific DB ARN | Connection: ec2_web → postgres_db | [Explain] [Edit] |
| **Secrets Manager** | Read secret | RDS master secret | Dependency of postgres_db | [Explain] |
| **S3: assets-bucket** | Read objects | Specific bucket | Connection: ec2_web → s3_assets | [Explain] [Edit] |

### "Explain" Modal

When user clicks "Explain" on "RDS: postgres_db" row:

```
┌─────────────────────────────────────────────────────┐
│ Why does ec2_web need access to postgres_db?        │
├─────────────────────────────────────────────────────┤
│                                                     │
│ Canvas Connection: ec2_web → postgres_db            │
│                                                     │
│ [Diagram showing EC2 → RDS arrow]                   │
│                                                     │
│ Permissions Granted:                                │
│   ✓ rds:DescribeDBInstances                         │
│     → Allows EC2 to discover RDS endpoint/port      │
│                                                     │
│   ✓ rds-db:connect                                  │
│     → Allows IAM database authentication (optional) │
│                                                     │
│   ✓ secretsmanager:GetSecretValue                   │
│     → Retrieve master password from Secrets Manager │
│     → Secret ARN: arn:aws:secretsmanager:...:rds!db │
│                                                     │
│ Network Access:                                     │
│   ✓ Security group rule: ec2_sg → rds_sg (TCP 5432)│
│                                                     │
│ Audit Trail:                                        │
│   Created by: visual_canvas                         │
│   Timestamp: 2025-11-26T06:20:00Z                   │
│   Connection ID: conn_abc123                        │
│                                                     │
│               [Modify Permissions] [OK]             │
└─────────────────────────────────────────────────────┘
```

---

## Security Warnings & Risk Detection

### Warning 1: Overly Broad Permissions

**Trigger**: User selects `iam = "admin"` on connection

**Warning**:
```
⚠️  WARNING: Admin permissions detected

You are granting FULL CONTROL (*) to s3_assets_bucket.
This allows deletion, policy changes, and public exposure.

Recommendation: Use "readwrite" instead of "admin".

[ Use Recommended ] [ Proceed Anyway ]
```

### Warning 2: Public Internet Exposure

**Trigger**: Security group allows `0.0.0.0/0` ingress

**Warning**:
```
🚨 CAUTION: Public internet access

Security group rds_sg allows inbound traffic from 0.0.0.0/0.
Your database will be accessible from the internet.

Recommendation: Restrict to VPC CIDR or specific IP ranges.

[ Fix Automatically ] [ I Understand the Risk ]
```

### Warning 3: Cross-Account Access

**Trigger**: Connection spans AWS accounts

**Warning**:
```
ℹ️  IMPORTANT: Cross-account access

Resources ec2_web (Account A) and s3_logs (Account B) are in 
different AWS accounts. This requires:
  • Trust relationship in Account B
  • AssumeRole permissions in Account A

Review trust policies carefully before applying.

[ Show Trust Policy ] [ Continue ]
```

---

## Policy Validation & Testing

### Static Analysis

```typescript
interface PolicyViolation {
  severity: "error" | "warning" | "info";
  rule: string;
  statement: PolicyStatement;
  message: string;
  remediation?: string;
}

function validatePolicy(policy: IAMPolicy): PolicyViolation[] {
  const violations: PolicyViolation[] = [];
  
  policy.Statement.forEach((stmt) => {
    // Rule 1: No wildcard resources (except for global services)
    if (stmt.Resource === "*" && !isGlobalService(stmt.Action)) {
      violations.push({
        severity: "error",
        rule: "NO_WILDCARD_RESOURCE",
        statement: stmt,
        message: "Wildcard resource (*) is not allowed. Specify exact ARNs.",
        remediation: "Update Resource to specific ARN: arn:aws:service:region:account:resource",
      });
    }
    
    // Rule 2: Warn on overly broad actions (e.g., s3:*)
    if (stmt.Action.some((a) => a.endsWith(":*"))) {
      violations.push({
        severity: "warning",
        rule: "BROAD_ACTION",
        statement: stmt,
        message: `Action ${stmt.Action} grants all permissions. Consider narrowing scope.`,
        remediation: "Specify individual actions like s3:GetObject, s3:PutObject",
      });
    }
    
    // Rule 3: Detect privilege escalation risks
    const dangerousActions = ["iam:PutUserPolicy", "iam:CreateAccessKey", "sts:AssumeRole"];
    const hasDangerousAction = stmt.Action.some((a) => dangerousActions.includes(a));
    
    if (hasDangerousAction) {
      violations.push({
        severity: "warning",
        rule: "PRIVILEGE_ESCALATION_RISK",
        statement: stmt,
        message: "Policy allows privilege escalation. Ensure this is intentional.",
      });
    }
  });
  
  return violations;
}
```

### Live Simulation (AWS IAM Policy Simulator)

```typescript
async function simulatePolicy(policy: IAMPolicy, testActions: string[]): Promise<SimulationResult[]> {
  const iam = new AWS.IAM();
  
  const results = await iam.simulatePrincipalPolicy({
    PolicySourceArn: "arn:aws:iam::123456789012:role/test-role",
    PolicyInputList: [JSON.stringify(policy)],
    ActionNames: testActions,  // e.g., ["s3:GetObject", "s3:DeleteBucket"]
  }).promise();
  
  return results.EvaluationResults!.map((r) => ({
    action: r.EvalActionName!,
    decision: r.EvalDecision!,  // "allowed" | "denied"
  }));
}
```

**Usage in Plan Phase**:
```typescript
const testActions = ["s3:GetObject", "s3:PutObject", "s3:DeleteBucket"];
const results = await simulatePolicy(generatedPolicy, testActions);

// Expected: GetObject = allowed, PutObject = allowed, DeleteBucket = denied
console.table(results);
```

---

## Compliance & Audit Features

### Audit Log Entry

Every policy creation is logged:

```json
{
  "event_id": "evt_789xyz",
  "timestamp": "2025-11-26T06:20:00Z",
  "event_type": "iam_policy_created",
  "actor": {
    "user_id": "user_123",
    "email": "sarah@example.com"
  },
  "resource": {
    "type": "iam_policy",
    "arn": "arn:aws:iam::123456789012:policy/arcforge-ec2-web-policy",
    "name": "ec2_web_permissions"
  },
  "metadata": {
    "connection_id": "conn_abc123",
    "connection_name": "app_to_db",
    "auto_generated": true,
    "approval_required": true,
    "approved_by": "user_123",
    "approved_at": "2025-11-26T06:25:00Z"
  },
  "policy_document": { /* full policy JSON */ },
  "diff": {
    "added_statements": [ /* new statements */ ],
    "removed_statements": []
  }
}
```

### Policy-as-Code Enforcement (Sentinel/Rego)

Future feature: Allow users to define custom policy rules

**Example Sentinel Rule**:
```hcl
# Deny policies granting s3:* on any resource
import "tfplan"

main = rule {
  all tfplan.resources.aws_iam_policy as _, policy {
    all policy.policy_document.Statement as stmt {
      not (
        contains(stmt.Action, "s3:*") and
        stmt.Resource == "*"
      )
    }
  }
}
```

If violated during plan, ArcForge blocks apply and shows:
```
❌ Policy Violation: DENY_S3_WILDCARD

Rule: Company policy prohibits s3:* on wildcard resources
File: sentinel/policies/no-s3-wildcard.sentinel

Suggested Fix: Replace Action "s3:*" with specific actions
```

---

## Multi-Cloud Mapping

### IAM Concepts Across Clouds

| Concept | AWS | GCP | Azure |
|---------|-----|-----|-------|
| **Identity** | IAM Role | Service Account | Managed Identity |
| **Permission Set** | IAM Policy | IAM Roles (predefined) | Role Definition |
| **Assignment** | Policy Attachment | IAM Binding | Role Assignment |
| **Network ACL** | Security Group | Firewall Rule | Network Security Group |

### Example: S3 → GCS → Blob Storage

**AWS (S3)**:
```json
{
  "Action": ["s3:GetObject", "s3:ListBucket"],
  "Resource": "arn:aws:s3:::my-bucket/*"
}
```

**GCP (Cloud Storage)**:
```json
{
  "role": "roles/storage.objectViewer",
  "members": ["serviceAccount:vm@project.iam.gserviceaccount.com"],
  "resource": "projects/_/buckets/my-bucket"
}
```

**Azure (Blob Storage)**:
```json
{
  "roleDefinitionId": "/subscriptions/{sub}/providers/Microsoft.Authorization/roleDefinitions/2a2b9908-...",
  "principalId": "{managed-identity-id}",
  "scope": "/subscriptions/{sub}/resourceGroups/{rg}/providers/Microsoft.Storage/storageAccounts/myaccount"
}
```

ArcForge abstracts this:
```arcforge
connection "vm_to_storage" {
  from = resource.compute.vm
  to = resource.storage.bucket
  
  permissions {
    iam = "readonly"  // Translates to appropriate role per cloud
  }
}
```

---

## Roadmap & Future Enhancements

### Phase 1 (MVP)
- [x] Algorithm design
- [ ] AWS IAM policy generator
- [ ] AWS Security Group generator
- [ ] Policy validation (static analysis)
- [ ] Explainability UI (Plan view)

### Phase 2 (Multi-Cloud)
- [ ] GCP IAM & Firewall generator
- [ ] Azure RBAC & NSG generator
- [ ] Cross-cloud permission mapping

### Phase 3 (Advanced)
- [ ] Live IAM simulation (AWS Policy Simulator API)
- [ ] Policy-as-code enforcement (Sentinel/Rego)
- [ ] Automatic policy minimization (remove unused permissions over time)
- [ ] Integration with cloud compliance tools (AWS Security Hub, GCP Security Command Center)

---

## Appendix: Full Permission Manifests

### AWS EC2

```typescript
{
  resourceType: "ec2",
  networkAccess: { defaultPort: 22, protocols: ["tcp", "ssh"] },
  iamPermissions: {
    readonly: ["ec2:DescribeInstances", "ec2:DescribeTags"],
    readwrite: ["ec2:StartInstances", "ec2:StopInstances", "ec2:RebootInstances"],
    admin: ["ec2:*"],
  },
}
```

### AWS RDS PostgreSQL

```typescript
{
  resourceType: "rds_postgres",
  networkAccess: { defaultPort: 5432, protocols: ["tcp"] },
  iamPermissions: {
    readonly: ["rds:DescribeDBInstances"],
    connect: ["rds:DescribeDBInstances", "rds-db:connect"],
    admin: ["rds:*"],
  },
  dependentResources: [
    { type: "secretsmanager", permissions: ["secretsmanager:GetSecretValue"] },
  ],
}
```

### AWS S3

```typescript
{
  resourceType: "s3_bucket",
  iamPermissions: {
    readonly: ["s3:GetObject", "s3:ListBucket"],
    write: ["s3:PutObject", "s3:PutObjectAcl"],
    readwrite: ["s3:GetObject", "s3:PutObject", "s3:ListBucket", "s3:DeleteObject"],
    admin: ["s3:*"],
  },
}
```

---

**Document Owner**: ArcForge Security Team  
**Review Cycle**: Monthly security review  
**Next Review**: December 2025
