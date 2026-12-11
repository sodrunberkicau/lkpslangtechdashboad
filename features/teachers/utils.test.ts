import { describe, expect, it } from 'vitest';
import { emptyTeacherCreateInput } from './types';
import {
  findTeacherDuplicate,
  normalizeTeacherIdentifier,
  validateTeacherStepFields,
} from './utils';

const sampleTeachers = [
  { id: 't1', username: 'budi_guru', email: 'budi@slangtech.asia' },
  { id: 't2', username: 'sari_mentor', email: 'sari@slangtech.asia' },
];

describe('normalizeTeacherIdentifier', () => {
  it('trims and lowercases values safely', () => {
    expect(normalizeTeacherIdentifier('  Budi_Guru  ')).toBe('budi_guru');
    expect(normalizeTeacherIdentifier(undefined)).toBe('');
  });
});

describe('findTeacherDuplicate', () => {
  it('detects duplicate username and email case-insensitively', () => {
    expect(
      findTeacherDuplicate(sampleTeachers, {
        username: ' BUDI_GURU ',
        email: 'SARI@SLANGTECH.ASIA',
      }),
    ).toEqual({
      usernameTaken: true,
      emailTaken: true,
    });
  });

  it('ignores the excluded teacher id', () => {
    expect(
      findTeacherDuplicate(sampleTeachers, {
        username: 'budi_guru',
        email: 'budi@slangtech.asia',
        excludeId: 't1',
      }),
    ).toEqual({
      usernameTaken: false,
      emailTaken: false,
    });
  });

  it('returns false when both username and email are unique', () => {
    expect(
      findTeacherDuplicate(sampleTeachers, {
        username: 'andi_guru',
        email: 'andi@slangtech.asia',
      }),
    ).toEqual({
      usernameTaken: false,
      emailTaken: false,
    });
  });
});

describe('validateTeacherStepFields', () => {
  it('returns per-field errors for step 0 including duplicate username and email', () => {
    const result = validateTeacherStepFields(
      0,
      {
        ...emptyTeacherCreateInput,
        username: 'budi_guru',
        password: '123',
        email: 'sari@slangtech.asia',
        fullName: '',
        nickname: '',
        phoneNationalNumber: '123',
      },
      { usernameTaken: true, emailTaken: true },
    );

    expect(result.firstError).toBe('Username sudah digunakan oleh guru lain.');
    expect(result.fieldErrors).toEqual({
      username: 'Username sudah digunakan oleh guru lain.',
      password: 'Password minimal 6 karakter',
      email: 'Email sudah digunakan oleh guru lain.',
      fullName: 'Nama lengkap guru wajib diisi',
      nickname: 'Nama panggilan wajib diisi',
      phoneNationalNumber: 'Nomor telepon minimal 5 digit',
    });
  });

  it('passes step 0 when all fields are valid and unique', () => {
    const result = validateTeacherStepFields(
      0,
      {
        ...emptyTeacherCreateInput,
        username: 'andi_guru',
        password: 'secret123',
        email: 'andi@slangtech.asia',
        fullName: 'Andi Wijaya',
        nickname: 'Andi',
        phoneNationalNumber: '81234567890',
      },
      { usernameTaken: false, emailTaken: false },
    );

    expect(result.firstError).toBeNull();
    expect(result.fieldErrors).toEqual({});
  });
});
