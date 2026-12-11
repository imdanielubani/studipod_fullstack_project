import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  registerDecorator,
  ValidateIf,
  ValidateNested,
  type ValidationOptions,
} from 'class-validator';
import { SOCIAL_PLATFORMS, type SocialPlatform } from '../../../email/templates/brand';
import { FIELD_LIMITS } from '../../../email/content/template-definition';
import { EMAIL_BRANDING_RULES as RULES, MAX_TEMPLATE_FIELDS } from '../admin-emails.constants';

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;
const lower = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

/** An object of short strings: { fieldKey: text }. The template decides which keys exist. */
export function isWordingRecord(value: unknown): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const entries = Object.entries(value);
  return (
    entries.length <= MAX_TEMPLATE_FIELDS &&
    entries.every(
      ([key, text]) =>
        /^[A-Za-z][A-Za-z0-9]{0,40}$/.test(key) &&
        typeof text === 'string' &&
        text.length <= FIELD_LIMITS.text,
    )
  );
}

function IsWordingRecord(options?: ValidationOptions): PropertyDecorator {
  return (target, propertyName) => {
    registerDecorator({
      name: 'isWordingRecord',
      target: target.constructor,
      propertyName: String(propertyName),
      ...(options ? { options } : {}),
      validator: { validate: isWordingRecord },
    });
  };
}

const FIELDS_DOC = {
  type: 'object',
  additionalProperties: { type: 'string' },
  example: { subject: '{{code}} is your StudiPod verification code', heading: 'Verify your email' },
  description:
    'Field key → text, as listed in the template’s `fields`. Placeholders are written `{{name}}` with the template’s `variables`. Fields left out keep their saved or default text.',
} as const;

export class SaveEmailTemplateDto {
  @ApiProperty(FIELDS_DOC)
  @IsWordingRecord()
  fields!: Record<string, string>;
}

export class SendTestEmailDto {
  @ApiPropertyOptional({
    ...FIELDS_DOC,
    description: 'Unsaved wording to try. Without it, the saved email is sent.',
  })
  @IsOptional()
  @IsWordingRecord()
  fields?: Record<string, string>;
}

export class EmailColorsDto {
  @ApiProperty({ example: '#2563eb', description: 'Behind the card.' })
  @Transform(lower)
  @Matches(RULES.colorPattern)
  page!: string;

  @ApiProperty({ example: '#ffffff', description: 'The logo bar.' })
  @Transform(lower)
  @Matches(RULES.colorPattern)
  header!: string;

  @ApiProperty({ example: '#eff6ff', description: 'Behind the label and heading.' })
  @Transform(lower)
  @Matches(RULES.colorPattern)
  banner!: string;

  @ApiProperty({ example: '#2563eb', description: 'Buttons, links, the code box and the label.' })
  @Transform(lower)
  @Matches(RULES.colorPattern)
  accent!: string;

  @ApiProperty({ example: '#172554', description: 'The footer.' })
  @Transform(lower)
  @Matches(RULES.colorPattern)
  footer!: string;
}

export class EmailContactDto {
  @ApiProperty({ example: 'Need help?', maxLength: RULES.headingMaxLength })
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.headingMaxLength)
  heading!: string;

  @ApiProperty({ example: 'support@studipod.com', description: 'Empty hides it.' })
  @Transform(lower)
  @IsString()
  @MaxLength(RULES.supportEmailMaxLength)
  @ValidateIf((dto: EmailContactDto) => dto.supportEmail !== '')
  @IsEmail()
  supportEmail!: string;

  @ApiProperty({ example: 'Contact Center', maxLength: RULES.phoneLabelMaxLength })
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.phoneLabelMaxLength)
  phoneLabel!: string;

  @ApiProperty({ example: '02013303366', description: 'Empty hides it.' })
  @Transform(trim)
  @IsString()
  @ValidateIf((dto: EmailContactDto) => dto.phone !== '')
  @Matches(RULES.phonePattern)
  phone!: string;

  @ApiProperty({
    example: 'Contact support',
    maxLength: RULES.buttonLabelMaxLength,
    description: 'Empty hides the button.',
  })
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.buttonLabelMaxLength)
  buttonLabel!: string;

  @ApiProperty({
    example: 'https://app.studipod.com/help/contact',
    description: 'https://, http://, mailto: or tel:. Required when there is a button label.',
  })
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.urlMaxLength)
  @ValidateIf((dto: EmailContactDto) => dto.buttonLabel !== '' || dto.buttonUrl !== '')
  @Matches(RULES.buttonUrlPattern)
  buttonUrl!: string;
}

export class EmailSocialLinkDto {
  @ApiProperty({ enum: SOCIAL_PLATFORMS, example: 'instagram' })
  @IsIn(SOCIAL_PLATFORMS)
  platform!: SocialPlatform;

  @ApiProperty({ example: 'https://www.instagram.com/studipod' })
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.urlMaxLength)
  @Matches(RULES.socialUrlPattern)
  url!: string;
}

export class SaveEmailBrandingDto {
  @ApiProperty({ type: EmailColorsDto })
  @ValidateNested()
  @Type(() => EmailColorsDto)
  colors!: EmailColorsDto;

  @ApiProperty({ example: true })
  @IsBoolean()
  showBanner!: boolean;

  @ApiProperty({ type: EmailContactDto })
  @ValidateNested()
  @Type(() => EmailContactDto)
  contact!: EmailContactDto;

  @ApiProperty({
    type: [EmailSocialLinkDto],
    description: `Up to ${RULES.maxSocials}, one per platform, in the order shown.`,
  })
  @IsArray()
  @ArrayMaxSize(RULES.maxSocials)
  @ValidateNested({ each: true })
  @Type(() => EmailSocialLinkDto)
  socials!: EmailSocialLinkDto[];

  @ApiProperty({ example: 'StudiPod, Lagos, Nigeria', maxLength: RULES.footerTextMaxLength })
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.footerTextMaxLength)
  footerText!: string;
}

export class PreviewEmailDto extends SendTestEmailDto {
  @ApiPropertyOptional({
    type: SaveEmailBrandingDto,
    description: 'Unsaved branding to try. Without it, the saved branding is used.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => SaveEmailBrandingDto)
  branding?: SaveEmailBrandingDto;
}
