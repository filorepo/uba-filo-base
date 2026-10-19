# Dependencias locales

## Orbe: OGL y React Bits

`ogl-1.0.11.min.js` incluye únicamente los exports `Renderer`, `Program`, `Mesh`, `Triangle`, `Geometry`, `RenderTarget` y `Texture` del paquete oficial `ogl@1.0.11`, empaquetados con `esbuild@0.25.12 --bundle --minify --format=iife --global-name=OrbeOGL`. Fuente: [OGL](https://github.com/oframe/ogl); licencia Unlicense copiada del README de ese paquete en `ogl-LICENSE.txt`. Para reproducir, crear un módulo que reexporte esos nombres desde `ogl` y empaquetarlo con esas versiones.

`../orbe_tech_text.js` y `../orbe_crystalized_ball.js` adaptan los componentes [Tech Text](https://github.com/DavidHDev/react-bits/blob/main/src/content/TextAnimations/TechText/TechText.jsx) y [Crystalized Ball](https://github.com/DavidHDev/react-bits/blob/main/src/content/Animations/CrystalizedBall/CrystalizedBall.jsx), obtenidos el 18/10/2026. Se conserva el renderizado original; los hooks se sustituyen por montaje/desmontaje explícitos y se pausa la animación en pestañas ocultas. Licencia original en `react-bits-Orbe-LICENSE.txt`. No se requiere React, npm ni CDN al ejecutar el viewer.

## DOMPurify

DOMPurify 3.4.16, minificado sin modificaciones, descargado del [release oficial](https://github.com/cure53/DOMPurify/releases/tag/3.4.16).

Archivo: `purify-3.4.16.min.js`. SHA-256: `2c90a9b46d6463f26038a29b686e82bc91de01fdac9d5229e7cfe3b360134ea2`.

Licencia dual Apache 2.0 / MPL 2.0: `DOMPurify-LICENSE.txt`. El renderer falla de forma cerrada a texto escapado si esta dependencia no carga.

## Marked

Se incluye localmente la misma versión 12.0.2 ya utilizada por el viewer, sin modificarla. [Distribución fija](https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js) y [licencia MIT oficial](https://github.com/markedjs/marked/blob/v12.0.2/LICENSE.md).

SHA-256 de `marked-12.0.2.min.js`: `15fabce5b65898b32b03f5ed25e9f891a729ad4c0d6d877110a7744aa847a894`. El Markdown puede renderizarse sin CDN; KaTeX y fuentes tipográficas mantienen sus dependencias actuales y fallbacks de texto/tipografía.
