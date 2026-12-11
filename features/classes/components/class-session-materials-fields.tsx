'use client';

import { ExternalLink, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  buildSessionMaterialSlots,
  isValidHttpUrl,
} from '@/features/classes/utils';
import type { ClassSessionMaterial } from '@/features/classes/types';

export type SessionMaterialFieldErrors = Record<
  number,
  {
    title?: string;
    materialUrl?: string;
  }
>;

interface ClassSessionMaterialsFieldsProps {
  totalSessions: number;
  materials: ClassSessionMaterial[];
  onChange: (materials: ClassSessionMaterial[]) => void;
  errors?: SessionMaterialFieldErrors;
  disabled?: boolean;
}

function updateSessionField(
  materials: ClassSessionMaterial[],
  sessionNumber: number,
  field: 'title' | 'materialUrl',
  value: string,
): ClassSessionMaterial[] {
  const bySession = new Map(materials.map((item) => [item.sessionNumber, item]));
  const current = bySession.get(sessionNumber) ?? {
    sessionNumber,
    title: '',
    materialUrl: '',
  };
  const updated: ClassSessionMaterial = {
    ...current,
    [field]: value,
  };

  if (!updated.title && !updated.materialUrl) {
    bySession.delete(sessionNumber);
  } else {
    bySession.set(sessionNumber, updated);
  }

  return Array.from(bySession.values()).sort((a, b) => a.sessionNumber - b.sessionNumber);
}

function clearSessionMaterial(
  materials: ClassSessionMaterial[],
  sessionNumber: number,
): ClassSessionMaterial[] {
  return materials.filter((item) => item.sessionNumber !== sessionNumber);
}

export function ClassSessionMaterialsFields({
  totalSessions,
  materials,
  onChange,
  errors,
  disabled = false,
}: ClassSessionMaterialsFieldsProps) {
  const slots = buildSessionMaterialSlots(totalSessions, materials);

  return (
    <div className="space-y-3">
      {slots.map((slot) => {
        const slotError = errors?.[slot.sessionNumber];
        const hasValue = Boolean(slot.title || slot.materialUrl);
        const canOpenLink = isValidHttpUrl(slot.materialUrl);

        return (
          <div
            key={slot.sessionNumber}
            className="grid gap-3 rounded-lg border p-4 md:grid-cols-[96px_minmax(180px,1fr)_minmax(240px,1.5fr)_auto] md:items-start"
          >
            <div className="flex h-10 items-center">
              <span className="inline-flex items-center rounded-md bg-muted px-2.5 py-1 text-sm font-medium">
                Sesi {slot.sessionNumber}
              </span>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`session-material-title-${slot.sessionNumber}`} className="text-xs text-muted-foreground">
                Judul Materi (Opsional)
              </Label>
              <Input
                id={`session-material-title-${slot.sessionNumber}`}
                value={slot.title}
                onChange={(event) => onChange(updateSessionField(materials, slot.sessionNumber, 'title', event.target.value))}
                placeholder={`Materi Sesi ${slot.sessionNumber}`}
                disabled={disabled}
              />
              {slotError?.title ? (
                <p className="text-xs text-destructive">{slotError.title}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`session-material-url-${slot.sessionNumber}`} className="text-xs text-muted-foreground">
                Link Materi
              </Label>
              <Input
                id={`session-material-url-${slot.sessionNumber}`}
                type="url"
                value={slot.materialUrl}
                onChange={(event) => onChange(updateSessionField(materials, slot.sessionNumber, 'materialUrl', event.target.value))}
                placeholder="https://drive.google.com/..."
                disabled={disabled}
              />
              {slotError?.materialUrl ? (
                <p className="text-xs text-destructive">{slotError.materialUrl}</p>
              ) : null}
            </div>

            <div className="flex items-center gap-2 md:pt-6">
              {canOpenLink ? (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  asChild
                  aria-label={`Buka link materi sesi ${slot.sessionNumber}`}
                  title="Buka Link Materi"
                >
                  <a href={slot.materialUrl.trim()} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => onChange(clearSessionMaterial(materials, slot.sessionNumber))}
                disabled={disabled || !hasValue}
                aria-label={`Hapus materi sesi ${slot.sessionNumber}`}
                title="Kosongkan Materi"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
