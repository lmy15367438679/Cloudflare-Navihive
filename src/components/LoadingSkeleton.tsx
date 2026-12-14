import { Box, Skeleton } from '@mui/material';

const SKELETON_GROUP_COUNTS = [5, 8, 5];

export default function LoadingSkeleton() {
  return (
    <Box
      sx={{
        minHeight: '100px',
        animation: 'fadeIn 200ms ease-out',
        '@keyframes fadeIn': { from: { opacity: 0 }, to: { opacity: 1 } },
      }}
    >
      {SKELETON_GROUP_COUNTS.map((cardCount, groupIdx) => (
        <Box key={groupIdx} sx={{ mb: 4 }}>
          {/* 与 GroupCard header 对齐 */}
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              minHeight: 44,
              pb: 1.25,
              mb: 1.5,
              borderBottom: '1px solid var(--color-border)',
            }}
          >
            <Skeleton variant='rounded' width={24} height={24} animation={false} />
            <Skeleton variant='text' width={110} height={22} animation={false} />
          </Box>

          {/* 与 GroupCard 真实网格列数对齐（1/2/3/4/5 列），避免加载完成后跳动（CLS） */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: '1fr',
                sm: 'repeat(2, minmax(0, 1fr))',
                md: 'repeat(3, minmax(0, 1fr))',
                lg: 'repeat(4, minmax(0, 1fr))',
                xl: 'repeat(5, minmax(0, 1fr))',
              },
              gap: 2,
            }}
          >
            {Array.from({ length: cardCount }, (_, i) => (
              <Box
                key={i}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.4,
                  p: 1.5,
                  borderRadius: 'var(--radius-lg)',
                  border: '1px solid var(--color-border)',
                  bgcolor: 'var(--color-card)',
                  minHeight: 68,
                }}
              >
                <Skeleton
                  variant='rounded'
                  width={34}
                  height={34}
                  animation={false}
                  sx={{ flexShrink: 0, borderRadius: '8px' }}
                />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Skeleton variant='text' width='62%' height={18} animation={false} />
                  <Skeleton variant='text' width='84%' height={14} animation={false} />
                </Box>
              </Box>
            ))}
          </Box>
        </Box>
      ))}
    </Box>
  );
}
