# Informe: Fase 12 (canciones)

- **Rama:** `fase-12-canciones` (desde el `main` local, `de6804e`), solo en local: sin fusionar, sin push y sin etiqueta
- **Fecha:** 12.a, 2026-12-23
- **Estado:** en curso. **Entrega 12.a terminada: parada prevista** hasta que Iván escuche las canciones y diga cuáles se quedan. Las entregas 12.b a 12.h, sin empezar

## 0. Plan de la fase

**Encargo** (Iván, 22-12): «me gustaría tener la opción de poner alguna canción»; entera, no un trozo en bucle, «y pon unas cuantas para que jueguen». La sesión de estrategia pide solo la **12.a**, en modo autónomo, y parar: «Que suenen a música y no a demo es lo que más importa de esta entrega».

**Plan de la 12.a:**
1. Consultar ediciones de dominio público de los tres clásicos y apuntarlas en `docs/FUENTES.md`.
2. Fijar el tempo y el tono de cada canción para que los bucles de la colección encajen encima.
3. Escribir el motor (`audio/synth/songs/`, TS puro y determinista): partitura, interpretación, instrumentos, mesa de mezclas y acabado.
4. Arreglar los tres clásicos y componer las tres originales, con principio, desarrollo y final.
5. Medir y corregir cada una: nota a nota, pista a pista y en la mezcla.
6. Tests de las notas, de los instrumentos, de la mesa y del resultado; script que las exporta a WAV fuera de git.
7. `npm run check`, revisión independiente y parada.

**Riesgos:** que suenen a demo (no se arregla con código: por eso la parada va aquí); el tiempo de render en el móvil; y que los tests, con seis canciones de casi dos minutos, alarguen `npm run check`.

**Skills consultadas:** `dataviz`, para la figura de §7. No hay skill de audio.

## 1. Resumen

Las seis canciones están escritas, probadas y exportadas a WAV en `C:\Users\ivan\Ivan Chesa AI\torno-canciones\`, con un `LEEME.md` que dice cuál es cuál. Tres son originales (CANDIL, RONDA y RIBERA) y tres, clásicos de dominio público con arreglo propio (el Preludio en do mayor de Bach, «Para Elisa» de Beethoven y la «Gymnopédie n.º 1» de Satie). Cada una es una partitura en datos que un motor nuevo toca, mezcla y termina, siempre igual. No hay muestras, grabaciones ni audio de IA, ni dependencias nuevas.

**Lo que no se puede dar por hecho: yo no oigo.** Lo que digo aquí sale de medir notas, niveles, espectro y tiempos. Si suenan bien lo decide Iván al escucharlas.

En la web no cambia nada todavía: las canciones no están conectadas al instrumento (12.b).

## 2. Criterios de aceptación

**Lo que pide la 12.a:**

| Punto | ✅/❌ | Evidencia |
|---|---|---|
| Seis canciones como partituras deterministas en `audio/synth/songs/`, con BPM, tono, duración y estructura | ✅ | `catalog.ts`. De 4 a 7 partes cada una, con principio, desarrollo y final (§3). Ningún tramo de ocho compases de las originales vuelve igual (`originals.spec.ts`). Dos renders seguidos dan los mismos bytes, y la huella es la misma en Node con Windows, en Node con Linux, en Chromium 156 y en WebKit 27.2 |
| Entre uno y dos minutos | ✅, salvo el Preludio | De 1:39 a 1:54. El Preludio dura 2:12 porque va entero (§4, 2) |
| Tests | ✅ | §6. Las notas de los clásicos se comprueban contra una transcripción escrita aparte; los 22 instrumentos afinados, contra su frecuencia; y la sonoridad, contra los casos de la EBU |
| Fuentes de los clásicos, con edición y fecha de muerte | ✅ | `docs/FUENTES.md`, «Las obras clásicas» |
| Script que las exporta a WAV fuera de git | ✅ | `npm run export:songs`: seis WAV de 24 bits a 48 kHz y el `LEEME.md`, en 18 s |
| Niveles, picos y espectro comprobados | ✅ | §3 y §7. Las mismas cifras con una segunda herramienta, escrita aparte en Python sobre los WAV ya exportados |
| `npm run check` en verde | ✅ | §6 |

**Los de la fase** (`docs/PLAN.md` §6):

| Criterio | Estado | Evidencia |
|---|---|---|
| Iván ha elegido las canciones tras escucharlas | ⏳ | Es la parada de ahora |
| Poner una canción cuesta dos pulsaciones como mucho y nada suena antes | — | 12.e |
| Disco, brazo y tempo, sin clics ni deriva | — | 12.b y 12.c |
| 0 peticiones de red con un archivo propio | — | 12.d |
| CPU ≥ 100× con 4 capas y canción; memoria medida | — | 12.b. Ya está medido lo que cuesta el render (§6) |
| Los `.torno` antiguos se abren igual | — | 12.f |
| JS de la primera visita sin cambios: las canciones, fuera del bundle inicial | ✅ por ahora | `check-bundles`: el JS inicial no cambia, y nada de `audio/synth/` puede entrar en él |
| axe sin violaciones, con teclado y sin WebGL | — | 12.e |

## 3. Tareas del plan

| Tarea | Estado | Notas |
|---|---|---|
| 12.a Las canciones | hecha, salvo la conexión con el worker | El render en `synth.worker` y el aviso de carga pasan a la 12.b (§4, 1) |
| 12.b a 12.h | no empezadas | Esperan a que Iván elija |

### Las seis canciones

| Canción | Tempo y tono | Dura | Pistas y notas | Sonoridad | Pico real | Variación (LRA) | Partes |
|---|---|---|---|---|---|---|---|
| **CANDIL**, original | 90, Re menor | 1:54 | 10 · 1871 | −16,2 LUFS | −1,2 dBTP | 4,9 LU | entrada · tema · tema, segunda vuelta · parte central · tema con todos · despedida |
| **RONDA**, original | 120, Sol menor | 1:48 | 15 · 3340 | −15,3 | −3,2 | 6,0 | entrada · ronda · subida · estribillo · calma · estribillo final · salida |
| **RIBERA**, original | 101, Mi menor | 1:52 | 10 · 2339 | −16,1 | −1,2 | 5,6 | guitarra sola · tema · estribillo · danza · tema a dos voces · coda · guitarra sola, final |
| **Preludio en do mayor**, Bach | 67,5, Do mayor | 2:12 | 11 · 1011 | −18,0 | −3,8 | 7,9 | piano solo · entra la cuerda · contramelodía · descenso · pedal de dominante · coda |
| **Para Elisa**, Beethoven | 67,5, La menor | 1:41 | 11 · 1333 | −17,0 | −1,2 | 7,0 | caja de música · piano · segunda parte · episodio en fa · vuelve el tema · coda |
| **Gymnopédie n.º 1**, Satie | 75,7, Re mayor | 1:39 | 8 · 445 | −18,0 | −1,6 | 7,9 | piano · ocarina y trío · parte central · final en menor |

- **CANDIL** es jazz tranquilo de madrugada: piano eléctrico solo entre grillos, vibráfono con contrabajo y escobillas, una ocarina en la parte central y el tema con todos al final.
- **RONDA** es electrónica de noche, la más movida: un arpegio que se abre, un bombo a cuatro, un gancho de tres, tres y dos, y una calma en la que el piano y la ocarina tocan el mismo gancho al doble de lento.
- **RIBERA** es una canción de camino: guitarra de nailon, ocarina y percusión de cántaro, con una danza de marimba y kalimba en medio.
- **Preludio:** el piano toca la obra entera, sin cambiar una nota. Por debajo llegan los graves, la cuerda, una contramelodía propia (no es la de Gounod), el arpa y el coro, hasta el pedal de dominante.
- **Para Elisa:** de una caja de música a un piano con cuerda, contrabajo y escobillas; el tema vuelve con una voz nueva de flauta y la caja de música lo repite hasta quedarse sin cuerda.
- **Gymnopédie:** un trío de madrugada. La melodía pasa del piano a la ocarina, crece con la cuerda y acaba en menor, como la original.

### Cómo se han repasado

Cada una ha pasado por varias vueltas de medir y corregir:
- **Las notas:** tono, choques de semitono entre pistas, repeticiones y notas imposibles. Las originales están en su tono (el 99,4 % del tiempo que suena CANDIL; el 100 % en RONDA y RIBERA).
- **Cada pista sola:** ataque a tiempo, afinación, finales sin chasquido y sitio en el espectro.
- **La mezcla:** nivel de cada pista respecto a las demás, graves en su sitio, correlación entre canales (de 0,70 a 0,91: ancho sin perder nada en un altavoz mono, 0,7 dB como mucho), continua por debajo de −80 dBFS y silencio limpio al empezar y al acabar.
- **La forma:** la sonoridad de cada parte. Entre la más floja y la más fuerte hay de 3,9 a 9,5 dB.

Errores que salieron midiendo y ya están corregidos: chasquidos al acabar las frases de los vientos, cuerda y coro que entraban tarde, últimos acordes cortados antes de apagarse, un Preludio demasiado oscuro, choques de armonía y un estribillo final de RONDA que repetía el primero casi igual.

## 4. Desviaciones del plan y motivo

1. **El render en `synth.worker`, el trozo aparte y el aviso de carga pasan a la 12.b.** El plan los pone en la 12.a, pero necesitan mensajes nuevos en `protocol.ts` y `PROTOCOL_VERSION` + 1, que son de la 12.b, y no hay dónde elegir una canción hasta la 12.e. Lo que sí está comprobado es que funcionará: las canciones se renderizan en un worker de Chromium y de WebKit, y Angular las saca a su propio trozo con un `import()` dentro de `synth.worker` (§10, 1).
2. **El Preludio dura 2:12**, doce segundos más de los dos minutos. Tocado entero no baja de ahí sin correr o sin cambiar el tempo que lo empareja con los bucles. Prefiero dejarlo entero y que lo decida Iván: la alternativa es quitar cuatro compases.
3. **Dos clásicos van recortados.** A «Para Elisa» le falta el segundo episodio, el de las notas repetidas en el bajo. La Gymnopédie toca los compases 1 a 31 y el segundo final, porque la pieza repite casi lo mismo dos veces. Las dos quedan por debajo de los dos minutos.
4. **`npm test` tiene una parte más, `npm run test:songs`.** Renderiza las seis canciones enteras, sin cobertura. Dentro de `test:node`, la cobertura las hacía unas seis veces más lentas: los tests de Node pasaban de unos 30 s a 100.

## 5. Decisiones técnicas nuevas

- **D-12.1 · El tempo y el tono van por parejas.** Los bucles están en Re menor a 90 BPM y, al cambiar el tempo, cambia su tono, como en un disco. Cada canción está a un tempo en el que los bucles caen en su tono o en el relativo menor: 90 (Re menor), 120 (Sol menor), 101 (Mi menor), 75,7 (Si menor, el relativo de Re mayor) y 67,5 (La menor, el relativo de Do mayor). La diferencia es de 2 cents como mucho. Así, al poner un bucle encima, encaja sin afinar nada. Los temas de las originales usan, además, la progresión de la colección.
- **D-12.2 · Instrumentos nuevos, aparte de los de los bucles.** Los de la fase 3 están pensados para dos compases que se repiten. Para una canción hacían falta cuerpos que se apagan (síntesis modal), voces que se ligan (viento y cuerda), una sala común y un acabado. Reutilizan sus piezas: osciladores, filtro, envolventes y azar con semilla.
- **D-12.3 · La partitura se escribe en texto**, con una notación corta que comprueba que cada compás cuadra. Es más fácil de leer y de corregir que una lista de números, y un compás mal copiado es un error, no una nota rara.
- **D-12.4 · Sonoridad por tipo de canción:** −15 o −16 LUFS las originales y −17 o −18 los clásicos, que viven de la diferencia entre lo suave y lo fuerte. El pico real nunca pasa de −1,2 dBTP.
- **D-12.5 · Una huella que aguanta el último decimal.** Los tests de la colección comparan bytes. Con las canciones eso fallaba en Linux, porque `Math.pow` sale de la biblioteca de C de cada sistema y cambia el último bit. La huella resume el nivel cada medio segundo, en milésimas de dB: aguanta ese bit y nota un cambio de una centésima de dB. Si alguien cambia sin querer el sonido que Iván apruebe, el test falla.
- **D-12.6 · El piano, por bloques.** Los modos de una nota se calculan en bloques de 1024 muestras, no con la nota entera de una vez. En WebKit, la pista de piano del Preludio baja de 19,5 s a 2,2 s, con los mismos bytes.

## 6. Salida de los checks

`npm run check`, en verde (3 min 4 s, con el ordenador cargado por otras sesiones):

```
lint         typecheck (4 configuraciones), ng lint y prettier: sin avisos
test:node    54 archivos · 871 tests · cobertura 98,67 % sentencias · 95,08 % ramas · 99,58 % funciones · 99,48 % líneas
test:songs   2 archivos · 6 tests (las seis canciones enteras), 24 s
test:ng      14 archivos · 98 tests
build        3 rutas prerenderizadas
JS inicial de /     328,6 kB (aviso > 330 · error > 400)      Primera visita a /     536,4 kB (error > 650)
synth.worker         17,4 kB (error > 60)                      export.worker           41,9 kB (error > 60)
Chunk 3D            669,1 kB (aviso > 800)                    Fuentes                 74,3 kB (error > 150)
✔ Bundle inicial sin motor de audio, síntesis, worklet ni 3D.
```

Los pesos son los mismos que en `main`: nada de esta entrega llega todavía a la web. Los e2e no se han pasado, porque no cambia nada de lo que comprueban.

**Métricas** (AMD Ryzen 7 5700G, con otras tareas en marcha; código empaquetado como en la web):
- **Render a 48 kHz, en un worker:** en Chromium, de 5,5 s («Para Elisa») a 12,5 s (el Preludio), y en WebKit, de 7,0 s (la Gymnopédie) a 14,8 s (el Preludio), con el ordenador casi al 100 % por otras sesiones. Con menos carga, en Chromium, de 3,3 a 8,9 s.
- **Como en un móvil** (Chromium con la CPU frenada ×4): 15,9 s la Gymnopédie, la más ligera, y 49,1 s RONDA, la más cargada. En un móvil de verdad, sin medir.
- **Memoria de búferes en el render:** 212 MB de pico (CANDIL).
- **Código de las canciones, minificado:** 81,4 kB (30,3 kB con gzip), fuera de la web hasta la 12.b.
- **Limitador:** en RONDA trabaja más de 0,5 dB el 26,7 % del tiempo, con 2,2 dB como mucho; en CANDIL llega a 2,9 dB, el 5,8 % del tiempo; en RIBERA, a 2,3 dB. En los clásicos casi no actúa (0,1 dB en «Para Elisa»).

## 7. Capturas

No hay cambios visuales. La figura enseña las seis canciones a la misma escala de tiempo: el espectro, el volumen de los últimos 3 segundos y las partes. Está sacada de los WAV exportados.

![Las seis canciones, con su espectro, su volumen a lo largo del tiempo y sus partes](img/fase-12/canciones.webp)

## 8. Dependencias añadidas

Ninguna.

## 9. Pendientes y `TODO(ivan)`

- `TODO(ivan):` **escuchar los seis WAV** de `torno-canciones\` y decir cuáles se quedan y qué cambiaría.
- `TODO(ivan):` **el Preludio**, ¿entero (2:12) o recortado para bajar de dos minutos?

## 10. Propuestas para la 12.b

No se aplica ninguna hasta que lo diga la sesión de estrategia.

1. **Las canciones, en su propio trozo del worker.** Con `await import('../synth/songs')` dentro de `synth.worker`, Angular crea un trozo de 80 kB que solo se pide al poner una canción, y el worker del primer sonido baja de 17,4 a 13,0 kB, más 4,9 kB de piezas comunes. Probado con una compilación aparte. `check-bundles` no mira hoy los trozos de los workers (`worker-chunk-*`): habría que ponerles un límite, porque este pasa de los 60 kB de cada worker.
2. **La espera en el móvil es el problema de verdad.** Entre 16 y 49 s por canción con la CPU frenada es demasiado para un aviso de carga. Como, incluso así, el render va más de dos veces más deprisa que la música, propongo **renderizar por orden de tiempo y empezar a sonar en cuanto estén los primeros segundos**. Obliga a rehacer `render.ts`, que ahora toca la canción pista a pista, y a guardar en la partitura la ganancia final, que hoy se mide al acabar. Otras salidas: renderizar a 24 kHz en el nivel bajo (la mitad de tiempo y de memoria, sin lo que hay por encima de 12 kHz) o guardar la canción en el equipo tras la primera vez.
3. **La memoria del render** (212 MB) es la misma que la de un archivo propio de seis minutos. Renderizando por trozos bajaría a lo que ocupa la canción.
4. **El volumen de la canción frente a los bucles.** Cuatro capas a tope suenan a −14 LUFS (medido con las tres combinaciones de la colección) y las canciones, de −15 a −18. Suenan parecido por separado, pero juntas harán trabajar al limitador: el volumen de salida de la pista hay que decidirlo en la 12.b, con las dos cosas sonando.

## 11. Cómo probarlo

- **Escucharlas:** abrir `C:\Users\ivan\Ivan Chesa AI\torno-canciones\`, mejor con auriculares o altavoces. El `LEEME.md` dice qué es cada una y en qué minuto empieza cada parte.
- **Volver a exportarlas:** `npm run export:songs` (otra carpeta: `-- --out <ruta>`; otra frecuencia: `-- --rate 44100`).
- **Los tests:** `npm run test:songs` renderiza las seis enteras; el resto va en `npm test`.

---

## Respuesta a la revisión
PENDIENTE_REVISION
