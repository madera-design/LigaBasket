-- =============================================
-- MIGRACION 005: Control de pagos (inscripcion y fianza)
-- =============================================

-- 1. Costos por torneo (0 = el torneo no cobra ese concepto)
ALTER TABLE torneos
ADD COLUMN IF NOT EXISTS costo_inscripcion NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (costo_inscripcion >= 0),
ADD COLUMN IF NOT EXISTS costo_fianza NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (costo_fianza >= 0);

-- 2. Pagos por equipo y torneo
-- Va en tabla aparte porque torneo_equipos e inscripciones son de lectura publica
-- (e inscripciones ademas acepta altas publicas). Sin registro = pago pendiente.
-- Un equipo inscrito por enlace tiene primero inscripcion_id; equipo_id se llena
-- cuando se crea el equipo.
CREATE TABLE IF NOT EXISTS torneo_pagos (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    torneo_id UUID NOT NULL REFERENCES torneos(id) ON DELETE CASCADE,
    equipo_id UUID REFERENCES equipos(id) ON DELETE CASCADE,
    inscripcion_id UUID UNIQUE REFERENCES inscripciones(id) ON DELETE SET NULL,
    inscripcion_pagada BOOLEAN NOT NULL DEFAULT false,
    inscripcion_pagada_en TIMESTAMP WITH TIME ZONE,
    fianza_pagada BOOLEAN NOT NULL DEFAULT false,
    fianza_pagada_en TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(torneo_id, equipo_id)
);

-- 3. RLS: sin acceso publico, ni siquiera de lectura
ALTER TABLE torneo_pagos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin gestiona pagos" ON torneo_pagos;
CREATE POLICY "Admin gestiona pagos" ON torneo_pagos
  FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');

-- 4. Refrescar el esquema de la API de Supabase
NOTIFY pgrst, 'reload schema';
