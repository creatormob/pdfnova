import React from 'react';
import {
  ArrowUpDown,
  FileImage,
  FileOutput,
  FileText,
  FileType,
  Gauge,
  Hash,
  Image as ImageIcon,
  ImagePlus,
  Layers,
  LayoutGrid,
  Lock,
  MessageSquareText,
  Minimize2,
  RotateCw,
  Scissors,
  Sliders,
  Sparkles,
  SquarePen,
  Stamp,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react';
import type { ToolIconName } from '@/lib/tools-registry';

const ICON_MAP: Record<ToolIconName, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  Layers,
  Scissors,
  Trash2,
  FileOutput,
  ArrowUpDown,
  RotateCw,
  LayoutGrid,
  Image: ImageIcon,
  ImagePlus,
  FileImage,
  FileText,
  FileType,
  Minimize2,
  Sliders,
  Gauge,
  Stamp,
  Hash,
  Type,
  SquarePen,
  Lock,
  Unlock,
  Sparkles,
  MessageSquareText,
};

export function ToolIcon({
  name,
  className = 'w-5 h-5',
}: {
  name: ToolIconName;
  className?: string;
}) {
  const Icon = ICON_MAP[name] ?? FileText;
  return <Icon className={className} strokeWidth={1.75} aria-hidden="true" />;
}
