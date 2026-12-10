"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
export function DialogHeader({
  title,
  closeLabel,
}: {
  title: string;
  closeLabel: string;
}) {
  return (
    <div className="modalTop">
      <Dialog.Title>{title}</Dialog.Title>
      <Dialog.Close className="iconBtn" aria-label={closeLabel}>
        <X size={18} />
      </Dialog.Close>
    </div>
  );
}
