output "cloudfront_certificate_arn" {
  value = var.enable_custom_domain ? aws_acm_certificate_validation.cloudfront[0].certificate_arn : null
}

output "alb_certificate_arn" {
  value = var.enable_custom_domain ? aws_acm_certificate_validation.alb[0].certificate_arn : null
}
