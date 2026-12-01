import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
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
      const prismaCode =
        exception instanceof Prisma.PrismaClientKnownRequestError ? exception.code : undefined;

      this.logger.error(
        JSON.stringify({
          event: 'unhandled_http_error',
          requestId: requestId ?? null,
          method: request.method,
          path: pathOnly,
          ...(prismaCode ? { prismaCode } : {}),
          message: sanitizedMsg,
        }),
      );

      if (prismaCode === 'P2028' || prismaCode === 'P2024') {
        statusCode = HttpStatus.SERVICE_UNAVAILABLE;
        error = 'Service Unavailable';
        message = 'The database took too long to save your progress. Please try again.';
      } else if (prismaCode === 'P1001' || prismaCode === 'P1008' || prismaCode === 'P1017') {
        statusCode = HttpStatus.SERVICE_UNAVAILABLE;
        error = 'Service Unavailable';
        message = 'Database connection is temporarily unavailable. Please try again shortly.';
      } else if (prismaCode === 'P2002') {
        statusCode = HttpStatus.CONFLICT;
        error = 'Conflict';
        message = 'This record was already saved. Refresh your view and try again.';
      } else if (prismaCode) {
        message = `Database error (${prismaCode}) occurred while processing your request.`;
      } else if (process.env['NODE_ENV'] !== 'production') {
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
