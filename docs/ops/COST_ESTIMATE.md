# AWS Cost Estimate & Optimization Assumptions

> **Disclaimer**: Costs below are engineering planning estimates based on standard public on-demand AWS pricing in region **`ap-south-1` (Mumbai)** as of late 2026, assuming typical MVP launch traffic. Verify exact billing with the AWS Pricing Calculator for your account/region and adjust `terraform.tfvars` accordingly.

## 1. Initial MVP Production Configuration (~$92–$125 / month)

| AWS Resource                                 | Terraform Sizing / Assumption                                                                                | Estimated Monthly Cost (USD)   |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| **Amazon ECS Fargate (API)**                 | 1–2 tasks × `0.5 vCPU`, `1 GB RAM`, 24/7 (`api_desired_count = 1` MVP or `2` HA)                             | ~$18 – $36                     |
| **Amazon ECS Fargate (Worker)**              | 1 task × `0.25 vCPU`, `0.5 GB RAM`, 24/7                                                                     | ~$9                            |
| **Application Load Balancer**                | 1 ALB + minimal LCU (<1M req/mo initial)                                                                     | ~$18 – $22                     |
| **Amazon RDS PostgreSQL 18**                 | `db.t4g.micro` Single-AZ (staging/MVP) or `db.t4g.small` Single-AZ + 20 GB gp3 + backups                     | ~$13 (`micro`) – $27 (`small`) |
| **VPC NAT Gateway**                          | `single_nat_gateway = true` + 10 GB data + S3 Gateway Endpoint (free!)                                       | ~$33 – $36                     |
| **Amazon S3 + CloudFront**                   | Static web + avatars (~5 GB, 50 GB egress; CDN Free Tier absorbs early egress)                               | ~$1 – $5                       |
| **Secrets Manager / CloudWatch / SES / ECR** | 2 secrets (~$0.80), logs/metrics (~$2–5), 2 GB ECR (~$0.20), SES (<5k emails ~$0.50)                         | ~$4 – $8                       |
| **AWS WAFv2 (Optional Toggle)**              | `enable_waf = false` saves ~$6/mo initially; `enable_waf = true` on ALB (~$5 ACL + $1 rule/mo + $0.60/M req) | $0 – $7                        |
| **Estimated MVP Total**                      | Single NAT, Single-AZ `db.t4g.micro`–`small`, 1–2 API tasks                                                  | **~$96 – $143 / month**        |

## 2. Scaled / High-Availability Production Configuration (~$210–$310 / month)

- Flip `db_multi_az = true` (`db.t4g.small` -> `db.t4g.medium`, ~$65–$110/mo).
- Set `single_nat_gateway = false` (2 AZ NAT Gateways, ~$66/mo) for full AZ failover resilience.
- Increase `api_desired_count = 2..6` (`ecs` autoscaling on 70% CPU, ~$36–$90/mo).
- Enable `enable_waf = true` + RDS enhanced backups.

## 3. Built-In Cost Safeguards Implemented

1. **Free S3 VPC Gateway Endpoint**: Routes S3 asset and ECR layer pulls inside the AWS backbone without NAT Gateway per-GB charges.
2. **`single_nat_gateway = true` Default**: Cuts baseline VPC NAT spend in half until strict multi-AZ NAT redundancy is budgeted.
3. **ECR Lifecycle Policy**: Keeps only the newest 20 tagged images automatically.
4. **S3 Lifecycle Rule**: Expires noncurrent avatar versions after 30 days.
5. **CloudFront Immutable Asset Caching**: `/assets/*` caches for 1 year (`max-age=31536000, immutable`), minimizing S3 origin requests and egress.
6. **AWS Budgets Alarm**: Terraform `monitoring` module provisions monthly cost alerts at 80% actual and 100% forecasted spend via `aws_budgets_budget` + SNS.
