import type { CSSProperties } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  useSortable,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Box } from '@mui/material';
import type { Site } from '../API/http';
import type { GroupWithSites } from '../types';
import SiteCard from './SiteCard';

interface SortableSiteItemProps {
  site: Site;
  idx: number;
  viewMode: 'readonly' | 'edit';
  canManage: boolean;
  configs?: Record<string, string>;
  groups?: GroupWithSites[];
  favoriteIds?: Set<number>;
  networkMode: 'external' | 'internal';
  onUpdate: (updatedSite: Site) => void;
  onDelete: (siteId: number) => void;
  onMoveGroup?: (siteId: number, targetGroupId: number) => void;
  onToggleFavorite?: (siteId: number) => void;
  onCopyUrl?: (value: string, label?: string) => void;
  onSiteVisit?: (siteId: number) => void;
}

function SortableSiteItem({
  site,
  idx,
  viewMode,
  canManage,
  configs,
  groups,
  favoriteIds,
  networkMode,
  onUpdate,
  onDelete,
  onMoveGroup,
  onToggleFavorite,
  onCopyUrl,
  onSiteVisit,
}: SortableSiteItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `site-${site.id || idx}`,
  });

  const dragStyle: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 9999 : 'auto',
    opacity: isDragging ? 0.7 : 1,
    position: 'relative',
  };

  return (
    <Box
      className='group-site-item'
      sx={{
        width: {
          xs: '100%',
          sm: '50%',
          md: '33.33%',
          lg: '25%',
          xl: '20%',
        },
        padding: 1,
        boxSizing: 'border-box',
      }}
    >
      <SiteCard
        site={site}
        onUpdate={onUpdate}
        onDelete={onDelete}
        isEditMode={true}
        viewMode={viewMode}
        canManage={canManage}
        index={idx}
        iconApi={configs?.['site.iconApi']}
        groups={groups}
        onMoveGroup={onMoveGroup}
        isFavorite={favoriteIds?.has(site.id as number) ?? false}
        onToggleFavorite={onToggleFavorite}
        onCopyUrl={onCopyUrl}
        onSiteVisit={onSiteVisit}
        lazyLoadImages={configs?.['site.lazyLoadImages'] === 'true'}
        imageCache={configs?.['site.imageCache'] === 'true'}
        networkMode={networkMode}
        dragRef={setNodeRef}
        dragStyle={dragStyle}
        dragAttributes={attributes as unknown as Record<string, unknown>}
        dragListeners={listeners as unknown as Record<string, unknown>}
        isDragging={isDragging}
      />
    </Box>
  );
}

interface SortableSitesGridProps {
  sites: Site[];
  onSitesChange: (nextSites: Site[]) => void;
  viewMode: 'readonly' | 'edit';
  canManage: boolean;
  configs?: Record<string, string>;
  groups?: GroupWithSites[];
  favoriteIds?: Set<number>;
  networkMode: 'external' | 'internal';
  onUpdate: (updatedSite: Site) => void;
  onDelete: (siteId: number) => void;
  onMoveGroup?: (siteId: number, targetGroupId: number) => void;
  onToggleFavorite?: (siteId: number) => void;
  onCopyUrl?: (value: string, label?: string) => void;
  onSiteVisit?: (siteId: number) => void;
}

export default function SortableSitesGrid({
  sites,
  onSitesChange,
  viewMode,
  canManage,
  configs,
  groups,
  favoriteIds,
  networkMode,
  onUpdate,
  onDelete,
  onMoveGroup,
  onToggleFavorite,
  onCopyUrl,
  onSiteVisit,
}: SortableSitesGridProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleSiteDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = sites.findIndex((site) => `site-${site.id}` === active.id);
    const newIndex = sites.findIndex((site) => `site-${site.id}` === over.id);
    if (oldIndex !== -1 && newIndex !== -1) {
      onSitesChange(arrayMove(sites, oldIndex, newIndex));
    }
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleSiteDragEnd}>
      <SortableContext
        items={sites.map((site) => `site-${site.id}`)}
        strategy={rectSortingStrategy}
      >
        <Box sx={{ width: '100%' }}>
          <Box
            className='group-sites-row'
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              margin: -1,
            }}
          >
            {sites.map((site, idx) => (
              <SortableSiteItem
                key={site.id || idx}
                site={site}
                idx={idx}
                viewMode={viewMode}
                canManage={canManage}
                configs={configs}
                groups={groups}
                favoriteIds={favoriteIds}
                networkMode={networkMode}
                onUpdate={onUpdate}
                onDelete={onDelete}
                onMoveGroup={onMoveGroup}
                onToggleFavorite={onToggleFavorite}
                onCopyUrl={onCopyUrl}
                onSiteVisit={onSiteVisit}
              />
            ))}
          </Box>
        </Box>
      </SortableContext>
    </DndContext>
  );
}
