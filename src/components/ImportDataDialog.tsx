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
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';

interface ImportDataDialogProps {
  open: boolean;
  onClose: () => void;
  onImport: (file: File) => Promise<{ success: boolean; message?: string }>;
  onSuccess: (message: string) => Promise<void>;
  onError: (msg: string) => void;
}

export default function ImportDataDialog({
  open,
  onClose,
  onImport,
  onSuccess,
  onError,
}: ImportDataDialogProps) {
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) {
      setImportFile(null);
      setImportError(null);
      setLoading(false);
    }
  }, [open]);

  if (!open) return null;

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) {
      setImportFile(selected);
      setImportError(null);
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
      const result = await onImport(importFile);
      if (result.success && result.message) {
        await onSuccess(result.message);
        onClose();
      } else if (!result.success) {
        setImportError('导入失败，请检查 JSON 格式');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth='sm' fullWidth>
      <DialogTitle>
        导入数据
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
          选择之前导出的 JSON 文件来恢复导航站数据。导入会合并现有数据，不会覆盖已有内容。
        </DialogContentText>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Button variant='outlined' component='label'>
            选择文件
            <input type='file' hidden accept='.json' onChange={handleFileSelect} />
          </Button>
          {importFile && (
            <Alert severity='info'>
              已选择文件: {importFile.name} ({(importFile.size / 1024).toFixed(1)} KB)
            </Alert>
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
          disabled={!importFile || loading}
        >
          {loading ? '导入中...' : '开始导入'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
