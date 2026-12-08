# Qubriq — AWS Deployment Architecture (Phase 2)

**Date:** 2026-12-08  
**Region:** Asia Pacific (Mumbai) — `ap-south-1`  
**Objective:** Cost-minimized, Free-Tier-eligible demonstration deployment with a clean path to production.

---

## 1. Architecture Overview

```mermaid
flowchart LR
    User["Browser / Mobile Client (HTTPS)"] --> CF["Amazon CloudFront (TLS, Edge Caching)"]
    CF -->|"/* (Static SPA)"| S3["Amazon S3 (Private Bucket via OAC)"]
    CF -->|"/api/* (Dynamic API)"| EC2["Amazon EC2 (t3.micro / t4g.micro, AL2023)\nNginx -> Kestrel (.NET 10, :5066)"]
    EC2 -->|"TCP 3306 (Private SG)"| RDS["Amazon RDS for MySQL 8.0\n(db.t3.micro / db.t4g.micro, Private)"]
    EC2 -.->|"IAM Role (Read Secrets)"| SSM["AWS SSM Parameter Store\n(SecureString: DB + JWT)"]
    EC2 -.->|"Logs & Metrics"| CW["Amazon CloudWatch"]
    RDS -.->|"DB Metrics"| CW
```

### Key Architectural Decisions
- **Single Public HTTPS Entry Point:** Amazon CloudFront serves the React/Vite SPA (`/*`) from a private Amazon S3 bucket and proxies `/api/*` requests to the ASP.NET Core `.NET 10` backend on Amazon EC2.
- **Same-Origin API Routing:** Routing `/api/*` through CloudFront keeps Qubriq's existing relative `/api/...` frontend calls working seamlessly over HTTPS and eliminates cross-origin preflight overhead. (CORS will still be configured cleanly via `IConfiguration` for flexibility.)
- **Private Database:** Amazon RDS for MySQL 8.0 is deployed with `PubliclyAccessible = false` and a Security Group allowing TCP `3306` **only** from the EC2 instance's Security Group.
- **Zero-Cost Secrets & Config:** AWS Systems Manager (SSM) Parameter Store (`SecureString` with AWS-managed KMS key) stores the DB connection string and JWT signing key, accessed via an instance IAM role (no hardcoded credentials).

---

## 2. Service Evaluation & Comparison (`ap-south-1`)

### 2.1 Frontend Hosting

| Option | Technical Suitability | Free Plan Eligibility | Operational Complexity | Est. Monthly Cost (Demo) |
|---|---|---|---|---|
| **Amazon S3 + Amazon CloudFront (Selected)** | Ideal for Vite static bundle (`dist/`), Three.js assets, and SPA routing; CloudFront also terminates HTTPS and routes `/api/*` to backend | **Yes** (S3: 5 GB; CloudFront: 1 TB data transfer out + 10M requests/mo) | Low (OAC + 2 cache behaviors + SPA error rule) | **~\$0.00/mo** |
| **AWS Amplify Hosting** | Good for Git-based SPA deploys, but separate domain from EC2 API requires cross-origin CORS and loses unified `/api/*` routing | Limited Free Tier (build minutes & 15 GB served) | Very Low | \$0–\$5/mo |
| **Serve Static Files from EC2/Nginx** | Works, but consumes EC2 CPU/RAM/bandwidth for static assets and Three.js bundles | Shares EC2 Free Tier | Low | \$0/mo (higher EC2 load) |

**Decision:** **Amazon S3 (private, OAC) + Amazon CloudFront** — provides HTTPS out of the box, edge caching, Free Tier coverage, and unified `/api/*` routing.

### 2.2 Backend Compute (.NET 10 ASP.NET Core Web API)

| Option | Technical Suitability | Free Plan Eligibility | Operational Complexity | Est. Monthly Cost (Demo) |
|---|---|---|---|---|
| **Amazon EC2 (`t3.micro` or `t4g.micro`, Amazon Linux 2023) (Selected)** | Full control over `.NET 10` runtime, `systemd`, Nginx reverse proxy, and `UseForwardedHeaders`; supports long-lived processes | **Yes** (750 hrs/mo for 12 months on eligible micro instance) | Low–Moderate (install .NET 10 + Nginx once) | **~\$0.00/mo** (~\$8–10/mo post-Free Tier) |
| **AWS App Runner / ECS Fargate** | Native managed runtime does not include `.NET 10` without custom Docker images + ECR; Fargate has no always-free tier | **No** (billed per vCPU/GB-sec + ECR) | Moderate (Docker + ECR + ALB/VPC) | ~\$15–\$30/mo |
| **AWS Elastic Beanstalk** | Uses EC2 underneath, but adds extra CloudFormation/ELB resources (ALB costs ~\$16+/mo if enabled) | EC2 only (ALB not free) | Moderate | \$0 (single-instance) to \$18+/mo |
| **AWS Lambda (Custom Runtime / Container)** | Cold starts hurt interactive API latency; requires API Gateway HTTP API + VPC NAT if accessing private RDS (NAT Gateway costs ~\$32+/mo) | Lambda free tier exists, **VPC NAT does not** | High | ~\$32+/mo with private RDS |

**Decision:** **Amazon EC2 (`t3.micro` or `t4g.micro`)** — lowest cost (Free Tier eligible), native `.NET 10` support without container/NAT Gateway overhead, and straightforward production upgrade path (ALB + Auto Scaling later).

### 2.3 Database (MySQL 8)

| Option | Technical Suitability | Free Plan Eligibility | Operational Complexity | Est. Monthly Cost (Demo) |
|---|---|---|---|---|
| **Amazon RDS for MySQL 8.0 (`db.t3.micro` / `db.t4g.micro`, Single-AZ, 20 GB) (Selected)** | Managed MySQL 8.0, automated backups, parameter groups, automated patching, EF Core compatible | **Yes** (750 hrs/mo + 20 GB gp2/gp3 + 20 GB backup for 12 months) | Low | **~\$0.00/mo** (~\$13–15/mo post-Free Tier) |
| **Amazon Aurora MySQL** | Enterprise scale, but minimum serverless/provisioned cost is significantly higher | **No** | Moderate | ~\$45–\$80+/mo |
| **Self-Hosted MySQL on EC2** | Zero extra AWS service cost, but shares 1 GB RAM with .NET 10 + Nginx (high OOM risk) and lacks managed automated backups | Shares EC2 | High (manual backups, patching, tuning) | \$0/mo (high reliability risk) |

**Decision:** **Amazon RDS for MySQL 8.0 (`db.t3.micro` / `db.t4g.micro`, Single-AZ)** — Free Tier eligible, isolates DB memory/CPU from the `.NET 10` app, and provides managed backups and private VPC networking.

### 2.4 Secrets Management & Security

| Option | Technical Suitability | Free Plan Eligibility | Est. Monthly Cost (Demo) |
|---|---|---|---|
| **AWS SSM Parameter Store (Standard `SecureString`) (Selected for Demo)** | Encrypted at rest with KMS; fetched at startup/deploy via EC2 IAM Role; native AWS CLI/SDK support | **Yes** (Standard parameters are free) | **\$0.00/mo** |
| **AWS Secrets Manager** | Best for production automated RDS credential rotation, but billed per secret/month | 30-day trial only | ~\$0.40/secret/mo + API calls |

**Decision:** Use **SSM Parameter Store (Standard `SecureString`)** for the cost-minimized demo (`\$0.00/mo`), with a documented production upgrade path to **AWS Secrets Manager** for automated RDS password rotation.

### 2.5 Monitoring

- **Amazon CloudWatch:** Basic EC2 & RDS metrics (5-minute/1-minute), CloudWatch Agent logs for Nginx + `Qubriq.API` (`<= 5 GB` ingestion/storage free tier), and billing/CPU alarms. Estimated cost: **\$0.00/mo** within Free Tier.

---

## 3. Network, Security & IAM Design

1. **VPC & Subnets (`ap-south-1`):**
   - Use the default VPC (or a minimal VPC with 2 AZs for RDS Subnet Group requirement). **Do not** provision a NAT Gateway (avoids ~\$32/mo).
2. **Security Groups (Least Privilege):**
   - **`qubriq-ec2-sg`:**
     - Inbound TCP `80` (HTTP) from CloudFront managed prefix list (`com.amazonaws.global.cloudfront.origin-facing`) — or restricted to CloudFront + temporary admin IP during setup.
     - Inbound TCP `22` (SSH) restricted strictly to your admin IP (or use **AWS Systems Manager Session Manager** with no open port 22 at all — recommended).
     - Outbound: All traffic (or HTTPS 443 + MySQL 3306 to `qubriq-rds-sg`).
   - **`qubriq-rds-sg`:**
     - Inbound TCP `3306` **ONLY** from `qubriq-ec2-sg`.
     - **Zero** public `0.0.0.0/0` access; `PubliclyAccessible = false`.
3. **HTTPS & Traffic Flow:**
   - CloudFront enforces `Redirect HTTP to HTTPS` for all public traffic using the CloudFront default TLS certificate (`*.cloudfront.net`, or ACM custom domain certificate if added later).
   - CloudFront forwards `Authorization`, `Content-Type`, and standard headers to EC2 for `/api/*` with caching disabled (`CachingDisabled` policy).
   - ASP.NET Core uses `ForwardedHeadersMiddleware` (`X-Forwarded-For`, `X-Forwarded-Proto`) so `RequireHttpsMetadata` and request scheme behave properly behind CloudFront + Nginx.
4. **IAM Least Privilege:**
   - **Deployment Profile:** Dedicated restricted IAM user/role (no root account).
   - **EC2 Instance Profile (`qubriq-ec2-role`):** Permissions limited to:
     - `ssm:GetParameter` / `ssm:GetParametersByPath` on `/qubriq/prod/*`
     - `kms:Decrypt` (via SSM)
     - `logs:CreateLogGroup`, `logs:CreateLogStream`, `logs:PutLogEvents` on `/aws/qubriq/*`
     - `AmazonSSMManagedInstanceCore` (for Session Manager access without SSH port 22).

---

## 4. Production Readiness & Upgrade Path

When transitioning from Demo to full Production:
- Add an **Application Load Balancer (ALB)** + **EC2 Auto Scaling Group** (or ECS Fargate) in front of multiple AZs.
- Enable **RDS Multi-AZ** and **automated backups** (7–35 days) + **Secrets Manager** rotation.
- Attach **Route 53** custom domain + **ACM** TLS certificate + **AWS WAF** on CloudFront.

---

## 5. Next Step

**Phase 2 is complete.** Awaiting your approval to proceed to **Phase 3 — Deployment Preparation** (configuring frontend/backend production settings, verifying builds, and preparing the database migration plan — still no AWS resources created yet).
