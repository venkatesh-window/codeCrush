import { Controller, Get, Inject, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { HealthService } from './health.service';

@SkipThrottle({ default: true, auth: true })
@Controller({
  path: 'health',
  version: '1',
})
export class HealthController {
  constructor(@Inject(HealthService) private readonly healthService: HealthService) {}

  @Get()
  async check(@Res() res: Response): Promise<void> {
    const { httpStatus, body } = await this.healthService.getHealthStatus();
    res.status(httpStatus).json(body);
  }
}
