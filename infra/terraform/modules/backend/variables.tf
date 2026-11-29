variable "project" { type = string }
variable "environment" { type = string }
variable "aws_region" { type = string }
variable "vpc_id" { type = string }
variable "public_subnet_ids" { type = list(string) }
variable "private_app_subnet_ids" { type = list(string) }
variable "alb_security_group_id" { type = string }
variable "ecs_security_group_id" { type = string }
variable "assets_bucket_arn" { type = string }
variable "assets_bucket_id" { type = string }
variable "rds_master_secret_arn" { type = string }
variable "alb_certificate_arn" {
  type    = string
  default = null
}
variable "api_image_tag" {
  type    = string
  default = "latest"
}
variable "api_cpu" {
  type    = number
  default = 512
}
variable "api_memory" {
  type    = number
  default = 1024
}
variable "api_desired_count" {
  type    = number
  default = 1
}
variable "api_max_count" {
  type    = number
  default = 4
}
variable "worker_cpu" {
  type    = number
  default = 256
}
variable "worker_memory" {
  type    = number
  default = 512
}
variable "app_public_url" { type = string }
variable "api_public_url" { type = string }
variable "cors_origin" { type = string }
variable "cookie_domain" {
  type    = string
  default = ""
}
variable "cookie_same_site" {
  type    = string
  default = "lax"
}
variable "email_provider" {
  type    = string
  default = "none"
}
variable "email_from_address" {
  type    = string
  default = ""
}
variable "chrome_extension_allowed_ids" {
  type    = string
  default = ""
}
variable "enable_waf" {
  type    = bool
  default = false
}
variable "log_retention_days" {
  type    = number
  default = 30
}
variable "tags" {
  type    = map(string)
  default = {}
}
