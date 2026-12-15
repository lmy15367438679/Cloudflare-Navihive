import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Button,
  IconButton,
  Box,
  Alert,
  FormControlLabel,
  Switch,
  Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import type { ExportData } from '../API/http';
import { isBookmarkHtmlContent, parseBookmarkHtml } from '../utils/bookmarkParser';

interface ImportDataDialogProps {
  open: boolean;
  onClose: () => void;
  onImport: (file: File) => Promise<{ success: boolean; message?: string }>;
  onImportPayload?: (data: ExportData) => Promise<{ success: boolean; message?: string }>;
  onSuccess: (message: string) => Promise<void>;
  onError: (msg: string) => void;
}

export default function ImportDataDialog({
  open,
  onClose,
  onImport,
  onImportPayload,
  onSuccess,
  onError,
}: ImportDataDialogProps) {
  const [importFile, setImportFile] = useState<File | null>(null);
  const [parsedHtmlData, setParsedHtmlData] = useState<ExportData | null>(null);
  const [htmlImportPublic, setHtmlImportPublic] = useState<0 | 1>(1);
  const [importError, setImportError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) {
      setImportFile(null);
      setParsedHtmlData(null);
      setHtmlImportPublic(1);
      setImportError(null);
      setLoading(false);
    }
  }, [open]);

  if (!open) return null;

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    setImportFile(selected);
    setParsedHtmlData(null);
    setImportError(null);

    try {
      const text = await selected.text();
      const isHtml =
        /\.html?$/i.test(selected.name) ||
        selected.type === 'text/html' ||
        isBookmarkHtmlContent(text);

      if (isHtml) {
        const parsed = parseBookmarkHtml(text, { isPublic: htmlImportPublic });
        if (parsed.sites.length === 0) {
          setImportError('未在 HTML 书签文件中检测到有效的 http/https 网址');
          return;
        }
        setParsedHtmlData(parsed);
      }
    } catch {
      setImportError('读取文件失败，请重试');
    }
  };

  const handleConfirm = async () => {
    if (!importFile) {
      onError('请选择要导入的文件');
      return;
    }
    setLoading(true);
    setImportError(null);
    try {
      let result: { success: boolean; message?: string };

      if (parsedHtmlData && onImportPayload) {
        const payloadWithVisibility: ExportData = {
          ...parsedHtmlData,
          groups: parsedHtmlData.groups.map((g) => ({ ...g, is_public: htmlImportPublic })),
          sites: parsedHtmlData.sites.map((s) => ({ ...s, is_public: htmlImportPublic })),
        };
        result = await onImportPayload(payloadWithVisibility);
      } else {
        result = await onImport(importFile);
      }

      if (result.success && result.message) {
        await onSuccess(result.message);
        onClose();
      } else if (!result.success) {
        setImportError(parsedHtmlData ? '导入书签失败，请稍后重试' : '导入失败，请检查 JSON 格式');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth='sm' fullWidth>
      <DialogTitle>
        导入数据 / 浏览器书签
        <IconButton
          aria-label='关闭'
          onClick={onClose}
          size='small'
          sx={{ position: 'absolute', right: 12, top: 12 }}
        >
          <CloseIcon fontSize='small' />
        </IconButton>
      </DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>
          支持导入 NaviHive 导出的 JSON 备份文件，或直接导入 Chrome / Edge / Safari / Firefox 导出的
          HTML 书签文件。导入会合并现有分组与站点，不会覆盖已有内容。
        </DialogContentText>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Button variant='outlined' component='label'>
            选择 JSON 或 HTML 书签文件
            <input type='file' hidden accept='.json,.html,.htm' onChange={handleFileSelect} />
          </Button>
          {importFile && !parsedHtmlData && !importError && (
            <Alert severity='info'>
              已选择 JSON 文件: {importFile.name} ({(importFile.size / 1024).toFixed(1)} KB)
            </Alert>
          )}
          {parsedHtmlData && (
            <>
              <Alert severity='info'>
                已解析浏览器书签：{parsedHtmlData.groups.length} 个文件夹、
                {parsedHtmlData.sites.length} 个网址
              </Alert>
              <FormControlLabel
                control={
                  <Switch
                    checked={htmlImportPublic === 1}
                    onChange={(e) => setHtmlImportPublic(e.target.checked ? 1 : 0)}
                    color='primary'
                  />
                }
                label={
                  <Box>
                    <Typography variant='body2' fontWeight={500}>
                      {htmlImportPublic === 1 ? '导入为公开内容' : '导入为私密内容（仅管理员可见）'}
                    </Typography>
                    <Typography variant='caption' color='text.secondary'>
                      若包含私人收藏，建议关闭开关以私密模式导入
                    </Typography>
                  </Box>
                }
              />
            </>
          )}
          {importError && <Alert severity='error'>{importError}</Alert>}
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button onClick={onClose} variant='outlined' disabled={loading}>
          取消
        </Button>
        <Button
          onClick={() => void handleConfirm()}
          variant='contained'
          color='primary'
          disabled={!importFile || Boolean(importError) || loading}
        >
          {loading ? '导入中...' : '开始导入'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
