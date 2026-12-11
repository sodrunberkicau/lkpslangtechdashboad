'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { updateClassMaterialsAction } from '@/features/classes/actions';
import {
  ClassSessionMaterialsFields,
  type SessionMaterialFieldErrors,
} from '@/features/classes/components/class-session-materials-fields';
import { isValidHttpUrl } from '@/features/classes/utils';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { Class, ClassSessionMaterial } from '@/lib/dashboard/types';

interface ClassMaterialsDialogProps {
  classItem: Class | null;
  onOpenChange: (open: boolean) => void;
  onSaved?: (updatedClass: Class) => void;
}

function validateMaterials(
  materials: ClassSessionMaterial[],
): SessionMaterialFieldErrors {
  const errors: SessionMaterialFieldErrors = {};

  materials.forEach((item) => {
    const trimmedUrl = item.materialUrl.trim();
    const trimmedTitle = item.title.trim();

    if (trimmedTitle.length > 160) {
      errors[item.sessionNumber] = {
        ...errors[item.sessionNumber],
        title: 'Judul materi maksimal 160 karakter',
      };
    }

    if (trimmedUrl && !isValidHttpUrl(trimmedUrl)) {
      errors[item.sessionNumber] = {
        ...errors[item.sessionNumber],
        materialUrl: 'Link materi harus berupa URL yang valid (http:// atau https://)',
      };
    }
  });

  return errors;
}

export function ClassMaterialsDialog({
  classItem,
  onOpenChange,
  onSaved,
}: ClassMaterialsDialogProps) {
  const router = useRouter();
  const [materials, setMaterials] = useState<ClassSessionMaterial[]>([]);
  const [errors, setErrors] = useState<SessionMaterialFieldErrors>({});
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setMaterials(classItem?.sessionMaterials ?? []);
    setErrors({});
  }, [classItem]);

  const handleSave = () => {
    if (!classItem) {
      return;
    }

    const nextErrors = validateMaterials(materials);
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      toast.error('Periksa kembali link materi yang belum valid');
      return;
    }

    setErrors({});
    startTransition(async () => {
      const result = await updateClassMaterialsAction(classItem.id, {
        sessionMaterials: materials,
      });

      if (!result.success) {
        toast.error(result.message || 'Gagal menyimpan materi sesi');
        return;
      }

      toast.success(result.message);
      if (result.data) {
        onSaved?.(result.data);
      }
      onOpenChange(false);
      router.refresh();
    });
  };

  return (
    <Dialog open={!!classItem} onOpenChange={(open) => !isPending && onOpenChange(open)}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Upload Materi Per Sesi</DialogTitle>
          <DialogDescription>
            Masukkan link materi untuk setiap sesi pada kelas{' '}
            <span className="font-medium text-foreground">
              {classItem?.name.id || classItem?.name.en}
            </span>{' '}
            ({classItem?.totalSessions ?? 0} sesi).
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[60vh] overflow-y-auto pr-1">
          {classItem ? (
            <ClassSessionMaterialsFields
              totalSessions={classItem.totalSessions}
              materials={materials}
              onChange={(nextMaterials) => {
                setMaterials(nextMaterials);
                if (Object.keys(errors).length > 0) {
                  setErrors({});
                }
              }}
              errors={errors}
              disabled={isPending}
            />
          ) : null}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            Batal
          </Button>
          <Button type="button" onClick={handleSave} disabled={isPending}>
            {isPending ? 'Menyimpan...' : 'Simpan Materi'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
