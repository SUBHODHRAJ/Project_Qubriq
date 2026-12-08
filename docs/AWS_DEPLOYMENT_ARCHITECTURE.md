# Qubriq — Revised AWS Deployment Architecture & Plan (Phase 2 / Pre-Phase 4)

**Date:** 2026-12-08  
**Region:** Asia Pacific (Mumbai) — `ap-south-1`  
**Status:** **ON HOLD** — Planning & Audit Mode Only (No AWS resources created; awaiting restricted `qubriq-deploy` profile).

---

## 1. Identity, Credentials & Access Control Policy

1. **Restricted Profile Only:** All future AWS CLI commands will use `--profile qubriq-deploy` (never `qubriq-bootstrap` or root credentials).
2. **Temporary Credentials Only:** `qubriq-deploy` must authenticate via **IAM Identity Center (SSO)** or **short-lived STS assumed role / `aws login` temporary session credentials**. No permanent IAM access keys will be requested, generated, or stored.
3. **Least-Privilege Permissions:**
   - Deployment identity (`qubriq-deploy`) scoped to `ap-south-1` (plus global CloudFront/IAM/S3 as needed for Qubriq resources only).
   - EC2 instance profile (`qubriq-ec2-role`) scoped strictly to:
     - `ssm:GetParameter` / `ssm:GetParametersByPath` on `/qubriq/prod/*`
     - `AmazonSSMManagedInstanceCore` (Session Manager access; **no public SSH**)
     - Optional: `logs:CreateLogGroup`, `logs:CreateLogStream`, `logs:PutLogEvents` on `/aws/qubriq/*`
4. **No Public SSH / No Public MySQL:**
   - EC2 Security Group (`qubriq-ec2-sg`) has **zero** inbound TCP `22` (SSH) rules.
   - EC2 Security Group (`qubriq-ec2-sg`) allows inbound TCP `80` **only** from the AWS-managed CloudFront origin-facing prefix list (`com.amazonaws.global.cloudfront.origin-facing` in `ap-south-1`), **never** `0.0.0.0/0`.
   - RDS Security Group (`qubriq-rds-sg`) allows inbound TCP `3306` **only** from `qubriq-ec2-sg`, with `PubliclyAccessible = false`.

---

## 2. Architecture Overview

```mermaid
flowchart LR
    User["Browser / Mobile Client (HTTPS)"] --> CF["Amazon CloudFront (TLS, Always Free tier)"]
    CF -->|"/* (Static SPA via OAC)"| S3["Amazon S3 (Private Bucket)"]
    CF -->|"/api/* (Origin-Facing Prefix List Only)"| EC2["Amazon EC2 (t4g.micro / t3.micro)\nNginx (:80) -> Kestrel (.NET 10, :5066)"]
    EC2 -->|"TCP 3306 (Private SG Only)"| RDS["Amazon RDS for MySQL 8.x\n(db.t4g.micro / db.t3.micro, Private)"]
    EC2 -.->|"IAM Role (SSM Session Mgr + Secrets)"| SSM["AWS SSM Parameter Store\n(Standard SecureString - Free)"]
```

---

## 3. Mandatory vs. Optional Infrastructure

### 3.1 Mandatory Infrastructure (Minimum Viable Secure Deployment)
1. **Amazon VPC Security Groups (`qubriq-ec2-sg`, `qubriq-rds-sg`):**
   - `qubriq-ec2-sg`: Inbound TCP `80` from `com.amazonaws.global.cloudfront.origin-facing` managed prefix list ID; no SSH `22`.
   - `qubriq-rds-sg`: Inbound TCP `3306` from `qubriq-ec2-sg` only.
2. **IAM Role & Instance Profile (`qubriq-ec2-role`):**
   - `AmazonSSMManagedInstanceCore` + read-only `/qubriq/prod/*` SSM parameters.
3. **AWS SSM Parameter Store (Standard `SecureString`):**
   - Stores `ConnectionStrings__QubriqDatabase`, `Jwt__SigningKey`, `Jwt__Issuer`, `Jwt__Audience`, `Cors__AllowedOrigins`.
4. **Amazon RDS for MySQL (Single-AZ, Private):**
   - `PubliclyAccessible = false`, `20 GB` gp2/gp3 storage.
   - Exact supported MySQL `8.0.x` / `8.4.x` engine version and `db.t4g.micro` / `db.t3.micro` availability in `ap-south-1` will be verified live via `qubriq-deploy` before creation.
5. **Amazon EC2 (Amazon Linux 2023):**
   - `t4g.micro` (ARM64, lowest cost) or `t3.micro` (x86_64), `20 GB` gp3 EBS.
   - Runs `.NET 10` ASP.NET Core Runtime (`Qubriq.API`) + Nginx reverse proxy.
6. **Amazon S3 (Private Bucket + OAC) + Amazon CloudFront:**
   - Serves static Vite `dist/` (`/*`) over HTTPS with SPA routing fallback (`403`/`404` -> `/index.html` scoped appropriately) and proxies `/api/*` to EC2.

### 3.2 Optional Infrastructure (Deferred Unless Explicitly Approved)
- **Amazon CloudWatch Custom Logs & Alarms:** Basic EC2/RDS metrics are built-in; custom log shipping and alarms (within 5 GB / 10 alarms Always Free) can be added optionally.
- **AWS Secrets Manager:** Automated RDS password rotation (paid: ~\$0.40/secret/mo — deferred in favor of free SSM Standard `SecureString`).
- **Custom Domain (Route 53 Hosted Zone + ACM Certificate):** Deferred in favor of default `*.cloudfront.net` HTTPS domain.
- **Application Load Balancer (ALB) / Multi-AZ RDS / AWS WAF:** Production scaling/HA additions; not needed for demo.

---

## 4. AWS Free Plan Eligibility & Revised Cost Estimate (`ap-south-1`)

> [!IMPORTANT]
> **Do not assume legacy 12-month EC2/RDS Free Tier allowances.** Under AWS's current **Free Plan** (available on newer accounts for up to 6 months with promotional credits), non-Always-Free compute/database services (EC2, RDS, EBS) draw down **promotional credits** rather than having a separate 12-month 750 hr/mo free allowance. Always-Free allowances (e.g., CloudFront 1 TB/mo + 10M requests/mo, SSM Standard parameters) continue at \$0 within limits. Actual credit balance and plan terms must be checked on your account once `qubriq-deploy` is active.

*Exchange rate used for INR estimates: `1 USD ≈ ₹85.00` (indicative).*

| Resource | Classification | Free Plan / Always Free Status | Est. Monthly Cost During Promotional Credits | Est. Monthly Cost After Credits Expire (USD) | Est. Monthly Cost After Credits Expire (INR) |
|---|---|---|---|---|---|
| **Amazon CloudFront** | Mandatory | **Always Free** (1 TB transfer out + 10M req/mo) | \$0.00 | \$0.00 (within Always Free) | ₹0 |
| **Amazon S3** (private, < 50 MB) | Mandatory | Promotional credits / minimal usage | \$0.00 | ~\$0.01 – \$0.05 | ~₹1 – ₹4 |
| **AWS SSM Parameter Store** (Standard) | Mandatory | **Always Free** (Standard tier) | \$0.00 | \$0.00 | ₹0 |
| **IAM Role & Security Groups** | Mandatory | **Free** | \$0.00 | \$0.00 | ₹0 |
| **Amazon EC2** (`t4g.micro` or `t3.micro`, 730 hrs + 20 GB gp3) | Mandatory | **Uses Promotional Credits** (not Always Free) | \$0.00 (covered by credits) | ~\$7.95 (`t4g.micro`) to ~\$9.41 (`t3.micro`) | ~₹676 – ₹800 |
| **Amazon RDS MySQL** (`db.t4g.micro` or `db.t3.micro`, Single-AZ, 20 GB) | Mandatory | **Uses Promotional Credits** (not Always Free) | \$0.00 (covered by credits) | ~\$14.00 (`db.t4g.micro`) to ~\$15.75 (`db.t3.micro`) | ~₹1,190 – ₹1,339 |
| **Total (Mandatory Stack)** | — | — | **\$0.00 / mo** *(while credits last)* | **~\$22.00 – \$25.20 / mo** | **~₹1,870 – ₹2,142 / mo** |
| *Optional: CloudWatch Logs/Alarms* | Optional | Always Free up to 5 GB logs / 10 alarms | \$0.00 | \$0.00 (within limits) | ₹0 |
| *Optional: Route 53 Hosted Zone* | Optional | Paid | ~\$0.50 | ~\$0.50 + queries | ~₹43+ |

> **Cost-Saving Tip for Demo:** Stopping EC2 and RDS (RDS can be stopped for up to 7 days at a time) when not actively demoing reduces compute/DB-hour charges, though EBS/RDS storage (~₹350–₹400/mo combined) still accrues while provisioned.

---

## 5. Pre-Creation Verification Commands (To Run Only After `qubriq-deploy` Is Approved)

Once you establish `qubriq-deploy` with temporary credentials and approve proceeding, these read-only checks will verify `ap-south-1` availability before any resource is created:

1. **Verify Restricted Identity (never root):**
   ```powershell
   aws sts get-caller-identity --profile qubriq-deploy --region ap-south-1
   ```
2. **Verify CloudFront Origin-Facing Managed Prefix List in `ap-south-1`:**
   ```powershell
   aws ec2 describe-managed-prefix-lists --filters Name=prefix-list-name,Values=com.amazonaws.global.cloudfront.origin-facing --profile qubriq-deploy --region ap-south-1
   ```
3. **Verify Supported RDS MySQL Engine Versions in `ap-south-1`:**
   ```powershell
   aws rds describe-db-engine-versions --engine mysql --query "DBEngineVersions[?starts_with(EngineVersion, '8.0') || starts_with(EngineVersion, '8.4')].EngineVersion" --profile qubriq-deploy --region ap-south-1
   ```
4. **Verify Orderable RDS Instance Classes (`db.t4g.micro` / `db.t3.micro`) in `ap-south-1`:**
   ```powershell
   aws rds describe-orderable-db-instance-options --engine mysql --engine-version <VERIFIED_VERSION> --query "OrderableDBInstanceOptions[?DBInstanceClass=='db.t4g.micro' || DBInstanceClass=='db.t3.micro'].DBInstanceClass" --profile qubriq-deploy --region ap-south-1
   ```
5. **Verify EC2 Instance Type Availability (`t4g.micro` / `t3.micro`) in `ap-south-1`:**
   ```powershell
   aws ec2 describe-instance-type-offerings --location-type availability-zone --filters Name=instance-type,Values=t4g.micro,t3.micro --profile qubriq-deploy --region ap-south-1
   ```

---

## 6. Current Status & Next Step

- **Status:** **ON HOLD** in planning/audit mode.
- **No local DB, migrations, Git branches, source code, or AWS resources were modified** in this step.
- Waiting for you to:
  1. Establish the restricted `qubriq-deploy` profile with temporary credentials.
  2. Confirm when you want to run the read-only `ap-south-1` verification commands and approve each Phase 4 resource individually.
