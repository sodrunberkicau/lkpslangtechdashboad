import { describe, expect, it } from 'vitest';
import type { ClassEnrollment } from '@/lib/dashboard/types';
import {
  getEffectiveScheduleStatus,
  getScheduleStatusLabel,
  getScheduleStatusTone,
} from './utils';

function makeEnrollment(
  overrides: Partial<Pick<ClassEnrollment, 'status' | 'payment' | 'schedule'>>,
): Pick<ClassEnrollment, 'status' | 'payment' | 'schedule'> {
  return {
    status: 'waiting_payment_confirmation',
    payment: {
      method: 'manual',
      status: 'waiting_confirmation',
      amount: 100000,
      currency: 'IDR',
      manual: {
        bankName: 'BSI',
        accountNumber: '123',
        accountHolderName: 'PT SLANG TECH INDONESIA',
        proofUrl: 'https://example.com/proof.png',
        proofFileName: 'proof.png',
        proofContentType: 'image/png',
        proofSize: 1024,
        uploadedAt: '2026-11-22T00:00:00.000Z',
        uploadResponse: '',
      },
      gateway: null,
    },
    schedule: null,
    ...overrides,
  };
}

describe('getEffectiveScheduleStatus', () => {
  it('returns rejected when enrollment is cancelled and payment failed', () => {
    const enrollment = makeEnrollment({
      status: 'cancelled',
      payment: {
        ...makeEnrollment({}).payment,
        method: 'manual',
        status: 'failed',
      } as ClassEnrollment['payment'],
      schedule: null,
    });

    const effective = getEffectiveScheduleStatus(enrollment);
    expect(effective).toBe('rejected');
    expect(getScheduleStatusLabel(effective)).toBe('Ditolak');
    expect(getScheduleStatusTone(effective)).toBe('red');
  });

  it('keeps null when waiting payment confirmation without schedule', () => {
    const enrollment = makeEnrollment({});
    const effective = getEffectiveScheduleStatus(enrollment);
    expect(effective).toBeNull();
    expect(getScheduleStatusLabel(effective)).toBe('Belum Diatur');
    expect(getScheduleStatusTone(effective)).toBe('gray');
  });

  it('keeps existing schedule status when payment is paid and confirmed', () => {
    const enrollment = makeEnrollment({
      status: 'confirmed',
      payment: {
        ...makeEnrollment({}).payment,
        method: 'manual',
        status: 'paid',
      } as ClassEnrollment['payment'],
      schedule: {
        status: 'pending_admin_assignment',
        timezone: 'Asia/Jakarta',
        sessions: [],
      },
    });

    const effective = getEffectiveScheduleStatus(enrollment);
    expect(effective).toBe('pending_admin_assignment');
    expect(getScheduleStatusLabel(effective)).toBe('Belum Diatur');
  });
});
