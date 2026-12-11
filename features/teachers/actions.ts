'use server';

import { revalidatePath } from 'next/cache';
import {
  createFirebaseAuthUser,
  deleteFirebaseAuthUser,
  isFirebaseAuthEmailTaken,
} from '@/lib/auth/firebase-auth-rest';
import { getCurrentAdminUser } from '@/lib/auth/server';
import { TeacherCreateSchema, TeacherSchema } from '@/features/teachers/schemas';
import {
  checkTeacherIdentityAvailability,
  createTeacher,
  deleteTeacher,
  getTeacherById,
  updateTeacher,
} from '@/features/teachers/data';
import type { Teacher } from '@/features/teachers/types';
import type { ActionResult } from '@/features/shared/types';
import { validationError } from '@/features/shared/action-utils';

function revalidateTeachers(): void {
  revalidatePath('/dashboard');
  revalidatePath('/dashboard/teachers');
}

async function validateTeacherIdentityUniqueness<T = undefined>(input: {
  username?: string;
  email: string;
  excludeId?: string;
}): Promise<ActionResult<T> | null> {
  const availability = await checkTeacherIdentityAvailability(input);
  let authEmailTaken = false;

  if (!availability.emailTaken && !input.excludeId) {
    try {
      authEmailTaken = await isFirebaseAuthEmailTaken(input.email);
    } catch {
      // Fall back to Firestore check if service account lookup is unavailable.
    }
  }

  const emailTaken = availability.emailTaken || authEmailTaken;
  if (!availability.usernameTaken && !emailTaken) {
    return null;
  }

  const fieldErrors: Record<string, string[]> = {};
  const messages: string[] = [];

  if (availability.usernameTaken) {
    const msg = 'Username sudah digunakan oleh akun lain.';
    fieldErrors.username = [msg];
    messages.push(msg);
  }

  if (emailTaken) {
    const msg = 'Email sudah digunakan oleh akun lain.';
    fieldErrors.email = [msg];
    messages.push(msg);
  }

  return validationError<T>(messages.join(' '), fieldErrors);
}

export async function checkTeacherIdentityAction(input: {
  username: string;
  email: string;
}): Promise<ActionResult> {
  try {
    const currentAdmin = await getCurrentAdminUser();
    if (!currentAdmin) {
      return validationError('Sesi admin tidak valid');
    }

    const username = input.username.trim().toLowerCase();
    const email = input.email.trim().toLowerCase();
    const duplicateResult = await validateTeacherIdentityUniqueness({ username, email });

    if (duplicateResult) {
      return duplicateResult;
    }

    return { success: true, message: 'Username dan email tersedia' };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Gagal memeriksa username dan email',
    };
  }
}

export async function createTeacherAction(input: unknown): Promise<ActionResult<Teacher>> {
  try {
    const currentAdmin = await getCurrentAdminUser();
    if (!currentAdmin) {
      return validationError<Teacher>('Sesi admin tidak valid');
    }

    const parsed = TeacherCreateSchema.safeParse(input);
    if (!parsed.success) {
      return validationError<Teacher>('Data guru belum valid', parsed.error.flatten().fieldErrors);
    }

    const email = parsed.data.email.trim().toLowerCase();
    const username = parsed.data.username.trim().toLowerCase();
    const duplicateResult = await validateTeacherIdentityUniqueness<Teacher>({ username, email });

    if (duplicateResult) {
      return duplicateResult;
    }

    const authUser = await createFirebaseAuthUser(email, parsed.data.password);

    try {
      const teacher = await createTeacher(authUser.uid, parsed.data, currentAdmin.email);
      revalidateTeachers();
      return { success: true, message: 'Data dan akun guru berhasil dibuat', data: teacher };
    } catch (saveError) {
      try {
        await deleteFirebaseAuthUser(authUser.uid);
      } catch (cleanupErr) {
        console.warn('Gagal membersihkan user Auth setelah gagal menyimpan Firestore:', cleanupErr);
      }
      throw saveError;
    }
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Gagal menambahkan guru',
    };
  }
}

export async function updateTeacherAction(id: string, input: unknown): Promise<ActionResult<Teacher>> {
  try {
    const currentAdmin = await getCurrentAdminUser();
    if (!currentAdmin) {
      return validationError<Teacher>('Sesi admin tidak valid');
    }

    const parsed = TeacherSchema.safeParse(input);
    if (!parsed.success) {
      return validationError<Teacher>('Data guru belum valid', parsed.error.flatten().fieldErrors);
    }

    const duplicateResult = await validateTeacherIdentityUniqueness<Teacher>({
      email: parsed.data.email,
      excludeId: id,
    });
    if (duplicateResult) {
      return duplicateResult;
    }

    const teacher = await updateTeacher(id, parsed.data);
    revalidateTeachers();
    return { success: true, message: 'Data guru berhasil diperbarui', data: teacher };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Gagal memperbarui guru',
    };
  }
}

export async function deleteTeacherAction(id: string): Promise<ActionResult> {
  try {
    const currentAdmin = await getCurrentAdminUser();
    if (!currentAdmin) {
      return validationError('Sesi admin tidak valid');
    }

    const teacher = await getTeacherById(id);
    if (!teacher) {
      return validationError('Guru tidak ditemukan');
    }

    // 1. Hapus dokumen profil guru di Firestore terlebih dahulu
    await deleteTeacher(id);
    if (teacher.uid && teacher.uid !== id) {
      await deleteTeacher(teacher.uid);
    }

    // 2. Hapus akun di Firebase Authentication
    try {
      await deleteFirebaseAuthUser(teacher.uid || teacher.id);
    } catch (authError) {
      console.warn('Peringatan: Gagal menghapus akun Firebase Auth guru:', authError);
    }

    revalidateTeachers();
    return { success: true, message: 'Data guru di Firestore dan akun berhasil dihapus' };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Gagal menghapus guru',
    };
  }
}
