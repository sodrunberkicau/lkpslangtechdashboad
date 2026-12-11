'use server';

import { getCurrentAdminUser } from '@/lib/auth/server';
import {
  ApproveManualPaymentSchema,
  ApproveRescheduleRequestSchema,
  AssignEnrollmentScheduleSchema,
  RejectManualPaymentSchema,
  RejectRescheduleRequestSchema,
  SyncEnrollmentCalendarSchema,
  UpdateEnrollmentSessionStatusSchema,
} from '@/features/enrollments/schemas';
import {
  approveEnrollmentRescheduleRequest,
  approveManualEnrollmentPayment,
  assignEnrollmentSchedule,
  getClassEnrollmentById,
  rejectEnrollmentRescheduleRequest,
  rejectManualEnrollmentPayment,
  updateEnrollmentSessionStatus,
} from '@/features/enrollments/data';
import { sendPaymentConfirmationEmail } from '@/features/enrollments/payment-confirmation-email';
import { sendPaymentConfirmationWhatsApp } from '@/features/enrollments/payment-confirmation-whatsapp';
import { syncEnrollmentScheduleToGoogleCalendar } from '@/features/enrollments/schedule-calendar';
import { isGoogleCalendarConfigured } from '@/lib/google/calendar';
import type { ClassEnrollment } from '@/features/enrollments/types';
import type { ActionResult } from '@/features/shared/types';
import {
  getActionErrorMessage,
  revalidateEnrollmentPaths,
  validationError,
} from '@/features/shared/action-utils';

export async function approveManualPaymentAction(input: unknown): Promise<ActionResult<ClassEnrollment>> {
  try {
    const currentAdmin = await getCurrentAdminUser();
    if (!currentAdmin) {
      return validationError<ClassEnrollment>('Sesi admin tidak valid');
    }

    const parsed = ApproveManualPaymentSchema.safeParse(input);
    if (!parsed.success) {
      return validationError<ClassEnrollment>('Data pembayaran belum valid', parsed.error.flatten().fieldErrors);
    }

    const enrollment = await approveManualEnrollmentPayment(parsed.data.enrollmentId, currentAdmin.uid);
    let emailWarning: string | null = null;

    try {
      await sendPaymentConfirmationEmail(enrollment);
    } catch (error) {
      emailWarning = getActionErrorMessage(error, 'Email konfirmasi belum berhasil dikirim');
    }

    let waWarning: string | null = null;
    try {
      await sendPaymentConfirmationWhatsApp(enrollment);
    } catch (error) {
      waWarning = getActionErrorMessage(error, 'WhatsApp konfirmasi belum berhasil dikirim');
    }

    revalidateEnrollmentPaths(enrollment.id);
    const warnings = [emailWarning, waWarning].filter(Boolean);
    return {
      success: true,
      message: warnings.length > 0
        ? `Pembayaran berhasil disetujui, tapi ${warnings.join(' dan ').toLowerCase()}`
        : 'Pembayaran berhasil disetujui. Notifikasi email dan WhatsApp telah dikirim ke siswa.',
      data: enrollment,
    };
  } catch (error) {
    return {
      success: false,
      message: getActionErrorMessage(error, 'Gagal menyetujui pembayaran'),
    };
  }
}

export async function rejectManualPaymentAction(input: unknown): Promise<ActionResult<ClassEnrollment>> {
  try {
    const currentAdmin = await getCurrentAdminUser();
    if (!currentAdmin) {
      return validationError<ClassEnrollment>('Sesi admin tidak valid');
    }

    const parsed = RejectManualPaymentSchema.safeParse(input);
    if (!parsed.success) {
      return validationError<ClassEnrollment>('Data penolakan pembayaran belum valid', parsed.error.flatten().fieldErrors);
    }

    const enrollment = await rejectManualEnrollmentPayment({
      ...parsed.data,
      adminUid: currentAdmin.uid,
    });
    revalidateEnrollmentPaths(enrollment.id);
    return { success: true, message: 'Pembayaran berhasil ditolak', data: enrollment };
  } catch (error) {
    return {
      success: false,
      message: getActionErrorMessage(error, 'Gagal menolak pembayaran'),
    };
  }
}

async function trySyncCalendar(
  enrollment: ClassEnrollment,
  sessionIds?: string[],
): Promise<{ enrollment: ClassEnrollment; warning: string | null; syncedCount: number; cancelledCount: number }> {
  if (!isGoogleCalendarConfigured()) {
    return {
      enrollment,
      warning: 'Google Calendar belum dikonfigurasi',
      syncedCount: 0,
      cancelledCount: 0,
    };
  }

  try {
    const result = await syncEnrollmentScheduleToGoogleCalendar(
      enrollment,
      sessionIds ? { sessionIds } : undefined,
    );

    return {
      enrollment: result.enrollment,
      warning: result.warnings.length > 0 ? result.warnings.join('; ') : null,
      syncedCount: result.syncedCount,
      cancelledCount: result.cancelledCount,
    };
  } catch (error) {
    return {
      enrollment,
      warning: getActionErrorMessage(error, 'Undangan Google Calendar belum berhasil dikirim'),
      syncedCount: 0,
      cancelledCount: 0,
    };
  }
}

export async function assignEnrollmentScheduleAction(input: unknown): Promise<ActionResult<ClassEnrollment>> {
  try {
    const currentAdmin = await getCurrentAdminUser();
    if (!currentAdmin) {
      return validationError<ClassEnrollment>('Sesi admin tidak valid');
    }

    const parsed = AssignEnrollmentScheduleSchema.safeParse(input);
    if (!parsed.success) {
      return validationError<ClassEnrollment>('Data jadwal belum valid', parsed.error.flatten().fieldErrors);
    }

    const assignedEnrollment = await assignEnrollmentSchedule({
      ...parsed.data,
      adminUid: currentAdmin.uid,
    });

    const calendarSync = await trySyncCalendar(assignedEnrollment);

    revalidateEnrollmentPaths(calendarSync.enrollment.id);
    return {
      success: true,
      message: calendarSync.warning
        ? `Jadwal berhasil diassign, tapi Google Calendar perlu perhatian: ${calendarSync.warning}`
        : `Jadwal berhasil diassign dan ${calendarSync.syncedCount} sesi dikirim ke Google Calendar email guru.`,
      data: calendarSync.enrollment,
    };
  } catch (error) {
    return {
      success: false,
      message: getActionErrorMessage(error, 'Gagal mengassign jadwal'),
    };
  }
}

export async function syncEnrollmentScheduleCalendarAction(input: unknown): Promise<ActionResult<ClassEnrollment>> {
  try {
    const currentAdmin = await getCurrentAdminUser();
    if (!currentAdmin) {
      return validationError<ClassEnrollment>('Sesi admin tidak valid');
    }

    const parsed = SyncEnrollmentCalendarSchema.safeParse(input);
    if (!parsed.success) {
      return validationError<ClassEnrollment>('Data sinkronisasi kalender belum valid', parsed.error.flatten().fieldErrors);
    }

    const enrollment = await getClassEnrollmentById(parsed.data.enrollmentId);
    if (!enrollment) {
      return validationError<ClassEnrollment>('Enrollment tidak ditemukan');
    }

    const result = await syncEnrollmentScheduleToGoogleCalendar(
      enrollment,
      parsed.data.sessionId ? { sessionIds: [parsed.data.sessionId] } : undefined,
    );

    revalidateEnrollmentPaths(result.enrollment.id);

    if (result.syncedCount === 0 && result.cancelledCount === 0 && result.warnings.length > 0) {
      return {
        success: false,
        message: result.warnings.join('; '),
      };
    }

    const summaryParts: string[] = [];
    if (result.syncedCount > 0) {
      summaryParts.push(`${result.syncedCount} sesi dikirim ke Google Calendar guru`);
    }
    if (result.cancelledCount > 0) {
      summaryParts.push(`${result.cancelledCount} sesi dibatalkan di Google Calendar`);
    }

    const baseMessage = summaryParts.length > 0
      ? summaryParts.join(' dan ')
      : 'Tidak ada perubahan sesi untuk Google Calendar';

    return {
      success: true,
      message: result.warnings.length > 0
        ? `${baseMessage}. Catatan: ${result.warnings.join('; ')}`
        : baseMessage,
      data: result.enrollment,
    };
  } catch (error) {
    return {
      success: false,
      message: getActionErrorMessage(error, 'Gagal mengirim jadwal ke Google Calendar'),
    };
  }
}

export async function updateEnrollmentSessionStatusAction(input: unknown): Promise<ActionResult<ClassEnrollment>> {
  try {
    const currentAdmin = await getCurrentAdminUser();
    if (!currentAdmin) {
      return validationError<ClassEnrollment>('Sesi admin tidak valid');
    }

    const parsed = UpdateEnrollmentSessionStatusSchema.safeParse(input);
    if (!parsed.success) {
      return validationError<ClassEnrollment>('Data status sesi belum valid', parsed.error.flatten().fieldErrors);
    }

    const updatedEnrollment = await updateEnrollmentSessionStatus(parsed.data);
    const updatedSession = updatedEnrollment.schedule?.sessions.find(
      (session) => session.id === parsed.data.sessionId,
    );

    let finalEnrollment = updatedEnrollment;
    let calendarWarning: string | null = null;

    const shouldSyncCalendar = Boolean(
      isGoogleCalendarConfigured() &&
      updatedSession &&
      (updatedSession.googleCalendarEventId || parsed.data.status === 'scheduled') &&
      parsed.data.status !== 'completed',
    );

    if (shouldSyncCalendar) {
      const calendarSync = await trySyncCalendar(updatedEnrollment, [parsed.data.sessionId]);
      finalEnrollment = calendarSync.enrollment;
      calendarWarning = calendarSync.warning;
    }

    revalidateEnrollmentPaths(finalEnrollment.id);
    return {
      success: true,
      message: calendarWarning
        ? `Status sesi berhasil diperbarui, tapi sinkronisasi Google Calendar gagal: ${calendarWarning}`
        : 'Status sesi berhasil diperbarui',
      data: finalEnrollment,
    };
  } catch (error) {
    return {
      success: false,
      message: getActionErrorMessage(error, 'Gagal memperbarui status sesi'),
    };
  }
}

export async function approveRescheduleRequestAction(input: unknown): Promise<ActionResult<ClassEnrollment>> {
  try {
    const currentAdmin = await getCurrentAdminUser();
    if (!currentAdmin) {
      return validationError<ClassEnrollment>('Sesi admin tidak valid');
    }

    const parsed = ApproveRescheduleRequestSchema.safeParse(input);
    if (!parsed.success) {
      return validationError<ClassEnrollment>('Data approval reschedule belum valid', parsed.error.flatten().fieldErrors);
    }

    const approvedEnrollment = await approveEnrollmentRescheduleRequest({
      ...parsed.data,
      adminUid: currentAdmin.uid,
    });

    const calendarSync = isGoogleCalendarConfigured()
      ? await trySyncCalendar(approvedEnrollment, [parsed.data.targetSessionId])
      : { enrollment: approvedEnrollment, warning: null, syncedCount: 0, cancelledCount: 0 };

    revalidateEnrollmentPaths(calendarSync.enrollment.id);
    return {
      success: true,
      message: calendarSync.warning
        ? `Request reschedule berhasil disetujui, tapi Google Calendar gagal diperbarui: ${calendarSync.warning}`
        : 'Request reschedule berhasil disetujui',
      data: calendarSync.enrollment,
    };
  } catch (error) {
    return {
      success: false,
      message: getActionErrorMessage(error, 'Gagal menyetujui request reschedule'),
    };
  }
}

export async function rejectRescheduleRequestAction(input: unknown): Promise<ActionResult<ClassEnrollment>> {
  try {
    const currentAdmin = await getCurrentAdminUser();
    if (!currentAdmin) {
      return validationError<ClassEnrollment>('Sesi admin tidak valid');
    }

    const parsed = RejectRescheduleRequestSchema.safeParse(input);
    if (!parsed.success) {
      return validationError<ClassEnrollment>('Data penolakan reschedule belum valid', parsed.error.flatten().fieldErrors);
    }

    const enrollment = await rejectEnrollmentRescheduleRequest({
      ...parsed.data,
      adminUid: currentAdmin.uid,
    });
    revalidateEnrollmentPaths(enrollment.id);
    return { success: true, message: 'Request reschedule berhasil ditolak', data: enrollment };
  } catch (error) {
    return {
      success: false,
      message: getActionErrorMessage(error, 'Gagal menolak request reschedule'),
    };
  }
}
