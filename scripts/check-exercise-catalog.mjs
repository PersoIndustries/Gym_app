/**
 * Verifica que las migraciones de ejercicios estén aplicadas en el proyecto remoto.
 * Uso: node --env-file=.env scripts/check-exercise-catalog.mjs
 */
const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Falta SUPABASE_URL / SUPABASE_SECRET_KEY en .env");
  process.exit(1);
}

const headers = {
  apikey: key,
  Authorization: `Bearer ${key}`,
  Accept: "application/json",
};

async function get(path) {
  const res = await fetch(`${url}/rest/v1/${path}`, { headers });
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text; }
  return { ok: res.ok, status: res.status, body };
}

const checks = [];
function pass(name, detail) { checks.push({ ok: true, name, detail }); console.log(`OK  ${name}${detail ? ` — ${detail}` : ""}`); }
function fail(name, detail) { checks.push({ ok: false, name, detail }); console.error(`FAIL ${name} — ${detail}`); }

// 1) Catálogo plataforma
{
  const r = await get("exercises?tenant_id=is.null&select=id,name,description,image_url,unit&order=name&limit=20");
  if (!r.ok) fail("platform exercises", `${r.status} ${JSON.stringify(r.body)}`);
  else if (!Array.isArray(r.body) || r.body.length === 0) fail("platform exercises", "sin filas (¿semilla aplicada?)");
  else {
    const withDesc = r.body.filter((e) => e.description).length;
    pass("platform exercises", `${r.body.length} filas, ${withDesc} con description`);
  }
}

// 2) Columnas nuevas en ejercicios de box (select description/image_url)
{
  const r = await get("exercises?tenant_id=not.is.null&select=id,name,description,image_url&limit=1");
  if (!r.ok) fail("exercise columns description/image_url", `${r.status} ${JSON.stringify(r.body)}`);
  else pass("exercise columns description/image_url", "select OK");
}

// 3) exercise_activity_types
{
  const r = await get("exercise_activity_types?select=exercise_id,activity_type_id&limit=1");
  if (!r.ok) fail("exercise_activity_types", `${r.status} ${JSON.stringify(r.body)}`);
  else pass("exercise_activity_types", `tabla OK (${Array.isArray(r.body) ? r.body.length : 0} filas muestra)`);
}

// 4) tenant_hidden_exercises
{
  const r = await get("tenant_hidden_exercises?select=tenant_id,exercise_id&limit=1");
  if (!r.ok) fail("tenant_hidden_exercises", `${r.status} ${JSON.stringify(r.body)}`);
  else pass("tenant_hidden_exercises", "tabla OK");
}

const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} checks OK`);
process.exit(failed.length ? 1 : 0);
