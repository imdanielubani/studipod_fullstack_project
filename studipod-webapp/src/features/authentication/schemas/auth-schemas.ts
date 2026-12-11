import { z } from 'zod';

import { meetsPasswordRules } from '../lib/password';

/**
 * Form schemas. Messages are translation keys under "Auth" and are resolved in the forms,
 * so the schemas stay free of copy.
 */
const email = z
  .string()
  .trim()
  .min(1, 'Common.emailRequired')
  .pipe(z.email({ error: 'Common.emailInvalid' }));

export const signUpSchema = z.object({
  firstName: z.string().trim().min(1, 'SignUp.firstNameRequired').max(100),
  lastName: z.string().trim().min(1, 'SignUp.lastNameRequired').max(100),
  email,
  password: z
    .string()
    .min(1, 'Common.newPasswordRequired')
    .refine(meetsPasswordRules, 'password-rules'),
  acceptedTerms: z.boolean().refine((value) => value, 'SignUp.termsRequired'),
});
export type SignUpValues = z.infer<typeof signUpSchema>;

export const logInSchema = z.object({
  email,
  password: z.string().min(1, 'Common.passwordRequired'),
  remember: z.boolean(),
});
export type LogInValues = z.infer<typeof logInSchema>;

export const forgotPasswordSchema = z.object({ email });
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(1, 'Common.newPasswordRequired')
      .refine(meetsPasswordRules, 'password-rules'),
    confirmPassword: z.string(),
    logOutOtherDevices: z.boolean(),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: 'Reset.mismatch',
    path: ['confirmPassword'],
  });
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

export const DELETE_CONFIRMATION_WORD = 'DELETE';
