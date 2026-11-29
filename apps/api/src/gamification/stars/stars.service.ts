import { Injectable } from '@nestjs/common';
import { computeStarsForCompletionCount, type GamificationConfigSummary } from '@codecrush/shared';

@Injectable()
export class StarsService {
  computeStars(completedCount: number, config?: GamificationConfigSummary): number {
    return computeStarsForCompletionCount(completedCount, config?.starThresholds);
  }
}
