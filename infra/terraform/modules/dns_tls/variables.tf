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
  default = ""
}

variable "api_domain" {
  type    = string
  default = ""
}

variable "tags" {
  type    = map(string)
  default = {}
}
