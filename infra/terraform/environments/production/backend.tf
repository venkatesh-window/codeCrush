terraform {
  required_version = ">= 1.9.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.80"
    }
  }

  # Initialize with: terraform init -backend-config="bucket=<YOUR_STATE_BUCKET>" -backend-config="region=ap-south-1"
  backend "s3" {
    key          = "codecrush/production/terraform.tfstate"
    encrypt      = true
    use_lockfile = true
  }
}
