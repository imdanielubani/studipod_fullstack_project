import { Module } from '@nestjs/common';
import { MatchingPoolService } from './matching-pool.service';
import { MatchingSettingsService } from './matching-settings.service';

/** Match scores, the matching rules and who may be matched; used by Find partners and the admin Matching pages. */
@Module({
  providers: [MatchingSettingsService, MatchingPoolService],
  exports: [MatchingSettingsService, MatchingPoolService],
})
export class MatchingModule {}
