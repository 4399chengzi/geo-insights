import { IsString, Length } from 'class-validator';
import type { AppAnalyticsTrackRequest } from '@shared/api.interface';

export class TrackPageVisitDto implements AppAnalyticsTrackRequest {
  @IsString()
  @Length(1, 255)
  page!: string;
}
