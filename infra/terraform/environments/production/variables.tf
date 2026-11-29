variable "aws_region" {
  type    = string
  default = "ap-south-1"
}

variable "enable_custom_domain" {
  type    = bool
  default = true
}

variable "route53_zone_id" {
  type    = string
  default = ""
}

variable "frontend_domain" {
  type    = string
  default = "codecrush.example"
}

variable "api_domain" {
  type    = string
  default = "api.codecrush.example"
}

variable "api_image_tag" {
  type    = string
  default = "latest"
}

variable "alert_email" {
  type    = string
  default = ""
}

variable "single_nat_gateway" {
  type    = bool
  default = true
}

variable "db_multi_az" {
  type    = bool
  default = false
}

variable "db_instance_class" {
  type    = string
  default = "db.t4g.small"
}

variable "db_backup_retention_days" {
  type    = number
  default = 14
}

variable "api_desired_count" {
  type    = number
  default = 2
}

variable "api_max_count" {
  type    = number
  default = 6
}

variable "email_provider" {
  type    = string
  default = "ses"
}

variable "email_from_address" {
  type    = string
  default = "no-reply@codecrush.example"
}

variable "chrome_extension_allowed_ids" {
  type    = string
  default = ""
}

variable "enable_waf" {
  type    = bool
  default = true
}

variable "monthly_budget_limit_usd" {
  type    = string
  default = "100"
}
