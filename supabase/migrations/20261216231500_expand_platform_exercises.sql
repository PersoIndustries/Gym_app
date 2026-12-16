-- Amplía el catálogo Meowscle (Hyrox, CrossFit, Running, KB, etc.)
-- y reasigna vínculos a actividades del catálogo de forma más precisa.

-- Mejorar textos de los existentes.
UPDATE public.exercises e SET
  description = v.description,
  updated_at = now()
FROM (VALUES
  ('Back Squat', 'Sentadilla trasera. Barra sobre la espalda alta o baja; baja controlada al menos a paralelo y vuelve a de pie con cadera y rodillas extendidas.'),
  ('Front Squat', 'Sentadilla frontal. Barra en rack frontal (dedos o brazos cruzados); tronco más erguido que en back squat.'),
  ('Deadlift', 'Peso muerto convencional. Barra desde el suelo hasta extensión completa de cadera, con espalda neutra.'),
  ('Clean', 'Cargada completa (squat clean). Barra del suelo a los hombros recibiendo en sentadilla profunda.'),
  ('Power Clean', 'Cargada de potencia. Recepción por encima del paralelo, sin sentadilla completa.'),
  ('Snatch', 'Arrancada. Barra del suelo a brazos extendidos por encima de la cabeza en un tiempo.'),
  ('Push Jerk', 'Envión. Desde los hombros: dip-drive y recepción con brazos extendidos (split o power).'),
  ('Strict Press', 'Press militar estricto. Sin impulso de piernas; barra desde hombros hasta extensión total.'),
  ('Bench Press', 'Press de banca. Desde el pecho hasta extensión de brazos, tumbado en banco.'),
  ('Thruster', 'Sentadilla frontal + press en un solo movimiento continuo (front squat into press).'),
  ('Pull-ups', 'Dominadas. Desde cuelgue muerto hasta barbilla por encima de la barra (kipping o strict según el WOD).'),
  ('Burpees', 'Burpee. Pecho al suelo, pecho y muslos tocan, salto y palmada (o estándar del WOD) en cada repetición.'),
  ('Row (m)', 'Remo en máquina. Distancia en metros; damper y ritmo según el WOD.'),
  ('Wall Balls', 'Wall ball. Sentadilla con balón medicinal y lanzamiento a la diana marcada; recepción en sentadilla.')
) AS v(name, description)
WHERE e.tenant_id IS NULL AND e.name = v.name;

-- Nuevos ejercicios de plataforma (idempotente por nombre).
INSERT INTO public.exercises (tenant_id, name, category, uses_load, unit, rm_lift, description)
SELECT NULL, v.name, v.category, v.uses_load, v.unit, v.rm_lift, v.description
FROM (VALUES
  -- CrossFit / gimnásticos / metcon
  ('Box Jump', 'gymnastics', false, 'reps', NULL::text,
   'Salto al cajón. Ambos pies aterrizan encima; extensión de cadera arriba. Altura según el WOD.'),
  ('Double Unders', 'gymnastics', false, 'reps', NULL,
   'Doble salto de comba. La cuerda pasa dos veces bajo los pies en cada salto.'),
  ('Toes-to-Bar', 'gymnastics', false, 'reps', NULL,
   'Pies a la barra. Desde cuelgue, ambos pies tocan la barra entre las manos (kipping o strict).'),
  ('Handstand Push-ups', 'gymnastics', false, 'reps', NULL,
   'Fondos en pino. Cabeza toca el suelo (o deficit) y brazos se extienden; con o sin pared según el WOD.'),
  ('Muscle-up', 'gymnastics', false, 'reps', NULL,
   'Muscle-up en anillas o barra. Del cuelgue a apoyo por encima del aparato en un movimiento.'),
  ('Ring Dips', 'gymnastics', false, 'reps', NULL,
   'Fondos en anillas. Desde apoyo, baja hasta hombros por debajo de los codos y vuelve a extensión.'),
  ('Rope Climb', 'gymnastics', false, 'reps', NULL,
   'Ascenso por cuerda. Toca la marca superior (o el techo) y baja controlado; estilo según el WOD.'),
  ('Overhead Squat', 'weightlifting', true, 'kg', 'Snatch',
   'Sentadilla con barra por encima de la cabeza, brazos extendidos; baja a profundidad y vuelve a de pie.'),
  ('Hang Power Clean', 'weightlifting', true, 'kg', 'Clean',
   'Cargada de potencia desde el hang (barra por encima de la rodilla), recepción alta.'),
  ('Push Press', 'weightlifting', true, 'kg', 'Strict Press',
   'Press con impulso de piernas (dip-drive) sin flexión de rodillas en la recepción.'),
  ('Sumo Deadlift High Pull', 'metcon', true, 'kg', 'Deadlift',
   'Peso muerto sumo + jalón alto hasta debajo de la barbilla; codos por encima de la barra.'),

  -- Hyrox
  ('SkiErg', 'monostructural', false, 'm', NULL,
   'SkiErg. Distancia en metros (o calorías si el WOD lo indica); tracción de brazos y tronco.'),
  ('SkiErg (cal)', 'monostructural', false, 'cal', NULL,
   'SkiErg por calorías. Ritmo constante; tracción completa en cada pull.'),
  ('Sled Push', 'metcon', true, 'm', NULL,
   'Empuje de trineo. Distancia en metros; carga según el estándar Hyrox o del box.'),
  ('Sled Pull', 'metcon', true, 'm', NULL,
   'Tracción de trineo (cuerda). Distancia en metros; mantén tensión continua.'),
  ('Farmers Carry', 'metcon', true, 'm', NULL,
   'Paseo del granjero. Caminar la distancia con pesas o asas a los lados; postura erguida.'),
  ('Sandbag Lunges', 'metcon', true, 'm', NULL,
   'Zancadas con saco. Distancia en metros; saco sobre hombros o según estándar Hyrox.'),
  ('Burpee Broad Jump', 'metcon', false, 'm', NULL,
   'Burpee + salto largo. Tras el burpee, salto horizontal; distancia acumulada o reps según WOD.'),
  ('Walking Lunges', 'metcon', false, 'm', NULL,
   'Zancadas caminando. Distancia en metros; rodilla trasera cerca del suelo.'),

  -- Running / trail / cardio
  ('Run', 'monostructural', false, 'm', NULL,
   'Carrera. Distancia en metros (pista, cinta o exterior). Ritmo según el WOD.'),
  ('Run (km)', 'monostructural', false, 'km', NULL,
   'Carrera en kilómetros. Ideal para series largas, trail o bloques de endurance.'),
  ('Run (time)', 'monostructural', false, 'time', NULL,
   'Carrera por tiempo. Duración objetivo; ritmo libre o prescrito.'),
  ('Assault Bike', 'monostructural', false, 'cal', NULL,
   'Bicicleta de aire por calorías. Pedalea con brazos y piernas; damper según el WOD.'),
  ('Assault Bike (m)', 'monostructural', false, 'm', NULL,
   'Bicicleta de aire por distancia (metros equivalentes en la consola).'),
  ('Echo Bike', 'monostructural', false, 'cal', NULL,
   'Echo Bike por calorías. Similar a assault; estándar en muchos boxes.'),

  -- Remo / spinning / natación
  ('Row (cal)', 'monostructural', false, 'cal', NULL,
   'Remo por calorías. Misma técnica que metros; marca en calorías de la consola.'),
  ('Row (time)', 'monostructural', false, 'time', NULL,
   'Remo por tiempo. Duración fija; mantén ritmo y técnica.'),
  ('Spinning', 'monostructural', false, 'time', NULL,
   'Ciclo indoor. Tiempo o bloques de resistencia/cadencia según la sesión.'),
  ('Swim', 'monostructural', false, 'm', NULL,
   'Natación. Distancia en metros; estilo libre salvo que el WOD indique otro.'),

  -- Kettlebells
  ('Kettlebell Swing', 'metcon', true, 'kg', NULL,
   'Swing de kettlebell (ruso o americano). Cadera explosiva; brazos relajados.'),
  ('Goblet Squat', 'weightlifting', true, 'kg', 'Front Squat',
   'Sentadilla goblet. KB o disco delante del pecho; codos bajos, tronco erguido.'),
  ('Turkish Get-up', 'metcon', true, 'kg', NULL,
   'Turkish get-up. De tumbado a de pie con KB o disco bloqueado arriba; lado a lado.'),
  ('Kettlebell Clean', 'metcon', true, 'kg', 'Clean',
   'Cargada con kettlebell a rack. Un brazo o doble según el WOD.'),
  ('Kettlebell Snatch', 'metcon', true, 'kg', 'Snatch',
   'Arrancada con kettlebell a extensión total por encima de la cabeza.'),

  -- Powerlifting / fuerza extra
  ('Romanian Deadlift', 'weightlifting', true, 'kg', 'Deadlift',
   'Peso muerto rumano. Bisagra de cadera con ligera flexión de rodillas; siente isquios.'),
  ('Barbell Row', 'weightlifting', true, 'kg', NULL,
   'Remo con barra. Torso inclinado; barra al abdomen bajo, espalda neutra.'),
  ('Hip Thrust', 'weightlifting', true, 'kg', NULL,
   'Hip thrust. Hombros en banco; extensión de cadera con barra o disco sobre la pelvis.'),

  -- Boxeo / combate / estudio
  ('Shadow Boxing', 'metcon', false, 'time', NULL,
   'Sombra. Tiempo de golpes sin contacto; guardia y pie activo.'),
  ('Heavy Bag', 'metcon', false, 'time', NULL,
   'Saco pesado. Rounds por tiempo; combos y pie según la sesión.'),
  ('Plank', 'gymnastics', false, 'time', NULL,
   'Plancha. Apoyo en antebrazos o manos; cuerpo alineado el tiempo indicado.'),
  ('Hollow Hold', 'gymnastics', false, 'time', NULL,
   'Hollow hold. Espalda pegada al suelo, hombros y piernas elevados; core activo.'),
  ('Push-ups', 'gymnastics', false, 'reps', NULL,
   'Flexiones. Pecho cerca del suelo y extensión de brazos; rodillas solo si el WOD lo permite.'),
  ('Sit-ups', 'gymnastics', false, 'reps', NULL,
   'Abdominales. Hombros al suelo y torso arriba hasta tocar pies o marca (AbMat si aplica).'),
  ('Air Squat', 'gymnastics', false, 'reps', NULL,
   'Sentadilla libre. Sin carga; profundidad al menos a paralelo.'),
  ('Lunges', 'gymnastics', false, 'reps', NULL,
   'Zancadas. Alternas o caminando; rodilla trasera cerca del suelo.'),
  ('Jumping Jacks', 'metcon', false, 'reps', NULL,
   'Saltos de tijera. Piernas y brazos abiertos/cerrados en cada salto.'),
  ('Mountain Climbers', 'metcon', false, 'reps', NULL,
   'Mountain climbers. En plancha, rodillas al pecho de forma alterna.')
) AS v(name, category, uses_load, unit, rm_lift, description)
WHERE NOT EXISTS (
  SELECT 1 FROM public.exercises e WHERE e.tenant_id IS NULL AND e.name = v.name
);

-- Reasignar vínculos de actividades: limpia y vuelve a mapear con criterio.
DELETE FROM public.exercise_catalog_activities eca
USING public.exercises e
WHERE eca.exercise_id = e.id AND e.tenant_id IS NULL;

INSERT INTO public.exercise_catalog_activities (exercise_id, activity_name)
SELECT e.id, a.activity_name
FROM public.exercises e
JOIN LATERAL (
  SELECT unnest(
    CASE e.name
      -- Halterofilia / Powerlifting
      WHEN 'Back Squat' THEN ARRAY['Halterofilia','Powerlifting','CrossFit','Funcional']
      WHEN 'Front Squat' THEN ARRAY['Halterofilia','Powerlifting','CrossFit','Funcional']
      WHEN 'Deadlift' THEN ARRAY['Halterofilia','Powerlifting','CrossFit','Funcional','Hyrox']
      WHEN 'Romanian Deadlift' THEN ARRAY['Halterofilia','Powerlifting','Funcional']
      WHEN 'Bench Press' THEN ARRAY['Halterofilia','Powerlifting','Funcional']
      WHEN 'Strict Press' THEN ARRAY['Halterofilia','Powerlifting','CrossFit','Funcional']
      WHEN 'Push Press' THEN ARRAY['Halterofilia','CrossFit','Funcional']
      WHEN 'Clean' THEN ARRAY['Halterofilia','CrossFit']
      WHEN 'Power Clean' THEN ARRAY['Halterofilia','CrossFit','Funcional']
      WHEN 'Hang Power Clean' THEN ARRAY['Halterofilia','CrossFit']
      WHEN 'Snatch' THEN ARRAY['Halterofilia','CrossFit']
      WHEN 'Push Jerk' THEN ARRAY['Halterofilia','CrossFit']
      WHEN 'Overhead Squat' THEN ARRAY['Halterofilia','CrossFit']
      WHEN 'Barbell Row' THEN ARRAY['Halterofilia','Powerlifting','Funcional']
      WHEN 'Hip Thrust' THEN ARRAY['Halterofilia','Powerlifting','Funcional']
      WHEN 'Goblet Squat' THEN ARRAY['Kettlebells','Funcional','CrossFit','HIIT']

      -- CrossFit classics
      WHEN 'Thruster' THEN ARRAY['CrossFit','HIIT','Funcional','Hyrox']
      WHEN 'Wall Balls' THEN ARRAY['CrossFit','Hyrox','HIIT','Funcional']
      WHEN 'Burpees' THEN ARRAY['CrossFit','Hyrox','HIIT','Funcional']
      WHEN 'Pull-ups' THEN ARRAY['CrossFit','Gimnásticos','Funcional']
      WHEN 'Box Jump' THEN ARRAY['CrossFit','Hyrox','HIIT','Funcional']
      WHEN 'Double Unders' THEN ARRAY['CrossFit','HIIT','Funcional']
      WHEN 'Toes-to-Bar' THEN ARRAY['CrossFit','Gimnásticos']
      WHEN 'Handstand Push-ups' THEN ARRAY['CrossFit','Gimnásticos']
      WHEN 'Muscle-up' THEN ARRAY['CrossFit','Gimnásticos']
      WHEN 'Ring Dips' THEN ARRAY['CrossFit','Gimnásticos']
      WHEN 'Rope Climb' THEN ARRAY['CrossFit','Gimnásticos']
      WHEN 'Sumo Deadlift High Pull' THEN ARRAY['CrossFit','Funcional','HIIT']
      WHEN 'Air Squat' THEN ARRAY['CrossFit','HIIT','Funcional','Open Box']
      WHEN 'Push-ups' THEN ARRAY['CrossFit','HIIT','Funcional','Open Box']
      WHEN 'Sit-ups' THEN ARRAY['CrossFit','HIIT','Funcional']
      WHEN 'Lunges' THEN ARRAY['CrossFit','Hyrox','Funcional','HIIT']
      WHEN 'Walking Lunges' THEN ARRAY['Hyrox','CrossFit','Funcional']
      WHEN 'Jumping Jacks' THEN ARRAY['HIIT','Funcional','Open Box']
      WHEN 'Mountain Climbers' THEN ARRAY['HIIT','Funcional','CrossFit']
      WHEN 'Plank' THEN ARRAY['Funcional','Movilidad','CrossFit','Open Box']
      WHEN 'Hollow Hold' THEN ARRAY['Gimnásticos','CrossFit','Funcional']

      -- Hyrox station-ish
      WHEN 'SkiErg' THEN ARRAY['Hyrox','CrossFit','Remo','Funcional']
      WHEN 'SkiErg (cal)' THEN ARRAY['Hyrox','CrossFit','Funcional']
      WHEN 'Sled Push' THEN ARRAY['Hyrox','Funcional','CrossFit']
      WHEN 'Sled Pull' THEN ARRAY['Hyrox','Funcional','CrossFit']
      WHEN 'Farmers Carry' THEN ARRAY['Hyrox','Funcional','CrossFit','Kettlebells']
      WHEN 'Sandbag Lunges' THEN ARRAY['Hyrox','Funcional']
      WHEN 'Burpee Broad Jump' THEN ARRAY['Hyrox','CrossFit','HIIT']

      -- Cardio
      WHEN 'Row (m)' THEN ARRAY['Remo','CrossFit','Hyrox','Funcional']
      WHEN 'Row (cal)' THEN ARRAY['Remo','CrossFit','Hyrox','Funcional']
      WHEN 'Row (time)' THEN ARRAY['Remo','CrossFit','Funcional']
      WHEN 'Run' THEN ARRAY['Running','Trail running','Hyrox','CrossFit','Funcional']
      WHEN 'Run (km)' THEN ARRAY['Running','Trail running','Hyrox']
      WHEN 'Run (time)' THEN ARRAY['Running','Trail running','Funcional']
      WHEN 'Assault Bike' THEN ARRAY['CrossFit','HIIT','Hyrox','Funcional']
      WHEN 'Assault Bike (m)' THEN ARRAY['CrossFit','HIIT','Funcional']
      WHEN 'Echo Bike' THEN ARRAY['CrossFit','HIIT','Funcional']
      WHEN 'Spinning' THEN ARRAY['Spinning','Funcional']
      WHEN 'Swim' THEN ARRAY['Natación']

      -- KB
      WHEN 'Kettlebell Swing' THEN ARRAY['Kettlebells','CrossFit','HIIT','Funcional','Hyrox']
      WHEN 'Turkish Get-up' THEN ARRAY['Kettlebells','Funcional','Movilidad']
      WHEN 'Kettlebell Clean' THEN ARRAY['Kettlebells','CrossFit','Funcional']
      WHEN 'Kettlebell Snatch' THEN ARRAY['Kettlebells','CrossFit','Funcional']

      -- Combate / estudio
      WHEN 'Shadow Boxing' THEN ARRAY['Boxeo','Kickboxing','HIIT']
      WHEN 'Heavy Bag' THEN ARRAY['Boxeo','Kickboxing']

      ELSE ARRAY['Funcional','CrossFit']
    END
  ) AS activity_name
) a ON true
WHERE e.tenant_id IS NULL
  AND EXISTS (SELECT 1 FROM public.activity_catalog() c WHERE c.name = a.activity_name)
ON CONFLICT DO NOTHING;
