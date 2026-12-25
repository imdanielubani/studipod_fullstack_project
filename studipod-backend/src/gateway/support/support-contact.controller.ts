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

export interface PublicSupportContactView {
  supportEmail: string;
}

class PublicSupportContactDoc {
  @ApiProperty({ example: 'support@studipod.com', description: 'Empty when hidden.' })
  supportEmail!: string;
}

/**
 * The support address for people who aren't signed in (Log in, Sign up and How it works
 * link to it). The same address candidate emails show; the phone number stays for
 * signed-in candidates.
 */
@ApiTags('Support')
@Controller({ path: 'support/contact/public', version: '1' })
export class PublicSupportContactController {
  constructor(private readonly content: EmailContentService) {}

  @Get()
  @ApiOperation({
    summary: 'Support email for visitors',
    description:
      'The support email shown in candidate emails, for pages anyone can open. No sign-in needed.',
  })
  @ApiDataResponse(HttpStatus.OK, PublicSupportContactDoc, 'The support email.')
  @ApiErrorResponses(E.rateLimited)
  async contact(): Promise<PublicSupportContactView> {
    const { contact } = await this.content.settings('candidate');
    return { supportEmail: contact.supportEmail };
  }
}
