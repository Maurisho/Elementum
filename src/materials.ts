export const MATERIALS = {
  ingot: {name:'Lingote de hierro', description:'Barra de hierro refinado.'},
  branch: {name:'Rama', description:'Rama de madera con hojas.'},
};

export function materialSprite(type:string){
  const pixels=Array.from({length:24},()=>Array<string|null>(24).fill(null));
  const paint=(color:string,points:number[][])=>{
    for(let y=0;y<24;y++)for(let x=0;x<24;x++){
      let inside=false;
      for(let i=0,j=points.length-1;i<points.length;j=i++){
        const [ax,ay]=points[i], [bx,by]=points[j], row=y+.5;
        if((ay>row)!==(by>row)&&x+.5<(bx-ax)*(row-ay)/(by-ay)+ax)inside=!inside;
      }
      if(inside)pixels[y][x]=color;
    }
  };
  if(type==='ingot'){
    paint('#111421',[[1,13],[4,9],[15,3],[21,6],[24,12],[23,14],[9,22],[1,18]]);
    paint('#7c8693',[[2,13],[5,9],[15,4],[21,7],[23,13],[9,21],[2,17]]);
    paint('#aab6c0',[[4,12],[15,4],[21,7],[9,16]]);
    paint('#c5cbd1',[[5,12],[10,9],[18,8],[9,15]]);
    paint('#505b6d',[[9,16],[21,8],[22,13],[9,21]]);
    paint('#606975',[[3,13],[8,16],[8,20],[2,17]]);
    paint('#e0ecf0',[[4,12],[9,15],[21,7],[9,17]]);
    for(const [x,y] of [[9,16],[20,8]]){
      for(let d=-2;d<=2;d++){pixels[y+d][x]='#f8fcff';pixels[y][x+d]='#f8fcff';}
    }
  }else if(type==='branch'){
    paint('#101817',[[2,20],[7,15],[7,11],[3,10],[2,6],[6,6],[8,9],[8,6],[11,4],[12,7],[10,11],[10,13],[14,9],[14,6],[11,4],[11,1],[15,2],[17,5],[21,0],[22,2],[17,8],[17,10],[21,8],[24,6],[24,9],[21,12],[17,13],[14,16],[18,15],[19,12],[22,12],[24,15],[22,17],[20,17],[21,21],[18,21],[16,18],[13,19],[10,19],[5,24],[3,23]]);
    paint('#51493e',[[3,20],[8,15],[8,10],[9,10],[10,14],[15,9],[15,6],[21,1],[21,3],[16,8],[16,11],[21,9],[23,7],[23,9],[20,11],[16,12],[12,17],[17,16],[20,15],[21,16],[17,18],[12,18],[5,23],[4,23]]);
    paint('#827563',[[4,20],[10,14],[15,10],[16,7],[20,2],[21,2],[17,7],[16,11],[10,16],[5,21]]);
    for(const points of [[[3,7],[6,7],[8,10],[5,9]],[[4,10],[8,10],[6,12],[3,11]],[[9,9],[9,6],[11,5],[11,8]],[[12,2],[15,3],[16,6],[13,5]],[[19,15],[21,13],[23,15]],[[17,17],[19,17],[20,20],[18,19]]]){
      paint('#354d3d',points);
      const [x,y]=points[0];pixels[y][x]='#54705a';
    }
  }
  return pixels;
}
