'use client';

import { useState } from 'react';
import { BookOpen, ExternalLink } from 'lucide-react';
import { ClassMaterialsDialog } from '@/features/classes/components/class-materials-dialog';
import {
  buildSessionMaterialSlots,
  countUploadedSessionMaterials,
} from '@/features/classes/utils';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import type { Class } from '@/lib/dashboard/types';

interface ClassMaterialsCardProps {
  classItem: Class;
}

export function ClassMaterialsCard({ classItem }: ClassMaterialsCardProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const slots = buildSessionMaterialSlots(classItem.totalSessions, classItem.sessionMaterials);
  const uploadedCount = countUploadedSessionMaterials(classItem);

  return (
    <>
      <Card>
        <CardHeader className="gap-4">
          <div>
            <CardTitle>Materi Per Sesi</CardTitle>
            <CardDescription>
              {uploadedCount} dari {classItem.totalSessions} sesi sudah memiliki link materi.
            </CardDescription>
          </div>
          <CardAction>
            <Button type="button" variant="outline" onClick={() => setDialogOpen(true)}>
              <BookOpen className="mr-2 h-4 w-4" />
              Kelola Materi
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-3">
          {slots.map((slot) => (
            <div
              key={slot.sessionNumber}
              className="flex flex-col gap-2 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-xs font-medium">
                    Sesi {slot.sessionNumber}
                  </span>
                  <p className="truncate font-medium">
                    {slot.title || `Materi Sesi ${slot.sessionNumber}`}
                  </p>
                </div>
                {slot.materialUrl ? (
                  <p className="truncate text-xs text-muted-foreground" title={slot.materialUrl}>
                    {slot.materialUrl}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">Belum ada link materi.</p>
                )}
              </div>

              {slot.materialUrl ? (
                <Button variant="outline" size="sm" asChild className="shrink-0 self-start sm:self-center">
                  <a href={slot.materialUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="mr-2 h-4 w-4" />
                    Buka Materi
                  </a>
                </Button>
              ) : null}
            </div>
          ))}
        </CardContent>
      </Card>

      <ClassMaterialsDialog
        classItem={dialogOpen ? classItem : null}
        onOpenChange={(open) => setDialogOpen(open)}
      />
    </>
  );
}
