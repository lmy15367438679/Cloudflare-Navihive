import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  TextField,
  Button,
  IconButton,
  FormControlLabel,
  Switch,
  Box,
  Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import type { Group } from '../API/http';
import EmojiPickerBar from './EmojiPickerBar';

interface AddGroupDialogProps {
  open: boolean;
  defaultOrderNum: number;
  onClose: () => void;
  onCreate: (group: Group) => Promise<void>;
  onError: (msg: string) => void;
}

export default function AddGroupDialog({
  open,
  defaultOrderNum,
  onClose,
  onCreate,
  onError,
}: AddGroupDialogProps) {
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('');
  const [isPublic, setIsPublic] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setName('');
      setIcon('');
      setIsPublic(1);
      setSubmitting(false);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const trimmed = name.trim();
    if (!trimmed) {
      onError('分组名称不能为空');
      return;
    }
    setSubmitting(true);
    try {
      await onCreate({
        name: trimmed,
        icon: icon.trim(),
        order_num: defaultOrderNum,
        is_public: isPublic,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth='sm' fullWidth>
      <DialogTitle>
        新增分组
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
          <DialogContentText sx={{ mb: 2 }}>请输入新分组的信息</DialogContentText>
          <TextField
            autoFocus
            required
            margin='dense'
            id='group-name'
            name='name'
            label='分组名称'
            type='text'
            fullWidth
            variant='outlined'
            value={name}
            onChange={(e) => setName(e.target.value)}
            sx={{ mb: 2 }}
          />
          <EmojiPickerBar value={icon} onChange={setIcon} />
          <FormControlLabel
            control={
              <Switch
                checked={isPublic !== 0}
                onChange={(e) => setIsPublic(e.target.checked ? 1 : 0)}
                color='primary'
              />
            }
            label={
              <Box>
                <Typography variant='body1'>{isPublic !== 0 ? '公开分组' : '私密分组'}</Typography>
                <Typography variant='caption' color='text.secondary'>
                  {isPublic !== 0 ? '所有访客都可以看到此分组' : '只有管理员登录后才能看到此分组'}
                </Typography>
              </Box>
            }
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3 }}>
          <Button type='button' onClick={onClose} variant='outlined' disabled={submitting}>
            取消
          </Button>
          <Button
            type='submit'
            variant='contained'
            color='primary'
            disabled={submitting || !name.trim()}
          >
            {submitting ? '创建中...' : '创建'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
