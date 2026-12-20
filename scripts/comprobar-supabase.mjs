// Comprueba que la app llega al proyecto de Supabase: lee la tabla de prueba `todos`
// con la misma URL y clave publicable que usa la app (.env).
// Uso: npm run supabase:comprobar
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) {
  console.error('Faltan EXPO_PUBLIC_SUPABASE_URL o EXPO_PUBLIC_SUPABASE_ANON_KEY. Copia .env.example como .env.');
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });
const { data, error } = await supabase.from('todos').select('id, title');
if (error) {
  console.error('No se pudo leer de Supabase:', error.message);
  process.exit(1);
}
console.log('Conectado a Supabase. Filas en todos:', data);
