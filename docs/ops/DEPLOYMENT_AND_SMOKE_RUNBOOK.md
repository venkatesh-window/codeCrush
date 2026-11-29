# End-to-End Production Deployment Runbook & Readiness Gates

## 1. Exact Step-by-Step Deployment Commands

> Steps marked **`[REQUIRES OPERATOR APPROVAL]`** allocate billable AWS resources, mutate production database state, or publish store artifacts and must never run unattended without operator authorization.

### Step 1–4: AWS Preparation, Remote State & Terraform Plan `[REQUIRES OPERATOR REVIEW]`

1. Configure GitHub OIDC Identity Provider (`token.actions.githubusercontent.com`) and least-privilege IAM deploy roles in AWS for staging and production (`STAGING_AWS_OIDC_ROLE_ARN`, `PROD_AWS_OIDC_ROLE_ARN`).
2. Verify domain zone ID in Amazon Route 53 (if `enable_custom_domain = true`).
3. Bootstrap remote Terraform state bucket per `infra/terraform/bootstrap/README.md`.
4. Review Terraform plan before creating billable AWS resources:
   - **PowerShell:**
     ```powershell
     Set-Location infra/terraform/environments/production
     terraform init -backend-config="bucket=<STATE_BUCKET>" -backend-config="region=ap-south-1"
     Copy-Item terraform.tfvars.example terraform.tfvars
     terraform plan -out=tfplan
     ```
   - **Linux/macOS:**
     ```bash
     cd infra/terraform/environments/production
     terraform init -backend-config="bucket=<STATE_BUCKET>" -backend-config="region=ap-south-1"
     cp terraform.tfvars.example terraform.tfvars
     terraform plan -out=tfplan
     ```

### Step 5–7: Provision Infra & Populate Secrets Manager `[REQUIRES OPERATOR APPROVAL]`

```bash
terraform apply tfplan
```

Populate Secrets Manager secret `<secrets_manager_arn>` (using RDS endpoint + DB password + freshly generated 64-char random JWT secrets):

- **PowerShell:**
  ```powershell
  # Generate random 48-byte base64url secrets with [Security.Cryptography.RandomNumberGenerator]
  # Store JSON secret containing DATABASE_URL, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, JWT_EXTENSION_ACCESS_SECRET, JWT_EXTENSION_REFRESH_SECRET:
  aws secretsmanager put-secret-value --secret-id "codecrush/production/api-runtime" --secret-string file://secrets.json
  Remove-Item secrets.json
  ```
- **Linux/macOS:**
  ```bash
  aws secretsmanager put-secret-value \
    --secret-id "codecrush/production/api-runtime" \
    --secret-string file://secrets.json
  shred -u secrets.json || rm -f secrets.json
  ```

### Step 8–14: Docker Build, Migration, Admin Bootstrap, ECS & CloudFront `[REQUIRES OPERATOR APPROVAL]`

1. Push runner + migrator images to ECR (or dispatch `.github/workflows/deploy-production.yml` after GitHub `production` environment reviewer approval).
2. Run controlled one-shot ECS migration task (`prisma migrate deploy` + `SEED_INCLUDE_DEMO=false node dist-prisma/seed.js`).
3. Create initial admin user inside a one-off ECS Exec / private shell (`node dist/scripts/bootstrap-admin.js --email="<ADMIN_EMAIL>" --username="<ADMIN_USER>" --password-stdin`).
4. Roll out ECS `api` & `worker` services; wait for `services-stable`.
5. Sync `apps/web/dist` to S3 (`immutable` assets + short-TTL `index.html`) and invalidate CloudFront (`/index.html` & `/`).

### Step 15–20: Extension & Post-Deploy Verification `[REQUIRES OPERATOR APPROVAL]`

1. Build store zip with production HTTPS URL: `VITE_API_BASE_URL=https://api.codecrush.example/api/v1 pnpm --filter @codecrush/extension package:store`.
2. Verify HTTPS/TLS on custom domains (`curl -fsS https://api.codecrush.example/api/v1/health`).
3. Execute Section 24 smoke checklist (Auth register/login/refresh/reset/verify, Game launch & CF sync, Extension pairing & user-confirmed LC flow, Gamification XP ledger & daily goal, Social friends/leaderboards/notifications, Competitions register -> submit -> finalize, Admin catalog publish + 600 production problems CSV import).

---

## 2. Production Readiness Release Gates (Honest Pre-Launch Status)

| Gate                       | Requirement                                                                              | Current Status (Pre-AWS Provisioning)                                                                                                                 |
| -------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **GATE A: SOURCE CODE**    | Format, build, typecheck, lint, unit/integration tests, Prisma validate pass             | **PASS (Verified Locally)**                                                                                                                           |
| **GATE B: DATABASE**       | Live `prisma migrate deploy`, live PostgreSQL connectivity, backups, DR doc              | **BLOCKED**: Local Postgres auth fails with `P1000` (placeholder `.env` password) & AWS RDS not yet provisioned. DR doc ready.                        |
| **GATE C: INFRASTRUCTURE** | VPC, HTTPS ACM, Secrets Manager, Docker container health checks verified live            | **BLOCKED**: Terraform modules & Dockerfiles authored, but AWS infra not provisioned and `docker`/`terraform` CLI not installed on this Windows host. |
| **GATE D: SECURITY**       | `pnpm audit --prod` 0 high/crit CVEs, Helmet/CORS/rate-limit/auth/upload controls tested | **PARTIAL PASS**: App controls & tests pass + `0` prod CVEs; live WAF/HSTS/ALB checks & Trivy image scan await CI/AWS runner.                         |
| **GATE E: APPLICATION**    | Real auth, progression, CF/LC integrations, admin workflows verified live                | **PARTIAL PASS**: Verified across mocked/stubbed HTTP integration specs; live browser + RDS + SES + Codeforces E2E pending staging deployment.        |
| **GATE F: OPERATIONS**     | Structured logs, CloudWatch dashboards, alarms, rollback plan configured                 | **PARTIAL PASS**: Structured logs & Terraform dashboards/alarms authored; live CloudWatch + RDS restore drill pending AWS deployment.                 |
| **GATE G: RELEASE**        | Staging smoke tests, k6 load SLA verification, operator production sign-off              | **BLOCKED**: Awaits staging provisioning, `k6` execution, curated 600-problem import, Chrome Web Store approval, and operator sign-off.               |
