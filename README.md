# Solar Energy Lab

**Integración numérica mediante Simpson 1/3 compuesto**

Aplicación web interactiva que estima la energía generada por paneles solares integrando
mediciones reales de irradiancia. Es el cierre de una exposición del examen final de Cálculo
Numérico (Licenciatura en Matemática, Universidad Abierta Interamericana) sobre interpolación de
Lagrange e integración numérica con las fórmulas de Newton-Cotes.

El objetivo es académico y didáctico: mostrar un caso concreto en el que una integral solo puede
calcularse numéricamente, porque el integrando se conoce únicamente por mediciones discretas.

## Caso de uso

Un piranómetro mide la irradiancia solar $G(t)$ (W/m²) sobre un plano inclinado 30°. La energía
recibida por unidad de superficie entre dos instantes es

$$H = \int_a^b G(t)\,dt$$

(en Wh/m² si $t$ se expresa en horas). A partir de $H$ se estima la energía eléctrica de una
instalación de superficie $A$ y eficiencia $\eta$:

$$E \approx \eta \cdot A \cdot H$$

En la aplicación se elige el día, el intervalo $[a, b]$ y el tamaño de paso $h$, y se observa
cómo cambian los polinomios cuadráticos, el área y el resultado al refinar la partición.

La aplicación tiene cinco vistas, a las que se llega con los íconos de la izquierda (al pie en
el teléfono): inicio (problema y laboratorio interactivo), regla de Simpson, análisis de la
aproximación, datos (fuente y tabla para recorrer las mediciones) y supuestos y limitaciones.
Cada vista tiene su enlace directo (`#simpson`, `#analisis`, `#datos`, `#supuestos`).

## Fundamento matemático

Con $n$ subintervalos de longitud $h = (b-a)/n$, $n$ par y $n \ge 2$, y nodos $t_i = a + ih$:

$$S_n = \frac{h}{3}\left[y_0 + 4y_1 + 2y_2 + 4y_3 + \dots + 2y_{n-2} + 4y_{n-1} + y_n\right]$$

Cada par de subintervalos se reemplaza por el polinomio interpolador de Lagrange de grado 2 que
pasa por sus tres nodos; su integral exacta es $\frac{h}{3}(y_{2k-2} + 4y_{2k-1} + y_{2k})$ y la
suma de esas $n/2$ integrales da $S_n$. Las parábolas del gráfico se calculan con esa fórmula de
Lagrange, no con el suavizado de la biblioteca de gráficos.

- Los nodos son mediciones originales tomadas cada $h$; no se interpolan ni se suavizan.
- Los controles solo ofrecen combinaciones válidas: los extremos del intervalo van de a dos
  horas y todos los pasos dividen a dos horas en una cantidad par de subintervalos, de modo que
  $n$ siempre resulta par. El intervalo pedido nunca se modifica en silencio.
- No se conoce la función continua $G(t)$, así que no se habla de «error exacto»: el resultado se
  compara con una **referencia numérica de mayor resolución** (Simpson con todas las mediciones,
  $h = 5$ s). Con datos experimentales la diferencia no tiene por qué disminuir de forma monótona
  al reducir $h$.

## Datos

Perpiñán-Lamigueiro, O. (2026). *Solar irradiance measurements from a network of pyranometers on
the rooftop of ETSIDI-UPM (Madrid, Spain)* (versión 1.1) [conjunto de datos]. Universidad
Politécnica de Madrid. Zenodo. <https://doi.org/10.5281/zenodo.20028942>.
Licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

| | |
|---|---|
| Ubicación | Azotea de la ETSIDI-UPM, Madrid (40°24'19.4"N 3°42'10.1"W) |
| Sensor | `Pinc`: piranómetro Kipp & Zonen SMP-21A sobre plano inclinado 30° |
| Magnitud y unidad | Irradiancia, W/m² |
| Muestreo | Una medición cada 5 s, de 06:00:00 a 21:59:55 (11 520 por día) |
| Referencia temporal | Hora local (Europe/Madrid) |

**Modificaciones respecto del original:** de los 62 días de julio y diciembre de 2025 se
seleccionaron seis días completos y se convirtieron de CSV a JSON
(`frontend/public/data/irradiance.json`). Los valores no se alteraron.

| Fecha | Estación | Perfil |
|---|---|---|
| 2025-07-13 | Verano | Cielo despejado |
| 2025-07-12 | Verano | Nubosidad variable |
| 2025-07-23 | Verano | Muy nuboso |
| 2025-12-03 | Invierno | Cielo despejado |
| 2025-12-22 | Invierno | Nubosidad variable |
| 2025-12-10 | Invierno | Cubierto |

La descripción del perfil es cualitativa: surge de la forma de la curva, no de un registro
meteorológico. Al inspeccionar los archivos se descartaron los días con problemas: 9 de julio
(solo hay datos desde las 19:50), 19 al 21 de julio (el sensor registra cero aproximadamente desde
las 14:08 del 19 hasta las 12:44 del 21), 25 de julio (huecos de más de 16 minutos) y varios días con una o dos
muestras faltantes o con marcas de tiempo irregulares. No hay duplicados ni valores negativos.

Para regenerar el JSON (Python 3.9 o superior, sin dependencias), con los ZIP de Zenodo en
`data/raw/`:

```bash
python3 scripts/prepare_data.py
```

El script se detiene con un error si algún día elegido no tiene sus 11 520 mediciones exactas;
no rellena ni corrige datos.

## Supuestos y limitaciones

- La eficiencia $\eta$ es constante (no depende de la temperatura ni de la irradiancia).
- Los paneles tienen la misma inclinación y orientación que el sensor.
- No se consideran otras pérdidas del sistema (inversor, cableado, suciedad, sombras).
- Los extremos del intervalo se eligen de a dos horas entre las 07:00 y las 21:00 (la última
  medición del día es la de las 21:59:55), y el paso entre 5 s y 60 min.
- Los resultados son estimaciones con fines didácticos, no predicciones de producción eléctrica.

## Ejecutar localmente

Requiere Node.js 20.19 o superior (o 22.12 o superior).

```bash
cd frontend
npm install
npm start        # http://localhost:4200
npm test         # pruebas numéricas de Simpson sobre funciones conocidas
npm run build    # compilación de producción en frontend/dist/frontend/browser
```

La aplicación es estática: todos los cálculos se hacen en el navegador y no usa servicios
externos. Está hecha con Angular 21 (componentes standalone y signals), Tailwind CSS, Apache
ECharts (ngx-echarts) y KaTeX.

## Desplegar en GitHub Pages

1. Crear el repositorio en GitHub y subir el contenido a la rama `main`.
2. En *Settings → Pages → Build and deployment*, elegir **GitHub Actions** como *Source*.
3. El workflow `.github/workflows/deploy.yml` se ejecuta en cada push a `main` (o a mano desde
   la pestaña *Actions*): instala las dependencias, corre las pruebas, compila en modo
   producción y publica el sitio.

La dirección será `https://<usuario>.github.io/<repositorio>/`. El workflow toma el nombre del
repositorio para configurar el `base href`, de modo que el JSON y las tipografías se cargan
correctamente bajo esa ruta. El despliegue no necesita Python.

## Estructura

```
data/raw/                  archivos originales (los ZIP no se versionan)
scripts/prepare_data.py    CSV originales -> JSON
frontend/                  aplicación Angular
  public/data/             mediciones procesadas
  src/app/simpson.ts       Simpson compuesto y polinomios cuadráticos
  src/app/lab.store.ts     estado y resultados (signals), compartidos por todas las vistas
  src/app/chart.ts         gráfico
  src/app/views/           las cinco vistas
.github/workflows/         despliegue en GitHub Pages
```
