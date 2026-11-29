resource "aws_sns_topic" "alerts" {
  name = "${var.project}-${var.environment}-alerts"
  tags = var.tags
}

resource "aws_sns_topic_subscription" "email" {
  count     = var.alert_email != "" ? 1 : 0
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = var.alert_email
}

resource "aws_cloudwatch_log_metric_filter" "auth_failures" {
  name           = "${var.project}-${var.environment}-auth-failures"
  log_group_name = var.api_log_group_name
  pattern        = "{ $.event = \"auth_login_failed\" }"

  metric_transformation {
    name      = "AuthLoginFailures"
    namespace = "CodeCrush/${var.environment}"
    value     = "1"
  }
}

resource "aws_cloudwatch_log_metric_filter" "security_signals" {
  name           = "${var.project}-${var.environment}-security-signals"
  log_group_name = var.api_log_group_name
  pattern        = "{ $.securitySignal IS TRUE }"

  metric_transformation {
    name      = "SecuritySignals"
    namespace = "CodeCrush/${var.environment}"
    value     = "1"
  }
}

resource "aws_cloudwatch_log_metric_filter" "worker_failures" {
  name           = "${var.project}-${var.environment}-worker-failures"
  log_group_name = var.worker_log_group_name
  pattern        = "{ $.event = \"worker_cycle_failed\" }"

  metric_transformation {
    name      = "WorkerCycleFailures"
    namespace = "CodeCrush/${var.environment}"
    value     = "1"
  }
}

resource "aws_cloudwatch_metric_alarm" "alb_5xx" {
  count               = var.alb_arn_suffix != "" ? 1 : 0
  alarm_name          = "${var.project}-${var.environment}-alb-5xx"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 2
  metric_name         = "HTTPCode_Target_5XX_Count"
  namespace           = "AWS/ApplicationELB"
  period              = 60
  statistic           = "Sum"
  threshold           = 5
  treat_missing_data  = "notBreaching"
  dimensions          = { LoadBalancer = var.alb_arn_suffix }
  alarm_actions       = [aws_sns_topic.alerts.arn]
  tags                = var.tags
}

resource "aws_cloudwatch_metric_alarm" "alb_latency_p95" {
  count               = var.alb_arn_suffix != "" ? 1 : 0
  alarm_name          = "${var.project}-${var.environment}-alb-p95-latency"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 3
  metric_name         = "TargetResponseTime"
  namespace           = "AWS/ApplicationELB"
  period              = 60
  extended_statistic  = "p95"
  threshold           = 0.5
  treat_missing_data  = "notBreaching"
  dimensions          = { LoadBalancer = var.alb_arn_suffix }
  alarm_actions       = [aws_sns_topic.alerts.arn]
  tags                = var.tags
}

resource "aws_cloudwatch_metric_alarm" "rds_cpu" {
  count               = var.rds_instance_id != "" ? 1 : 0
  alarm_name          = "${var.project}-${var.environment}-rds-high-cpu"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 3
  metric_name         = "CPUUtilization"
  namespace           = "AWS/RDS"
  period              = 300
  statistic           = "Average"
  threshold           = 80
  dimensions          = { DBInstanceIdentifier = var.rds_instance_id }
  alarm_actions       = [aws_sns_topic.alerts.arn]
  tags                = var.tags
}

resource "aws_cloudwatch_metric_alarm" "worker_failure" {
  alarm_name          = "${var.project}-${var.environment}-worker-cycle-failure"
  comparison_operator = "GreaterThanOrEqualToThreshold"
  evaluation_periods  = 2
  metric_name         = "WorkerCycleFailures"
  namespace           = "CodeCrush/${var.environment}"
  period              = 300
  statistic           = "Sum"
  threshold           = 2
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
  tags                = var.tags
}

resource "aws_cloudwatch_metric_alarm" "auth_spike" {
  alarm_name          = "${var.project}-${var.environment}-auth-failure-spike"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 2
  metric_name         = "AuthLoginFailures"
  namespace           = "CodeCrush/${var.environment}"
  period              = 300
  statistic           = "Sum"
  threshold           = 50
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
  tags                = var.tags
}

resource "aws_cloudwatch_dashboard" "application" {
  dashboard_name = "${var.project}-${var.environment}-application"
  dashboard_body = jsonencode({
    widgets = [
      {
        type = "metric", x = 0, y = 0, width = 12, height = 6
        properties = {
          title  = "API Requests & 5XX Errors"
          region = var.aws_region
          metrics = [
            ["AWS/ApplicationELB", "RequestCount", "LoadBalancer", var.alb_arn_suffix],
            [".", "HTTPCode_Target_5XX_Count", ".", "."]
          ]
        }
      },
      {
        type = "metric", x = 12, y = 0, width = 12, height = 6
        properties = {
          title  = "API Target Latency & ECS CPU/Memory"
          region = var.aws_region
          metrics = [
            ["AWS/ApplicationELB", "TargetResponseTime", "LoadBalancer", var.alb_arn_suffix, { stat = "p95" }],
            ["AWS/ECS", "CPUUtilization", "ClusterName", var.ecs_cluster_name, "ServiceName", var.ecs_api_service_name],
            [".", "MemoryUtilization", ".", ".", ".", "."]
          ]
        }
      }
    ]
  })
}

resource "aws_cloudwatch_dashboard" "database" {
  dashboard_name = "${var.project}-${var.environment}-database"
  dashboard_body = jsonencode({
    widgets = [
      {
        type = "metric", x = 0, y = 0, width = 24, height = 6
        properties = {
          title  = "RDS Connections, CPU & Free Storage"
          region = var.aws_region
          metrics = [
            ["AWS/RDS", "DatabaseConnections", "DBInstanceIdentifier", var.rds_instance_id],
            [".", "CPUUtilization", ".", "."],
            [".", "FreeStorageSpace", ".", "."]
          ]
        }
      }
    ]
  })
}

resource "aws_cloudwatch_dashboard" "game" {
  dashboard_name = "${var.project}-${var.environment}-game"
  dashboard_body = jsonencode({
    widgets = [
      {
        type = "log", x = 0, y = 0, width = 24, height = 6
        properties = {
          title  = "Worker & Gamification Operational Activity"
          region = var.aws_region
          query  = "SOURCE '${var.worker_log_group_name}' | fields @timestamp, @message | sort @timestamp desc | limit 50"
        }
      }
    ]
  })
}

resource "aws_cloudwatch_dashboard" "security" {
  dashboard_name = "${var.project}-${var.environment}-security"
  dashboard_body = jsonencode({
    widgets = [
      {
        type = "metric", x = 0, y = 0, width = 12, height = 6
        properties = {
          title  = "Auth Failures & 401/403/429 Security Signals"
          region = var.aws_region
          metrics = [
            ["CodeCrush/${var.environment}", "AuthLoginFailures"],
            ["CodeCrush/${var.environment}", "SecuritySignals"]
          ]
        }
      },
      {
        type = "log", x = 12, y = 0, width = 12, height = 6
        properties = {
          title  = "Recent Auth & Moderation Security Events"
          region = var.aws_region
          query  = "SOURCE '${var.api_log_group_name}' | filter securitySignal = 1 or event like /auth_|ADMIN_/ | sort @timestamp desc | limit 50"
        }
      }
    ]
  })
}

resource "aws_budgets_budget" "monthly" {
  name         = "${var.project}-${var.environment}-monthly-budget"
  budget_type  = "COST"
  limit_amount = var.monthly_budget_limit_usd
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  cost_filter {
    name   = "TagKeyValue"
    values = ["Environment$${var.environment}"]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_sns_topic_arns  = [aws_sns_topic.alerts.arn]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_sns_topic_arns  = [aws_sns_topic.alerts.arn]
  }
}
