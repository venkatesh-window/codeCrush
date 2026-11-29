output "frontend_bucket" { value = module.frontend.bucket_id }
output "cloudfront_distribution_id" { value = module.frontend.cloudfront_distribution_id }
output "cloudfront_domain" { value = module.frontend.cloudfront_domain_name }
output "alb_dns_name" { value = module.backend.alb_dns_name }
output "ecr_repository_url" { value = module.backend.ecr_repository_url }
output "ecs_cluster_name" { value = module.backend.ecs_cluster_name }
output "rds_endpoint" { value = module.database.db_endpoint }
output "secrets_manager_arn" { value = module.backend.secrets_manager_arn }
