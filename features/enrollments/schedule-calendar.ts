import 'server-only';

import { getTeacherById } from '@/features/teachers/data';
import { updateEnrollmentScheduleSessions } from '@/features/enrollments/data';
import type { ClassEnrollment } from '@/features/enrollments/types';
import {
  syncEnrollmentScheduleSessions,
  type ScheduleCalendarSyncDeps,
  type ScheduleCalendarSyncResult,
} from '@/features/enrollments/schedule-calendar-sync';
import { isGoogleCalendarConfigured, syncGoogleCalendarEvent } from '@/lib/google/calendar';

const defaultDeps: ScheduleCalendarSyncDeps = {
  resolveTeacherEmail: async (teacherId) => {
    const teacher = await getTeacherById(teacherId);
    if (!teacher) {
      return null;
    }

    return {
      email: teacher.email.trim(),
      displayName: teacher.fullName || teacher.nickname || teacher.email,
    };
  },
  syncEvent: syncGoogleCalendarEvent,
  saveSessions: updateEnrollmentScheduleSessions,
  isConfigured: isGoogleCalendarConfigured,
};

/**
 * Sends or updates enrollment schedule sessions in Google Calendar for each assigned teacher's email.
 */
export async function syncEnrollmentScheduleToGoogleCalendar(
  enrollment: ClassEnrollment,
  options?: { sessionIds?: string[] },
): Promise<ScheduleCalendarSyncResult> {
  return syncEnrollmentScheduleSessions(enrollment, defaultDeps, options);
}
