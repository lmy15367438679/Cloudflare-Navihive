-- 升级到 Schema v3：为分组增加自定义图标/Emoji，为站点增加内网/备用链接
ALTER TABLE groups ADD COLUMN icon TEXT DEFAULT '';
ALTER TABLE sites ADD COLUMN internal_url TEXT DEFAULT '';
