import type { Teacher, TeacherCreateInput } from '@/features/teachers/types';

export type TeacherCreateFieldErrors = Partial<Record<keyof TeacherCreateInput, string>>;

export function normalizeTeacherIdentifier(value: string | undefined | null): string {
  return (value ?? '').trim().toLowerCase();
}

export function findTeacherDuplicate(
  teachers: Array<Pick<Teacher, 'id' | 'username' | 'email'>>,
  input: { username?: string; email?: string; excludeId?: string },
): { usernameTaken: boolean; emailTaken: boolean } {
  const targetUsername = normalizeTeacherIdentifier(input.username);
  const targetEmail = normalizeTeacherIdentifier(input.email);

  let usernameTaken = false;
  let emailTaken = false;

  for (const teacher of teachers) {
    if (input.excludeId && teacher.id === input.excludeId) {
      continue;
    }

    if (targetUsername && normalizeTeacherIdentifier(teacher.username) === targetUsername) {
      usernameTaken = true;
    }

    if (targetEmail && normalizeTeacherIdentifier(teacher.email) === targetEmail) {
      emailTaken = true;
    }

    if (usernameTaken && emailTaken) {
      break;
    }
  }

  return { usernameTaken, emailTaken };
}

export function validateTeacherStepFields(
  step: number,
  formData: TeacherCreateInput,
  duplicateCheck: { usernameTaken: boolean; emailTaken: boolean },
): { firstError: string | null; fieldErrors: TeacherCreateFieldErrors } {
  const fieldErrors: TeacherCreateFieldErrors = {};

  if (step === 0) {
    if (!formData.username.trim() || formData.username.trim().length < 3) {
      fieldErrors.username = 'Username minimal 3 karakter';
    } else if (duplicateCheck.usernameTaken) {
      fieldErrors.username = 'Username sudah digunakan oleh guru lain.';
    }

    if (!formData.password || formData.password.length < 6) {
      fieldErrors.password = 'Password minimal 6 karakter';
    }

    const trimmedEmail = formData.email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      fieldErrors.email = 'Format email guru belum valid';
    } else if (duplicateCheck.emailTaken) {
      fieldErrors.email = 'Email sudah digunakan oleh guru lain.';
    }

    if (!formData.fullName.trim()) {
      fieldErrors.fullName = 'Nama lengkap guru wajib diisi';
    }

    if (!formData.nickname.trim()) {
      fieldErrors.nickname = 'Nama panggilan wajib diisi';
    }

    const digits = formData.phoneNationalNumber.replace(/[^\d]/g, '');
    if (digits.length < 5) {
      fieldErrors.phoneNationalNumber = 'Nomor telepon minimal 5 digit';
    }
  } else if (step === 1) {
    if (!formData.birthPlace.trim()) {
      fieldErrors.birthPlace = 'Tempat lahir wajib diisi';
    }

    if (!formData.birthDate) {
      fieldErrors.birthDate = 'Tanggal lahir wajib diisi';
    }

    if (!formData.lastEducation.trim()) {
      fieldErrors.lastEducation = 'Pendidikan terakhir wajib diisi (misal: S1 Pendidikan)';
    }
  } else if (step === 2) {
    if (!formData.ktpStreet.trim()) {
      fieldErrors.ktpStreet = 'Jalan alamat KTP wajib diisi';
    }

    if (!formData.ktpProvinceId || !formData.ktpRegencyId || !formData.ktpDistrictId || !formData.ktpVillageId) {
      fieldErrors.ktpProvinceId = 'Silakan lengkapi pilihan wilayah alamat KTP hingga kelurahan/desa';
    }

    if (!formData.domicileSameAsKtp) {
      if (!formData.domicileStreet?.trim()) {
        fieldErrors.domicileStreet = 'Jalan alamat domisili wajib diisi jika berbeda dari KTP';
      }

      if (
        !formData.domicileProvinceId ||
        !formData.domicileRegencyId ||
        !formData.domicileDistrictId ||
        !formData.domicileVillageId
      ) {
        fieldErrors.domicileProvinceId = 'Silakan lengkapi pilihan wilayah alamat domisili hingga kelurahan/desa';
      }
    }
  }

  const firstError = Object.values(fieldErrors).find(Boolean) ?? null;
  return { firstError, fieldErrors };
}
