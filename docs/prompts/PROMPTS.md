# Prompts para Claude Code

Abre Claude Code en la carpeta `torno` (en la terminal, `claude`; o la pestaña Code de la app). Modelo **Opus 5.5**, modo auto y el esfuerzo de la tabla, puesto **antes** de pegar el prompt. Una sesión nueva por bloque.
El ciclo, las paradas y las decisiones ya tomadas están en `CLAUDE.md`: los prompts solo dicen qué bloque toca.

| Bloque | Fases (ramas) | Esfuerzo | Antes de empezar (Iván) |
|---|---|---|---|
| 0 | 0 (`fase-0-cimientos`) | `/effort max` | ✅ |
| A | 1 (`fase-1-nucleo-audio`) y 2 (`fase-2-motor-navegador`) | `/effort max` | — |
| B | 3 (`fase-3-sonidos`) y 4 (`fase-4-staging`) | `/effort max` | Secrets de Cloudflare (`CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`) e iPhone (si no, la fase 4 se aplaza) |
| C | 5 (`fase-5-modelo-3d`) y 6 (`fase-6-interaccion`) | `/effort max` | Nada para empezar (30-10); las pruebas del móvil, antes de la 5.b |
| D | 7 (`fase-7-web-producto`) | `/effort high` | — |
| E | 8 (`fase-8-pulido`) | `/effort max` | Nada para empezar (`@lhci/cli` aprobado el 01-11); tus pruebas en el móvil y el iPhone, al final |
| F | 9 (`fase-9-lanzamiento`) | `/effort high` | Parte sin el dominio, hecha (05-11). Para el lanzamiento, solo falta ivanchesa.com (las pruebas del móvil, los textos y las decisiones, hechos el 05-11) |
| G | 11 (`fase-11-marfil`) | `/effort max` | Nada: la maqueta está en `docs/maqueta/marfil/` y las fuentes, aprobadas (17-12) |
| H | 12 (`fase-12-canciones`) | `/effort max` | La fase 11, fusionada. Tras la 12.a, escuchar las canciones |
| I | 13 (`fase-13-mejoras`) | `/effort max` | Nada. En su propio worktree: el bloque H va a la vez |

## Empezar el proyecto
```
Lee CLAUDE.md y docs/PLAN.md entero y ejecuta el BLOQUE 0 en modo autónomo.
```

## Aplicar la revisión de un bloque y seguir
```
Aplica docs/revisiones/bloque-<X>.md (decisiones de Iván: <… o «ninguna»>) y ejecuta el BLOQUE <Y> en modo autónomo.
```

## Fase 4 en dos entregas (aplazada en el bloque B)
```
Aplica docs/revisiones/bloque-B.md y ejecuta la entrega 4.a (sin credenciales) en modo autónomo; para al terminarla.
```
```
Los secrets de Cloudflare están listos. El hosting pasa a Cloudflare Pages (PLAN D19 y fase 4): ejecuta la entrega 4.b en modo autónomo y cierra la fase 4.
```

## Tras la parada de la fase 5.a
```
Diseño <aprobado | aprobado con estos cambios: …>. Sigue con la 5.b y el resto del bloque C.
```

## Lanzamiento (bloque F, segunda parte)
Cuando ivanchesa.com responda (`/effort high`):
```
Aplica docs/revisiones/bloque-F.md (decisiones de Iván: sí a las dos, 05-11) y lanza la v1.0.0 con los pasos de docs/PENDIENTES.md («Fase 9: lo que falta para lanzar»), en orden. Para en el paso del dominio y avísame.
```
Cuando el dominio diga *Active* en Pages:
```
torno.ivanchesa.com ya está activo. Sigue con los pasos que faltan y cierra el bloque F.
```

## Rediseño «Marfil» (bloque G)
```
Haz el BLOQUE G (fase 11, rediseño «Marfil») en modo autónomo, según docs/PLAN.md §6. Para antes de fusionar y avísame.
```

## Canciones (bloque H)
```
Haz la entrega 12.a del BLOQUE H (fase 12, canciones) en modo autónomo, según docs/PLAN.md §6. Para al terminarla: Iván tiene que escuchar las canciones.
```
Cuando las haya escuchado:
```
Canciones: <se quedan todas | fuera estas: … | cambia esto: …>. Sigue con el resto del bloque H y para antes de fusionar.
```

## Mejoras (bloque I)
```
Haz el BLOQUE I (fase 13, mejoras) en modo autónomo, según docs/PLAN.md §6, en tu propio worktree. Para antes de fusionar y avísame.
```

## Retomar en una sesión nueva
```
Retoma el BLOQUE <X> en modo autónomo desde DIARIO.md, el informe en curso y git.
```

## Si algo se tuerce
```
Para y explícame en pocas líneas qué falla y qué opciones ves. No borres ni reviertas nada.
```
