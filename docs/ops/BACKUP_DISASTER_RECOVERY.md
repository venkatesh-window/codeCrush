# Database Backups & Disaster Recovery Plan

## 1. Recovery Objectives & Backup Policy

| Objective / Control                | Staging Target     | Production Target                                           | Notes                                                                                                                     |
| ---------------------------------- | ------------------ | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **RPO (Recovery Point Objective)** | 15 minutes         | **5 minutes** (PITR WAL) / **0s** when `db_multi_az = true` | Automated RDS transaction log shipping enables point-in-time recovery.                                                    |
| **RTO (Recovery Time Objective)**  | 60 minutes         | **30 minutes**                                              | Time to restore RDS snapshot/PITR, point Secrets Manager `DATABASE_URL` to restored host, and force-restart ECS services. |
| **Automated Backups Retention**    | 7 days             | 14–35 days (`var.db_backup_retention_days`)                 | Encrypted with AWS KMS/AES256 (`storage_encrypted = true`).                                                               |
| **Pre-Migration Snapshots**        | Optional           | **Mandatory**                                               | `deploy-production.yml` defaults `create_rds_snapshot=true` before running `prisma migrate deploy`.                       |
| **Deletion Protection**            | Disabled (`false`) | **Enabled (`true`)**                                        | Prevents accidental RDS termination via CLI or Terraform destroy.                                                         |

## 2. Point-in-Time Recovery (PITR) & Snapshot Restore Procedure

1. Identify recovery timestamp just prior to incident (`UTC` ISO-8601).
2. Restore to a **new** RDS instance (never overwrite in-place while triaging):
   ```bash
   aws rds restore-db-instance-to-point-in-time \
     --source-db-instance-identifier codecrush-production-postgres \
     --target-db-instance-identifier codecrush-production-postgres-restored \
     --restore-time 2026-11-30T09:15:00Z \
     --db-subnet-group-name codecrush-production-db-subnets \
     --vpc-security-group-ids <RDS_SG_ID>
   ```
3. Wait until status reaches `available`:
   ```bash
   aws rds wait db-instance-available --db-instance-identifier codecrush-production-postgres-restored
   ```
4. Verify schema & integrity counts (`User`, `XPTransaction`, `UserLevelProgress`, `CompetitionStanding`) from an ephemeral operator bastion or ECS Exec shell inside the private VPC (`psql`).
5. Update Secrets Manager `codecrush/production/api-runtime` `DATABASE_URL` to point to the verified restored endpoint.
6. Roll ECS API and Worker services cleanly:
   ```bash
   aws ecs update-service --cluster codecrush-production-cluster --service codecrush-production-api --force-new-deployment
   aws ecs update-service --cluster codecrush-production-cluster --service codecrush-production-worker --force-new-deployment
   ```

## 3. Logical Export Procedure (Private VPC)

Never expose RDS to the public internet for `pg_dump`. Execute logical exports only from within the VPC (ECS Exec / private bastion) into encrypted local or S3 storage:

```bash
pg_dump --format=custom --no-owner --no-acl "$DATABASE_URL" -f "codecrush-backup-$(date -u +%Y%m%d).dump"
```

## 4. Restore Testing Status

- **Current Status**: **NOT YET EXECUTED LIVE** (Terraform RDS resources have not yet been provisioned in an AWS account). Operators must schedule and sign off a staging PITR restore drill before flipping Gate F/G in production.
