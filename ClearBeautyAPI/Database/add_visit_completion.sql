-- Выполнить ОДИН РАЗ в SQL Editor той же ветки Neon, к которой подключён сайт.
-- Только добавляем поля: существующие записи, мастера, отзывы и избранное сохраняются.
BEGIN;

ALTER TABLE bookings
    ADD COLUMN IF NOT EXISTS master_comment text,
    ADD COLUMN IF NOT EXISTS completed_at timestamp with time zone,
    ADD COLUMN IF NOT EXISTS master_read boolean NOT NULL DEFAULT false;

COMMIT;
