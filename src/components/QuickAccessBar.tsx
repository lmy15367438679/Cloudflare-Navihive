import { memo, useMemo, useState, useEffect, type CSSProperties } from 'react';
import { Box, Typography } from '@mui/material';
import BoltIcon from '@mui/icons-material/Bolt';
import StarIcon from '@mui/icons-material/Star';
import type { Site } from '../API/http';
import {
  buildIconCandidates,
  getAvatarHue,
  getDisplayDomain,
  getEffectiveSiteUrl,
  getEmojiIconText,
  getIconProxyUrl,
  isEmojiIcon,
} from '../utils/url';
import { recordRecentSite } from '../utils/recent';

interface QuickAccessBarProps {
  sites: Site[];
  favoriteIds: Set<number>;
  recentSiteIds: number[];
  iconApi?: string;
  networkMode?: 'external' | 'internal';
  onSiteVisit?: (siteId: number) => void;
}

interface QuickItem {
  site: Site;
  kind: 'favorite' | 'recent';
}

const QuickSiteIcon = memo(function QuickSiteIcon({
  site,
  iconApi,
}: {
  site: Site;
  iconApi?: string;
}) {
  const emoji = useMemo(
    () => (isEmojiIcon(site.icon) ? getEmojiIconText(site.icon) : ''),
    [site.icon]
  );
  const candidates = useMemo(
    () => (emoji ? [] : buildIconCandidates(site.icon, site.url, iconApi)),
    [emoji, site.icon, site.url, iconApi]
  );
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
  }, [site.icon, site.url, iconApi]);

  const raw = candidates[idx] || '';
  const src = raw ? getIconProxyUrl(raw) : '';
  const hue = useMemo(
    () => getAvatarHue(getDisplayDomain(site.url) || site.name),
    [site.url, site.name]
  );

  if (emoji) {
    return (
      <span className='quick-access-chip-icon quick-access-chip-icon--emoji' aria-hidden='true'>
        {emoji}
      </span>
    );
  }

  if (src) {
    return (
      <span className='quick-access-chip-icon'>
        <img
          src={src}
          alt=''
          loading='eager'
          decoding='async'
          onError={() => setIdx((prev) => prev + 1)}
        />
      </span>
    );
  }

  return (
    <span
      className='quick-access-chip-fallback'
      style={{ '--avatar-hue': String(hue) } as CSSProperties}
    >
      {(site.name || '?').charAt(0).toUpperCase()}
    </span>
  );
});

const QuickAccessBar = memo(function QuickAccessBar({
  sites,
  favoriteIds,
  recentSiteIds,
  iconApi,
  networkMode = 'external',
  onSiteVisit,
}: QuickAccessBarProps) {
  const items = useMemo<QuickItem[]>(() => {
    const siteById = new Map<number, Site>();
    for (const s of sites) {
      if (s.id != null) siteById.set(s.id, s);
    }

    const result: QuickItem[] = [];
    const seen = new Set<number>();

    for (const id of favoriteIds) {
      if (result.length >= 8) break;
      const site = siteById.get(id);
      if (!site || site.id == null || seen.has(site.id)) continue;
      seen.add(site.id);
      result.push({ site, kind: 'favorite' });
    }

    for (const id of recentSiteIds) {
      if (result.length >= 8) break;
      const site = siteById.get(id);
      if (!site || site.id == null || seen.has(site.id)) continue;
      seen.add(site.id);
      result.push({ site, kind: 'recent' });
    }

    return result;
  }, [sites, favoriteIds, recentSiteIds]);

  if (items.length === 0) return null;

  return (
    <Box
      component='section'
      aria-label='快捷直达'
      className='quick-access-bar'
      sx={{
        mb: 2.5,
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        flexWrap: { xs: 'nowrap', md: 'wrap' },
        overflowX: { xs: 'auto', md: 'visible' },
        pb: { xs: 0.5, md: 0 },
      }}
    >
      <Box
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 0.5,
          color: 'var(--text-tertiary)',
          flexShrink: 0,
          mr: 0.25,
        }}
      >
        <BoltIcon sx={{ fontSize: 15, color: 'var(--color-accent)' }} />
        <Typography
          component='span'
          sx={{
            fontSize: '12px',
            fontWeight: 600,
            letterSpacing: '0.02em',
            color: 'var(--text-secondary)',
            whiteSpace: 'nowrap',
          }}
        >
          快捷直达
        </Typography>
      </Box>

      {items.map(({ site, kind }) => {
        const href = getEffectiveSiteUrl(site, networkMode);
        return (
          <a
            key={site.id}
            href={href}
            target='_blank'
            rel='noopener noreferrer'
            className='quick-access-chip'
            title={href}
            onClick={() => {
              if (site.id != null) {
                recordRecentSite(site.id);
                onSiteVisit?.(site.id);
              }
            }}
            onAuxClick={(e) => {
              if (e.button === 1 && site.id != null) {
                recordRecentSite(site.id);
                onSiteVisit?.(site.id);
              }
            }}
          >
            <QuickSiteIcon site={site} iconApi={iconApi} />
            <span className='quick-access-chip-name'>{site.name}</span>
            {kind === 'favorite' && (
              <StarIcon
                sx={{ fontSize: 12, color: 'var(--color-warning)', flexShrink: 0 }}
                aria-hidden='true'
              />
            )}
          </a>
        );
      })}
    </Box>
  );
});

export default QuickAccessBar;
