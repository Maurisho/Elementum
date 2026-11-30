// Show an explicit error if the experimental GPU renderer cannot initialize.
const status=document.getElementById('three-load');
try {
  const {ready}=await import('./game.js');
  await ready;
  status.hidden=true;
} catch(error) {
  console.error('Elementum Three.js initialization:',error);
  status.hidden=false;
  status.textContent='No se pudo iniciar Elementum con WebGL 2. Revisá la conexión, la aceleración gráfica y que la página se abra mediante HTTP. Detalle: '+String(error?.message||error);
}
