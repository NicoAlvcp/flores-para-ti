# 🌹 Rosas para ti

Flores virtuales en 3D hechas de partículas: al abrir el enlace, miles de chispas de luz se juntan y forman capullos sobre sus tallos, las rosas florecen y el ramo se arma girando, atado con un lazo dorado. Unas 300.000 partículas dibujadas con shaders propios (GLSL), sin imágenes ni modelos 3D.

## Personalizar el mensaje

Agrega parámetros al enlace:

- `para` — nombre de quien recibe (ej. `?para=Ana`)
- `msg` — mensaje (ej. `&msg=Te%20quiero%20mucho`)
- `de` — quien envía (ej. `&de=Nico`)

Ejemplo: `https://TU-SITIO.vercel.app/?para=Ana&msg=Feliz%20cumpleaños&de=Nico`

- `q` — cantidad de partículas (ej. `&q=0.5` para celulares lentos)

Hecho con [Three.js](https://threejs.org/) (incluido en `vendor/`). El código del ramo está en `rosas.js`. Sitio estático, sin build.
