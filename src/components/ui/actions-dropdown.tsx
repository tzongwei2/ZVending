"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Archive, ArchiveRestore, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface ActionsDropdownProps<T> {
  item: T;
  onEdit: (item: T) => void;
  onDelete: (item: T) => void;
  onArchive?: (item: T) => void;
  isArchived?: boolean;
  variant?: "ghost" | "secondary";
  size?: "default" | "sm";
  deleteLabel?: string;
  className?: string;
}

export function ActionsDropdown<T>({
  item,
  onEdit,
  onDelete,
  onArchive,
  isArchived = false,
  variant = "ghost",
  size = "default",
  deleteLabel = "Delete",
  className,
}: ActionsDropdownProps<T>) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={variant}
          size="icon"
          className={cn(size === "sm" && "h-8 w-8", className)}
        >
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => onEdit(item)}>
          <Pencil className="mr-2 h-4 w-4" />
          Edit
        </DropdownMenuItem>
        {onArchive && (
          <DropdownMenuItem onClick={() => onArchive(item)}>
            {isArchived ? (
              <ArchiveRestore className="mr-2 h-4 w-4" />
            ) : (
              <Archive className="mr-2 h-4 w-4" />
            )}
            {isArchived ? "Unarchive" : "Archive"}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onClick={() => onDelete(item)}
          className="text-destructive"
        >
          <Trash2 className="mr-2 h-4 w-4" />
          {deleteLabel}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
