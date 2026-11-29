variable "project" {
  type = string
}

variable "environment" {
  type = string
}

variable "domain_names" {
  type    = list(string)
  default = []
}

variable "acm_certificate_arn" {
  type    = string
  default = null
}

variable "api_connect_origin" {
  type = string
}

variable "web_waf_acl_arn" {
  type    = string
  default = null
}

variable "tags" {
  type    = map(string)
  default = {}
}
