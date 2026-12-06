// Uso: node tools/test-engine.js imagen.rgba  (RGBA crudo 640x480). Ejecuta todas las técnicas y muestra tiempos.
const E=require('../js/engine.js');const fs=require('fs');
const rgba=new Uint8ClampedArray(fs.readFileSync(process.argv[2]||'t.rgba'));
const jobs=[
['lineal',{modo:'bordes',suavizado:1.6,sensibilidad:55,minimo:10}],
['lineal',{modo:'centro',suavizado:1.2,umbral:.4,minimo:10}],
['lineal',{modo:'contorno',suavizado:1.5,niveles:4,minimo:5}],
['lineal',{modo:'continua',suavizado:1.6,sensibilidad:55,minimo:10}],
['manchas',{niveles:3,fuente:'lum',suavizado:3,union:4,islas:40,curvas:true,umbral:.5,distribucion:'auto'}],
['manchas',{niveles:3,fuente:'color',suavizado:3,union:4,islas:40,curvas:true,umbral:.5,semilla:1}],
['grises',{niveles:5,distribucion:'auto',suavizado:1,islas:10}],
['bn',{suavizado:1,contraste:1.2,metodo:'adaptativo',umbral:.5,ventana:30,c:.04,limpieza:20,silueta:false,salida:'relleno'}],
['color',{modo:'auto',colores:6,suavizado:1,islas:20,union:0,papel:true,semilla:1}],
['rayado',{estilo:'cruzado',separacion:6,angulo:45,niveles:4,blanco:.08,gamma:1,suavizado:1,ondulacion:0,longitud:0}],
['rayado',{estilo:'flujo',separacion:6,angulo:45,niveles:4,blanco:.08,gamma:1.2,suavizado:1,ondulacion:0,longitud:0}],
['rayado',{estilo:'contorno',separacion:6,angulo:45,niveles:4,blanco:.08,gamma:1,suavizado:1}],
['puntillismo',{distribucion:'organica',puntos:6000,gamma:1.2,blanco:.05,separacion:6,relajacion:8,forma:'punto',tamano:3,variable:false}],
['puntillismo',{distribucion:'regular',puntos:6000,gamma:1,blanco:.05,separacion:6,forma:'circulo',tamano:3,variable:true}],
...['grabado','aguafuerte','carboncillo','lapiz','tinta','plumilla','botanica','arquitectura','gestual','topografico'].map(e=>['artistico',{estilo:e,densidad:60,detalle:60,separacion:6,aleatoriedad:30,angulo:30,semilla:1}]),
...['ondas','zigzag','reticula','curvas','organicas','espiral','circulos','geometrico'].map(e=>['tramas',{estilo:e,separacion:7,amplitud:.8,frecuencia:2,angulo:0,gamma:1,blanco:.05,omitir:false,cx:.5,cy:.5}]),
['lineal',{modo:'continua',fuente:'puntos',puntos:3000,gamma:1.3,blanco:.05}],
];
for(const [t,p] of jobs){const img=new E.Img(640,480,rgba,1000);const r=E.run(img,{tech:t,params:p,post:{simplificar:.3}});
 const g=r.groups.map(g=>`${g.name}:${g.strokes.length}s/${g.fills.length?g.fills[0].length:0}r`).join(' ');
 console.log(t.padEnd(11),(p.modo||p.estilo||p.distribucion||'').padEnd(12),String(r.meta.ms).padStart(5)+'ms',r.meta.points,g);}
const img=new E.Img(640,480,rgba,1000);const L=E.run(img,{tech:'grises',params:{niveles:3,distribucion:'auto',suavizado:1,islas:10},post:{}});
const pj=E.plotPrepare({docW:1000,docH:750,paper:{w:210,h:297,margin:15,fillMode:'tonal',outline:true,dedupe:true,join:.2,optimize:true,order:'color',minPath:.1},layers:[{color:'#000',pen:.3,groups:L.groups}]});
console.log(JSON.stringify(pj.totals),pj.warnings.map(w=>w.msg));
