import {getApp} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import {getFirestore,doc,setDoc,getDoc} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const $=id=>document.getElementById(id);
let ref=null,data={items:[],done:{}};
const day=(o=0)=>{const d=new Date();d.setDate(d.getDate()+o);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const save=()=>ref&&setDoc(ref,data).catch(e=>console.error('Todo save failed',e));
const full=d=>data.items.length>0&&data.items.every(i=>(data.done[d]||[]).includes(i.id));

window.addEventListener('hunter-login',async e=>{
  ref=doc(getFirestore(getApp()),'users',e.detail,'data','todo');
  try{const s=await getDoc(ref);if(s.exists())data=Object.assign({items:[],done:{}},s.data());}catch(x){console.error(x);}
  $('todoAdd').onclick=add;
  $('todoInput').onkeydown=k=>{if(k.key==='Enter')add();};
  render();
});

function add(){
  const t=$('todoInput').value.trim();if(!t)return;
  data.items.push({id:'i'+Date.now().toString(36),text:t});
  $('todoInput').value='';save();render();
}
function toggle(id){
  const t=day(),a=data.done[t]||[];
  data.done[t]=a.includes(id)?a.filter(x=>x!==id):[...a,id];
  save();render();
}
function remove(id){
  if(!confirm('Remove this task from your daily list?'))return;
  data.items=data.items.filter(i=>i.id!==id);save();render();
}
function render(){
  const t=day(),ids=data.done[t]||[],n=data.items.length,c=data.items.filter(i=>ids.includes(i.id)).length;
  $('todoBar').style.width=(n?c/n*100:0)+'%';
  $('todoCount').textContent=c+' / '+n+' done today';
  let s=0;for(let o=full(t)?0:-1;full(day(o));o--)s++;
  $('todoStreak').textContent=s;
  $('todoWeek').innerHTML=[-6,-5,-4,-3,-2,-1,0].map(o=>`<span title="${day(o)}" style="width:14px;height:14px;border-radius:3px;display:inline-block;margin-right:4px;background:${full(day(o))?'var(--success)':'var(--void2)'};border:1px solid var(--border-soft)"></span>`).join('');
  const el=$('todoList');el.innerHTML='';
  if(!n){el.innerHTML='<div class="empty-hint">Add your daily tasks above. They repeat every day.</div>';return;}
  data.items.forEach(i=>{
    const done=ids.includes(i.id),r=document.createElement('div');
    r.className='task'+(done?' done':'');
    r.innerHTML='<input type="checkbox" style="width:20px;height:20px;accent-color:#8f7cff"'+(done?' checked':'')+'><div class="task-main"><div class="task-subject"></div></div>';
    const sub=r.querySelector('.task-subject');sub.textContent=i.text;if(done)sub.classList.add('done-text');
    r.querySelector('input').onchange=()=>toggle(i.id);
    const d=document.createElement('button');d.className='icon-btn danger';d.textContent='✕';d.onclick=()=>remove(i.id);
    r.appendChild(d);el.appendChild(r);
  });
}
