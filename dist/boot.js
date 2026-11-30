// Show an explicit error if the experimental GPU renderer cannot initialize.
const status=document.getElementById('three-load');
try {
  status.textContent='Cargando Three.js y recursos gráficos…';
  const {ready}=await import('./game.js');
  await ready;
  status.hidden=true;
} catch(error) {
  console.error('Elementum Three.js initialization:',error);
  status.hidden=false;
  const detail=String(error?.message||error);
  status.textContent='No se pudo iniciar Elementum. '+(/fetch|module|import|load/i.test(detail)?'Comprobá tu conexión al CDN de Three.js.':/webgl|context/i.test(detail)?'Activá la aceleración gráfica del navegador y comprobá WebGL 2.':'Copiá este detalle para diagnosticar el error.')+' Detalle: '+detail;
}
