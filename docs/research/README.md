# ArcForge Research Phase - Overview

**Status**: Phase 1 Foundation Research Complete  
**Date**: November 2025

---

## 📋 Deliverables Summary

This directory contains three comprehensive research documents that form the foundation for ArcForge development:

### 1. [Market & Competitor Analysis](./market-competitor-analysis.md)
**Purpose**: Validate market opportunity and competitive positioning

**Key Findings**:
- ✅ Market gap confirmed: No tool combines visual UX + secure auto-wiring + plan/apply + multi-cloud
- 🎯 Target users: Platform engineers, cloud architects, DevOps teams
- 💰 Revenue model: Freemium SaaS ($49-$99/user/month) + Enterprise self-hosted
- 🏆 Key differentiator: **Automatic IAM/SG generation with explainability**

**Competitor Landscape** (9 tools analyzed):
| Category | Tools | Limitation | ArcForge Advantage |
|----------|-------|------------|-------------------|
| Diagram-only | Cloudcraft, draw.io | No deployment | We deploy infrastructure |
| Cloud vendor | AWS Composer | Serverless-only, single-cloud | Full stack, multi-cloud |
| Code-first IaC | Terraform, Pulumi, CDKTF | Steep learning curve | Visual-first, no code required |
| Visual IaC | Brainboard | Manual IAM/SG config | Auto-generated security |

---

### 2. [DSL Grammar Specification](./dsl-grammar-specification.md)
**Purpose**: Define ArcForge's declarative language and parser architecture

**Key Decisions**:
- ✅ **TypeScript-native DSL** (not HCL-based) for full control
- ✅ **Chevrotain parser** (production-grade, fastest pure-TS parser)
- ✅ **Multi-cloud abstractions**: Provider-agnostic resource categories (compute, database, network, storage, iam)
- ✅ **Connection-first semantics**: Arrows on canvas → explicit `connection` blocks → trigger IAM/SG auto-gen

**Example**:
```arcforge
resource "compute" "web_server" {
  provider = "aws"
  type = "ec2"
  config { instance_type = "t3.micro" }
}

resource "database" "postgres_db" {
  provider = "aws"
  type = "rds_postgres"
  config { engine_version = "15.3" }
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

**Transpilation Targets**:
- Terraform HCL (for audit/GitOps)
- Cloud SDK calls (AWS/GCP/Azure for direct deployment)

---

### 3. [IAM & Security Auto-Generation Spec](./iam-security-autogen-spec.md)
**Purpose**: Design algorithms for secure-by-default infrastructure

**Core Algorithm**: `Connection → IAM Policy + Network Rules`

**Principles**:
1. **Least privilege by default**: Deny all → Allow only what's needed
2. **Explainability**: Every policy traces back to a canvas connection
3. **Human review gate**: User must approve policies in Plan UI
4. **Auditability**: Immutable logs + Git-exportable code

**Example Auto-Generated Artifacts** (from EC2 → RDS connection):
- ✅ Security group egress rule (EC2 → RDS on port 5432)
- ✅ Security group ingress rule (RDS ← EC2)
- ✅ IAM policy: `rds:DescribeDBInstances` (scoped to specific RDS ARN)
- ✅ IAM policy: `secretsmanager:GetSecretValue` (for DB credentials)

**Safety Features**:
- Static policy validation (no wildcard resources, detect privilege escalation)
- Live simulation (AWS IAM Policy Simulator integration)
- Security warnings (overly broad permissions, public internet exposure)

---

## 🎯 Next Steps

### Immediate (Week 1-2)
- [ ] User interviews (8-12 platform engineers) to validate findings
- [ ] Trademark search for "ArcForge" name
- [ ] Set up GitHub organization + project repo

### Short-term (Month 1)
- [ ] UX wireframes for canvas, plan/apply flows
- [ ] Technical architecture diagrams (frontend, backend, state store)
- [ ] Implement Chevrotain parser prototype
- [ ] Build IAM policy generator (AWS-only MVP)

### Medium-term (Months 2-3)
- [ ] MVP development (EC2 + RDS + VPC with auto-IAM/SG)
- [ ] Security testing & validation
- [ ] Alpha user testing

---

## 📚 How to Use These Documents

**For Product/Business**: Read [Market Analysis](./market-competitor-analysis.md)  
→ Understand competitive landscape, pricing, go-to-market strategy

**For Engineering/Architecture**: Read [DSL Grammar](./dsl-grammar-specification.md) + [Security Spec](./iam-security-autogen-spec.md)  
→ Understand technical design, parser implementation, security algorithms

**For UX/Design**: All three documents  
→ Market analysis informs personas, DSL shows canvas-to-code mapping, Security spec defines explainability UI

---

## 🔗 References

- [Cloudcraft](https://cloudcraft.co) - Diagram-only competitor
- [AWS Application Composer](https://aws.amazon.com/application-composer/) - Serverless visual tool
- [Terraform](https://terraform.io) - Leading IaC platform
- [Pulumi](https://pulumi.com) - Code-first multi-cloud IaC
- [Brainboard](https://brainboard.co) - Visual Terraform designer
- [Chevrotain](https://chevrotain.io) - TypeScript parser library

---

## 📝 Document Maintenance

| Document | Owner | Last Updated | Review Cycle |
|----------|-------|--------------|--------------|
| Market Analysis | Product/Business | Nov 2025 | Quarterly |
| DSL Grammar | Engineering | Nov 2025 | As needed |
| Security Spec | Security/Engineering | Nov 2025 | Monthly |

---

**Questions or feedback?** Open an issue in the ArcForge repo or contact the research team.
