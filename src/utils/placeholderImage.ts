// Inmueble sin foto: silueta de edificios sobre fondo transparente. El color del recuadro lo pone
// el CSS (claro u oscuro), así el mismo SVG sirve en los dos temas.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 600"><g fill="none" stroke="#8b6fd6" stroke-width="6" stroke-linejoin="round" opacity=".55"><path d="M470 420V250l70-40v210M540 420V190l90-50v280M630 420V230l100 40v150"/><path d="M440 420h320"/><path d="M560 230h12M590 230h12M560 270h12M590 270h12M560 310h12M590 310h12M560 350h12M590 350h12M490 280h12M490 320h12M490 360h12M660 300h12M690 300h12M660 340h12M690 340h12"/></g></svg>`

export const PLACEHOLDER_IMAGE = `data:image/svg+xml,${encodeURIComponent(svg)}`
