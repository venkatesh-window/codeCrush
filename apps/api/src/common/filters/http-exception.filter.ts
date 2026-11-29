import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

interface ErrorPayload {
  statusCode: number;
  error: string;
  message: string | string[];
  path: string;
  requestId?: string;
  timestamp: string;
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { requestId?: string }>();
    const pathOnly = (request.originalUrl || request.url || '/').split('?')[0] ?? '/';
    const requestId = request.requestId;

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let error = 'Internal Server Error';
    let message: string | string[] = 'An unexpected error occurred.';

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
        error = exception.name;
      } else if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const resObj = exceptionResponse as Record<string, unknown>;
        if (typeof resObj['error'] === 'string') {
          error = resObj['error'];
        } else {
          error = exception.name;
        }
        if (typeof resObj['message'] === 'string' || Array.isArray(resObj['message'])) {
          message = resObj['message'] as string | string[];
        }
      }
    } else if (exception instanceof Error) {
      const sanitizedMsg = exception.message.replace(
        /(postgresql|postgres|mongodb(?:\+srv)?):\/\/[^\s]+/gi,
        '[REDACTED_URI]',
      );
      this.logger.error(
        JSON.stringify({
          event: 'unhandled_http_error',
          requestId: requestId ?? null,
          method: request.method,
          path: pathOnly,
          message: sanitizedMsg,
        }),
      );
      if (process.env['NODE_ENV'] !== 'production') {
        message = sanitizedMsg;
      }
    }

    const payload: ErrorPayload = {
      statusCode,
      error,
      message,
      path: pathOnly,
      ...(requestId ? { requestId } : {}),
      timestamp: new Date().toISOString(),
    };

    response.status(statusCode).json(payload);
  }
}
