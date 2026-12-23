# Informe: Fase 12 (canciones)

- **Rama:** `fase-12-canciones` (desde el `main` local, `de6804e`), solo en local: sin fusionar, sin push y sin etiqueta
- **Fecha:** 12.a, 2026-12-23; de la 12.b a la 12.h, desde el 2026-12-23
- **Estado:** en curso. Iván escuchó las canciones el 23-12 («Se quedan todas», sin cambios) y la fase sigue con las entregas 12.b a 12.h, hasta la parada de antes de fusionar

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

**Plan de las entregas 12.b a 12.h** (desde el 23-12, con el OK de Iván a las canciones y con la 1.2.1 ya en la rama):
1. **12.b, el motor.** Una pista estéreo aparte de las capas (`audio/core/song*.ts`), en Int16 y por páginas, con sus voces, su filtro y su volumen; el protocolo sube a la versión 5. El render pasa a ir por orden de tiempo, para que la canción empiece a sonar sin esperar a que esté entera, y se comprueba que salen los mismos bytes que escuchó Iván. Medir la memoria antes de seguir.
2. **12.c, el tempo.** La canción se ata a los pulsos del transporte, con su BPM si lo tiene y a velocidad normal si no. «Tempo por pulsaciones» y «Marcar el 1» para un archivo propio.
3. **12.d, el archivo propio** (`audio/engine/`): la duración antes de decodificar, los errores a la vista y nada por la red.
4. **12.e, el instrumento:** el menú CANCIÓN, el destino del disco y del brazo, la pantalla, la etiqueta del disco, el plato HTML y «Poner una canción».
5. **12.f, las sesiones:** `.torno`, autoguardado y exportar.
6. **12.g, los textos,** con `reviewed: false`.
7. **12.h, el cierre:** tests, e2e, axe, medidas, capturas, revisión independiente y parada **antes de fusionar**.

**Riesgos de estas entregas:** la memoria en el móvil; el JS inicial, que va a 1,4 kB de su aviso; y que dos relojes (la canción y los bucles) se separen: por eso la canción no lleva reloj propio, sino que su posición sale siempre del pulso del transporte.

## 1. Resumen

Las seis canciones están escritas, probadas y exportadas a WAV en `C:\Users\ivan\Ivan Chesa AI\torno-canciones\`, con un `LEEME.md` que dice cuál es cuál. Tres son originales (CANDIL, RONDA y RIBERA) y tres, clásicos de dominio público con arreglo propio (el Preludio en do mayor de Bach, «Para Elisa» de Beethoven y la «Gymnopédie n.º 1» de Satie). Cada una es una partitura en datos que un motor nuevo toca, mezcla y termina, siempre igual. No hay muestras, grabaciones ni audio de IA, ni dependencias nuevas.

**Lo que no se puede dar por hecho: yo no oigo.** Lo que digo aquí sale de medir notas, niveles, espectro y tiempos, y de leer las partituras. Si suenan bien lo decide Iván al escucharlas.

En la web no cambia nada todavía: las canciones no están conectadas al instrumento (12.b).

## 2. Criterios de aceptación

**Lo que pide la 12.a:**

| Punto | ✅/❌ | Evidencia |
|---|---|---|
| Seis canciones como partituras deterministas en `audio/synth/songs/`, con BPM, tono, duración y estructura | ✅ | `catalog.ts`. De 4 a 7 partes cada una, con principio, desarrollo y final (§3). Ningún tramo de ocho compases de las originales vuelve igual (`originals.spec.ts`). Dos renders seguidos dan los mismos bytes, y la huella es la misma en Node con Windows, en Node con Linux, en Chromium 156 y en WebKit 27.2 |
| Entre uno y dos minutos | ✅, salvo el Preludio | De 1:39 a 1:54. El Preludio dura 2:12 porque va entero (§4, 2) |
| Tests | ✅ | §6. En los clásicos, las dos manos del piano se comprueban nota a nota contra una segunda transcripción, escrita aparte, y lo que añade el arreglo, contra la armonía o la escala de cada compás. Los 22 instrumentos afinados, contra su frecuencia y su octava, y la sonoridad, contra los casos de la EBU. De 31 errores puestos a propósito (notas, octavas, vibrato, ruido, sala, *swing*, continua…), los tests rápidos ven los 31. El revisor puso otros 22: ven 17, y los cinco que se les escapan los ve la huella |
| Fuentes de los clásicos, con edición y fecha de muerte | ✅ | `docs/FUENTES.md`, «Las obras clásicas» |
| Script que las exporta a WAV fuera de git | ✅ | `npm run export:songs`: seis WAV de 24 bits a 48 kHz y el `LEEME.md`, en unos 20 s |
| Niveles, picos y espectro comprobados | ✅ | §3 y §7. Las mismas cifras con una segunda herramienta, escrita aparte en Python sobre los WAV ya exportados |
| `npm run check` en verde | ✅ | §6 |

**Los de la fase** (`docs/PLAN.md` §6):

| Criterio | Estado | Evidencia |
|---|---|---|
| Iván ha elegido las canciones tras escucharlas | ✅ | El 23-12, después de escuchar los seis WAV: «Se quedan todas», sin pedir cambios |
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
| 12.b a 12.h | en curso | Desde el 23-12 |

### Las seis canciones

| Canción | Tempo y tono | Dura | Pistas y notas | Sonoridad | Pico real | Variación (LRA) | Partes |
|---|---|---|---|---|---|---|---|
| **CANDIL**, original | 90, Re menor | 1:54 | 10 · 1802 | −16,2 LUFS | −1,2 dBTP | 5,5 LU | entrada · tema · tema, segunda vuelta · parte central · tema con todos · despedida |
| **RONDA**, original | 120, Sol menor | 1:40 | 15 · 3089 | −15,3 | −2,8 | 7,1 | entrada · ronda · subida · estribillo · calma · estribillo final · salida |
| **RIBERA**, original | 101, Mi menor | 1:52 | 10 · 2351 | −16,1 | −1,8 | 5,4 | guitarra sola · tema · estribillo · danza · tema a dos voces · coda · guitarra sola, final |
| **Preludio en do mayor**, Bach | 67,5, Do mayor | 2:12 | 11 · 1011 | −18,0 | −4,3 | 7,8 | piano solo · entra la cuerda · contramelodía · descenso · pedal de dominante · coda |
| **Para Elisa**, Beethoven | 67,5, La menor | 1:44 | 11 · 1271 | −17,0 | −1,6 | 7,2 | caja de música · piano · segunda parte · episodio en fa · vuelve el tema · coda |
| **Gymnopédie n.º 1**, Satie | 75,7, Re mayor | 1:39 | 9 · 435 | −18,0 | −2,2 | 7,5 | piano · ocarina y trío · parte central · final en menor |

- **CANDIL** es jazz tranquilo de madrugada: piano eléctrico solo entre grillos, el vibráfono con el tema, contrabajo y escobillas. En la segunda vuelta el vibráfono lo adorna y una ocarina le contesta; ella lleva la parte central y acaba cantando el tema. Al final se quedan los grillos.
- **RONDA** es electrónica de noche, la más movida: un arpegio que se abre, un bombo a cuatro, un gancho de tres, tres y dos, y una calma en la que el piano y la ocarina tocan el mismo gancho al doble de lento. Antes de cada estribillo hay un pulso de silencio, y el segundo trae otro arreglo, con voces nuevas.
- **RIBERA** es una canción de camino: guitarra de nailon, ocarina y percusión de cántaro, con una danza de marimba y kalimba en medio. El tema vuelve a dos voces, con una flauta por debajo, y la guitarra se despide sola, hasta que solo queda el río.
- **Preludio:** el piano toca la obra entera, sin cambiar una nota. Por debajo llegan los graves, la cuerda, una contramelodía propia (no es la de Gounod), el arpa y el coro, hasta el pedal de dominante.
- **Para Elisa:** de una caja de música a un piano con cuerda, contrabajo y escobillas. El tema vuelve con una voz nueva de flauta; en la última vuelta se le suma la caja de música, que sigue cuando el piano calla y se va parando.
- **Gymnopédie:** un trío de madrugada. La melodía empieza en el piano, pasa a la ocarina, se la reparten los dos en la parte central, que es donde crece la cuerda, y vuelve al piano para acabar en menor, como la original.

### Cómo se han repasado

Cada una ha pasado por varias vueltas de medir y corregir:
- **Las notas:** tono, choques de semitono entre pistas, repeticiones y notas imposibles. Las originales están en su tono (el 99,3 % del tiempo que suena CANDIL; el 100 % en RONDA y RIBERA).
- **Cada pista sola:** ataque a tiempo, afinación, finales sin chasquido y sitio en el espectro.
- **La mezcla:** nivel de cada pista respecto a las demás, qué tapa a qué, graves en su sitio, correlación entre canales (de 0,71 a 0,91: ancho sin perder más de 0,7 dB en un altavoz mono), continua de −80 dBFS como mucho y silencio limpio al empezar y al acabar.
- **La forma:** la sonoridad de cada parte, con auriculares y con el altavoz de un portátil. Entre la más floja y la más fuerte hay de 3,2 a 9,8 dB.
- **Una segunda opinión sobre la música:** otro subagente, sin mi contexto, las analizó como lo haría un productor (tres rondas: qué se repite, qué no respira, qué se tapa, dónde no pasa nada). Su pregunta final era si alguien las pondría por gusto. Dice que sí en las seis; en RONDA lo dijo al final, cuando estuvieron hechos los tres arreglos que pedía. Como yo, trabaja con medidas: ninguno de los dos puede oírlas.

Errores que salieron midiendo y ya están corregidos:
- chasquidos al acabar las frases de los vientos, cuerda y coro que entraban tarde y últimos acordes cortados antes de apagarse;
- el vibrato de la ocarina y la flauta, que se aceleraba según avanzaba la canción (lo encontró la revisión);
- notas ligadas que se cortaban con el *swing*;
- continua en dos sintetizadores: en el solista de RONDA era el 25 % de su pico;
- melodías sin una respiración: la ocarina de RIBERA cantaba 38 s seguidos y ahora, 12,8 como mucho;
- los finales de «Para Elisa» y el Preludio, que se apagaban antes de tiempo (lo encontró la revisión);
- los grillos y el río, casi 40 dB por debajo de la música: no se oían, y CANDIL y RIBERA acababan en cuatro o cinco segundos de casi silencio.

## 4. Desviaciones del plan y motivo

1. **El render en `synth.worker`, el trozo aparte y el aviso de carga pasan a la 12.b.** El plan los pone en la 12.a, pero necesitan mensajes nuevos en `protocol.ts` y `PROTOCOL_VERSION` + 1, que son de la 12.b, y no hay dónde elegir una canción hasta la 12.e. Lo que sí está comprobado es que funcionará: las canciones se renderizan en un worker de Chromium y de WebKit, y Angular las saca a su propio trozo con un `import()` dentro de `synth.worker` (§10, 1).
2. **El Preludio dura 2:12**, doce segundos más de los dos minutos. Tocado entero no baja de ahí sin correr o sin cambiar el tempo que lo empareja con los bucles. **Desviación aceptada por Iván el 23-12:** se queda entero.
3. **Dos clásicos van recortados.** A «Para Elisa» le falta el segundo episodio, el de las notas repetidas en el bajo. La Gymnopédie toca los compases 1 a 31 y el segundo final, porque la pieza repite casi lo mismo dos veces. Las dos quedan por debajo de los dos minutos.
4. **`npm test` tiene una parte más, `npm run test:songs`.** Renderiza las seis canciones enteras, sin cobertura. Dentro de `test:node`, la cobertura las hacía unas seis veces más lentas: los tests de Node pasaban de unos 30 s a 100.

## 5. Decisiones técnicas nuevas

- **D-12.1 · El tempo y el tono van por parejas.** Los bucles están en Re menor a 90 BPM y, al cambiar el tempo, cambia su tono, como en un disco. Cada canción está a un tempo en el que los bucles caen en su tono o en el relativo menor: 90 (Re menor), 120 (Sol menor), 101 (Mi menor), 75,7 (Si menor, el relativo de Re mayor) y 67,5 (La menor, el relativo de Do mayor). La diferencia es de 2 cents como mucho, así que ningún bucle suena desafinado encima. Que coincidan también los acordes y el compás depende de la canción (§10, 5): las originales usan la progresión de la colección y van a cuatro; los clásicos tienen su propia armonía, y dos van a tres.
- **D-12.2 · Instrumentos nuevos, aparte de los de los bucles.** Los de la fase 3 están pensados para dos compases que se repiten. Para una canción hacían falta cuerpos que se apagan (síntesis modal), voces que se ligan (viento y cuerda), una sala común y un acabado. Reutilizan sus piezas: osciladores, filtro, envolventes y azar con semilla.
- **D-12.3 · La partitura se escribe en texto**, con una notación corta que comprueba que cada compás cuadra. Es más fácil de leer y de corregir que una lista de números, y un compás mal copiado es un error, no una nota rara.
- **D-12.4 · Sonoridad por tipo de canción:** −15 o −16 LUFS las originales y −17 o −18 los clásicos, que viven de la diferencia entre lo suave y lo fuerte. El pico real nunca pasa de −1,2 dBTP.
- **D-12.5 · Una huella que aguanta el último decimal.** Los tests de la colección comparan bytes. Con las canciones eso fallaba en Linux, porque `Math.pow` sale de la biblioteca de C de cada sistema y cambia el último bit. La huella resume el nivel cada medio segundo, en milésimas de dB: aguanta ese bit y nota un cambio de una centésima de dB. Si alguien cambia sin querer el sonido que Iván apruebe, el test falla.
- **D-12.6 · El piano, por bloques.** Los modos de una nota se calculan en bloques de 1024 muestras, no con la nota entera de una vez. En WebKit, la pista de piano del Preludio baja de 19,5 s a 2,2 s, con los mismos bytes.
- **D-12.7 · Los clásicos van casi a tempo.** Un pianista se tomaría más libertades. Aquí el *rubato* no pasa de 28 ms y vuelve a la rejilla al acabar cada frase, para que los bucles puedan cuadrar encima. En las originales no hay. Solo se estira el final, y no en RONDA.

## 6. Salida de los checks

`npm run check`, en verde con el código final (2 min 3 s):

```
lint         typecheck (4 configuraciones), ng lint y prettier: sin avisos
test:node    54 archivos · 880 tests · cobertura 98,68 % sentencias · 95,09 % ramas · 99,59 % funciones · 99,49 % líneas
test:songs   2 archivos · 6 tests (las seis canciones enteras), 17 s
test:ng      14 archivos · 98 tests
build        3 rutas prerenderizadas
JS inicial de /     328,6 kB (aviso > 330 · error > 400)      Primera visita a /     536,4 kB (error > 650)
synth.worker         17,4 kB (error > 60)                      export.worker           41,9 kB (error > 60)
Chunk 3D            669,1 kB (aviso > 800)                    Fuentes                 74,3 kB (error > 150)
✔ Bundle inicial sin motor de audio, síntesis, worklet ni 3D.
```

Los pesos son los mismos que en `main`: nada de esta entrega llega todavía a la web. Los e2e no se han pasado, porque no cambia nada de lo que comprueban.

**Métricas** (AMD Ryzen 7 5700G; código empaquetado como en la web; 48 kHz):
- **CPU de un render, en Node:** de 5,0 s (la Gymnopédie) a 12,6 s (RONDA) de procesador, para canciones de 99 a 132 s. Se cuenta el tiempo de procesador y no el de reloj, porque otras sesiones tenían el ordenador al 100 %.
- **En un worker, de reloj,** con el ordenador ocupado entre el 60 y el 80 % por otras sesiones: en Chromium, de 3,7 s (la Gymnopédie) a 8,5 s (el Preludio), y en WebKit, de 3,5 s (la Gymnopédie) a 8,3 s (RONDA).
- **Como en un móvil** (Chromium con la CPU frenada ×4, dos veces cada una): de 19 a 21 s la Gymnopédie, la más ligera, y de 41 a 46 s RONDA, la más cargada. En un móvil de verdad, sin medir.
- **Memoria de búferes en el render:** de 162 MB (la Gymnopédie) a 243 MB (el Preludio) de pico.
- **Código de las canciones, minificado:** 85,3 kB (31,8 kB con gzip), fuera de la web hasta la 12.b.
- **El acabado, etapa por etapa.** El limitador no llega a actuar en ninguna: es una red. Quien redondea los picos es la saturación suave, y solo en las originales: hasta 3,1 dB en CANDIL (más de 0,5 dB el 10,8 % del tiempo), 3,2 dB en RONDA (el 41,8 %) y 1,8 dB en RIBERA (el 6,1 %). En los clásicos, nada.

## 7. Capturas

No hay cambios visuales. La figura enseña las seis canciones a la misma escala de tiempo: el espectro, el volumen de los últimos 3 segundos y las partes. Está sacada de los WAV exportados.

![Las seis canciones, con su espectro, su volumen a lo largo del tiempo y sus partes](img/fase-12/canciones.webp)

## 8. Dependencias añadidas

Ninguna.

## 9. Pendientes y `TODO(ivan)`

- Hecho el 23-12: Iván ha escuchado los seis WAV de `torno-canciones\`. «Se quedan todas», y el Preludio, entero, con sus 2:12.

## 10. Propuestas para la 12.b

No se aplica ninguna hasta que lo diga la sesión de estrategia.

1. **Las canciones, en su propio trozo del worker.** Con `await import('../synth/songs')` dentro de `synth.worker`, Angular crea un trozo de unos 85 kB que solo se pide al poner una canción, y el worker del primer sonido baja de 17,4 a 13,0 kB, más 4,9 kB de piezas comunes. Probado con una compilación aparte. `check-bundles` no mira hoy los trozos de los workers (`worker-chunk-*`): habría que ponerles un límite, porque este pasa de los 60 kB de cada worker.
2. **La espera en el móvil es el problema de verdad.** Entre 19 y 46 s por canción con la CPU frenada es demasiado para un aviso de carga. Como, incluso así, el render va más de dos veces más deprisa que la música, propongo **renderizar por orden de tiempo y empezar a sonar en cuanto estén los primeros segundos**. Obliga a rehacer `render.ts`, que ahora toca la canción pista a pista, y a guardar en la partitura la ganancia final, que hoy se mide al acabar. Otras salidas, que se pueden sumar: renderizar a 24 kHz en el nivel bajo, con la mitad de tiempo y de memoria (lo que se pierde, por encima de 11 kHz, está de 25 a 28 dB por debajo del total en las originales y de 35 a 46 en los clásicos), o guardar la canción en el equipo tras la primera vez.
3. **La memoria del render** (243 MB como mucho) pasa de la de un archivo propio de seis minutos (207). Renderizando por trozos bajaría a lo que ocupa la canción.
4. **El volumen de la canción frente a los bucles.** Cuatro capas a tope suenan a −14 LUFS (medido con las tres combinaciones de la colección) y las canciones, de −15 a −18. Suenan parecido por separado, pero juntas harán trabajar al limitador: el volumen de salida de la pista hay que decidirlo en la 12.b, con las dos cosas sonando.
5. **Con qué bucles va cada canción.** Ninguno suena desafinado, pero los acordes y el compás no siempre coinciden. Propongo que el menú lo diga con una línea por canción. Medido sobre la partitura, con los acordes de la colección encima:

   | Canción | Notas que están en el acorde del bucle | Pulsos con un choque de semitono claro | Compás |
   |---|---|---|---|
   | CANDIL | 87 % | 17 de 160; 13, en la parte central | 4/4 |
   | RONDA | 93 % | 7 de 192; 6, en la calma | 4/4 |
   | RIBERA | 87 % | 29 de 176; 22, en el estribillo y la coda | 4/4 |
   | Preludio | 63 % | 49 de 140, repartidos | 4/4 |
   | Para Elisa | 71 % | 34 de 105, repartidos | 3/8 |
   | Gymnopédie | 63 % | 36 de 117, repartidos | 3/4 |

   En las originales, los choques están donde la canción cambia de acordes; en los temas hay 4 en 256 pulsos. En los clásicos van bien las texturas y, en el Preludio, también la batería. «Para Elisa» y la Gymnopédie van a tres, así que un bucle de dos compases de cuatro solo vuelve a coincidir con el primer tiempo cada 24 pulsos.
6. **El final, con bucles encima.** Todas menos RONDA estiran los últimos compases, desde 13 a 16 s antes de acabar. Al entrar el último compás van de 0,65 a 3 s tarde, y un bucle que siga a tempo se descuadra ahí. Que el transporte siga a la canción no sirve: al bajar el tempo baja también el tono de los bucles. Quedan tres salidas: dejarlo así, callar los bucles al llegar al final o guardar dos finales, el estirado y uno recto que solo suene si hay bucles puestos (unos 15 s más de audio). Yo me quedaría con la tercera.
7. **Antes de empezar, traer `main` a la rama.** Ya va por la 1.2.1 y cambia `audio/engine/engine.ts`, que la 12.b también toca.

## 11. Cómo probarlo

- **Escucharlas:** abrir `C:\Users\ivan\Ivan Chesa AI\torno-canciones\`, mejor con auriculares o altavoces. El `LEEME.md` dice qué es cada una y en qué minuto empieza cada parte.
- **Volver a exportarlas:** `npm run export:songs` (otra carpeta: `-- --out <ruta>`; otra frecuencia: `-- --rate 44100`).
- **Los tests:** `npm run test:songs` renderiza las seis enteras; el resto va en `npm test`.

---

## Respuesta a la revisión

Revisión independiente en `docs/revisiones/fase-12.md`: **CAMBIOS NECESARIOS**, sin Bloqueantes. Un Importante, ocho Menores y tres Sugerencias: todo corregido.

| # | Hallazgo | Acción | Commit |
|---|---|---|---|
| 1 | El vibrato del viento se aceleraba según avanzaba la canción | La fase se integra, y va a 5 Hz de principio a fin. Un test mide su velocidad en una nota a los dos minutos | `f15bfc6` |
| 2 | Casi ninguna nota equivocada de los clásicos hacía fallar los tests | Las dos manos de las tres obras, enteras, contra una segunda transcripción, y lo que añade el arreglo, contra la armonía o la escala de cada compás. Las catorce notas cambiadas a propósito hacen fallar ya los tests rápidos | `9bf5e99` |
| 3 | «Está afinado» no veía un error de octava | El test mira también la mitad de la frecuencia. Una octava de más o de menos falla en los 22 instrumentos | `f15bfc6` |
| 4 | La sala del navegador, a 48 kHz, casi no se probaba | Se compara por bandas con la de 24 kHz, y se comprueba que lo que no cabe no vuelve como otra nota | `591223d` |
| 5 | Lo que el informe decía del limitador era de la saturación | Las cifras, etapa por etapa (§6). El limitador no actúa en ninguna de las seis | este |
| 6 | «Nada se sale de la rejilla» no valía para los finales | Corregidas las frases, y una propuesta para la 12.b (§10, 6) | `f15bfc6`, `7848699`, este |
| 7 | «Cualquier bucle encaja encima» no valía para los acordes ni el compás | Medido por canción y por partes (§10, 5), y dicho en `AUDIO.md`, en `catalog.ts` y en el `LEEME.md` de los WAV | `d769eb3`, `7848699`, `e061b0b` |
| 8 | El *swing* cortaba notas ligadas en CANDIL | El final de cada nota sigue también al *swing* y al retraso de la pista, con su test | `f15bfc6` |
| 9 | El ruido bajaba al subir la frecuencia de muestreo | Se compensa (`hiss.ts`), con su test. El de los bucles de la fase 3 se queda como está y se anota en `AUDIO.md` | `f15bfc6`, `7848699` |
| 10 | Cinco comentarios que no decían la verdad | Corregidos | `f15bfc6`, `591223d`, `d769eb3` |
| 11 | Datos y opciones sin uso | Quitados | `f15bfc6`, `591223d`, `d769eb3` |
| 12 | La parada, sin anotar en el diario | Anotada | este |

De lo que el revisor dejó **sin comprobar**: la huella es la misma en Linux (Node 24), en Chromium 156 y en WebKit 27.2 con el código final, y los tres últimos compases de la Gymnopédie se miraron en la página 4 de la edición original (`docs/FUENTES.md`).

**Lo que ha cambiado, además, en la música**, después de la segunda opinión (`d769eb3`):
- **CANDIL:** la segunda vuelta del tema va adornada, y en el retorno la ocarina sale por delante de lo demás.
- **RONDA:** un pulso de silencio antes de cada estribillo; el primero entra ahora 4,4 dB por encima de lo anterior (antes, 0,9) y el último, 3,2. El último trae otro arreglo, y la canción dura ocho segundos menos.
- **RIBERA:** la ocarina respira, y la flauta del tema a dos voces canta por debajo en vez de quedar tapada.
- **Para Elisa:** las escobillas callan cuando vuelve el tema, y la caja de música regresa en la última vuelta.
- **Gymnopédie:** la melodía se reparte entre el piano y la ocarina en la parte central, con más matiz en las frases.
- **El Preludio,** solo la mezcla.

### Segunda pasada

El mismo revisor ha mirado los cuatro commits de las correcciones (`aaf2c7b..9bf5e99`): **APROBADA CON CAMBIOS MENORES**. Da por resueltos los hallazgos 1 a 4 y 8 a 11. Los otros cuatro son de los documentos, que se estaban escribiendo mientras tanto, y no los ha mirado.

| # | Hallazgo | Acción | Commit |
|---|---|---|---|
| 13 | El volumen de las pistas no seguía el final estirado, y «Para Elisa» acababa con ocho segundos que casi no se oían | La curva de volumen va ahora al mismo tempo que las notas, con su test. El último acorde baja poco a poco durante ocho segundos, y por debajo de −50 dBFS solo quedan 3,5 | `02e7ebb` |
| 14 | Un comentario de CANDIL no valía para todos los acordes | Corregido | `3d2c6db` |

El revisor apuntó también, sin contarlo como hallazgo, que RIBERA acababa con cinco segundos de río a unos −55 dBFS. Al medirlo, el río y los grillos iban casi 40 dB por debajo de la música desde el principio: estaban, pero no se oían. Ahora suenan entre 6 y 11 dB más fuertes, se oyen entre las notas de la guitarra y del piano eléctrico y son lo último que queda (`3d2c6db`).

**El crítico**, en su tercera ronda, da por resueltos sus ocho puntos y pasa RONDA de «casi» a «sí». Dejaba dos detalles opcionales, y los dos están hechos: la caja de música de «Para Elisa» suena más fuerte en la última vuelta del tema, donde casi no se oía, y la flauta de RIBERA pierde una corchea que se quedaba descolgada justo antes de la coda.
