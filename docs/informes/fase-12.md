# Informe: Fase 12 (canciones)

- **Rama:** `fase-12-canciones` (desde `de6804e`; lleva dentro el `main` de la 1.2.1, `548cf0a`), solo en local: **sin fusionar, sin push y sin etiqueta**
- **Fecha:** 22 y 23-12-2026
- **Estado:** terminada, en revisión independiente. Después, parada prevista: espera el OK de Iván para fusionar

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

**Skills consultadas:** en la 12.a, `dataviz`, para la figura de §7. En la 12.e, y para el panel de la 12.f y los textos de la 12.g: `modern-web-guidance`, `frontend-design`, `design:ux-copy`, `design:accessibility-review`, `taste-skill` y `web-design-guidelines`. Qué ha salido de cada una, en §5 (D-12.14). No hay skill de audio.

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

Junto a la barra de vistas hay un botón nuevo, «Poner una canción». Abre una lista con las seis que ha elegido Iván y con «Tu archivo». Con dos toques suena una canción entera; el disco la congela y la arrastra, el brazo la filtra y el dial del tempo la mueve con los bucles. Encima se toca y se graba como siempre. Lo mismo se puede hacer desde el menú CANCIÓN, con el teclado y en el plato HTML.

- **Las incluidas se oyen 0,3 s después del toque.** Se renderizan por orden, y suenan mientras se termina el resto. No se descarga audio.
- **Un archivo propio** (MP3, WAV, M4A u OGG, hasta seis minutos) se abre en 1 o 2 s, sin salir del equipo y sin pasar de unos 155 MB más de memoria en la página.
- **Se guarda con la sesión** y, si se pide, va entera en la mezcla exportada. Los `.torno` de la 1.1 y la 1.2 se abren igual.

**Lo que no he podido comprobar:**
- **Cómo suena.** Yo no oigo. Las seis las ha escuchado Iván en los WAV, y el código que las toca en la web da esos mismos bytes. Lo demás (el filtro, el arrastre, los cruces) está medido.
- **Safari, Firefox y un móvil de verdad.** En este PC, el WebKit de Playwright no tiene Web Audio y Firefox no está. Los móviles son emulados.

## 2. Criterios de aceptación

Los de la fase (`docs/PLAN.md` §6). Los e2e son de `e2e/songs.spec.ts` si no se dice otra cosa.

| Criterio | ✅/❌ | Evidencia |
|---|---|---|
| Iván ha elegido las canciones tras escucharlas | ✅ | El 23-12, después de escuchar los seis WAV: «Se quedan todas», sin pedir cambios |
| Poner una incluida cuesta dos pulsaciones como mucho desde la portada, y nada suena antes | ✅ | E2e «con dos toques desde la portada suena una canción, y antes no ha sonado nada»: al llegar no hay ni `AudioContext`; el primer toque abre la lista y no suena nada, y con el segundo suena. Sin micrófono en ningún momento. Con el teclado, en «con el teclado: abrir, elegir, cerrar con Esc y quitar» |
| Disco, brazo y tempo, sin clics | ✅ | El criterio de §5 (el salto no pasa del de la propia señal + 0,01), en `loop-core.song.spec.ts`: cambiar de canción, quitarla, girar el tempo, soltar el disco, volumen y filtro, y una canción que se queda sin datos |
| Sin deriva frente a los bucles en 10 min | ✅ | El mismo archivo, «en diez minutos, girando el tempo, no se separa de los bucles ni una muestra» |
| 0 peticiones de red con un archivo propio | ✅ | E2e «suena sin una sola petición de red»: con el audio ya en marcha, un WAV y un MP3 entran y suenan sin pedir nada, ni a nuestro propio dominio |
| CPU ≥ 100× con 4 capas y canción | ✅ | 168–182× en tres pasadas de `npm run test:bench` (sin canción, 204–233×). El peor caso, a 240 BPM y con la canción a ocho veces su velocidad, 31–33× |
| Memoria, en régimen y en el pico, en escritorio y en el móvil | ✅ en escritorio y con un móvil emulado; ⏳ en un móvil de verdad | §6. No se ha subido ningún presupuesto. Queda un caso extremo por encima del pico de §5, que cuento en §4, 9 |
| Los `.torno` antiguos se abren igual | ✅ | `torno-format.spec.ts`, «los archivos de versiones anteriores»: los reconstruye y comprueba su SHA-256 contra el de los que escribieron la 1.1.1 y la 1.2.1 (§4, 8) |
| Las canciones, fuera del bundle inicial, y la primera visita, sin cambios | ✅ | 329,0 kB de JS inicial en la portada (328,6 en la 1.2.1; avisa en 330). `check-bundles` comprueba que no entra nada de la síntesis ni del motor. Las canciones van en un trozo aparte (89,1 kB), que solo se pide al poner la primera |
| axe sin violaciones, con teclado y sin WebGL | ✅ | E2e a cinco tamaños de ventana, en el plato HTML (sin WebGL), con la lista abierta y una canción puesta: axe, zonas de 44 px y nada que se salga. Otro, en un navegador sin `popover`. En el 3D, `stage.spec.ts` y `a11y.spec.ts` |

**Lo que pedía la 12.a:**

| Punto | ✅/❌ | Evidencia |
|---|---|---|
| Seis canciones como partituras deterministas, con BPM, tono, duración y estructura | ✅ | `catalog.ts`. De 4 a 7 partes cada una, con principio, desarrollo y final (§3). Ningún tramo de ocho compases de las originales vuelve igual (`originals.spec.ts`). Dos renders seguidos dan los mismos bytes, y la huella es la misma en Node con Windows, en Node con Linux, en Chromium 156 y en WebKit 27.2 |
| Entre uno y dos minutos | ✅, salvo el Preludio | De 1:39 a 1:54. El Preludio dura 2:12 porque va entero (§4, 2) |
| Tests | ✅ | En los clásicos, las dos manos del piano se comprueban nota a nota contra una segunda transcripción, escrita aparte, y lo que añade el arreglo, contra la armonía o la escala de cada compás. Los 22 instrumentos afinados, contra su frecuencia y su octava, y la sonoridad, contra los casos de la EBU. De 31 errores puestos a propósito, los tests rápidos ven los 31. El revisor puso otros 22: ven 17, y los cinco que se les escapan los ve la huella |
| Fuentes de los clásicos, con edición y fecha de muerte | ✅ | `docs/FUENTES.md`, «Las obras clásicas» |
| Script que las exporta a WAV fuera de git | ✅ | `npm run export:songs`: seis WAV de 24 bits a 48 kHz y el `LEEME.md`, en unos 20 s |

## 3. Tareas del plan

| Tarea | Estado | Qué hay |
|---|---|---|
| 12.a Las canciones | hecha | Seis, por síntesis propia (abajo). Su render en el worker y el aviso de carga, hechos con la 12.b (§4, 1) |
| 12.b El núcleo | hecha | Una pista estéreo aparte de las capas, en Int16 y por páginas, delante del limitador. Se pone, se cambia y se quita con un cruce de 10 ms. Protocolo, versión 5 |
| 12.c Tempo | hecha | Las incluidas traen el suyo. Un archivo va a su velocidad hasta que se le marca con pulsaciones. «MARCAR EL 1» lo cuadra con el compás, y un segundo «1» afina el tempo |
| 12.d El archivo propio | hecha | La duración, leída de las cabeceras antes de decodificar. Se decodifica por partes de 15 s. Errores a la vista: formato, archivo dañado, demasiado largo, sin memoria. La CSP no cambia |
| 12.e El instrumento | hecha | El menú CANCIÓN, el primero; «Poner una canción»; la tecla `0`; el título y el tiempo en la pantalla; la etiqueta del disco, cobalto; el aviso de auriculares; todo, también en el plato HTML |
| 12.f Sesiones | hecha | El `.torno` guarda la canción incluida por su id y, de un archivo, el nombre, la duración y los ajustes. Al abrirlo, lo pide. El autoguardado conserva el archivo. Exportar, con «CANCIÓN: ENTERA» |
| 12.g Textos | hecha | Guía, preguntas, ficha técnica, «Sobre el proyecto» y README, con `reviewed: false` |
| 12.h Cierre | hecha, sin fusionar | Medidas, capturas, e2e y revisión independiente. Se queda en la rama, a la espera de Iván |

Cómo funciona por dentro, con todas las cifras, en `docs/AUDIO.md` §9.

### Lo que hace la canción cuando…

- **…se pone con las capas vacías:** el transporte toma su tempo. **Con bucles sonando,** se adapta al tempo que hay y espera a que den la vuelta (dos compases como mucho).
- **…se elige:** pasa a ser lo que mueven el disco y el brazo. Las teclas 1 a 4 y los diales vuelven a su capa, y la tecla `0` y el menú, a la canción.
- **…se suelta el disco:** sigue desde ahí. Con bucles sonando, salta compases enteros para no descuadrarse.
- **…se graba encima:** la primera toma se cierra en compases enteros de la canción. Si la canción no tiene tempo, toma el de la toma. Mientras se graba, no se cambia.
- **…acaba:** el transporte se para o, si hay bucles, siguen ellos. Con REPETIR vuelve a empezar en su compás.
- **…se abre una sesión que la lleva:** vuelve a su sitio, parada.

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

### Con qué bucles va cada una

Ningún bucle suena desafinado encima (D-12.1), pero los acordes y el compás no siempre coinciden. Medido sobre la partitura, con los acordes de la colección encima:

| Canción | Notas que están en el acorde del bucle | Pulsos con un choque de semitono claro | Compás |
|---|---|---|---|
| CANDIL | 87 % | 17 de 160; 13, en la parte central | 4/4 |
| RONDA | 93 % | 7 de 192; 6, en la calma | 4/4 |
| RIBERA | 87 % | 29 de 176; 22, en el estribillo y la coda | 4/4 |
| Preludio | 63 % | 49 de 140, repartidos | 4/4 |
| Para Elisa | 71 % | 34 de 105, repartidos | 3/8 |
| Gymnopédie | 63 % | 36 de 117, repartidos | 3/4 |

En las originales, los choques están donde la canción cambia de acordes; en los temas hay 4 en 256 pulsos. En los clásicos van bien las texturas y, en el Preludio, también la batería. «Para Elisa» y la Gymnopédie van a tres, así que un bucle de dos compases de cuatro solo vuelve a coincidir con el primer tiempo cada 24 pulsos.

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

1. **El render en `synth.worker`, el trozo aparte y el aviso de carga pasaron de la 12.a a la 12.b,** con los mensajes nuevos del protocolo. Ya están.
2. **El Preludio dura 2:12**, doce segundos más de los dos minutos. **Desviación aceptada por Iván el 23-12:** se queda entero.
3. **Dos clásicos van recortados.** A «Para Elisa» le falta el segundo episodio, el de las notas repetidas en el bajo. La Gymnopédie toca los compases 1 a 31 y el segundo final, porque la pieza repite casi lo mismo dos veces.
4. **`npm test` tiene una parte más, `npm run test:songs`.** Renderiza las seis canciones enteras, sin cobertura: con ella tardaban unas seis veces más.
5. **`decodeAudioData` no recibe el archivo entero,** como decía el plan, sino por partes de 15 s. Entero, un WAV de seis minutos subía la página 533 MB un momento; por partes, 147. El plan proponía mono o un límite menor si no cabía, y así no hace falta ninguna de las dos cosas.
6. **«MARCAR TEMPO» sale también en el menú CANCIÓN.** El plan lo dejaba en BUCLE («Tempo por pulsaciones»). Quien acaba de poner un archivo lo busca ahí, junto a «MARCAR EL 1». Son la misma acción.
7. **Límites que el plan no fijaba:** la mezcla con la canción, 8 minutos; el archivo en el autoguardado, la mitad del sitio libre, y si no cabe, la sesión se guarda sin él y se avisa una vez; al abrir una sesión, el archivo es «el mismo» si dura lo mismo (±0,5 s). Las pistas sueltas nunca llevan la canción.
8. **Los `.torno` antiguos no están en el repo como archivos.** Escribí dos con el código de las etiquetas `v1.1.1` y `v1.2.1`, en una carpeta temporal. El comando que iba a rehacerlos más pequeños y a guardarlos en el repo lo bloqueó el modo automático de Claude Code, sin decir por qué, y no lo he repetido por otro camino. En su lugar, el test los reconstruye desde su cabecera, letra por letra, y comprueba que el SHA-256 es el de los que escribieron esas versiones.
9. **Un caso extremo pasa del pico de memoria de §5** (250 MB durante menos de un segundo): cambiar un archivo de seis minutos por otro con las cuatro capas llenas y todo su deshacer. Calculado, entre 346 y 375 MB (220 del núcleo y de 126 a 155 de abrir el segundo) durante 1 o 2 s. En la 1.2.1 ya había otro mayor, exportar cuatro capas de 60 s con ocho vueltas: 428 MB, que ahora son 260. **No he subido el presupuesto:** la propuesta, en §10.
10. **Con la memoria al límite, la canción quita pasos de deshacer.** El núcleo nunca pasa de los 220 MB: con las cuatro capas de 60 s y tres pasos cada una, poner el Preludio suelta el paso más antiguo de los doce, y un archivo de seis minutos, cuatro.
11. **`instrument-common.content.ts` vuelve a `reviewed: false`.** Iván ya lo había revisado; tiene dos textos nuevos (la tecla `0` y el selector de archivos).

## 5. Decisiones técnicas nuevas

**De las canciones (12.a):**

- **D-12.1 · El tempo y el tono van por parejas.** Los bucles están en Re menor a 90 BPM y, al cambiar el tempo, cambia su tono, como en un disco. Cada canción está a un tempo en el que los bucles caen en su tono o en el relativo menor: 90 (Re menor), 120 (Sol menor), 101 (Mi menor), 75,7 (Si menor, el relativo de Re mayor) y 67,5 (La menor, el relativo de Do mayor). La diferencia es de 2 cents como mucho, así que ningún bucle suena desafinado encima. Que coincidan también los acordes y el compás depende de la canción (§3): las originales usan la progresión de la colección y van a cuatro; los clásicos tienen su propia armonía, y dos van a tres.
- **D-12.2 · Instrumentos nuevos, aparte de los de los bucles.** Los de la fase 3 están pensados para dos compases que se repiten. Para una canción hacían falta cuerpos que se apagan (síntesis modal), voces que se ligan (viento y cuerda), una sala común y un acabado. Reutilizan sus piezas: osciladores, filtro, envolventes y azar con semilla.
- **D-12.3 · La partitura se escribe en texto**, con una notación corta que comprueba que cada compás cuadra. Es más fácil de leer y de corregir que una lista de números, y un compás mal copiado es un error, no una nota rara.
- **D-12.4 · Sonoridad por tipo de canción:** −15 o −16 LUFS las originales y −17 o −18 los clásicos, que viven de la diferencia entre lo suave y lo fuerte. El pico real nunca pasa de −1,2 dBTP.
- **D-12.5 · Una huella que aguanta el último decimal.** Los tests de la colección comparan bytes. Con las canciones eso fallaba en Linux, porque `Math.pow` sale de la biblioteca de C de cada sistema y cambia el último bit. La huella resume el nivel cada medio segundo, en milésimas de dB: aguanta ese bit y nota un cambio de una centésima de dB. Si alguien cambia sin querer el sonido que Iván ha aprobado, el test falla.
- **D-12.6 · El piano, por bloques.** Los modos de una nota se calculan en bloques de 1024 muestras, no con la nota entera de una vez. En WebKit, la pista de piano del Preludio baja de 19,5 s a 2,2 s, con los mismos bytes.
- **D-12.7 · Los clásicos van casi a tempo.** Un pianista se tomaría más libertades. Aquí el *rubato* no pasa de 28 ms y vuelve a la rejilla al acabar cada frase, para que los bucles puedan cuadrar encima. En las originales no hay. Solo se estira el final, y no en RONDA.

**Del motor (12.b a 12.d):**

- **D-12.8 · La canción no lleva reloj.** Guarda en qué pulso empieza, y su posición sale siempre del pulso del transporte. Con un cabezal propio, dos relojes se separarían y habría que corregirlos; así no puede pasar.
- **D-12.9 · El render va por orden de tiempo, y suena con ventaja.** Antes tocaba la canción pista a pista: había que esperar entre 19 y 46 s con la CPU frenada ×4. Ahora empieza con dos segundos hechos o, si el render va lento, con la ventaja justa para que no se quede corta. El volumen final depende de la canción entera, así que cada partitura lleva apuntada su sonoridad y un test la vigila. Salen los mismos bytes que escuchó Iván.
- **D-12.10 · Cada canción, en su copia del worker de síntesis.** Cambiar de idea es cerrarla, y con ella se va su memoria (de 37 a 101 MB mientras trabaja).
- **D-12.11 · Un archivo propio se corta en partes que se decodifican solas.** Los cuatro formatos se cortan de forma distinta (`AUDIO.md` §9.6), y la junta entre dos partes se comprueba siempre: si no casan, se decodifica entero. Es también el plan B para los navegadores que no he podido probar.
- **D-12.12 · Dos «1» afinan el tempo.** A mano se queda a un 1 o 2 % del de verdad, y en un minuto los bucles se irían más de medio segundo. Entre dos marcas de compás hay un número entero de compases: de ahí sale el exacto.
- **D-12.13 · Quién manda en la primera toma.** Si la canción tiene tempo, ella: la toma se cierra en sus compases. Si no lo tiene, la toma se lo pone.

**Del instrumento (12.e):**

- **D-12.14 · Lo que ha salido de las skills.** `modern-web-guidance`: la lista es un `popover` del navegador, anclado al botón con CSS, con entrada y salida sin JS y con otro camino donde no lo hay. `design:accessibility-review`: botones normales en vez de `role="menu"`, el foco de vuelta al botón, filas de 44 px y los contrastes en `scripts/contrast.mjs`. `frontend-design` y `taste-skill`: la etiqueta cobalto, que se ve de lejos, y una lista de texto, sin iconos ni tarjetas. `design:ux-copy`: los textos, y que cada error diga qué ha pasado y qué hacer. `web-design-guidelines`: el repaso final.
- **D-12.15 · La barra, en dos filas en el escritorio.** En una no cabía el botón nuevo con su nombre. Arriba, lo que se toca (la canción, la pantalla completa y los atajos); debajo, las cinco vistas.
- **D-12.16 · Grabar vuelve a la capa.** Con la canción elegida, la tecla de grabar graba en la última capa y la deja elegida: grabar «en la canción» no significa nada.

**De las sesiones y la exportación (12.f):**

- **D-12.17 · El `.torno` sigue en la versión 1.** La canción es una clave opcional. Sin ella sale el mismo archivo de siempre, byte a byte.
- **D-12.18 · La mezcla exportada sale por trozos de 6 MB.** Con una canción es larga, y entera ocupaba la memoria dos veces, en el worker y en la página. Un archivo de seis minutos pasa de +241 a +86 MB, y las mezclas de siempre también bajan.
- **D-12.19 · «Recuperar» pregunta también si solo hay una canción,** y la sesión recuperada no suena sola.
- **D-12.20 · El final estirado se queda como está.** Todas menos RONDA frenan en los últimos compases, y un bucle encima se descuadra ahí. Guardar un segundo final, recto, era lo que yo proponía en la 12.a. Cuesta unos 15 s más de audio y otro arreglo por canción, y con bucles puestos el final se funde con ellos. Mejor que lo diga Iván al probarlo (§10).
- **D-12.21 · Un límite propio para el trozo de las canciones,** de 100 kB (`LIMITS.workerChunk`): pesa más que un worker, pero solo se pide al poner la primera.

**Un fallo de antes, corregido:** la pantalla decía «GUARDADO» aunque el archivo no se hubiera podido guardar.

## 6. Salida de los checks

`npm run check`, en verde con el código final:

```
lint         typecheck (4 configuraciones), ng lint y prettier: sin avisos
test:node    65 archivos · 1117 tests · cobertura 98,66 % sentencias · 95,58 % ramas · 99,50 % funciones · 99,53 % líneas
test:songs   2 archivos · 6 tests (las seis canciones enteras), 16 s
test:ng      18 archivos · 157 tests
build        3 rutas prerenderizadas, 49 archivos
JS inicial    /  329,0 kB · /404  308,3 kB · /sobre-el-proyecto  326,4 kB   (aviso > 330 · error > 400)
Motor de audio     53,8 kB (error > 60)     Worklet            58,8 kB (error > 60)
synth.worker       19,0 kB (error > 60)     export.worker      59,3 kB (error > 60)
Canciones          89,1 kB (error > 100)    Chunk 3D          669,9 kB (aviso > 800)
Primera visita     /  540,4 kB · /404  423,5 kB · /sobre-el-proyecto  459,7 kB   (error > 650)
Fuentes            74,3 kB (error > 150)
✔ Bundle inicial sin motor de audio, síntesis, worklet ni 3D.
```

**E2e,** en verde con el código final:

| Contra qué | Pasan | Se saltan a propósito |
|---|---|---|
| El build de producción (Chromium y WebKit) | 127 | — |
| El 3D, con el build de producción | 36 | 3 |
| `ng serve` | 81 | — |
| El 3D, con `ng serve` | 32 | 7 |

Las comparaciones visuales solo valen en el CI, en Linux (§9).

**Medidas** (AMD Ryzen 7 5700G y RTX 3060, Chromium 156, a 48 kHz; el detalle, en `AUDIO.md` §9.6 y §9.8):

| Qué | Cuánto |
|---|---|
| Del toque a oír una incluida | 0,32 s (CANDIL). Frenada ×4, puede sonar entre 0,3 y 0,8 s |
| Abrir un archivo de seis minutos | 1,0–1,5 s (MP3, WAV y M4A) y 2,0–2,4 s (OGG) |
| Memoria de la página al abrirlo | De +126 a +155 MB en el peor momento; +86 después |
| Memoria en el núcleo | De 19,0 a 25,3 MB una incluida; 69,1 un archivo de seis minutos |
| CPU del núcleo, 4 capas con filtro y panorama | 204–233× el tiempo real; con una canción, **168–182×** |
| Del primer toque al primer sonido, sin canción | 181–209 ms en esta rama y 177–202 en la 1.2.1 publicada. Con un móvil emulado, 242–378 y 213–394 |
| Primera visita a `/` | **540 kB** sin el 3D (límite, 650) y **1,43 MB** con él (límite, 1,5). En la 1.2.1, 536 kB y 1,36 MB |
| JS inicial de `/` · chunk 3D | **329,0 kB** (avisa en 330) · **669,9 kB** (avisa en 800) |
| Motor · worklet · worker de exportación · worker de síntesis | 53,8 · 58,8 · 59,3 · 19,0 kB (límite de cada uno, 60) |
| El 3D, a 1440 × 900 | 144 fps, con el 95 % de los fotogramas en 7 ms o menos |

**Abrir un archivo no atasca la página.** Con un móvil emulado y la CPU frenada ×4, ninguna tarea de más de 50 ms después del toque, cinco veces con cada uno (un MP3 y un WAV de 3:20 y un OGG de un minuto). Sin frenar, alguna suelta de unos 60 ms.

**El presupuesto que va más justo es el de la primera visita con el 3D:** quedan 70 kB. Lo que ha crecido es el audio (el motor, el worklet y los workers), que se prepara en silencio al acercarse al instrumento.

**Un OGG de seis minutos, hallado al cerrar la fase.** La lista prometía «MP3, WAV, M4A u OGG, de hasta 6 minutos», pero un OGG iba entero y, en estéreo, a partir de unos tres minutos y medio no cabía. Ahora se corta por páginas. Comprobado con dos Vorbis de verdad que ya había en el equipo y con Opus codificado por Chromium: por partes sale lo mismo que entero, muestra a muestra. Quedan con aquel límite los que no se pueden partir: ALAC, HE-AAC, WAV comprimidos y el sonido de un vídeo.

**De la 12.a** (el render de una canción; código empaquetado como en la web):
- **El acabado, etapa por etapa.** El limitador no llega a actuar en ninguna: es una red. Quien redondea los picos es la saturación suave, y solo en las originales: hasta 3,1 dB en CANDIL (más de 0,5 dB el 10,8 % del tiempo), 3,2 dB en RONDA (el 41,8 %) y 1,8 dB en RIBERA (el 6,1 %). En los clásicos, nada.
- **Tiempo de render,** entero, en un worker: de 3,4 a 8,7 s en Chromium, de 3,1 a 8,4 en WebKit y de 19 a 51,5 con la CPU frenada ×4. En todos los casos, más del doble de deprisa que la música.

## 7. Capturas

En `img/fase-12/`, con `?captura=1`. En la primera figura de cada tamaño, los cinco momentos: la lista, una canción puesta, el plato HTML, una sesión a la que le falta su archivo y la guía.

![Las canciones en el escritorio](img/fase-12/canciones-escritorio.jpg)

![Las canciones en el móvil](img/fase-12/canciones-movil.jpg)

- Una a una: `canciones-{lista,puesta,plato,falta,guia}-{escritorio,movil}.jpg`.
- Los encuadres del 3D, con la barra nueva: `instrumento3d-encuadres-{escritorio,movil}.jpg`.
- Las seis canciones de la 12.a, con su espectro, su volumen y sus partes, sacadas de los WAV:

![Las seis canciones, con su espectro, su volumen a lo largo del tiempo y sus partes](img/fase-12/canciones.webp)

## 8. Dependencias añadidas

Ninguna.

## 9. Pendientes y `TODO(ivan)`

También en `docs/PENDIENTES.md`, «Fase 12».

- **El OK para fusionar,** y la versión: la siguiente menor libre, 1.3.0 o 1.4.0 según cuál de las dos fases salga antes.
- **Probarlo en un iPhone o un Mac con Safari y en un Android:** poner una incluida, poner un MP3 y un M4A, arrastrar el disco y grabar encima con auriculares. Es lo único de la fase que no he podido comprobar.
- **Los textos nuevos** (`reviewed: false`): la lista y los avisos, el menú CANCIÓN, la guía, las preguntas, los créditos y la ficha técnica.
- **Los créditos de las tres originales** dicen «de Torno», sin nombre de compositor. Si Iván prefiere otra fórmula, es una frase en `about.content.ts`, otra en `faq.content.ts` y otra en el README.
- **El primer CI de la rama fallará a propósito.** He borrado las ocho referencias visuales que cambian (`instrumento3d-*`, `portada-plato-escritorio`, `seccion-guia-*`, `seccion-ficha-*` y `sobre-el-proyecto-escritorio`), porque solo valen las que escribe el CI en Linux. Las deja en el artefacto «referencias-visuales»: se miran y se suben.
- **La que se fusione segunda** tendrá que juntar las dos fases. La sesión de la fase 13 ya lo ha probado en una copia: siete conflictos, ocho con el del DIARIO, y seis retoques en pruebas (su informe, §6). Con las dos, la primera visita con el 3D se queda en 1,46 MB de 1,5.

## 10. Propuestas de cambio al plan

No se aplica ninguna hasta que lo diga la sesión de estrategia.

**Qué se hizo con las siete de la 12.a:** la 1 (las canciones en su propio trozo), la 2 (sonar antes de acabar el render), la 3 (menos memoria en el render) y la 7 (traer `main`), hechas. La 4 (el volumen frente a los bucles): la canción entra al 80 % (las capas, al 100), y un archivo propio se iguala a −16 LUFS, como las incluidas. La 5 y la 6 siguen abiertas, abajo.

1. **PLAN §5, el pico de memoria.** Dice 250 MB durante menos de un segundo, y hay dos casos extremos que pasan (§4, 9). Propongo escribir los dos con su cifra, en vez de subir el número: «exportar cuatro capas de 60 s con ocho vueltas, 260 MB; cambiar un archivo de seis minutos por otro con las capas llenas, hasta 375 MB durante 1 o 2 s».
2. **PLAN §5, el trozo de las canciones:** 100 kB, que ya vigila `check-bundles`.
3. **Decir con qué bucles va cada canción.** Los acordes y el compás no siempre coinciden (§3): encima de los clásicos van mejor la batería y las texturas. Hoy no lo dice la web, solo los documentos. Podría ser una frase en la lista.
4. **Un segundo final, recto, para tocar encima** (D-12.20), si al probarlo molesta que los bucles se descuadren en los últimos compases.
5. **Bajar el peso de la primera visita con el 3D,** que va a 1,43 MB de 1,5. Lo más directo: cargar la parte del motor que abre archivos solo al elegir uno.

## 11. Cómo probarlo

1. `npm start` y abrir `http://localhost:4200`.
2. **«Poner una canción»** y elegir una. Probar el disco, el brazo y el dial del tempo; la tecla `2` para volver a una capa y la `0` para volver a la canción.
3. **Con bucles:** ponerle un sonido a la capa 1, reproducir y poner CANDIL encima: espera a que den la vuelta.
4. **«Tu archivo»,** con un MP3. Con él sonando, en el menú CANCIÓN, MARCAR TEMPO (cuatro pulsaciones o más) y MARCAR EL 1; otra vez el 1, medio minuto después, para afinar.
5. **Guardar la sesión,** recargar y abrirla: pide el archivo y vuelve a su sitio.
6. **Exportar:** SESIÓN → EXPORTAR MEZCLA → CANCIÓN: ENTERA.
7. **En un móvil de la red local:** `npm start -- --host 0.0.0.0`. El micrófono exige HTTPS fuera de `localhost`, así que grabar habrá que probarlo en la vista previa.

Los WAV de las canciones: `npm run export:songs` (otra carpeta: `-- --out <ruta>`).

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
| 6 | «Nada se sale de la rejilla» no valía para los finales | Corregidas las frases, y una propuesta (D-12.20) | `f15bfc6`, `7848699`, este |
| 7 | «Cualquier bucle encaja encima» no valía para los acordes ni el compás | Medido por canción y por partes (§3), y dicho en `AUDIO.md`, en `catalog.ts` y en el `LEEME.md` de los WAV | `d769eb3`, `7848699`, `e061b0b` |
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
