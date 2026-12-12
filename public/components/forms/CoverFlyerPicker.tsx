"use client";

import * as React from "react";
import { ImagePlus, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/forms/FormField";
import {
  CoverFlyerBanner,
  DEFAULT_COVER_FLYER,
} from "@/components/shared/CoverFlyerBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useDemoStore } from "@/lib/store/demo-store";

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB for local demo persistence

export interface CoverFlyerPickerProps {
  id: string;
  label?: string;
  value: string;
  onChange: (nextUrl: string) => void;
  previewTitle?: string;
}

/**
 * Reusable flyer/cover image selector allowing admins and content editors
 * to upload an image file, enter an image URL, or pick from the Media Library.
 */
export function CoverFlyerPicker({
  id,
  label = "Cover / Flyer Image",
  value,
  onChange,
  previewTitle = "Flyer cover preview",
}: CoverFlyerPickerProps) {
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const mediaItems = useDemoStore((s) => s.db.mediaItems);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file (PNG, JPG, WebP, or SVG).");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error("Image must be 2 MB or smaller in demo mode.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onChange(reader.result);
        toast.success(`Cover image "${file.name}" attached.`);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <FormField
      id={id}
      label={label}
      hint="Upload a flyer image (PNG/JPG/WebP up to 2 MB), pick from Media Library, or provide an image path."
    >
      <div className="space-y-2.5 rounded-[12px] border border-[#E5E7EB] bg-[#F5F6FA] p-3">
        <CoverFlyerBanner
          src={value || DEFAULT_COVER_FLYER}
          alt={previewTitle}
          size="thumb"
          className="h-32"
        />

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            id={`${id}-file`}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className="sr-only"
            onChange={handleFileChange}
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <ImagePlus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Upload Flyer Image
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange(DEFAULT_COVER_FLYER)}
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Default Cover
          </Button>

          {mediaItems.length > 0 && (
            <Select
              value={
                mediaItems.some((m) => m.url === value) ? value : "__custom__"
              }
              onValueChange={(next) => {
                if (next !== "__custom__") onChange(next);
              }}
            >
              <SelectTrigger className="h-8 w-[200px] bg-white text-xs">
                <SelectValue placeholder="Choose from Media..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__custom__">Custom / Uploaded</SelectItem>
                {mediaItems.slice(0, 12).map((item) => (
                  <SelectItem key={item.id} value={item.url}>
                    {item.fileName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        <Input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="/images/placeholder-program.svg or https://..."
          className="bg-white text-xs"
        />
      </div>
    </FormField>
  );
}
