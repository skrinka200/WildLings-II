'use strict';
(() => {
  let game = null;
  const W = 2300, H = 1760, road = 108;
  const roadsX = [320, 900, 1480, 2020], roadsY = [270, 730, 1190, 1510];
  const buildings = [
    [1010,370,150,108,'Domov'], [70,65,155,105,'Dům'], [440,85,155,110,'Dům'],
    [700,370,135,105,'Dům'], [70,420,155,108,'Dům'], [430,475,150,100,'Dům'],
    [1210,70,145,105,'Dům'], [1580,80,155,112,'Dům'], [1810,410,130,100,'Dům'],
    [2100,450,135,110,'Dům'], [1260,510,130,95,'Dům'], [70,875,155,110,'Dům'],
    [440,850,155,105,'Dům'], [700,1000,130,105,'Dům'], [1010,860,150,108,'Dům'],
    [1250,990,135,105,'Dům'], [1590,845,150,110,'Dům'], [1800,1010,140,105,'Dům'],
    [2100,850,130,110,'Dům'], [70,1300,155,100,'Dům'], [440,1300,150,100,'Dům'],
    [710,1320,125,105,'Dům'], [1050,1320,150,100,'Dům'], [1260,1565,130,105,'Dům'],
    [1600,1300,155,105,'Dům'], [1810,1560,135,110,'Dům'], [2100,1310,130,105,'Dům']
  ];
  const held = new Set();
  function terminal() {
    openModal(`<div class="terminal-shell"><div class="terminal-bar"><b>Wildlings Terminal</b>
      <button class="btn alt" data-act="settingsdrive">Zavřít</button></div>
      <div class="terminal-log" id="terminalLog" aria-live="polite"></div>
      <form class="terminal-input" id="terminalForm"><label for="terminalCommand">›</label>
      <input id="terminalCommand" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Zadej příkaz">
      <button class="btn" type="submit">Spustit</button></form></div>`, true);
    $('#modal').classList.add('drive-modal');
    const log = $('#terminalLog'), form = $('#terminalForm'), input = $('#terminalCommand');
    const write = text => { const line = document.createElement('div'); line.textContent = text; log.appendChild(line); log.scrollTop = log.scrollHeight; };
    write('Vítej v herním terminálu.');
    write('Napiš drive pro jízdu městem. Příkaz help ukáže možnosti.');
    form.addEventListener('submit', e => {
      e.preventDefault();
      const command = input.value.trim().toLowerCase(); input.value = '';
      if (!command) return;
      write('› ' + command);
      if (command === 'drive') start();
      else if (command === 'help') write('drive – jízda městem  •  clear – vyčistit výpis  •  exit – nastavení');
      else if (command === 'clear') log.textContent = '';
      else if (command === 'exit') settings();
      else write('Neznámý příkaz. Napiš help.');
    });
    input.focus();
  }
  function stop() {
    if (game) { cancelAnimationFrame(game.frame); game.renderer?.dispose(); }
    game = null; held.clear();
  }
  window.stopDriveGame = stop;
  function town() {
    const map = document.createElement('canvas'); map.width = W; map.height = H;
    const c = map.getContext('2d');
    const rect = (x,y,w,h,color) => { c.fillStyle=color; c.fillRect(x,y,w,h); };
    const circle = (x,y,r,color) => { c.fillStyle=color; c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill(); };
    const line = (x,y,x2,y2,color,width=1) => { c.strokeStyle=color; c.lineWidth=width; c.beginPath(); c.moveTo(x,y); c.lineTo(x2,y2); c.stroke(); };
    let seed=8123;
    const random = () => { seed=(seed*1664525+1013904223)>>>0; return seed/4294967296; };
    rect(0,0,W,H,'#85bd72');
    for (let i=0;i<18000;i++) rect(random()*W,random()*H,1+random()*3,1+random()*2,random()<.5?'#75ad65':'#96c981');
    // Sidewalks and roads.
    roadsX.forEach(x => rect(x-road/2-13,0,road+26,H,'#c4c6ad'));
    roadsY.forEach(y => rect(0,y-road/2-13,W,road+26,'#c4c6ad'));
    roadsX.forEach(x => rect(x-road/2,0,road,H,'#535c61'));
    roadsY.forEach(y => rect(0,y-road/2,W,road,'#535c61'));
    roadsX.forEach(x => {
      line(x-road/2+5,0,x-road/2+5,H,'#d7d9c8',2); line(x+road/2-5,0,x+road/2-5,H,'#d7d9c8',2);
      for(let y=0;y<H;y+=38) if(!roadsY.some(v=>Math.abs(v-y)<road/2+17)) line(x,y,x,y+19,'#e6ce82',3);
    });
    roadsY.forEach(y => {
      rect(0,y-road/2,W,road,'#535c61');
      line(0,y-road/2+5,W,y-road/2+5,'#d7d9c8',2); line(0,y+road/2-5,W,y+road/2-5,'#d7d9c8',2);
      for(let x=0;x<W;x+=38) if(!roadsX.some(v=>Math.abs(v-x)<road/2+17)) line(x,y,x+19,y,'#e6ce82',3);
    });
    roadsX.forEach(x => roadsY.forEach(y => {
      for(let n=-3;n<=3;n++) {
        rect(x+n*12-3,y-road/2-11,6,9,'#e1e3d3');
        rect(x+n*12-3,y+road/2+2,6,9,'#e1e3d3');
      }
    }));
    // A driveway leads from the main house to the road.
    rect(1060,478,54,252,'#b7b7aa');
    for(let y=482;y<680;y+=18) line(1060,y,1114,y,'#a5a599',1);
    const colors=['#a95642','#587c9b','#867044','#776b88','#577d69'];
    buildings.forEach(([x,y,w,h,name],i) => {
      rect(x+7,y+10,w+4,h+4,'#405c3c77');
      rect(x-4,y-4,w+8,h+8,'#e6dcc0');
      rect(x,y,w,h,'#e3ceaa');
      const roof=colors[i%colors.length];
      c.fillStyle=roof; c.beginPath(); c.moveTo(x-3,y+9); c.lineTo(x+w/2,y-9); c.lineTo(x+w+3,y+9); c.lineTo(x+w+3,y+h-16); c.lineTo(x-3,y+h-16); c.closePath(); c.fill();
      rect(x-3,y+h/2,w+6,h/2-16,'#00000022');
      for(let yy=y+12;yy<y+h-17;yy+=9) line(x,yy,x+w,yy,'#ffffff25',1);
      line(x,y+h/2,x+w,y+h/2,'#432d27',3);
      rect(x+w*.72,y+8,12,16,'#b7a294'); rect(x+w*.72-2,y+7,16,5,'#76675c');
      for(let xx=x+12;xx<x+w-12;xx+=29) { rect(xx,y+h-12,16,9,'#637d80'); rect(xx+2,y+h-10,12,5,'#a8d7dc'); }
      if(name==='Domov') {
        rect(x+7,y+4,55,18,'#244b42'); c.fillStyle='#fff5cd'; c.font='bold 12px system-ui'; c.fillText('DOMOV',x+12,y+17);
      }
    });
    for(let i=0;i<440;i++) {
      const x=18+random()*(W-36), y=18+random()*(H-36);
      if(roadsX.some(v=>Math.abs(v-x)<road/2+23)||roadsY.some(v=>Math.abs(v-y)<road/2+23)||
        buildings.some(([bx,by,bw,bh])=>x>bx-22&&x<bx+bw+22&&y>by-22&&y<by+bh+22)||
        (x>1040&&x<1135&&y>460&&y<730)) continue;
      const r=10+random()*9;
      circle(x+4,y+6,r,'#466b4077'); circle(x,y,r,'#397b46'); circle(x-3,y-4,r*.75,'#559b50'); circle(x-5,y-6,r*.35,'#79b75f');
    }
    return map;
  }
  function reset() {
    if(!game) return;
    game.car={x:900,y:730,a:-Math.PI/2,v:0}; game.visited=false; game.renderer?.resetCamera(); held.clear();
  }
  function start() {
    openModal(`<div class="drive-shell">
      <div class="drive-bar"><b>Jízda městem</b><div><button class="btn alt" data-act="drivereset">Start</button>
      <button class="btn alt" data-act="terminal">Terminál</button></div></div>
      <div class="drive-view"><canvas id="driveCanvas" aria-label="Město s autem"></canvas>
      <div class="drive-hud"><span id="driveSpeed">0 km/h</span><span id="driveGoal">Najdi zelený domek Domov</span></div>
      <canvas id="driveMap" width="184" height="140" aria-label="Mapa města"></canvas></div>
      <div class="drive-controls"><div><button data-drive-key="left" aria-label="Vlevo">◀</button><button data-drive-key="right" aria-label="Vpravo">▶</button></div>
      <div><button data-drive-key="brake">Brzda</button><button data-drive-key="down">Zpět</button><button data-drive-key="up">Plyn</button></div></div>
      <small class="drive-help">Klávesnice WASD nebo šipky · mezerník brzda · Esc terminál</small></div>`, true);
    $('#modal').classList.add('drive-modal');
    let canvas=$('#driveCanvas'), renderer=null;
    try { renderer=createDriveRenderer(canvas,{W,H,road,roadsX,roadsY,buildings}); }
    catch(error) { console.warn('3D renderer unavailable',error); }
    if(!renderer) { const replacement=canvas.cloneNode(); canvas.replaceWith(replacement); canvas=replacement; }
    const ctx=renderer?null:canvas.getContext('2d'), mini=$('#driveMap').getContext('2d');
    game={canvas,ctx,mini,renderer,map:town(),frame:0,last:0}; reset();
    if(!renderer) $('.drive-help').textContent='3D není v tomto prohlížeči dostupné. Zobrazen je pohled shora.';
    const frame = t => {
      if(!game) return;
      const g=game, dt=g.last?Math.min((t-g.last)/1000,.04):0; g.last=t;
      const car=g.car, key=k=>held.has(k);
      const onRoad=roadsX.some(x=>Math.abs(car.x-x)<road/2)||roadsY.some(y=>Math.abs(car.y-y)<road/2);
      if(key('up')) car.v+=190*dt;
      if(key('down')) car.v-=160*dt;
      if(key('brake')) car.v*=Math.pow(.08,dt);
      car.v*=Math.pow(.75,dt);
      car.v=Math.max(-90,Math.min(onRoad?245:105,car.v));
      const steer=(key('right')?1:0)-(key('left')?1:0);
      car.a+=steer*Math.min(Math.abs(car.v)/65,1.8)*Math.sign(car.v)*1.7*dt;
      const nx=car.x+Math.cos(car.a)*car.v*dt, ny=car.y+Math.sin(car.a)*car.v*dt;
      const collision=nx<16||ny<16||nx>W-16||ny>H-16||
        buildings.some(([x,y,w,h])=>nx>x-16&&nx<x+w+16&&ny>y-16&&ny<y+h+16);
      if(collision) car.v*=-.23; else {car.x=nx;car.y=ny;}
      if(Math.hypot(car.x-1087,car.y-550)<38) g.visited=true;
      const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
      if(w&&h&&g.renderer) g.renderer.draw(car,dt,w,h,dpr);
      else if(w&&h) {
        if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)) {canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
        ctx.setTransform(dpr,0,0,dpr,0,0); ctx.fillStyle='#85bd72';ctx.fillRect(0,0,w,h);
        const zoom=Math.max(.65,Math.min(1.15,w/850)), vw=w/zoom,vh=h/zoom;
        const cx=Math.max(0,Math.min(W-vw,car.x-vw/2)), cy=Math.max(0,Math.min(H-vh,car.y-vh/2));
        ctx.save();ctx.scale(zoom,zoom);ctx.translate(-cx,-cy);ctx.drawImage(g.map,0,0);
        ctx.strokeStyle='#ffdc6b';ctx.lineWidth=3;ctx.beginPath();ctx.arc(1087,550,22,0,Math.PI*2);ctx.stroke();
        ctx.translate(car.x,car.y);ctx.rotate(car.a);
        ctx.fillStyle='#0005';ctx.fillRect(-21,-13,46,29);
        ctx.fillStyle='#263039';[-14,10].forEach(x=>{ctx.fillRect(x,-15,9,5);ctx.fillRect(x,10,9,5);});
        ctx.fillStyle='#e2523d';ctx.beginPath();
        if(ctx.roundRect) ctx.roundRect(-22,-12,44,24,7); else ctx.rect(-22,-12,44,24);
        ctx.fill();
        ctx.fillStyle='#8cc9d4';ctx.fillRect(2,-9,10,18);ctx.fillRect(-15,-8,6,16);
        ctx.fillStyle='#ffe9a4';ctx.fillRect(19,-9,3,5);ctx.fillRect(19,4,3,5);
        ctx.restore();
      }
      mini.clearRect(0,0,184,140);mini.drawImage(g.map,0,0,184,140);
      mini.fillStyle='#ffda65';mini.beginPath();mini.arc(1087/W*184,550/H*140,3,0,Math.PI*2);mini.fill();
      mini.fillStyle='#e44836';mini.beginPath();mini.arc(car.x/W*184,car.y/H*140,3.5,0,Math.PI*2);mini.fill();
      $('#driveSpeed').textContent=Math.round(Math.abs(car.v)*.65)+' km/h';
      $('#driveGoal').textContent=g.visited?'Domov nalezen!':'Najdi domek Domov';
      g.frame=requestAnimationFrame(frame);
    };
    game.frame=requestAnimationFrame(frame);
  }
  const keys={w:'up',ArrowUp:'up',s:'down',ArrowDown:'down',a:'left',ArrowLeft:'left',d:'right',ArrowRight:'right',' ':'brake'};
  document.addEventListener('keydown',e=>{
    if(!game) return;
    if(e.key==='Escape'){e.preventDefault();terminal();return;}
    const key=keys[e.key]||keys[e.key.toLowerCase()]; if(key){e.preventDefault();held.add(key);}
  });
  document.addEventListener('keyup',e=>{const key=keys[e.key]||keys[e.key.toLowerCase()];if(key)held.delete(key);});
  window.addEventListener('blur',()=>held.clear());
  document.addEventListener('pointerdown',e=>{
    const button=e.target.closest('[data-drive-key]'); if(!game||!button)return;
    e.preventDefault();held.add(button.dataset.driveKey);button.setPointerCapture(e.pointerId);
  });
  const release=e=>{const button=e.target.closest('[data-drive-key]');if(button)held.delete(button.dataset.driveKey);};
  document.addEventListener('pointerup',release);document.addEventListener('pointercancel',release);
  actions.terminal=terminal; actions.settingsdrive=settings; actions.drivereset=reset;
})();
