# Arquitectura

## Decisiones

| Decisión          | Elegido                                 | Por qué                                                                                                                                          |
| ----------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| App               | Expo (React Native) + TypeScript        | Un solo código para iOS, Android y web; builds y envío a tiendas en la nube con EAS; actualizaciones sin pasar por la tienda para cambios de JS. |
| Navegación        | Expo Router                             | Rutas por archivos, enlaces profundos e invitaciones por enlace "gratis".                                                                        |
| Backend           | Supabase                                | Postgres con seguridad por fila, autenticación (email, Apple, Google), almacenamiento de tickets y funciones en servidor. Región UE.             |
| Dinero            | Céntimos enteros (`bigint`)             | Los decimales en coma flotante pierden céntimos. Un repartidor determinista reparte los céntimos sobrantes siempre igual.                        |
| Lógica de negocio | `src/domain`, sin dependencias de React | Se prueba sola, se puede reutilizar en el servidor y es auditable.                                                                               |
| Banco             | Agregador PSD2 vía Edge Functions       | EasyCounts no necesita licencia propia de AISP si usa un agregador regulado; las claves nunca están en el móvil.                                 |

## Capas

```
Pantallas (src/app)  →  features/*  →  domain (cálculo puro)
                           ↓
                      lib/supabase  →  Supabase (RLS)  →  Edge Functions  →  Agregador PSD2
```

- Las pantallas no calculan dinero: llaman a `domain`.
- La base de datos vuelve a validar todo (RLS y restricciones): nunca se confía solo en la app.
- Los saldos se calculan a partir de gastos y liquidaciones; no se guarda un "saldo" editable.

## Entornos

- `development`: Supabase local o proyecto de desarrollo.
- `preview`: builds internas (TestFlight / Play Internal).
- `production`: tiendas.
