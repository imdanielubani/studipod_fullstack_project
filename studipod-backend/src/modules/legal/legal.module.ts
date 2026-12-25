import { Module } from '@nestjs/common';
import { AdminModule } from '../admin/admin.module';
import { AuthenticationModule } from '../authentication/authentication.module';
import { EmailModule } from '../email/email.module';
import { AdminLegalController } from './admin-legal.controller';
import { AdminLegalService } from './admin-legal.service';
import { LegalChallengesService } from './legal-challenges.service';
import { LegalController } from './legal.controller';
import { LegalDocumentsService } from './legal-documents.service';
import { LegalSeedSync } from './legal-seed.sync';

/**
 * Legal documents: what everyone reads (`/legal`) and Admin & Security › Legal documents
 * (`/admin/legal`), where drafts are edited and published with an emailed code.
 */
@Module({
  imports: [AuthenticationModule, AdminModule, EmailModule],
  controllers: [LegalController, AdminLegalController],
  providers: [LegalDocumentsService, AdminLegalService, LegalChallengesService, LegalSeedSync],
  exports: [LegalSeedSync],
})
export class LegalModule {}
