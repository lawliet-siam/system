(()=>{
// Paste your YouTube API key between the quotes. Then nobody needs to type a key.
const SHARED_KEY='AIzaSyAJHDnt2OhGkcGzisPyp9ZCl2zwCFtEcZ8';
let uid=null;
window.addEventListener('hunter-login',e=>{ if(!uid){uid=e.detail;initLib();initYT();} });
const $=id=>document.getElementById(id);

/* ---------- IndexedDB (PDF files, private to this browser) ---------- */
const open=()=>new Promise((ok,no)=>{const r=indexedDB.open('hunter-files',1);r.onupgradeneeded=()=>r.result.createObjectStore('f',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=no;});
async function op(mode,fn){const d=await open();return new Promise((ok,no)=>{const t=d.transaction('f',mode),r=fn(t.objectStore('f'));t.oncomplete=()=>ok(r&&r.result);t.onerror=no;});}
const allFiles=async()=>(await op('readonly',s=>s.getAll())).filter(f=>f.owner===uid);

/* ---------- LIBRARY ---------- */
async function initLib(){
  $('pdfUpload').onchange=async e=>{
    for(const f of e.target.files){
      const data=await f.arrayBuffer();
      await op('readwrite',s=>s.put({id:'f'+Date.now()+Math.random().toString(36).slice(2,6),owner:uid,name:f.name,data,ann:{}}));
    }
    e.target.value='';listFiles();
  };
  listFiles();
}
async function listFiles(){
  const fs=await allFiles(),el=$('fileList');
  if(!fs.length){el.innerHTML='<div class="empty-hint">No files yet. Upload a PDF above.</div>';return;}
  el.innerHTML='';
  fs.forEach(f=>{
    const r=document.createElement('div');r.className='task';
    r.innerHTML=`<div class="task-main"><div class="task-subject display"></div><div class="task-dur">${(f.data.byteLength/1048576).toFixed(1)} MB</div></div>`;
    r.querySelector('.task-subject').textContent=f.name;
    const o=document.createElement('button');o.className='btn';o.textContent='Open';o.onclick=()=>openPdf(f.id);
    const d=document.createElement('button');d.className='icon-btn danger';d.textContent='✕';d.style.marginLeft='6px';
    d.onclick=async()=>{if(confirm('Delete this file?')){await op('readwrite',s=>s.delete(f.id));listFiles();}};
    r.append(o,d);el.appendChild(r);
  });
}

/* ---------- PDF EDITOR ---------- */
let rec,pdf,pg=1,ann={},tool='pen',pendingImg=null,cur=null,pc,ov,imgCache={};
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
async function openPdf(id){
  try{
    if(!$('pdfView'))document.body.insertAdjacentHTML('beforeend','<div id="pdfView" style="display:none;position:fixed;inset:0;z-index:150;background:#0a0a14;flex-direction:column"><div style="display:flex;gap:6px;flex-wrap:wrap;padding:8px;border-bottom:1px solid var(--border)"><button class="btn" data-tool="pen">Pen</button><button class="btn ghost" data-tool="hl">Highlight</button><button class="btn ghost" data-tool="text">Text</button><button class="btn ghost" data-tool="img">Image</button><input type="color" id="pdfColor" value="#ff3b3b" style="width:36px;height:34px;border:none;background:none"><button class="btn ghost" id="pdfUndo">Undo</button><button class="btn ghost" id="pgPrev">&lt;</button><span id="pgInfo" style="align-self:center;font-size:13px"></span><button class="btn ghost" id="pgNext">&gt;</button><button class="btn" id="pdfSave">Download edited PDF</button><button class="btn ghost" id="pdfClose">Close</button><input type="file" id="pdfImgIn" accept="image/*" hidden></div><div style="flex:1;overflow:auto;display:flex;justify-content:center;padding:10px"><div style="position:relative;height:max-content"><canvas id="pdfCanvas"></canvas><canvas id="pdfOverlay" style="position:absolute;left:0;top:0;touch-action:none"></canvas></div></div></div>');
    if(typeof pdfjsLib==='undefined')throw new Error('pdf.js did not load (check internet / script lines in index.html)');
    rec=(await allFiles()).find(f=>f.id===id);
    pdf=await pdfjsLib.getDocument({data:new Uint8Array(rec.data.slice(0))}).promise;
    ann=rec.ann||{};pg=1;
    for(const i of ['pdfView','pdfCanvas','pdfOverlay','pgInfo','pgPrev','pgNext','pdfUndo','pdfSave','pdfClose','pdfColor','pdfImgIn'])if(!$(i))throw new Error('Missing element in index.html: '+i);
    $('pdfView').style.display='flex';
    pc=$('pdfCanvas');ov=$('pdfOverlay');bindDraw();await show();
  }catch(e){console.error(e);alert('Cannot open PDF: '+e.message);}
}
async function show(){
  const p=await pdf.getPage(pg),vp=p.getViewport({scale:Math.min(2,(window.innerWidth-20)/p.getViewport({scale:1}).width*1.5)});
  pc.width=ov.width=vp.width;pc.height=ov.height=vp.height;
  pc.style.width=ov.style.width=vp.width/1.5+'px';pc.style.height=ov.style.height=vp.height/1.5+'px';
  await p.render({canvasContext:pc.getContext('2d'),viewport:vp}).promise;
  $('pgInfo').textContent=pg+' / '+pdf.numPages;redraw();
}
function drawItem(g,it,W,H){
  if(it.t==='pen'){g.globalAlpha=it.a;g.strokeStyle=it.c;g.lineWidth=it.w*W/1000;g.lineCap=g.lineJoin='round';g.beginPath();
    it.p.forEach((q,i)=>i?g.lineTo(q[0]*W,q[1]*H):g.moveTo(q[0]*W,q[1]*H));g.stroke();}
  else if(it.t==='text'){g.globalAlpha=1;g.fillStyle=it.c;g.font=(0.025*W)+'px sans-serif';g.textBaseline='top';g.fillText(it.s,it.x*W,it.y*H);}
  else if(it.t==='img'){let im=imgCache[it.src];if(!im){im=imgCache[it.src]=new Image();im.onload=redraw;im.src=it.src;}
    if(im.complete){g.globalAlpha=1;g.drawImage(im,it.x*W,it.y*H,it.w*W,it.w*W*im.height/im.width);}}
}
function redraw(){const g=ov.getContext('2d');g.clearRect(0,0,ov.width,ov.height);(ann[pg]||[]).forEach(i=>drawItem(g,i,ov.width,ov.height));g.globalAlpha=1;}
function pos(e){const r=ov.getBoundingClientRect();return[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height];}
function bindDraw(){
  ov.onpointerdown=e=>{
    const [x,y]=pos(e),c=$('pdfColor').value;ann[pg]=ann[pg]||[];
    if(tool==='pen'||tool==='hl'){cur={t:'pen',c:tool==='hl'?'#ffe600':c,w:tool==='hl'?22:3,a:tool==='hl'?0.35:1,p:[[x,y]]};ann[pg].push(cur);ov.setPointerCapture(e.pointerId);}
    else if(tool==='text'){const s=prompt('Type text:');if(s){ann[pg].push({t:'text',x,y,s,c});redraw();}}
    else if(tool==='img'&&pendingImg){ann[pg].push({t:'img',x,y,w:0.3,src:pendingImg});redraw();}
  };
  ov.onpointermove=e=>{if(cur){cur.p.push(pos(e));redraw();}};
  ov.onpointerup=()=>{cur=null;};
  document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>{
    tool=b.dataset.tool;document.querySelectorAll('[data-tool]').forEach(x=>x.classList.toggle('ghost',x!==b));
    if(tool==='img')$('pdfImgIn').click();
  });
  $('pdfImgIn').onchange=e=>{const f=e.target.files[0];if(!f)return;const im=new Image();
    im.onload=()=>{const c=document.createElement('canvas');c.width=im.width;c.height=im.height;c.getContext('2d').drawImage(im,0,0);pendingImg=c.toDataURL('image/png');alert('Now tap on the page where you want the image.');};
    im.src=URL.createObjectURL(f);e.target.value='';};
  $('pgPrev').onclick=()=>{if(pg>1){pg--;show();}};
  $('pgNext').onclick=()=>{if(pg<pdf.numPages){pg++;show();}};
  $('pdfUndo').onclick=()=>{(ann[pg]||[]).pop();redraw();};
  $('pdfSave').onclick=savePdf;
  $('pdfClose').onclick=async()=>{rec.ann=ann;await op('readwrite',s=>s.put(rec));$('pdfView').style.display='none';listFiles();};
}
async function savePdf(){
  rec.ann=ann;await op('readwrite',s=>s.put(rec));
  const {PDFDocument,rgb,StandardFonts}=PDFLib,doc=await PDFDocument.load(rec.data.slice(0)),font=await doc.embedFont(StandardFonts.Helvetica);
  for(const [n,items] of Object.entries(ann)){
    const page=doc.getPage(n-1),{width:W,height:H}=page.getSize();
    for(const it of items){
      if(it.t==='pen'){const [r,g,b]=hex(it.c);for(let i=1;i<it.p.length;i++)
        page.drawLine({start:{x:it.p[i-1][0]*W,y:H*(1-it.p[i-1][1])},end:{x:it.p[i][0]*W,y:H*(1-it.p[i][1])},thickness:it.w*W/1000,color:rgb(r,g,b),opacity:it.a});}
      else if(it.t==='text'){const [r,g,b]=hex(it.c),sz=0.025*W;try{page.drawText(it.s,{x:it.x*W,y:H*(1-it.y)-sz*0.85,size:sz,font,color:rgb(r,g,b)});}catch(e){alert('Some characters (like Bangla) cannot be saved as text. Use the pen or an image for those.');}}
      else if(it.t==='img'){const im=await doc.embedPng(it.src),w=it.w*W,h=w*im.height/im.width;page.drawImage(im,{x:it.x*W,y:H*(1-it.y)-h,width:w,height:h});}
    }
  }
  const blob=new Blob([await doc.save()],{type:'application/pdf'}),a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download='edited-'+rec.name;a.click();
}

/* ---------- SAFE YOUTUBE ---------- */
let player=null;
function initYT(){
  const k=$('ytKey');k.value=localStorage.getItem('yt_key_'+uid)||'';if(SHARED_KEY)k.parentNode.style.display='none';
  k.onchange=()=>localStorage.setItem('yt_key_'+uid,k.value.trim());
  $('ytGo').onclick=search;$('ytQ').onkeydown=e=>{if(e.key==='Enter')search();};
  const s=document.createElement('script');s.src='https://www.youtube.com/iframe_api';document.head.appendChild(s);
}
async function search(){
  const key=SHARED_KEY||$('ytKey').value.trim(),q=$('ytQ').value.trim(),out=$('ytResults');
  if(!key){out.innerHTML='<div class="empty-hint">Paste your YouTube API key first.</div>';return;}
  if(!q)return;out.innerHTML='<div class="empty-hint">Searching...</div>';
  try{
    const r=await fetch('https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=12&safeSearch=strict&q='+encodeURIComponent(q)+'&key='+key);
    const j=await r.json();if(j.error)throw new Error(j.error.message);
    out.innerHTML='';
    j.items.forEach(v=>{
      const d=document.createElement('div');d.className='task';d.style.cursor='pointer';
      d.innerHTML='<img style="width:110px;border-radius:3px" src="'+v.snippet.thumbnails.medium.url+'"><div class="task-main"><div class="task-subject"></div><div class="task-dur"></div></div>';
      d.querySelector('.task-subject').textContent=v.snippet.title;d.querySelector('.task-dur').textContent=v.snippet.channelTitle;
      d.onclick=()=>play(v.id.videoId);out.appendChild(d);
    });
    if(!j.items.length)out.innerHTML='<div class="empty-hint">No videos found.</div>';
  }catch(e){out.innerHTML='<div class="empty-hint">Error: '+e.message+'</div>';}
}
function play(id){
  const box=$('ytPlayer');box.innerHTML='<div id="ytp"></div>';box.style.display='block';
  player=new YT.Player('ytp',{width:'100%',height:'260',videoId:id,
    playerVars:{rel:0,modestbranding:1,iv_load_policy:3,playsinline:1},
    events:{onReady:e=>e.target.playVideo(),onStateChange:e=>{if(e.data===0){player.destroy();box.innerHTML='<div class="empty-hint">Video finished. Search again to watch something else.</div>';}}}});
  box.scrollIntoView({behavior:'smooth'});
}
})();
