"use client";

import { useState } from "react";
import { Bookmark, BookmarkPlus, Check, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { SavedView } from "@/src/hooks/use-saved-views";

/** "Views" button for list pages: apply, save, delete named filter sets, or reset. */
export function SavedViewsMenu<T>({
  views,
  activeView,
  isDefault,
  onApply,
  onSave,
  onDelete,
  onReset,
  className,
}: {
  views: SavedView<T>[];
  activeView: string | null;
  isDefault: boolean;
  onApply: (view: SavedView<T>) => void;
  onSave: (name: string) => void;
  onDelete: (name: string) => void;
  onReset: () => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setName("");
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="outline" className={cn("h-11 shrink-0 gap-2 rounded-xl", className)} aria-label="Saved views">
          <Bookmark className="size-4" />
          <span className="max-w-[9rem] truncate">{activeView ?? "Views"}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 rounded-2xl p-2">
        {views.length ? (
          <ul className="mb-1">
            {views.map((view) => (
              <li key={view.name} className="group flex items-center gap-1">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-[#faf5f3]"
                  onClick={() => {
                    onApply(view);
                    setOpen(false);
                  }}
                >
                  <Check className={cn("size-3.5 shrink-0", activeView === view.name ? "text-[var(--wine)]" : "text-transparent")} />
                  <span className="truncate">{view.name}</span>
                </button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 shrink-0 text-[#857a7d] hover:text-[#a1243f]"
                  aria-label={`Delete view ${view.name}`}
                  onClick={() => onDelete(view.name)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-2.5 pb-2 pt-1 text-xs text-[#857a7d]">
            Save the filters you use often, like &ldquo;Kochi · grace period&rdquo;. Your last filters are remembered automatically.
          </p>
        )}
        <form
          className="flex gap-1.5 border-t border-[#efe5e1] pt-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim()) return;
            onSave(name);
            setName("");
            setOpen(false);
          }}
        >
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={40}
            placeholder="Name this view"
            aria-label="View name"
            className="h-9 rounded-lg"
          />
          <Button type="submit" size="sm" className="h-9 gap-1.5" disabled={!name.trim()}>
            <BookmarkPlus className="size-3.5" /> Save
          </Button>
        </form>
        {!isDefault ? (
          <button
            type="button"
            className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-[#5c4a4e] hover:bg-[#faf5f3]"
            onClick={() => {
              onReset();
              setOpen(false);
            }}
          >
            <RotateCcw className="size-3.5" /> Reset filters
          </button>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
