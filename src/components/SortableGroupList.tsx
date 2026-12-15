import type { ReactNode } from 'react';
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
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Box, Stack } from '@mui/material';
import type { GroupDragProps, GroupWithSites } from '../types';

interface SortableGroupWrapperProps {
  group: GroupWithSites;
  disabled: boolean;
  renderGroup: (group: GroupWithSites, groupDragProps: GroupDragProps) => ReactNode;
}

function SortableGroupWrapper({ group, disabled, renderGroup }: SortableGroupWrapperProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `group-${group.id}`,
    disabled,
  });

  const groupDragProps: GroupDragProps = {
    setNodeRef,
    style: {
      transform: CSS.Transform.toString(transform),
      transition,
      zIndex: isDragging ? 20 : undefined,
      position: 'relative',
    },
    attributes: attributes as unknown as Record<string, unknown>,
    listeners: listeners as unknown as Record<string, unknown>,
    isDragging,
  };

  return (
    <Box id={`group-${group.id}`} className='group-card-lazy' sx={{ scrollMarginTop: '76px' }}>
      {renderGroup(group, groupDragProps)}
    </Box>
  );
}

interface SortableGroupListProps {
  groups: GroupWithSites[];
  isGroupOrderUpdating: boolean;
  onReorderGroups: (reorderedGroups: GroupWithSites[]) => void;
  renderGroup: (group: GroupWithSites, groupDragProps: GroupDragProps) => ReactNode;
}

export default function SortableGroupList({
  groups,
  isGroupOrderUpdating,
  onReorderGroups,
  renderGroup,
}: SortableGroupListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 1, delay: 0 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 100, tolerance: 3 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || isGroupOrderUpdating) return;

    const oldIndex = groups.findIndex((group) => `group-${group.id}` === active.id);
    const newIndex = groups.findIndex((group) => `group-${group.id}` === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const reordered = arrayMove(groups, oldIndex, newIndex).map((group, index) => ({
      ...group,
      order_num: index,
    }));
    onReorderGroups(reordered);
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext
        items={groups.map((group) => `group-${group.id}`)}
        strategy={verticalListSortingStrategy}
      >
        <Stack spacing={2.5}>
          {groups.map((group) => (
            <SortableGroupWrapper
              key={`group-${group.id}`}
              group={group}
              disabled={isGroupOrderUpdating}
              renderGroup={renderGroup}
            />
          ))}
        </Stack>
      </SortableContext>
    </DndContext>
  );
}
