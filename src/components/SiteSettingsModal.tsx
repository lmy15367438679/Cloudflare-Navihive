// src/components/SiteSettingsModal.tsx
import { useState } from 'react';
import { Site, Group } from '../API/http';
import {
  extractDomain,
  getEmojiIconText,
  getIconProxyUrl,
  isEmojiIcon,
  isSecureIconUrl,
} from '../utils/url';
import ConfirmDialog from './ConfirmDialog';
// Material UI 导入
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  IconButton,
  Typography,
  Box,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Stack,
  Divider,
  Avatar,
  SelectChangeEvent,
  InputAdornment,
  Alert,
  FormControlLabel,
  Switch,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import DeleteIcon from '@mui/icons-material/Delete';
import SaveIcon from '@mui/icons-material/Save';
import CancelIcon from '@mui/icons-material/Cancel';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';

const QUICK_SITE_EMOJIS = ['🤖', '🌐', '🛠️', '📡', '💻', '📚', '🎬', '🔒', '⚡', '🚀'] as const;

interface SiteSettingsModalProps {
  site: Site;
  onUpdate: (updatedSite: Site) => void;
  onDelete: (siteId: number) => void;
  onClose: () => void;
  groups?: Group[]; // 可选的分组列表
  iconApi?: string; // 图标API配置
}

export default function SiteSettingsModal({
  site,
  onUpdate,
  onDelete,
  onClose,
  groups = [],
  iconApi = 'https://www.faviconextractor.com/favicon/{domain}?larger=true',
}: SiteSettingsModalProps) {
  // 存储字符串形式的group_id，与Material-UI的Select兼容
  const [formData, setFormData] = useState({
    name: site.name,
    url: site.url,
    internal_url: site.internal_url || '',
    icon: site.icon || '',
    description: site.description || '',
    notes: site.notes || '',
    group_id: String(site.group_id),
    is_public: site.is_public ?? 1, // 默认为公开
  });

  // 用于预览图标（经 CF 边缘缓存代理加载，与卡片展示一致）
  const [iconPreview, setIconPreview] = useState<string | null>(
    site.icon ? getIconProxyUrl(site.icon) : null
  );

  // 验证错误与删除确认
  const [validationError, setValidationError] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  // 处理表单字段变化
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // 处理下拉列表变化
  const handleSelectChange = (e: SelectChangeEvent) => {
    setFormData((prev) => ({
      ...prev,
      group_id: e.target.value,
    }));
  };

  // 处理图标上传或URL输入
  const handleIconChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { value } = e.target;
    setFormData((prev) => ({ ...prev, icon: value }));

    // 检查URL是否是有效的图片URL
    const isValidImageUrl = (url: string): boolean => {
      // 检查URL格式
      try {
        new URL(url);
        // 检查是否是常见图片格式
        return (
          /\.(jpeg|jpg|gif|png|svg|webp|ico)(\?.*)?$/i.test(url) ||
          /^https?:\/\/.*\/favicon\.(ico|png)(\?.*)?$/i.test(url) ||
          /^data:image\//i.test(url)
        );
      } catch {
        return false;
      }
    };

    // 仅当输入看起来像有效的图片URL时才设置预览（Emoji 在渲染区直接预览）
    if (value && !isEmojiIcon(value) && isValidImageUrl(value)) {
      setIconPreview(getIconProxyUrl(value));
    } else {
      setIconPreview(null);
    }
  };

  // 处理图标加载错误
  const handleIconError = () => {
    setIconPreview(null);
  };

  // 提交表单
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();

    // 验证 URL
    if (!formData.url) {
      setValidationError('网站地址不能为空');
      return;
    }

    // 验证图标 URL（如果提供，支持 HTTPS 公网地址、站内相对路径或 Emoji）
    if (formData.icon && !isSecureIconUrl(formData.icon)) {
      setValidationError('图标 URL 不安全，只允许 HTTPS 协议、公网地址或 Emoji 图标');
      return;
    }

    // 清除验证错误
    setValidationError(null);

    // 更新网站信息，将group_id转为数字
    onUpdate({
      ...site,
      ...formData,
      internal_url: formData.internal_url.trim(),
      group_id: Number(formData.group_id),
    });

    onClose();
  };

  // 打开删除确认弹窗
  const confirmDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    setConfirmDeleteOpen(true);
  };

  // 计算首字母图标
  const fallbackIcon = formData.name?.charAt(0).toUpperCase() || 'A';

  return (
    <>
      <Dialog open={true} onClose={onClose} fullWidth maxWidth='sm'>
        <DialogTitle
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: 2,
            pb: 1.5,
          }}
        >
          <Typography variant='h6' component='div' fontWeight='600'>
            网站设置
          </Typography>
          <IconButton edge='end' color='inherit' onClick={onClose} aria-label='关闭' size='small'>
            <CloseIcon />
          </IconButton>
        </DialogTitle>

        <Divider />

        <form onSubmit={handleSubmit}>
          <DialogContent sx={{ pt: 2 }}>
            <Stack spacing={2.5}>
              {/* 验证错误提示 */}
              {validationError && (
                <Alert severity='error' onClose={() => setValidationError(null)}>
                  {validationError}
                </Alert>
              )}

              {/* 网站名称 */}
              <TextField
                id='name'
                name='name'
                label='网站名称'
                required
                fullWidth
                value={formData.name || ''}
                onChange={handleChange}
                placeholder='输入网站名称'
                variant='outlined'
                size='small'
              />

              {/* 网站链接 */}
              <TextField
                id='url'
                name='url'
                label='网站链接'
                required
                fullWidth
                value={formData.url || ''}
                onChange={handleChange}
                placeholder='https://example.com'
                variant='outlined'
                size='small'
                type='url'
              />

              {/* 内网 / 备用地址 */}
              <TextField
                id='internal_url'
                name='internal_url'
                label='内网 / 备用地址（可选）'
                fullWidth
                value={formData.internal_url || ''}
                onChange={handleChange}
                placeholder='http://192.168.1.10:8080'
                helperText='配置后可在顶栏一键切换公网/内网访问'
                variant='outlined'
                size='small'
                type='url'
              />

              {/* 网站图标 */}
              <Box>
                <Typography variant='body2' color='text.secondary' gutterBottom>
                  图标 URL
                </Typography>
                <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
                  {isEmojiIcon(formData.icon) ? (
                    <Avatar
                      sx={{
                        width: 40,
                        height: 40,
                        borderRadius: 1.5,
                        bgcolor: 'var(--color-card-hover)',
                        border: '1px solid var(--color-border-strong)',
                        fontSize: '20px',
                      }}
                      variant='rounded'
                    >
                      {getEmojiIconText(formData.icon)}
                    </Avatar>
                  ) : iconPreview ? (
                    <Avatar
                      src={iconPreview}
                      alt={formData.name || 'Icon Preview'}
                      sx={{ width: 40, height: 40, borderRadius: 1.5 }}
                      imgProps={{
                        onError: handleIconError,
                        style: { objectFit: 'cover' },
                      }}
                      variant='rounded'
                    />
                  ) : (
                    <Avatar
                      sx={{
                        width: 40,
                        height: 40,
                        borderRadius: 1.5,
                        bgcolor: 'primary.light',
                        color: 'primary.main',
                        border: '1px solid',
                        borderColor: 'primary.main',
                      }}
                      variant='rounded'
                    >
                      {fallbackIcon}
                    </Avatar>
                  )}

                  <TextField
                    id='icon'
                    name='icon'
                    fullWidth
                    value={formData.icon || ''}
                    onChange={handleIconChange}
                    placeholder='https://example.com/icon.png 或 emoji:🤖'
                    variant='outlined'
                    size='small'
                    InputProps={{
                      endAdornment: (
                        <InputAdornment position='end'>
                          <IconButton
                            onClick={() => {
                              if (!formData.url) {
                                // handleError("请先输入站点URL");
                                return;
                              }
                              const domain = extractDomain(formData.url);
                              if (domain) {
                                const actualIconApi =
                                  iconApi ||
                                  'https://www.faviconextractor.com/favicon/{domain}?larger=true';
                                const iconUrl = actualIconApi.replace('{domain}', domain);
                                setFormData((prev) => ({
                                  ...prev,
                                  icon: iconUrl,
                                }));
                                setIconPreview(iconUrl);
                              } else {
                                // handleError("无法从URL中获取域名");
                              }
                            }}
                            edge='end'
                            title='自动获取图标'
                          >
                            <AutoFixHighIcon />
                          </IconButton>
                        </InputAdornment>
                      ),
                    }}
                  />
                </Box>
                <Box
                  sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap', mt: 1 }}
                >
                  <Typography variant='caption' color='text.secondary' sx={{ mr: 0.25 }}>
                    快捷 Emoji：
                  </Typography>
                  {QUICK_SITE_EMOJIS.map((emoji) => {
                    const selected =
                      isEmojiIcon(formData.icon) && getEmojiIconText(formData.icon) === emoji;
                    return (
                      <Box
                        key={emoji}
                        component='button'
                        type='button'
                        onClick={() => {
                          setFormData((prev) => ({
                            ...prev,
                            icon: selected ? '' : `emoji:${emoji}`,
                          }));
                          setIconPreview(null);
                        }}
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
              </Box>

              {/* 分组选择 */}
              {groups.length > 0 && (
                <FormControl fullWidth size='small'>
                  <InputLabel id='group-select-label'>所属分组</InputLabel>
                  <Select
                    labelId='group-select-label'
                    id='group_id'
                    name='group_id'
                    value={formData.group_id}
                    label='所属分组'
                    onChange={handleSelectChange}
                  >
                    {groups.map((group) => (
                      <MenuItem key={group.id} value={String(group.id)}>
                        {group.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              )}

              {/* 网站描述 */}
              <TextField
                id='description'
                name='description'
                label='网站描述'
                multiline
                rows={2}
                fullWidth
                value={formData.description || ''}
                onChange={handleChange}
                placeholder='简短的网站描述'
                variant='outlined'
                size='small'
              />

              {/* 备注 */}
              <TextField
                id='notes'
                name='notes'
                label='备注'
                multiline
                rows={3}
                fullWidth
                value={formData.notes || ''}
                onChange={handleChange}
                placeholder='可选的私人备注'
                variant='outlined'
                size='small'
              />

              {/* 公开/私密开关 */}
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.is_public !== 0}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        is_public: e.target.checked ? 1 : 0,
                      }))
                    }
                    color='primary'
                  />
                }
                label={
                  <Box>
                    <Typography variant='body1'>
                      {formData.is_public !== 0 ? '公开站点' : '私密站点'}
                    </Typography>
                    <Typography variant='caption' color='text.secondary'>
                      {formData.is_public !== 0
                        ? '所有访客都可以看到此站点'
                        : '只有管理员登录后才能看到此站点'}
                    </Typography>
                  </Box>
                }
              />
            </Stack>
          </DialogContent>

          <DialogActions sx={{ px: 3, pb: 3, pt: 1, justifyContent: 'space-between' }}>
            <Button
              onClick={confirmDelete}
              color='error'
              variant='contained'
              startIcon={<DeleteIcon />}
            >
              删除
            </Button>

            <Box>
              <Button
                onClick={onClose}
                color='inherit'
                variant='outlined'
                sx={{ mr: 1.5 }}
                startIcon={<CancelIcon />}
              >
                取消
              </Button>
              <Button type='submit' color='primary' variant='contained' startIcon={<SaveIcon />}>
                保存
              </Button>
            </Box>
          </DialogActions>
        </form>
      </Dialog>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title='删除站点'
        description={`确定要删除站点「${site.name}」吗？此操作不可恢复。`}
        confirmLabel='删除'
        destructive
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          if (site.id) onDelete(site.id);
          onClose();
        }}
      />
    </>
  );
}
