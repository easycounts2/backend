# EasyCounts

Gastos compartidos conectados al banco. Para pisos, parejas, viajes y coparentalidad, con acceso de solo lectura para un abogado o mediador.

App nativa para iOS y Android (y web de apoyo) hecha con **Expo + React Native + TypeScript**, con **Supabase** (Postgres, autenticación, almacenamiento y funciones en servidor) detrás.

## Puesta en marcha

Requisitos: Node 22, npm y la app **Expo Go** en el móvil (o un emulador).

```bash
npm install
cp .env.example .env      # rellena la URL y la clave pública de Supabase (opcional al principio)
npm start                 # escanea el QR con la cámara (iOS) o con Expo Go (Android)
```

Sin `.env`, la app arranca en **modo local**: se puede navegar y diseñar sin backend.

## Comandos

| Comando             | Qué hace                                                           |
| ------------------- | ------------------------------------------------------------------ |
| `npm start`         | Servidor de desarrollo                                             |
| `npm run web`       | Abrir en el navegador                                              |
| `npm run typecheck` | Comprobar tipos de TypeScript                                      |
| `npm run lint`      | Revisar estilo y errores comunes                                   |
| `npm test`          | Pruebas (núcleo de cálculo, componentes)                           |
| `npm run check`     | La comprobación completa y rápida, la misma que el CI              |
| `npm run db:test`   | Migraciones y pruebas SQL en un Postgres temporal                  |
| `npm run db:types`  | Regenerar los tipos de la base de datos desde Supabase             |

## Estructura

```
src/
  app/                 Pantallas y navegación (Expo Router: cada archivo es una ruta)
    (auth)/            Públicas: bienvenida, registro, acceso
    (app)/(tabs)/      Privadas: Grupos, Movimientos, Actividad, Perfil
  domain/              Lógica de negocio pura y probada: dinero, repartos, saldos, liquidaciones
  components/ui/       Sistema de diseño: Text, Button, Card, TextField, Screen, Logo, Amount
  theme/               Colores, tipografía, espaciado (tokens de marca)
  lib/                 Supabase, sesión segura, variables de entorno
  i18n/                Textos en castellano
  features/            Un módulo por área (auth, groups, expenses, bank, legal, notifications)
supabase/
  migrations/          Esquema de base de datos versionado
  tests/               Pruebas de seguridad (RLS)
docs/                  Plan por fases, arquitectura y seguridad
```

## Documentación

- [Progreso](PROGRESS.md): estado, ruta de enero y siguiente paso.
- [Decisiones](DECISIONS.md): qué se decidió, cuándo y quién.
- [Arquitectura](docs/ARQUITECTURA.md): decisiones técnicas y por qué.
- [Seguridad](docs/SEGURIDAD.md): cómo se protegen los datos y el dinero.
- [Auditoría](docs/AUDITORIA.md): revisión del 23/12/2026 del sistema de trabajo, con sus riesgos.
- [Forma de trabajar](docs/TRABAJO.md) y [cómo se revisa](REVIEW.md).
