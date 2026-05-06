-- Reparación idempotente: si `mobile_app_android_settings` se creó sin columna `id` (script manual incompleto),
-- se añade PK y fila singleton. Seguro ejecutar más de una vez.

DO $$
BEGIN
    IF to_regclass('public.mobile_app_android_settings') IS NULL THEN
        RETURN;
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'mobile_app_android_settings'
          AND column_name = 'id'
    ) THEN
        ALTER TABLE public.mobile_app_android_settings
            ADD COLUMN id smallint NOT NULL DEFAULT 1;

        ALTER TABLE public.mobile_app_android_settings
            ADD CONSTRAINT mobile_app_android_settings_id_check CHECK (id = 1);

        ALTER TABLE public.mobile_app_android_settings
            ADD CONSTRAINT mobile_app_android_settings_pkey PRIMARY KEY (id);
    END IF;

    INSERT INTO public.mobile_app_android_settings (id, minimum_version_code)
    VALUES (1, NULL)
    ON CONFLICT (id) DO NOTHING;
END $$;

ALTER TABLE public.mobile_app_android_settings ENABLE ROW LEVEL SECURITY;
