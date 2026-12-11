import {
  DEFAULT_TIMEZONE,
  getClassDisplayName,
  getStudentDisplayName,
  getStudentEmail,
} from './utils';
import type { ClassEnrollment, EnrollmentScheduleSession } from './types';

export interface ScheduleCalendarSyncResult {
  enrollment: ClassEnrollment;
  syncedCount: number;
  cancelledCount: number;
  skippedCount: number;
  warnings: string[];
}

export interface ScheduleCalendarEventPayload {
  eventId?: string;
  summary: string;
  description: string;
  location?: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  attendees: Array<{ email: string; displayName?: string }>;
  cancelled?: boolean;
}

export interface ScheduleCalendarSyncDeps {
  resolveTeacherEmail: (teacherId: string) => Promise<{ email: string; displayName: string } | null>;
  syncEvent: (input: ScheduleCalendarEventPayload) => Promise<{ eventId?: string; htmlLink?: string; cancelled: boolean }>;
  saveSessions: (enrollmentId: string, sessions: EnrollmentScheduleSession[]) => Promise<ClassEnrollment>;
  isConfigured: () => boolean;
}

function isValidEmail(value: string | undefined): value is string {
  return Boolean(value && value !== '-' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()));
}

function buildEventLocation(session: EnrollmentScheduleSession): string {
  if (session.locationType === 'online') {
    return session.meetingUrl.trim() || session.locationLabel.trim();
  }

  return session.locationLabel.trim();
}

function buildEventDescription(enrollment: ClassEnrollment, session: EnrollmentScheduleSession): string {
  const studentName = getStudentDisplayName(enrollment);
  const studentEmail = getStudentEmail(enrollment);
  const studentPhone = enrollment.studentSnapshot.phoneNumber || '-';
  const className = getClassDisplayName(enrollment);

  const lines = [
    `Kelas: ${className}`,
    `Sesi: ${session.title} (#${session.sessionNumber})`,
    `Siswa: ${studentName}`,
    `Email Siswa: ${studentEmail}`,
    `No. HP Siswa: ${studentPhone}`,
    `Guru: ${session.teacherName || '-'}`,
    `Tipe Lokasi: ${session.locationType === 'online' ? 'Online' : 'Offline'}`,
    `Lokasi / Platform: ${session.locationLabel || '-'}`,
  ];

  if (session.locationType === 'online' && session.meetingUrl) {
    lines.push(`Meeting URL: ${session.meetingUrl}`);
  }

  if (session.notes) {
    lines.push('', `Catatan: ${session.notes}`);
  }

  return lines.join('\n');
}

/**
 * Syncs target enrollment schedule sessions to Google Calendar for each assigned teacher's email.
 */
export async function syncEnrollmentScheduleSessions(
  enrollment: ClassEnrollment,
  deps: ScheduleCalendarSyncDeps,
  options?: { sessionIds?: string[] },
): Promise<ScheduleCalendarSyncResult> {
  if (!enrollment.schedule || enrollment.schedule.sessions.length === 0) {
    throw new Error('Jadwal belum tersedia untuk dikirim ke Google Calendar.');
  }

  if (!deps.isConfigured()) {
    throw new Error(
      'Konfigurasi Google Calendar belum lengkap. Pastikan GOOGLE_CALENDAR_CLIENT_ID, GOOGLE_CALENDAR_CLIENT_SECRET, dan GOOGLE_CALENDAR_REFRESH_TOKEN sudah diisi di .env.',
    );
  }

  const targetSessionIdSet = options?.sessionIds?.length ? new Set(options.sessionIds) : null;
  const targetSessions = enrollment.schedule.sessions.filter(
    (session) => !targetSessionIdSet || targetSessionIdSet.has(session.id),
  );

  if (targetSessions.length === 0) {
    throw new Error('Tidak ada sesi yang dipilih untuk dikirim ke Google Calendar.');
  }

  const uniqueTeacherIds = Array.from(
    new Set(
      targetSessions
        .map((session) => session.teacherId?.trim())
        .filter((teacherId): teacherId is string => Boolean(teacherId)),
    ),
  );

  const teacherEntries = await Promise.all(
    uniqueTeacherIds.map(async (teacherId) => [teacherId, await deps.resolveTeacherEmail(teacherId)] as const),
  );
  const teacherMap = new Map(teacherEntries);

  const className = getClassDisplayName(enrollment);
  const studentName = getStudentDisplayName(enrollment);
  const warnings: string[] = [];
  let syncedCount = 0;
  let cancelledCount = 0;
  let skippedCount = 0;
  let hasSessionChanges = false;

  const updatedSessions: EnrollmentScheduleSession[] = [];

  for (const session of enrollment.schedule.sessions) {
    if (targetSessionIdSet && !targetSessionIdSet.has(session.id)) {
      updatedSessions.push(session);
      continue;
    }

    const isCancelled = session.status === 'cancelled';

    if (isCancelled && !session.googleCalendarEventId) {
      skippedCount += 1;
      updatedSessions.push(session);
      continue;
    }

    const teacherInfo = session.teacherId ? teacherMap.get(session.teacherId) ?? null : null;
    const teacherEmail = teacherInfo?.email?.trim();

    if (!isCancelled && !isValidEmail(teacherEmail)) {
      skippedCount += 1;
      warnings.push(
        session.teacherId
          ? `${session.title}: email guru (${session.teacherName || session.teacherId}) tidak ditemukan atau tidak valid`
          : `${session.title}: sesi belum terhubung ke Data Guru (teacherId kosong)`,
      );
      updatedSessions.push(session);
      continue;
    }

    const result = await deps.syncEvent({
      eventId: session.googleCalendarEventId,
      summary: `${className} - ${session.title} (${studentName})`,
      description: buildEventDescription(enrollment, session),
      location: buildEventLocation(session),
      startsAt: session.startsAt,
      endsAt: session.endsAt,
      timeZone: session.timezone || enrollment.schedule.timezone || DEFAULT_TIMEZONE,
      attendees: isValidEmail(teacherEmail)
        ? [{ email: teacherEmail, displayName: teacherInfo?.displayName || session.teacherName }]
        : [],
      cancelled: isCancelled,
    });

    hasSessionChanges = true;
    const syncedAt = new Date().toISOString();

    if (result.cancelled) {
      cancelledCount += 1;
      updatedSessions.push({
        ...session,
        googleCalendarEventId: undefined,
        googleCalendarHtmlLink: undefined,
        googleCalendarSyncedAt: syncedAt,
      });
      continue;
    }

    syncedCount += 1;
    updatedSessions.push({
      ...session,
      googleCalendarEventId: result.eventId,
      googleCalendarHtmlLink: result.htmlLink,
      googleCalendarSyncedAt: syncedAt,
    });
  }

  const persistedEnrollment = hasSessionChanges
    ? await deps.saveSessions(enrollment.id, updatedSessions)
    : enrollment;

  return {
    enrollment: persistedEnrollment,
    syncedCount,
    cancelledCount,
    skippedCount,
    warnings,
  };
}
