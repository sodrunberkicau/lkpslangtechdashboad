import { describe, expect, it, vi } from 'vitest';
import type { ClassEnrollment, EnrollmentScheduleSession } from './types';
import {
  syncEnrollmentScheduleSessions,
  type ScheduleCalendarSyncDeps,
} from './schedule-calendar-sync';

function makeSession(overrides: Partial<EnrollmentScheduleSession> = {}): EnrollmentScheduleSession {
  return {
    id: 'session-1',
    sessionNumber: 1,
    title: 'Session 1',
    startsAt: '2026-12-01T02:00:00.000Z',
    endsAt: '2026-12-01T03:00:00.000Z',
    timezone: 'Asia/Jakarta',
    teacherId: 'teacher-1',
    teacherName: 'Budi Santoso',
    locationType: 'online',
    locationLabel: 'Zoom',
    meetingUrl: 'https://zoom.us/j/123456',
    status: 'scheduled',
    notes: 'Materi perkenalan',
    ...overrides,
  };
}

function makeEnrollment(sessions: EnrollmentScheduleSession[]): ClassEnrollment {
  return {
    id: 'enr-1',
    uid: 'student-1',
    classId: 'class-1',
    classSlug: 'mandarin-basic',
    status: 'confirmed',
    reason: '',
    studentSnapshot: {
      uid: 'student-1',
      fullName: 'Siti Aminah',
      email: 'siti@example.com',
      phoneNumber: '08123456789',
    },
    classSnapshot: {
      id: 'class-1',
      slug: 'mandarin-basic',
      name: { id: 'Mandarin Basic', en: 'Mandarin Basic', zh: '' },
      displayName: 'Mandarin Basic',
      type: 'private',
      level: 'Beginner',
      price: 500000,
      discountPrice: null,
      selectedPrice: 500000,
      totalSessions: sessions.length,
      sessionDurationMinutes: 60,
    },
    payment: {
      method: 'manual',
      status: 'paid',
      amount: 500000,
      currency: 'IDR',
      manual: {
        bankName: 'BSI',
        accountNumber: '123',
        accountHolderName: 'PT SLANG TECH INDONESIA',
        proofUrl: 'https://example.com/proof.png',
        proofFileName: 'proof.png',
        proofContentType: 'image/png',
        proofSize: 1024,
        uploadedAt: '2026-11-26T00:00:00.000Z',
        uploadResponse: '',
      },
      gateway: null,
    },
    schedule: {
      status: 'assigned',
      timezone: 'Asia/Jakarta',
      sessions,
    },
    createdAt: '2026-11-26T00:00:00.000Z',
    updatedAt: '2026-11-26T00:00:00.000Z',
  };
}

function makeDeps(overrides: Partial<ScheduleCalendarSyncDeps> = {}): ScheduleCalendarSyncDeps {
  return {
    isConfigured: () => true,
    resolveTeacherEmail: vi.fn(async () => ({
      email: 'budi.guru@gmail.com',
      displayName: 'Budi Santoso',
    })),
    syncEvent: vi.fn(async ({ eventId, cancelled }) => ({
      eventId: cancelled ? undefined : (eventId || 'gcal-event-1'),
      htmlLink: cancelled ? undefined : 'https://calendar.google.com/event?eid=123',
      cancelled: Boolean(cancelled),
    })),
    saveSessions: vi.fn(async (enrollmentId, sessions) => ({
      ...makeEnrollment(sessions),
      id: enrollmentId,
    })),
    ...overrides,
  };
}

describe('syncEnrollmentScheduleToGoogleCalendar', () => {
  it('sends event invite to assigned teacher email and persists calendar metadata', async () => {
    const enrollment = makeEnrollment([makeSession()]);
    const deps = makeDeps();

    const result = await syncEnrollmentScheduleSessions(enrollment, deps);

    expect(result.syncedCount).toBe(1);
    expect(result.warnings).toEqual([]);
    expect(deps.syncEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        summary: 'Mandarin Basic - Session 1 (Siti Aminah)',
        location: 'https://zoom.us/j/123456',
        attendees: [{ email: 'budi.guru@gmail.com', displayName: 'Budi Santoso' }],
        cancelled: false,
      }),
    );
    expect(result.enrollment.schedule?.sessions[0]?.googleCalendarEventId).toBe('gcal-event-1');
    expect(result.enrollment.schedule?.sessions[0]?.googleCalendarHtmlLink).toBe(
      'https://calendar.google.com/event?eid=123',
    );
  });

  it('skips session and adds warning when teacher email is missing', async () => {
    const enrollment = makeEnrollment([makeSession()]);
    const deps = makeDeps({
      resolveTeacherEmail: vi.fn(async () => ({ email: '', displayName: 'Budi Santoso' })),
    });

    const result = await syncEnrollmentScheduleSessions(enrollment, deps);

    expect(result.syncedCount).toBe(0);
    expect(result.skippedCount).toBe(1);
    expect(result.warnings).toHaveLength(1);
    expect(deps.syncEvent).not.toHaveBeenCalled();
    expect(deps.saveSessions).not.toHaveBeenCalled();
  });

  it('cancels existing Google Calendar event when session status is cancelled', async () => {
    const enrollment = makeEnrollment([
      makeSession({ id: 'session-1', status: 'cancelled', googleCalendarEventId: 'gcal-old-1' }),
      makeSession({ id: 'session-2', sessionNumber: 2, title: 'Session 2' }),
    ]);
    const deps = makeDeps();

    const result = await syncEnrollmentScheduleSessions(
      enrollment,
      deps,
      { sessionIds: ['session-1'] },
    );

    expect(result.cancelledCount).toBe(1);
    expect(result.syncedCount).toBe(0);
    expect(deps.syncEvent).toHaveBeenCalledTimes(1);
    expect(deps.syncEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventId: 'gcal-old-1',
        cancelled: true,
      }),
    );
    expect(result.enrollment.schedule?.sessions[0]?.googleCalendarEventId).toBeUndefined();
  });
});
