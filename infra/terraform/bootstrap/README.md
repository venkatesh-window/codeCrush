# Terraform Remote State Bootstrap

Before initializing `environments/staging` or `environments/production`, create an encrypted, versioned S3 bucket in the operator's AWS account for remote state and S3 lockfiles (`use_lockfile = true` in Terraform >= 1.9):

```bash
aws s3api create-bucket \
  --bucket <UNIQUE_STATE_BUCKET> \
  --region ap-south-1 \
  --create-bucket-configuration LocationConstraint=ap-south-1

aws s3api put-bucket-versioning \
  --bucket <UNIQUE_STATE_BUCKET> \
  --versioning-configuration Status=Enabled

aws s3api put-bucket-encryption \
  --bucket <UNIQUE_STATE_BUCKET> \
  --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'

aws s3api put-public-access-block \
  --bucket <UNIQUE_STATE_BUCKET> \
  --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
```

Then run `terraform init -backend-config="bucket=<UNIQUE_STATE_BUCKET>" -backend-config="region=ap-south-1"` and `terraform plan -out=tfplan` for operator review before `terraform apply`.
