variable "project" { type = string }
variable "environment" { type = string }
variable "aws_region" { type = string }
variable "api_log_group_name" { type = string }
variable "worker_log_group_name" { type = string }
variable "alert_email" {
  type    = string
  default = ""
}
variable "monthly_budget_limit_usd" {
  type    = string
  default = "50"
}
variable "ecs_cluster_name" {
  type    = string
  default = ""
}
variable "ecs_api_service_name" {
  type    = string
  default = ""
}
variable "alb_arn_suffix" {
  type    = string
  default = ""
}
variable "rds_instance_id" {
  type    = string
  default = ""
}
variable "tags" {
  type    = map(string)
  default = {}
}
