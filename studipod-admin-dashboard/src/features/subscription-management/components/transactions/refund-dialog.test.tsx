import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';
import { ApiError } from '@/services/http/api-error';

import type * as ApiModule from '../../api';
import type { BillingApi, BillingChallenge, PaymentDetail } from '../../api/contract';
import { refundAmountProblem, RefundDialog } from './refund-dialog';

let api: Partial<BillingApi>;
vi.mock('../../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadBillingApi: () => Promise.resolve(api),
}));

const PAYMENT: PaymentDetail = {
  id: 'pay_1',
  user: { id: 'usr_1', fullName: 'Amara Okafor', email: 'amara@example.com', photoUrl: null },
  amountCents: 999,
  amountRefundedCents: 0,
  refundableCents: 999,
  currency: 'usd',
  status: 'succeeded',
  failureMessage: null,
  cardBrand: 'visa',
  cardLast4: '4242',
  occurredAt: '2026-12-01T10:00:00.000Z',
  stripePaymentIntentId: 'pi_1',
  invoice: null,
  subscriptionId: 'sub_1',
  planName: 'Plus',
  refunds: [],
};

const CHALLENGE: BillingChallenge = {
  challengeId: 'chl_1',
  maskedEmail: 'a•••@studipod.com',
  codeExpiresAt: '2099-01-01T00:10:00.000Z',
  resendAvailableAt: '2099-01-01T00:01:00.000Z',
};

function openDialog() {
  const onClose = vi.fn();
  renderWithQueries(<RefundDialog payment={PAYMENT} onClose={onClose} />);
  return { dialog: screen.getByRole('dialog'), onClose };
}

function enterCode(dialog: HTMLElement) {
  within(dialog)
    .getAllByRole('textbox')
    .forEach((input, index) => fireEvent.change(input, { target: { value: String(index + 1) } }));
}

beforeEach(() => {
  signInWith(['billing.view', 'billing.manage']);
  api = {
    startRefund: vi.fn().mockResolvedValue(CHALLENGE),
    confirmChallenge: vi.fn().mockResolvedValue({
      ...PAYMENT,
      amountRefundedCents: 500,
      refundableCents: 499,
      refunds: [
        {
          id: 're_1',
          amountCents: 500,
          status: 'succeeded',
          reason: 'Charged twice',
          administratorName: 'Ngozi Bello',
          createdAt: '2026-12-02T10:00:00.000Z',
        },
      ],
    }),
    resendChallenge: vi.fn().mockResolvedValue(CHALLENGE),
  };
});

describe('refundAmountProblem', () => {
  it('checks the partial amount against what can be refunded', () => {
    expect(refundAmountProblem('', 999)).toBe('Enter the amount to refund.');
    expect(refundAmountProblem('five', 999)).toBe('Enter an amount in dollars, for example 4.99.');
    expect(refundAmountProblem('0', 999)).toBe('Enter an amount of at least $0.01.');
    expect(refundAmountProblem('10', 999)).toBe('You can refund up to $9.99.');
    expect(refundAmountProblem('9.99', 999)).toBeNull();
    expect(refundAmountProblem('$5', 999)).toBeNull();
  });
});

describe('RefundDialog', () => {
  it('needs a reason, and a valid amount for a partial refund', async () => {
    const { dialog } = openDialog();
    fireEvent.click(within(dialog).getByRole('radio', { name: /Partial refund/ }));
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Amount to refund/ }), {
      target: { value: '12' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(await within(dialog).findByText('You can refund up to $9.99.')).toBeTruthy();
    expect(within(dialog).getByText('Enter a reason of at least 3 characters.')).toBeTruthy();
    expect(api.startRefund).not.toHaveBeenCalled();
  });

  it('sends a partial refund in cents, then refunds once the emailed code is confirmed', async () => {
    openDialog();
    const form = screen.getByRole('dialog');
    fireEvent.click(within(form).getByRole('radio', { name: /Partial refund/ }));
    fireEvent.change(within(form).getByRole('textbox', { name: /Amount to refund/ }), {
      target: { value: '5' },
    });
    fireEvent.change(within(form).getByRole('textbox', { name: /Reason/ }), {
      target: { value: 'Charged twice' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Continue' }));

    await waitFor(() =>
      expect(api.startRefund).toHaveBeenCalledWith('pay_1', {
        amountCents: 500,
        reason: 'Charged twice',
      }),
    );
    expect(await screen.findByText('Enter the code we emailed you')).toBeTruthy();
    const codeDialog = screen.getByRole('dialog');
    expect(within(codeDialog).getByText(/refunding \$5 to Amara Okafor/)).toBeTruthy();
    enterCode(codeDialog);
    fireEvent.click(within(codeDialog).getByRole('button', { name: 'Refund $5' }));

    await waitFor(() => expect(api.confirmChallenge).toHaveBeenCalledWith('chl_1', '123456'));
    expect(await screen.findByText('$5 refunded to Amara Okafor')).toBeTruthy();
    expect(screen.getByText('Still refundable: $4.99')).toBeTruthy();
  });

  it('refunds everything that is left by default', async () => {
    const { dialog } = openDialog();
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Reason/ }), {
      target: { value: 'Asked for a refund' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await waitFor(() =>
      expect(api.startRefund).toHaveBeenCalledWith('pay_1', {
        amountCents: 999,
        reason: 'Asked for a refund',
      }),
    );
  });

  it('lowers the maximum when Stripe says less can be refunded', async () => {
    api.startRefund = vi.fn().mockRejectedValue(
      new ApiError({
        code: 'billing.refund_too_large',
        status: 422,
        message: 'Too large',
        meta: { refundableCents: 300 },
      }),
    );
    const { dialog } = openDialog();
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Reason/ }), {
      target: { value: 'Asked for a refund' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(await within(dialog).findByText('Only $3 can be refunded now.')).toBeTruthy();
  });
});
