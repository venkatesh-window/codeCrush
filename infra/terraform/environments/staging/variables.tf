variable "aws_region" {
  type    = string
  default = "ap-south-1"
}

variable "enable_custom_domain" {
  type    = bool
  default = false
}

variable "route53_zone_id" {
  type    = string
  default = ""
}

variable "frontend_domain" {
  type    = string
  default = "staging.codecrush.example"
}

variable "api_domain" {
  type    = string
  default = "api-staging.codecrush.example"
}

variable "api_image_tag" {
  type    = string
  default = "latest"
}

variable "alert_email" {
  type    = string
  default = ""
}

variable "db_multi_az" {
  type    = bool
  default = false
}

variable "db_instance_class" {
  type    = string
  default = "db.t4g.micro"
}

variable "email_provider" {
  type    = string
  default = "none"
}

variable "email_from_address" {
  type    = string
  default = ""
}

variable "monthly_budget_limit_usd" {
  type    = string
  default = "40"
}
