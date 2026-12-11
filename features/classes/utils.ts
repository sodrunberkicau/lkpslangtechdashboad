import type { Class, ClassSessionMaterial, ClassType } from '@/features/classes/types';

export function getClassTypeLabel(type: ClassType): string {
  const labels: Record<ClassType, string> = {
    private: 'Private',
    group: 'Group',
  };

  return labels[type];
}

export function isValidHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function normalizeSessionMaterials(
  materials: ReadonlyArray<Partial<ClassSessionMaterial>>,
  maxSessions?: number,
): ClassSessionMaterial[] {
  const bySession = new Map<number, ClassSessionMaterial>();

  materials.forEach((item) => {
    const sessionNumber = Number(item.sessionNumber);
    if (!Number.isInteger(sessionNumber) || sessionNumber < 1) {
      return;
    }

    if (typeof maxSessions === 'number' && maxSessions >= 1 && sessionNumber > maxSessions) {
      return;
    }

    const title = typeof item.title === 'string' ? item.title.trim() : '';
    const materialUrl = typeof item.materialUrl === 'string' ? item.materialUrl.trim() : '';

    if (!title && !materialUrl) {
      bySession.delete(sessionNumber);
      return;
    }

    bySession.set(sessionNumber, {
      sessionNumber,
      title,
      materialUrl,
    });
  });

  return Array.from(bySession.values()).sort((a, b) => a.sessionNumber - b.sessionNumber);
}

export function buildSessionMaterialSlots(
  totalSessions: number,
  materials: ReadonlyArray<ClassSessionMaterial>,
): ClassSessionMaterial[] {
  const count = Math.max(Math.trunc(Number(totalSessions) || 1), 1);
  const bySession = new Map(materials.map((item) => [item.sessionNumber, item]));

  return Array.from({ length: count }, (_, index) => {
    const sessionNumber = index + 1;
    const existing = bySession.get(sessionNumber);

    return {
      sessionNumber,
      title: existing?.title ?? '',
      materialUrl: existing?.materialUrl ?? '',
    };
  });
}

export function countUploadedSessionMaterials(
  classItem: Pick<Class, 'sessionMaterials' | 'totalSessions'>,
): number {
  const maxSessions = Math.max(classItem.totalSessions, 1);
  return classItem.sessionMaterials.filter(
    (item) => item.sessionNumber >= 1 && item.sessionNumber <= maxSessions && Boolean(item.materialUrl.trim()),
  ).length;
}
