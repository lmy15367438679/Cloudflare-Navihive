import React, { useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Box,
  Typography,
  FormControlLabel,
  Switch,
  IconButton,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import DeleteIcon from '@mui/icons-material/Delete';
import { Group } from '../API/http';
import ConfirmDialog from './ConfirmDialog';
import EmojiPickerBar from './EmojiPickerBar';

interface EditGroupDialogProps {
  open: boolean;
  group: Group | null;
  onClose: () => void;
  onSave: (group: Group) => void;
  onDelete?: (groupId: number) => void;
}

const EditGroupDialog: React.FC<EditGroupDialogProps> = ({
  open,
  group,
  onClose,
  onSave,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  React.useEffect(() => {
    if (group && open) {
      setName(group.name);
      setIcon(group.icon || '');
      setIsPublic(group.is_public !== 0);
    }
  }, [group, open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!group || !name.trim() || !group.id) return;

    onSave({
      ...group,
      id: group.id,
      name: name.trim(),
      icon: icon.trim(),
      is_public: isPublic ? 1 : 0,
    });
  };

  if (!group || !open) return null;

  return (
    <>
      <Dialog open={open} onClose={onClose} maxWidth='sm' fullWidth>
        <DialogTitle>
          编辑分组
          <IconButton
            aria-label='关闭'
            onClick={onClose}
            size='small'
            sx={{ position: 'absolute', right: 12, top: 12 }}
          >
            <CloseIcon fontSize='small' />
          </IconButton>
        </DialogTitle>
        <form onSubmit={handleSubmit}>
          <DialogContent>
            <Box sx={{ mb: 2, mt: 0.5 }}>
              <TextField
                label='分组名称'
                fullWidth
                value={name}
                onChange={(e) => setName(e.target.value)}
                variant='outlined'
                autoFocus
                required
              />
            </Box>

            <EmojiPickerBar value={icon} onChange={setIcon} />

            <Box sx={{ mb: 1 }}>
              <FormControlLabel
                control={
                  <Switch
                    checked={isPublic}
                    onChange={(e) => setIsPublic(e.target.checked)}
                    color='primary'
                  />
                }
                label={
                  <Box>
                    <Typography variant='body1'>{isPublic ? '公开分组' : '私密分组'}</Typography>
                    <Typography variant='caption' color='text.secondary'>
                      {isPublic ? '所有访客都可以看到此分组' : '只有管理员登录后才能看到此分组'}
                    </Typography>
                  </Box>
                }
              />
            </Box>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5, justifyContent: 'space-between' }}>
            {onDelete && group.id ? (
              <Button
                type='button'
                color='error'
                variant='outlined'
                startIcon={<DeleteIcon />}
                onClick={() => setConfirmDeleteOpen(true)}
              >
                删除分组
              </Button>
            ) : (
              <Box />
            )}
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Button type='button' onClick={onClose} color='inherit' variant='outlined'>
                取消
              </Button>
              <Button type='submit' color='primary' variant='contained' disabled={!name.trim()}>
                保存
              </Button>
            </Box>
          </DialogActions>
        </form>
      </Dialog>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title='删除分组'
        description={`确定删除分组「${group.name}」？\n此分组下的所有站点也将被永久删除。`}
        confirmLabel='删除'
        destructive
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          if (group.id && onDelete) {
            onDelete(group.id);
          }
        }}
      />
    </>
  );
};

export default EditGroupDialog;
