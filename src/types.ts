import type { CSSProperties } from 'react';

// GroupWithSites 已在 http.ts 中定义，此处仅做 re-export 保持兼容
export type { GroupWithSites } from './API/http';

export interface GroupDragProps {
  setNodeRef: (node: HTMLElement | null) => void;
  style: CSSProperties;
  attributes: Record<string, unknown>;
  listeners?: Record<string, unknown>;
  isDragging: boolean;
}
