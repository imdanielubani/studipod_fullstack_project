import { ApiProperty } from '@nestjs/swagger';
import { EMAIL_AUDIENCES, SOCIAL_PLATFORMS } from '../../../email/templates/brand';

// Swagger shapes of the Settings › Email templates responses.

export class EmailTemplateSummaryDoc {
  @ApiProperty({ example: 'candidate.verify-email' }) key!: string;
  @ApiProperty({
    enum: EMAIL_AUDIENCES,
    example: 'candidate',
    description: '`candidate`: webapp users. `staff`: admin dashboard users.',
  })
  audience!: string;
  @ApiProperty({ example: 'Sign-up and sign-in' }) group!: string;
  @ApiProperty({ example: 'Verify email' }) name!: string;
  @ApiProperty({
    example: 'Sent when someone signs up with email, and when they ask for a new code.',
  })
  description!: string;
  @ApiProperty({ example: false, description: 'Some wording differs from the default.' })
  customised!: boolean;
  @ApiProperty({ format: 'date-time', nullable: true, type: String }) updatedAt!: string | null;
  @ApiProperty({ example: 'Daniel Ubani', nullable: true, type: String })
  updatedBy!: string | null;
}

class EmailVariableDoc {
  @ApiProperty({ example: 'firstName', description: 'Written {{firstName}} in the wording.' })
  name!: string;
  @ApiProperty({ example: 'First name' }) label!: string;
  @ApiProperty({ example: 'Chiamaka', description: 'Used in previews and test emails.' })
  sample!: string;
}

class EmailFieldDoc {
  @ApiProperty({ example: 'subject' }) key!: string;
  @ApiProperty({ example: 'Subject' }) label!: string;
  @ApiProperty({ enum: ['line', 'text'], description: '`line`: one line. `text`: paragraphs.' })
  kind!: string;
  @ApiProperty({ example: true }) required!: boolean;
  @ApiProperty({ nullable: true, type: String, example: null }) hint!: string | null;
  @ApiProperty({ example: 200 }) maxLength!: number;
  @ApiProperty({ example: '{{code}} is your StudiPod verification code' }) value!: string;
  @ApiProperty({ example: '{{code}} is your StudiPod verification code' }) defaultValue!: string;
}

export class EmailTemplateDetailDoc extends EmailTemplateSummaryDoc {
  @ApiProperty({ type: [EmailVariableDoc] }) variables!: EmailVariableDoc[];
  @ApiProperty({ type: [EmailFieldDoc] }) fields!: EmailFieldDoc[];
}

export class RenderedEmailDoc {
  @ApiProperty({ example: '482913 is your StudiPod verification code' }) subject!: string;
  @ApiProperty({ example: 'Your StudiPod verification code is 482913' }) previewText!: string;
  @ApiProperty({ description: 'The full HTML. Show it in a sandboxed frame.' }) html!: string;
  @ApiProperty({ description: 'The plain-text version.' }) text!: string;
}

export class TestEmailSentDoc {
  @ApiProperty({ example: 'daniel.ubani@studipod.com' }) sentTo!: string;
}

class ColorsDoc {
  @ApiProperty({ example: '#2563eb' }) page!: string;
  @ApiProperty({ example: '#ffffff' }) header!: string;
  @ApiProperty({ example: '#eff6ff' }) banner!: string;
  @ApiProperty({ example: '#2563eb' }) accent!: string;
  @ApiProperty({ example: '#172554' }) footer!: string;
}

class ImageDoc {
  @ApiProperty({ example: 'https://admin.studipod.com/logos/studipod-logo.png' }) url!: string;
  @ApiProperty({ example: false, description: 'An uploaded image rather than the default.' })
  custom!: boolean;
}

class ContactDoc {
  @ApiProperty({ example: 'Need help?' }) heading!: string;
  @ApiProperty({ example: 'support@studipod.com' }) supportEmail!: string;
  @ApiProperty({ example: 'Contact Center' }) phoneLabel!: string;
  @ApiProperty({ example: '02013303366' }) phone!: string;
  @ApiProperty({ example: 'Contact support' }) buttonLabel!: string;
  @ApiProperty({ example: 'https://app.studipod.com/help/contact' }) buttonUrl!: string;
}

class SocialDoc {
  @ApiProperty({ enum: SOCIAL_PLATFORMS, example: 'instagram' }) platform!: string;
  @ApiProperty({ example: 'https://www.instagram.com/studipod' }) url!: string;
}

export class EmailBrandingDoc {
  @ApiProperty({ enum: EMAIL_AUDIENCES, example: 'candidate' }) audience!: string;
  @ApiProperty({ type: ColorsDoc }) colors!: ColorsDoc;
  @ApiProperty({ example: true }) showBanner!: boolean;
  @ApiProperty({ type: ImageDoc }) logo!: ImageDoc;
  @ApiProperty({ type: ImageDoc }) banner!: ImageDoc;
  @ApiProperty({ type: ContactDoc }) contact!: ContactDoc;
  @ApiProperty({ type: [SocialDoc] }) socials!: SocialDoc[];
  @ApiProperty({ example: '' }) footerText!: string;
  @ApiProperty({ example: false, description: 'Saved at least once (otherwise the defaults).' })
  customised!: boolean;
  @ApiProperty({ format: 'date-time', nullable: true, type: String }) updatedAt!: string | null;
  @ApiProperty({ example: 'Daniel Ubani', nullable: true, type: String })
  updatedBy!: string | null;
}
