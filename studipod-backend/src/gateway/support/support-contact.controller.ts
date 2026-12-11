import { Controller, Get, HttpStatus, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { ApiDataResponse, ApiErrorResponses } from '../../common/swagger/api-docs';
import { EmailContentService } from '../../modules/email/email-content.service';
import { CandidateAuthGuard } from '../candidate-auth/candidate-auth.guard';
import { SUPPORT_DOC_ERRORS as E } from './support.docs';

export interface SupportContactView {
  supportEmail: string;
  phoneLabel: string;
  phone: string;
}

class SupportContactDoc {
  @ApiProperty({ example: 'support@studipod.com', description: 'Empty when hidden.' })
  supportEmail!: string;
  @ApiProperty({ example: 'Contact Center' }) phoneLabel!: string;
  @ApiProperty({ example: '02013303366', description: 'Empty when hidden.' }) phone!: string;
}

/**
 * Help › Contact support: the support address and Contact Center number, the same
 * ones candidate emails show. Administrators change them in Settings › Email
 * templates › Branding (candidates).
 */
@ApiTags('Support')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'support/contact', version: '1' })
@UseGuards(CandidateAuthGuard)
export class SupportContactController {
  constructor(private readonly content: EmailContentService) {}

  @Get()
  @ApiOperation({
    summary: 'Support contact details',
    description:
      'The support email and Contact Center phone number shown in candidate emails. Changes made on the admin dashboard show here within a minute.',
  })
  @ApiDataResponse(HttpStatus.OK, SupportContactDoc, 'The contact details.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  async contact(): Promise<SupportContactView> {
    const { contact } = await this.content.settings('candidate');
    return {
      supportEmail: contact.supportEmail,
      phoneLabel: contact.phoneLabel,
      phone: contact.phone,
    };
  }
}
