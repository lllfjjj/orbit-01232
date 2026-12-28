/* Original grid lettering. No font files or rasterised system glyphs. */
(() => {
  'use strict';
  const font={
    A:'0e11111f111111',B:'1e11111e11111e',F:'1f10101e101010',H:'1111111f111111',
    I:'1f04040404041f',L:'1010101010101f',O:'0e11111111110e',R:'1e11111e141211',
    S:'0f10100e01011e',T:'1f040404040404',' ':'00000000000000',
    0:'0e11131519110e',1:'040c040404040e',2:'0e11010204081f',3:'1e01010e01011e',
    4:'02060a121f0202',5:'1f10101e01011e',6:'0e10101e11110e',7:'1f010204080808',
    8:'0e11110e11110e',9:'0e11110f01010e'
  };
  function word(canvas,str,col,alt=col) {
    const c=canvas.getContext('2d');
    canvas.width=str.length*6-1; canvas.height=7;
    let active=false;
    [...str].forEach((letter,i)=>{
      const bitmap=font[letter];
      active=active||letter!=='0'||i===str.length-1;
      c.fillStyle=active?col:alt;
      for(let y=0;y<7;y++){
        const bits=parseInt(bitmap.slice(y*2,y*2+2),16);
        for(let x=0;x<5;x++) if(bits&(16>>x))c.fillRect(6*i+x,y,1,1);
      }
    });
  }
  function logo(canvas){
    const c=canvas.getContext('2d');
    c.imageSmoothingEnabled=false;
    const block=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
    const grid = {
      回:[[0,0,15,2],[0,2,2,13],[13,2,2,13],[2,12,11,2],[4,4,7,2],[4,6,2,4],[9,6,2,4],[6,8,3,2]],
      收:[[1,3,2,7],[4,0,2,15],[0,10,4,2],[3,9,1,1],[8,0,2,4],[7,3,2,3],[6,5,2,2],[9,3,6,2],[12,5,2,2],[11,7,2,2],[8,6,2,2],[9,8,2,2],[10,9,2,2],[9,10,2,2],[8,11,2,2],[6,13,3,2],[11,11,2,2],[12,12,2,2],[13,13,2,2]],
      站:[[2,0,2,2],[3,1,2,2],[0,3,7,2],[0,6,2,2],[1,8,2,3],[5,6,2,2],[4,8,2,4],[0,12,4,2],[3,11,4,2],[9,0,2,8],[11,3,4,2],[7,7,8,2],[7,9,2,6],[13,9,2,6],[9,12,4,2]],
      最:[[2,0,11,1],[2,1,2,4],[11,1,2,4],[4,2,7,1],[4,4,7,1],[0,6,15,1],[1,7,2,6],[6,7,2,8],[3,8,3,1],[3,10,3,1],[0,12,6,2],[9,8,6,1],[9,9,2,2],[13,9,2,2],[10,10,2,2],[12,10,2,2],[11,11,2,2],[10,12,2,2],[9,13,2,2],[12,12,2,2],[13,13,2,2]],
      后:[[9,0,5,2],[5,1,5,2],[2,2,4,2],[2,3,2,8],[1,10,2,3],[0,13,2,2],[4,5,11,2],[5,8,9,2],[5,10,2,5],[12,10,2,5],[7,13,5,2]],
      一:[[0,6,15,3]],
      班:[[0,1,5,2],[2,3,2,9],[0,6,5,2],[0,12,3,2],[3,11,2,2],[6,3,1,6],[5,8,1,3],[8,0,1,10],[7,10,2,3],[6,13,2,2],[10,1,5,2],[11,3,2,10],[10,6,5,2],[9,12,6,2]],
      岗:[[6,0,3,4],[1,1,2,4],[12,1,2,4],[3,3,9,2],[0,6,15,2],[0,8,2,7],[13,8,2,7],[11,13,2,2],[3,9,2,1],[5,10,2,1],[9,9,2,1],[8,10,2,1],[6,11,3,1],[5,12,2,1],[8,12,2,1],[3,13,3,1],[9,13,2,1]]
    };
    function line(text,y,scale,palette){
      const start=240-(text.length*18-3)*scale/2;
      function pass(dx,dy,width,fill){
        [...text].forEach((ch,i)=>{
          for(const [u,v,w,h] of grid[ch]){
            for(let j=0;j<h;j++){
              const x=Math.round(start+(i*18+u)*scale);
              const top=y+(v+j)*scale;
              block(x+dx-width,top+dy-width,w*scale+2*width,scale+width*2,
                fill||palette[(v+j)<2?0:(v+j)<8?1:(v+j)<13?2:3]);
            }
          }
        });
      }
      pass(2,7,5,'#070a21'); pass(0,0,5,'#070a21');pass(0,5,2,'#48245a');
      pass(0,3,0,palette[4]);pass(0,0,0);
    }
    line('回收站',22,4,['#ffffff','#fffee8','#dcf2ff','#9cd7ff','#5680b5']);
    line('最后一班岗',101,4,['#fff3a4','#ffdb5e','#ffac3c','#ff9631','#b64a23']);
    for(const sign of [1,-1]){
      for(let i=0;i<3;i++){
        const w=35-i*8,edge=sign*119+240;
        block(edge+(sign<0?-w:0),42+i*10,w,6,['#ffe675','#ffb236','#fe7b30'][i]);
      }
      for(const [dx,y,len] of [[169,30,8],[193,117,6],[132,11,3],[160,176,4]]){
        const x=240+dx*sign;
        block(x-len,y-1,2*len,3,'#ffe18b');block(x-1,y-len,3,2*len,'#fffcd2');
        block(x-3,y-3,6,6,'#fff7d3');
      }
    }
    const en=document.createElement('canvas');
    word(en,'LAST SHIFT','#83ffea');c.drawImage(en,152,184,177,21);
    for(const x of [94,344])block(x,193,42,3,'#68deca');
  }
  window.Letters={word,logo};
})();
