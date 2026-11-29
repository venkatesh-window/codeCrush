provider "aws" {
  region = var.aws_region
  default_tags {
    tags = {
      Project     = "codecrush"
      Environment = "production"
      ManagedBy   = "terraform"
    }
  }
}

provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1"
}

locals {
  project     = "codecrush"
  environment = "production"
  tags = {
    Project     = "codecrush"
    Environment = "production"
  }
}

module "networking" {
  source             = "../../modules/networking"
  project            = local.project
  environment        = local.environment
  vpc_cidr           = "10.30.0.0/16"
  enable_nat_gateway = true
  single_nat_gateway = var.single_nat_gateway
  tags               = local.tags
}

module "storage" {
  source      = "../../modules/storage"
  project     = local.project
  environment = local.environment
  tags        = local.tags
}

module "database" {
  source                = "../../modules/database"
  project               = local.project
  environment           = local.environment
  private_db_subnet_ids = module.networking.private_db_subnet_ids
  rds_security_group_id = module.networking.rds_security_group_id
  instance_class        = var.db_instance_class
  multi_az              = var.db_multi_az
  backup_retention_days = var.db_backup_retention_days
  deletion_protection   = true
  db_name               = "codecrush"
  tags                  = local.tags
}

module "dns_tls" {
  source = "../../modules/dns_tls"
  providers = {
    aws           = aws
    aws.us_east_1 = aws.us_east_1
  }
  enable_custom_domain = var.enable_custom_domain
  route53_zone_id      = var.route53_zone_id
  frontend_domain      = var.frontend_domain
  api_domain           = var.api_domain
  tags                 = local.tags
}

module "backend" {
  source                       = "../../modules/backend"
  project                      = local.project
  environment                  = local.environment
  aws_region                   = var.aws_region
  vpc_id                       = module.networking.vpc_id
  public_subnet_ids            = module.networking.public_subnet_ids
  private_app_subnet_ids       = module.networking.private_app_subnet_ids
  alb_security_group_id        = module.networking.alb_security_group_id
  ecs_security_group_id        = module.networking.ecs_security_group_id
  assets_bucket_arn            = module.storage.bucket_arn
  assets_bucket_id             = module.storage.bucket_id
  rds_master_secret_arn        = module.database.master_user_secret_arn
  alb_certificate_arn          = module.dns_tls.alb_certificate_arn
  api_image_tag                = var.api_image_tag
  api_cpu                      = 512
  api_memory                   = 1024
  api_desired_count            = var.api_desired_count
  api_max_count                = var.api_max_count
  worker_cpu                   = 256
  worker_memory                = 512
  app_public_url               = "https://${var.frontend_domain}"
  api_public_url               = "https://${var.api_domain}"
  cors_origin                  = var.enable_custom_domain ? "https://${var.frontend_domain},https://www.${var.frontend_domain}" : "https://${module.frontend.cloudfront_domain_name}"
  cookie_domain                = var.enable_custom_domain ? ".${var.frontend_domain}" : ""
  cookie_same_site             = var.enable_custom_domain ? "lax" : "none"
  email_provider               = var.email_provider
  email_from_address           = var.email_from_address
  chrome_extension_allowed_ids = var.chrome_extension_allowed_ids
  log_retention_days           = 90
  enable_waf                   = var.enable_waf
  tags                         = local.tags
}

module "frontend" {
  source              = "../../modules/frontend"
  project             = local.project
  environment         = local.environment
  domain_names        = var.enable_custom_domain ? [var.frontend_domain] : []
  acm_certificate_arn = module.dns_tls.cloudfront_certificate_arn
  api_connect_origin  = var.enable_custom_domain ? "https://${var.api_domain}" : "https://*.elb.amazonaws.com"
  tags                = local.tags
}

resource "aws_route53_record" "frontend_alias" {
  count   = var.enable_custom_domain ? 1 : 0
  zone_id = var.route53_zone_id
  name    = var.frontend_domain
  type    = "A"
  alias {
    name                   = module.frontend.cloudfront_domain_name
    zone_id                = module.frontend.cloudfront_hosted_zone_id
    evaluate_target_health = false
  }
}

resource "aws_route53_record" "api_alias" {
  count   = var.enable_custom_domain ? 1 : 0
  zone_id = var.route53_zone_id
  name    = var.api_domain
  type    = "A"
  alias {
    name                   = module.backend.alb_dns_name
    zone_id                = module.backend.alb_zone_id
    evaluate_target_health = true
  }
}

module "monitoring" {
  source                   = "../../modules/monitoring"
  project                  = local.project
  environment              = local.environment
  aws_region               = var.aws_region
  api_log_group_name       = module.backend.api_log_group_name
  worker_log_group_name    = module.backend.worker_log_group_name
  alert_email              = var.alert_email
  monthly_budget_limit_usd = var.monthly_budget_limit_usd
  ecs_cluster_name         = module.backend.ecs_cluster_name
  ecs_api_service_name     = module.backend.api_service_name
  alb_arn_suffix           = module.backend.alb_arn_suffix
  rds_instance_id          = module.database.db_instance_id
  tags                     = local.tags
}
