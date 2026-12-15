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
  Stack,
  InputAdornment,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  CircularProgress,
  Tooltip,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import type { GroupWithSites, Site, SiteMetadata } from '../API/http';
import { extractDomain, getEmojiIconText, isEmojiIcon } from '../utils/url';

const QUICK_SITE_EMOJIS = ['🤖', '🌐', '🛠️', '📡', '💻', '📚', '🎬', '🔒', '⚡', '🚀'] as const;

interface AddSiteDialogProps {
  open: boolean;
  initialGroupId: number | null;
  groups: GroupWithSites[];
  iconApi?: string;
  onClose: () => void;
  onCreate: (site: Site) => Promise<void>;
  onFetchMeta: (url: string) => Promise<SiteMetadata>;
  onError: (msg: string) => void;
}

export default function AddSiteDialog({
  open,
  initialGroupId,
  groups,
  iconApi,
  onClose,
  onCreate,
  onFetchMeta,
  onError,
}: AddSiteDialogProps) {
  const [groupId, setGroupId] = useState<number>(0);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [internalUrl, setInternalUrl] = useState('');
  const [icon, setIcon] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [isPublic, setIsPublic] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [fetchingMeta, setFetchingMeta] = useState(false);

  useEffect(() => {
    if (open) {
      const targetGid = initialGroupId ?? groups[0]?.id ?? 0;
      setGroupId(targetGid);
      setName('');
      setUrl('');
      setInternalUrl('');
      setIcon('');
      setDescription('');
      setNotes('');
      setIsPublic(1);
      setSubmitting(false);
      setFetchingMeta(false);
    }
  }, [open, initialGroupId, groups]);

  if (!open) return null;

  const handleAutoFetchMeta = async (rawUrl?: string) => {
    const targetUrl = (rawUrl ?? url).trim();
    if (!targetUrl) {
      onError('请先输入站点 URL');
      return;
    }
    setFetchingMeta(true);
    try {
      const meta = await onFetchMeta(targetUrl);
      if (meta.title && !name.trim()) setName(meta.title);
      if (meta.description && !description.trim()) setDescription(meta.description);
      if (meta.icon && !icon.trim()) setIcon(meta.icon);
    } catch (err) {
      onError('自动识别网页信息失败：' + (err instanceof Error ? err.message : '未知错误'));
    } finally {
      setFetchingMeta(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!name.trim() || !url.trim()) {
      onError('站点名称和URL不能为空');
      return;
    }
    if (!groupId) {
      onError('请先选择一个分组');
      return;
    }

    const group = groups.find((g) => g.id === groupId);
    const maxOrderNum = group?.sites.length
      ? Math.max(...group.sites.map((s) => s.order_num)) + 1
      : 0;

    setSubmitting(true);
    try {
      await onCreate({
        group_id: groupId,
        name: name.trim(),
        url: url.trim(),
        internal_url: internalUrl.trim(),
        icon: icon.trim(),
        description: description.trim(),
        notes: notes.trim(),
        order_num: maxOrderNum,
        is_public: isPublic,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth='md' fullWidth>
      <DialogTitle>
        新增站点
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
          <DialogContentText sx={{ mb: 2 }}>
            粘贴链接后点击右侧魔棒图标，可自动提取网页标题、描述与图标。
          </DialogContentText>
          <Stack spacing={2}>
            <TextField
              autoFocus
              required
              margin='dense'
              id='site-url'
              name='url'
              label='站点 URL'
              placeholder='https://example.com'
              type='url'
              fullWidth
              variant='outlined'
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData('text').trim();
                if (pasted && /^https?:\/\//i.test(pasted) && !name.trim()) {
                  // 粘贴完整网址且尚未填标题时自动识别元信息
                  setTimeout(() => void handleAutoFetchMeta(pasted), 60);
                }
              }}
              slotProps={{
                input: {
                  endAdornment: (
                    <InputAdornment position='end'>
                      <Tooltip title='自动识别网页标题、描述与图标'>
                        <span>
                          <IconButton
                            onClick={() => void handleAutoFetchMeta()}
                            disabled={fetchingMeta || !url.trim()}
                            edge='end'
                            color='primary'
                            aria-label='自动识别网页信息'
                          >
                            {fetchingMeta ? (
                              <CircularProgress size={18} />
                            ) : (
                              <AutoAwesomeIcon fontSize='small' />
                            )}
                          </IconButton>
                        </span>
                      </Tooltip>
                    </InputAdornment>
                  ),
                },
              }}
            />

            <TextField
              margin='dense'
              id='site-internal-url'
              name='internal_url'
              label='内网 / 备用地址（可选）'
              placeholder='http://192.168.1.10:8080'
              helperText='配置后可在顶栏一键切换公网/内网访问'
              type='url'
              fullWidth
              variant='outlined'
              value={internalUrl}
              onChange={(e) => setInternalUrl(e.target.value)}
            />

            <Box sx={{ display: 'flex', gap: 2, flexDirection: { xs: 'column', sm: 'row' } }}>
              <Box sx={{ flex: 1 }}>
                <TextField
                  required
                  margin='dense'
                  id='site-name'
                  name='name'
                  label='站点名称'
                  type='text'
                  fullWidth
                  variant='outlined'
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </Box>
              {groups.length > 0 && (
                <Box sx={{ flex: 1 }}>
                  <FormControl fullWidth margin='dense'>
                    <InputLabel id='add-site-group-label'>所属分组</InputLabel>
                    <Select
                      labelId='add-site-group-label'
                      value={groupId || ''}
                      label='所属分组'
                      onChange={(e) => setGroupId(Number(e.target.value))}
                    >
                      {groups.map((g) => (
                        <MenuItem key={g.id} value={g.id}>
                          {g.name}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Box>
              )}
            </Box>

            <TextField
              margin='dense'
              id='site-icon'
              name='icon'
              label='图标 URL 或 Emoji'
              placeholder='https://example.com/icon.png 或 emoji:🤖'
              type='text'
              fullWidth
              variant='outlined'
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
              slotProps={{
                input: {
                  endAdornment: (
                    <InputAdornment position='end'>
                      <IconButton
                        onClick={() => {
                          if (!url.trim()) {
                            onError('请先输入站点URL');
                            return;
                          }
                          const domain = extractDomain(url);
                          if (domain) {
                            const actualIconApi =
                              iconApi ||
                              'https://www.faviconextractor.com/favicon/{domain}?larger=true';
                            setIcon(actualIconApi.replace('{domain}', domain));
                          } else {
                            onError('无法从URL中获取域名');
                          }
                        }}
                        edge='end'
                        title='按域名生成图标地址'
                      >
                        <AutoFixHighIcon fontSize='small' />
                      </IconButton>
                    </InputAdornment>
                  ),
                },
              }}
            />

            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
              <Typography variant='caption' color='text.secondary' sx={{ mr: 0.25 }}>
                快捷 Emoji：
              </Typography>
              {QUICK_SITE_EMOJIS.map((emoji) => {
                const selected = isEmojiIcon(icon) && getEmojiIconText(icon) === emoji;
                return (
                  <Box
                    key={emoji}
                    component='button'
                    type='button'
                    onClick={() => setIcon(selected ? '' : `emoji:${emoji}`)}
                    aria-label={`使用 Emoji 图标 ${emoji}`}
                    sx={{
                      width: 28,
                      height: 28,
                      borderRadius: '6px',
                      border: selected
                        ? '1px solid var(--color-accent)'
                        : '1px solid var(--color-border)',
                      bgcolor: selected ? 'var(--color-accent-dim)' : 'var(--color-card)',
                      cursor: 'pointer',
                      fontSize: '15px',
                      lineHeight: 1,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {emoji}
                  </Box>
                );
              })}
            </Box>

            <TextField
              margin='dense'
              id='site-description'
              name='description'
              label='站点描述'
              type='text'
              fullWidth
              variant='outlined'
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />

            <TextField
              margin='dense'
              id='site-notes'
              name='notes'
              label='备注'
              type='text'
              fullWidth
              multiline
              rows={2}
              variant='outlined'
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />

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
                  <Typography variant='body1'>
                    {isPublic !== 0 ? '公开站点' : '私密站点'}
                  </Typography>
                  <Typography variant='caption' color='text.secondary'>
                    {isPublic !== 0 ? '所有访客都可以看到此站点' : '只有管理员登录后才能看到此站点'}
                  </Typography>
                </Box>
              }
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3 }}>
          <Button type='button' onClick={onClose} variant='outlined' disabled={submitting}>
            取消
          </Button>
          <Button
            type='submit'
            variant='contained'
            color='primary'
            disabled={submitting || !name.trim() || !url.trim() || !groupId}
          >
            {submitting ? '创建中...' : '创建'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
