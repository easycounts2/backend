// Comprueba que la app llega al proyecto de Supabase con la misma URL y clave publicable
// que usa la app (.env). Sin sesión iniciada, los permisos por fila devuelven 0 grupos:
// lo importante es que no haya error.
// Uso: npm run supabase:comprobar
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) {
  console.error('Faltan EXPO_PUBLIC_SUPABASE_URL o EXPO_PUBLIC_SUPABASE_ANON_KEY. Copia .env.example como .env.');
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });
const { data, error } = await supabase.from('groups').select('id').limit(1);
if (error) {
  console.error('No se pudo leer de Supabase:', error.message);
  process.exit(1);
}
console.log(`Conectado a Supabase. Grupos visibles sin sesión: ${data.length} (lo esperado es 0).`);
