"use strict";

/* Les données du réseau sont dans data.json */

/* OUTILS GÉNÉRAUX */

const $=id=>document.getElementById(id);

$("year").textContent=new Date().getFullYear();

let data={};

const list=k=>Array.isArray(data[k])?data[k]:[];

const lines=()=>list("lines");
const stops=()=>list("stops");
const routes=()=>list("routes");
const schedules=()=>list("schedules");
const configs=()=>list("scheduleConfigs");

const norm=s=>String(s||"")
 .normalize("NFD")
 .replace(/[\u0300-\u036f]/g,"")
 .toLowerCase()
 .trim();

const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({
 "&":"&amp;",
 "<":"&lt;",
 ">":"&gt;",
 '"':"&quot;",
 "'":"&#39;"
}[c]));

const lineNo=l=>String(l.number??l.name??"Ligne");
const lineName=l=>String(l.name??lineNo(l));

const color=l=>/^#[0-9a-f]{6}$/i.test(l?.color||"")
 ?l.color
 :"#174b91";

const stopName=id=>
 stops().find(s=>String(s.id)===String(id))?.name||"Arrêt supprimé";

const lineOfId=id=>
 lines().find(l=>String(l.id)===String(id));

const lineRoutes=l=>
 routes().filter(r=>String(r.lineId)===String(l.id));

const routeStops=r=>(r.stopIds||[]).map(String);

const routeLabel=r=>r.direction||r.name||"Parcours";

const el=(tag,cls,txt)=>{
 const n=document.createElement(tag);
 if(cls)n.className=cls;
 if(txt!==undefined)n.textContent=txt;
 return n;
};

/* CALENDRIERS ET HORAIRES */

const CAL={
 weekdays:"Semaine",
 saturday:"Samedi",
 "sunday-holiday":"Dimanche et jours fériés",
 custom:"Autres jours"
};

function calOf(s){
 if(CAL[s.serviceType])return s.serviceType;

 const d=s.days||[];

 if(d.length&&d.every(x=>
  ["Lundi","Mardi","Mercredi","Jeudi","Vendredi"].includes(x)
 ))return"weekdays";

 if(d.length===1&&d[0]==="Samedi")return"saturday";
 if(d.length===1&&d[0]==="Dimanche")return"sunday-holiday";

 return"custom";
}

function todayCal(){
 const d=new Date().getDay();

 if(d===6)return"saturday";
 if(d===0)return"sunday-holiday";

 return"weekdays";
}

const toMin=t=>{
 const m=/^(\d{1,2}):(\d{2})$/.exec(String(t||""));
 return m?+m[1]*60+ +m[2]:99999;
};

const hm=m=>{
 m=((m%1440)+1440)%1440;

 return String(Math.floor(m/60)).padStart(2,"0")
  +":"+String(m%60).padStart(2,"0");
};

const nowMin=()=>new Date().getHours()*60+new Date().getMinutes();

function generatedTrips(route,c){
 const start=toMin(c.start);
 const end=toMin(c.end);
 const freq=Math.max(1,+c.frequency||10);
 const interval=Math.max(0,+c.stopInterval||2);
 const ids=routeStops(route);
 const out=[];

 if(start>=99999||end<start||ids.length<2)return out;

 for(let dep=start;dep<=end;dep+=freq){
  const times={};

  ids.forEach((id,i)=>{
   times[id]=hm(dep+i*interval);
  });

  out.push({
   start:dep,
   times,
   route,
   config:c
  });
 }

 return out;
}

function tripsFor(line,route,calendar){
 let out=[];

 configs()
  .filter(c=>
   String(c.lineId)===String(line.id)&&
   String(c.routeId)===String(route.id)&&
   c.enabled!==false&&
   calOf(c)===calendar
  )
  .forEach(c=>{
   out.push(...generatedTrips(route,c));
  });

 const manual=schedules().filter(s=>
  String(s.lineId)===String(line.id)&&
  String(s.routeId)===String(route.id)&&
  calOf(s)===calendar&&
  s.tripId
 );

 const groups={};

 manual.forEach(s=>{
  (groups[s.tripId]=groups[s.tripId]||[]).push(s);
 });

 Object.entries(groups).forEach(([tripId,recs])=>{
  const times={};

  recs.forEach(s=>{
   times[s.stopId]=s.time;
  });

  const first=Object.values(times)
   .map(toMin)
   .sort((a,b)=>a-b)[0];

  if(first<99999){
   out.push({
    start:first,
    times,
    route,
    manual:true
   });
  }
 });

 return out.sort((a,b)=>a.start-b.start);
}

/* NAVIGATION */

function showPage(name){
 document.querySelectorAll(".page").forEach(p=>{
  p.classList.remove("active");
 });

 $("page-"+name)?.classList.add("active");

 document.querySelectorAll(".nav-button,.mobile-nav-button").forEach(b=>{
  b.classList.toggle("active",b.dataset.page===name);
 });

 $("hero").style.display=name==="home"?"block":"none";

 window.scrollTo({
  top:0,
  behavior:"smooth"
 });
}

$("brandLink").addEventListener("click",e=>{
 e.preventDefault();
 showPage("home");
});

document.querySelectorAll(".nav-button,.mobile-nav-button").forEach(b=>{
 b.addEventListener("click",()=>{
  showPage(b.dataset.page);
 });
});

/* FAVORIS */

const FAV_KEY="legoVilleFavoriteLines_v1";

function favorites(){
 try{
  const a=JSON.parse(localStorage.getItem(FAV_KEY)||"[]");
  return Array.isArray(a)?a:[];
 }catch(e){
  return[];
 }
}

function toggleFav(l){
 let a=favorites();
 const id=String(l.id);

 a=a.includes(id)
  ?a.filter(x=>x!==id)
  :[...a,id];

 try{
  localStorage.setItem(FAV_KEY,JSON.stringify(a));
 }catch(e){}

 renderLines();
 renderFav();
}

function lineCard(l){
 const c=el("article","line-card");
 const top=el("div","line-top");
 const b=el("span","line-badge",lineNo(l));

 b.style.background=color(l);

 const h=el("div","line-heading");

 h.append(
  el("h3","",lineName(l)),
  el(
   "p",
   "",
   typeLabel(l)+" · "+[l.start,l.end].filter(Boolean).join(" → ")
  )
 );

 const on=favorites().includes(String(l.id));

 const f=el("button","favorite"+(on?" on":""),on?"★":"☆");

 f.type="button";
 f.title="Ajouter ou retirer des favoris";

 f.addEventListener("click",()=>{
  toggleFav(l);
 });

 top.append(b,h,f);

 if(l.status&&l.status!=="Normal"){
  h.append(el("span","tag red",l.status));
 }
 c.append(top);

 const rs=lineRoutes(l);

 if(rs.length){
  const wrap=el("div","branches");

  rs.forEach(r=>{
   const d=el("div","branch");

   d.style.borderColor=color(l);

   d.append(
    el("strong","",routeLabel(r)),
    el("div","",displayStops(r).map(stopName).join(" → "))
   );

   wrap.append(d);
  });

  c.append(wrap);
 }

 const btn=el("button","secondary","Voir les horaires");

 btn.addEventListener("click",()=>{
  selectLine(l);
 });

 c.append(btn);

 return c;
}

function renderLines(){
 const c=$("linesHome");
 c.replaceChildren();

 if(!lines().length){
  c.append(el("div","empty","Aucune ligne publiée."));
 }else{
  lines().forEach(l=>c.append(lineCard(l)));
 }
}

function renderFav(){
 const c=$("favoritesContent");
 c.replaceChildren();

 const a=lines().filter(l=>
  favorites().includes(String(l.id))
 );

 if(!a.length){
  c.append(el("div","empty","Clique sur l'étoile d'une ligne pour l'ajouter ici."));
 }else{
  a.forEach(l=>c.append(lineCard(l)));
 }
}

/* ARRÊTS */

function fillStops(){
 ["departure","arrival","moveDeparture","moveArrival"].forEach(id=>{
  const s=$(id);
  if(!s)return;

  const old=s.value;

  s.replaceChildren();

  const o=el("option","","Choisir un arrêt…");
  o.value="";
  s.append(o);

  stops().forEach(x=>{
   const a=el("option","",x.name);
   a.value=String(x.id);
   s.append(a);
  });

  if([...s.options].some(o=>o.value===old)){
   s.value=old;
  }
 });
}

/* TRAFIC ET NOUVEAUTÉS */

function renderTraffic(id){
 const c=$(id);
 c.replaceChildren();

 if(!list("traffic").length){
  c.append(el("div","empty","Aucune perturbation renseignée."));
  return;
 }

 list("traffic").forEach(t=>{
  const x=el("article","entry");
  const type=t.type||"Information";

  x.append(
   el(
    "span",
    "tag"+(
     type==="Perturbation"
      ?" red"
      :type==="Retour à la normale"
       ?" green"
       :""
    ),
    type
   ),
   el("br","",""),
   el("strong","",t.title||"Information trafic"),
   el("p","",t.text||t.description||"")
  );

  c.append(x);
 });
}

function renderNews(){
 const c=$("newsContent");
 c.replaceChildren();

 if(!list("news").length){
  c.append(el("div","empty","Aucune nouveauté renseignée."));
 }

 list("news").forEach(n=>{
  const x=el("article","entry");

  x.append(
   el("strong","",n.title||"Nouveauté"),
   el("p","",n.text||n.description||"")
  );

  c.append(x);
 });
}

/* PLAN GÉNÉRAL */

function renderMap(boxId,legendId){
 const box=$(boxId);
 const leg=$(legendId);

 box.replaceChildren();
 leg.replaceChildren();

 const rs=routes().filter(r=>
  lineOfId(r.lineId)&&routeStops(r).length>=2
 );

 if(!rs.length){
  box.append(el("div","empty","Le plan apparaîtra avec les lignes enregistrées."));
  return;
 }

 const used=[];

 rs.forEach(r=>{
  routeStops(r).forEach(id=>{
   if(
    stops().some(s=>String(s.id)===id)&&
    !used.includes(id)
   ){
    used.push(id);
   }
  });
 });

 const pos={};

 const known=v=>v!==null&&v!==""&&Number.isFinite(+v);

 used.forEach(id=>{
  const s=stops().find(x=>String(x.id)===id);

  if(known(s.mapX)&&known(s.mapY)){
   pos[id]={x:+s.mapX,y:+s.mapY,name:s.name};
  }
 });

 /* Arrêt sans coordonnées : placé entre ses voisins sur le parcours */
 used.forEach((id,i)=>{
  if(pos[id])return;

  const near=[];

  rs.forEach(r=>{
   const ids=routeStops(r);
   const k=ids.indexOf(id);

   if(k<0)return;

   [ids[k-1],ids[k+1]].forEach(n=>{
    if(pos[n])near.push(pos[n]);
   });
  });

  const avg=key=>near.reduce((t,p)=>t+p[key],0)/near.length;

  pos[id]={
   x:near.length?avg("x"):130+(i%5)*230,
   y:near.length?avg("y"):130+Math.floor(i/5)*145,
   name:stops().find(x=>String(x.id)===id).name
  };
 });

 const count={};

 rs.forEach(r=>{
  routeStops(r).forEach(id=>{
   (count[id]=count[id]||new Set()).add(String(r.lineId));
  });
 });

 let svg='<svg viewBox="0 0 1200 760" role="img" aria-label="Plan du réseau">';

 rs.forEach(r=>{
  const pts=displayStops(r)
   .filter(id=>pos[id])
   .map(id=>pos[id]);

  const l=lineOfId(r.lineId);

  svg+='<path d="'+
   pts.map((p,i)=>(i?"L":"M")+p.x+" "+p.y).join(" ")+
   '" fill="none" stroke="'+esc(color(l))+
   '" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>';
 });

 Object.entries(pos).forEach(([id,p])=>{
  const inter=count[id]&&count[id].size>1;
  const stopLines=count[id]?[...count[id]]:[];
  const stopColor=stopLines.length
   ?color(lineOfId(stopLines[0]))
   :"#174b91";

  svg+='<g transform="translate('+p.x+','+p.y+')">'+
   '<circle r="'+(inter?13:8)+'" fill="#fff" stroke="'+
   (inter?"#17365f":esc(stopColor))+
   '" stroke-width="'+(inter?5:3)+'"/>'+
   (inter?'<circle r="5" fill="#ffd84d"/>':'')+
   '<text y="26" text-anchor="middle" font-size="13" font-weight="bold" fill="#173b69" stroke="#fff" stroke-width="4" paint-order="stroke">'+
   esc(p.name)+
   '</text></g>';
 });

 box.innerHTML=svg+"</svg>";

 [...new Set(rs.map(r=>String(r.lineId)))]
  .map(lineOfId)
  .filter(Boolean)
  .forEach(l=>{
   const s=el("span","");
   const i=document.createElement("i");

   i.style.background=color(l);

   s.append(
    i,
    document.createTextNode(lineNo(l)+" · "+lineName(l))
   );

   leg.append(s);
  });
}

/* HORAIRES : CATÉGORIES */

let selectedCategory=null;
let selectedSubcategory=null;
let selectedLine=null;

/* Catégorie et sous-catégorie déduites des données de chaque ligne */
function lineCategory(l){
 const type=norm(l.type);
 const sub=String(l.subtype||l.busType||l.category||"").trim();
 const text=type+" "+norm(sub);

 if(/navette/.test(text))return{category:"Navette",sub:""};

 if(type==="metro")return{category:"Métro",sub:""};
 if(type==="tramway"||type==="tram")return{category:"Tramway",sub:""};

 if(/flex|demande/.test(text))return{category:"Bus",sub:"Flex"};

 if(/bus/.test(type)){
  if(/regulier/.test(text))return{category:"Bus",sub:"Régulier"};
  if(/urbain/.test(text))return{category:"Bus",sub:"Urbain"};
  return{category:"Bus",sub};
 }

 return{category:String(l.type||"").trim()||"Autres",sub:""};
}

/* Navette urbaine : type affiché et parcours en boucle */
const isShuttle=l=>lineCategory(l).category==="Navette";
const typeLabel=l=>isShuttle(l)?"Navette urbaine":(l.type||"Transport");
const isLoop=r=>{
 const l=lineOfId(r.lineId);
 return !!l&&isShuttle(l)&&!!norm(l.start)&&norm(l.start)===norm(l.end);
};

/* Arrêts à dessiner : une boucle revient à son premier arrêt */
function displayStops(r){
 const ids=routeStops(r);

 return isLoop(r)&&ids.length>1&&ids[0]!==ids[ids.length-1]
  ?[...ids,ids[0]]
  :ids;
}

const rotate=(ids,k)=>[...ids.slice(k),...ids.slice(0,k)];

function linesForCategory(){
 return lines().filter(l=>{
  const c=lineCategory(l);

  return c.category===selectedCategory&&
   (!selectedSubcategory||norm(c.sub)===norm(selectedSubcategory));
 });
}

/* Ajoute les boutons manquants pour les types présents dans data.json */
function syncCategoryButtons(){
 const add=(boxId,cls,key,value,action)=>{
  const box=$(boxId);

  if([...box.children].some(b=>norm(b.dataset[key])===norm(value)))return;

  const b=el("button",cls,value);
  b.type="button";
  b.dataset.auto="1";
  b.dataset[key]=value;
  b.addEventListener("click",()=>action(value));
  box.append(b);
 };

 /* Retire les boutons devenus inutiles avant de les recréer */
 document.querySelectorAll("[data-auto]").forEach(b=>b.remove());

 lines().forEach(l=>{
  const c=lineCategory(l);

  add("categoryButtons","category-button","category",c.category,chooseCategory);

  if(c.category==="Bus"&&c.sub){
   add("busSubcategories","subcategory-button","subcategory",c.sub,chooseSubcategory);
  }
 });
}

function chooseCategory(category){
 selectedCategory=category;
 selectedSubcategory=null;
 selectedLine=null;

 document.querySelectorAll("[data-category]").forEach(b=>{
  b.classList.toggle("active",b.dataset.category===category);
 });

 $("busSubcategories").hidden=category!=="Bus";

 document.querySelectorAll("[data-subcategory]").forEach(b=>{
  b.classList.remove("active");
 });

 $("flexNotice").hidden=true;
 $("selectedLineArea").hidden=true;

 $("categoryPrompt").hidden=false;
 $("categoryLines").replaceChildren();

 renderCategoryLines();
}

function updateFlexNotice(){
 const flex=selectedSubcategory==="Flex";

 $("flexNotice").hidden=!flex;

 /* Le message "aucun parcours" ne vaut que sans ligne Flex */
 $("flexNotice").querySelector(".description").hidden=
  lines().some(l=>lineCategory(l).sub==="Flex");
}

function chooseSubcategory(sub){
 selectedSubcategory=sub;
 selectedLine=null;

 document.querySelectorAll("[data-subcategory]").forEach(b=>{
  b.classList.toggle("active",b.dataset.subcategory===sub);
 });

 $("selectedLineArea").hidden=true;
 updateFlexNotice();
 renderCategoryLines();
}

function renderCategoryLines(){
 const c=$("categoryLines");
 c.replaceChildren();

 const a=linesForCategory();

 $("categoryPrompt").hidden=a.length>0;

 if(!a.length){
  $("categoryPrompt").textContent="Aucune ligne n'est actuellement enregistrée dans cette catégorie.";
  return;
 }

 a.forEach(l=>{
  const b=el(
   "button",
   "line-choice"+(selectedLine&&selectedLine.id===l.id?" active":"")
  );

  b.type="button";

  const badge=el("span","line-badge",lineNo(l));
  badge.style.background=color(l);

  b.append(
   badge,
   el("span","",lineName(l))
  );

  b.addEventListener("click",()=>{
   selectLine(l);
  });

  c.append(b);
 });
}

function selectLine(l){
 showPage("move");

 const found=lineCategory(l);

 selectedCategory=found.category;
 selectedSubcategory=found.sub||null;

 selectedLine=l;

 document.querySelectorAll("[data-category]").forEach(b=>{
  b.classList.toggle("active",b.dataset.category===selectedCategory);
 });

 $("busSubcategories").hidden=selectedCategory!=="Bus";

 document.querySelectorAll("[data-subcategory]").forEach(b=>{
  b.classList.toggle("active",norm(b.dataset.subcategory)===norm(selectedSubcategory));
 });

 updateFlexNotice();
 renderCategoryLines();

 $("selectedLineArea").hidden=false;

 $("selectedLineTitle").textContent=
  "Ligne "+lineNo(l)+" — "+lineName(l);

 $("selectedCalendar").value=todayCal();

 renderSelectedSchedule();
 renderSchematic();

 $("diagramLine").value=String(l.id);

 diagramRouteMode=String(lineRoutes(l)[0]?.id||"common");

 renderDiagram();

 $("moveSchedules").scrollIntoView({
  behavior:"smooth"
 });
}

function renderSelectedSchedule(){
 const c=$("selectedSchedule");
 c.replaceChildren();

 if(!selectedLine)return;

 const rs=lineRoutes(selectedLine);

 if(!rs.length){
  c.append(el("div","empty","Aucun parcours enregistré pour cette ligne."));
  return;
 }

 rs.forEach(r=>{
  const box=el("article","entry");

  box.append(el("strong","",routeLabel(r)));

  const trips=tripsFor(
   selectedLine,
   r,
   $("selectedCalendar").value
  );

  if(!trips.length){
   box.append(
    el("p","","Aucun horaire configuré pour ce parcours et ce calendrier.")
   );
  }else{
   box.append(
    el(
     "p",
     "",
     trips.length+" départs générés · Premier départ "+
     hm(trips[0].start)+
     " · Dernier départ "+
     hm(trips[trips.length-1].start)
    )
   );

   const nav=el("div","timenav");

   const first=el("button","","|◀");
   const prev=el("button","","◀");
   const next=el("button","","▶");
   const last=el("button","","▶|");
   const time=el("input","");

   time.type="time";

   let idx=0;

   const timeline=el("div","tl");
   timeline.style.setProperty("--lc",color(selectedLine));

   function draw(){
    const t=trips[idx];

    time.value=hm(t.start);
    timeline.replaceChildren();

    displayStops(r).forEach((id,i)=>{
     const ids=routeStops(r);
     let v=t.times[String(id)];

     /* Retour au départ en fin de boucle */
     if(i===ids.length){
      v=t.config?hm(t.start+i*(+t.config.stopInterval||2)):null;
     }
     const item=el("div","tl-item"+(v?"":" off"));

     item.append(
      el("strong","",stopName(id)),
      el("div","tl-time",v||"—")
     );

     timeline.append(item);
    });

    first.disabled=prev.disabled=idx===0;
    next.disabled=last.disabled=idx===trips.length-1;
   }

   first.onclick=()=>{
    idx=0;
    draw();
   };

   prev.onclick=()=>{
    idx=Math.max(0,idx-1);
    draw();
   };

   next.onclick=()=>{
    idx=Math.min(trips.length-1,idx+1);
    draw();
   };

   last.onclick=()=>{
    idx=trips.length-1;
    draw();
   };

   time.onchange=()=>{
    const m=toMin(time.value);
    const i=trips.findIndex(t=>t.start>=m);

    idx=i<0?trips.length-1:i;
    draw();
   };

   nav.append(first,prev,time,next,last);

   box.append(nav,timeline);

   draw();
  }

  c.append(box);
 });
}

/* SCHÉMA DE LA LIGNE */

function renderSchematic(){
 const c=$("lineSchematic");
 const inter=$("stopInterchanges");

 c.replaceChildren();
 inter.replaceChildren();

 if(!selectedLine)return;

 const rs=lineRoutes(selectedLine);

 if(!rs.length){
  c.append(el("div","empty","Aucun parcours à afficher."));
  return;
 }

 const routeSelect=el("select","sched-bar");

 rs.forEach(r=>{
  const o=el("option","",routeLabel(r));
  o.value=String(r.id);
  routeSelect.append(o);
 });

 const routeBox=el("div","");
 routeBox.append(routeSelect);
 c.append(routeBox);

 function draw(){
  c.querySelectorAll(".schematic-stop").forEach(x=>x.remove());

  const r=rs.find(x=>String(x.id)===routeSelect.value)||rs[0];

  displayStops(r).forEach(id=>{
   const b=el("button","schematic-stop");

   b.style.setProperty("--line-color",color(selectedLine));

   b.append(el("span","stop-dot-label",stopName(id)));

   b.addEventListener("click",()=>{
    showInterchanges(id);
   });

   c.append(b);
  });

  inter.replaceChildren();

  inter.append(
   el("p","description","Sélectionne un arrêt sur le schéma pour afficher ses correspondances.")
  );
 }

 routeSelect.addEventListener("change",draw);

 draw();
}

function linesAtStop(stopId){
 return lines().filter(l=>
  lineRoutes(l).some(r=>
   routeStops(r).includes(String(stopId))
  )
 );
}

function showInterchanges(stopId){
 const box=$("stopInterchanges");

 box.replaceChildren();

 box.append(
  el("h4","","Correspondances à "+stopName(stopId))
 );

 const others=linesAtStop(stopId).filter(l=>
  !selectedLine||String(l.id)!==String(selectedLine.id)
 );

 if(!others.length){
  box.append(
   el("p","description","Aucune autre ligne enregistrée à cet arrêt.")
  );
  return;
 }

 const wrap=el("div","interchange-list");

 others.forEach(l=>{
  const b=el("button","interchange-button");
  const badge=el("span","line-badge",lineNo(l));

  badge.style.background=color(l);

  b.append(
   badge,
   el("span","",lineName(l))
  );

  b.addEventListener("click",()=>{
   selectLine(l);
  });

  wrap.append(b);
 });

 box.append(wrap);
}

/* ÉVÉNEMENTS DES CATÉGORIES */

document.querySelectorAll("[data-category]").forEach(b=>{
 b.addEventListener("click",()=>{
  chooseCategory(b.dataset.category);
 });
});

document.querySelectorAll("[data-subcategory]").forEach(b=>{
 b.addEventListener("click",()=>{
  chooseSubcategory(b.dataset.subcategory);
 });
});

$("selectedCalendar").addEventListener(
 "change",
 renderSelectedSchedule
);

/* FIN DE LA PARTIE 1 — LA PARTIE 2 COMMENCE ICI */
/* SCHÉMA INDÉPENDANT DES LIGNES */
let diagramRouteMode = "common";

function getCommonStops(line) {
 const rs = lineRoutes(line);
 const unique = [];
 const signatures = new Set();

 rs.forEach(r => {
  const ids = routeStops(r);
  const signature = [...ids].sort().join("|");

  if (!signatures.has(signature)) {
   signatures.add(signature);
   unique.push(r);
  }
 });

 if (!unique.length) return [];
 if (unique.length === 1) return routeStops(unique[0]);

 return routeStops(unique[0]).filter(id =>
  unique.every(r => routeStops(r).includes(id))
 );
}

function renderDiagram() {
 const select = $("diagramLine");
 const controls = $("diagramControls");
 const container = $("diagramStops");

 if (!select || !controls || !container) return;

 const line = lines().find(l => String(l.id) === select.value);

 controls.replaceChildren();
 container.replaceChildren();

 if (!line) {
  container.append(el("div", "empty", "Choisis une ligne pour afficher son schéma."));
  return;
 }

 const rs = lineRoutes(line);

 if (!rs.length) {
  container.append(el("div", "empty", "Aucun parcours enregistré pour cette ligne."));
  return;
 }

 const isT3 = lineNo(line).toUpperCase() === "T3";

 function addControl(label, mode) {
  const button = el(
   "button",
   diagramRouteMode === mode ? "active" : "",
   label
  );

  button.type = "button";

  button.addEventListener("click", () => {
   diagramRouteMode = mode;
   renderDiagram();
  });

  controls.append(button);
 }

 if (isT3) addControl("Tronc commun", "common");

 rs.forEach((r, i) => {
  addControl(
   r.direction || r.name || "Parcours " + (i + 1),
   String(r.id)
  );
 });

 let displayedStops = [];

 if (isT3 && diagramRouteMode === "common") {
  displayedStops = getCommonStops(line);
 } else {
  const chosen = rs.find(r => String(r.id) === diagramRouteMode) || rs[0];
  displayedStops = displayStops(chosen);
 }

 if (!displayedStops.length) {
  container.append(el("div", "empty", "Aucun arrêt commun trouvé."));
  return;
 }

 container.style.setProperty("--lc", color(line));

 if (isT3 && diagramRouteMode === "common") {
  container.append(
   el(
    "p",
    "description",
    "Tronc commun : arrêts présents sur les différentes branches de la T3."
   )
  );
 }

 displayedStops.forEach(id => {
  const stop = stops().find(s => String(s.id) === String(id));
  if (!stop) return;

  const item = el("div", "diagram-stop");
  const button = el("button", "", stop.name);
  const detail = el("small", "", "Voir les correspondances");

  button.type = "button";

  button.addEventListener("click", () => {
   const existing = [
    ...item.querySelectorAll(".diagram-correspondences")
   ].find(p => p.parentElement === item);

   if (existing) {
    existing.remove();
    return;
   }

   const serving = linesAtStop(id);
   const panel = el("div", "diagram-correspondences");

   panel.dataset.stopId = String(id);
   panel.append(el("strong", "", "Lignes desservant cet arrêt"));

   if (!serving.length) {
    panel.append(
     el("p", "description", "Aucune correspondance enregistrée.")
    );
   } else {
    const badges = el("div", "");

    serving.forEach(other => {
     const badge = el("span", "line-badge", lineNo(other));
     badge.style.background = color(other);
     badges.append(badge);
    });

    panel.append(badges);
   }

   item.append(panel);
  });

  item.append(button, detail);
  container.append(item);
 });
}

function initDiagram() {
 const select = $("diagramLine");
 if (!select) return;

 const previous = select.value;
 const previousMode = diagramRouteMode;

 select.replaceChildren();

 lines().forEach(l => {
  const option = el(
   "option",
   "",
   lineNo(l) + " — " + (isShuttle(l) ? "Navette urbaine" : lineName(l))
  );

  option.value = String(l.id);
  select.append(option);
 });

 const t3 = lines().find(l => lineNo(l).toUpperCase() === "T3");

 if (t3) {
  select.value = String(t3.id);
  diagramRouteMode = "common";
 } else if (select.options.length) {
  diagramRouteMode = String(select.options[0].value);
 }

 /* Après une synchronisation, garde la ligne consultée */
 if (lines().some(l => String(l.id) === previous)) {
  select.value = previous;
  diagramRouteMode = previousMode;
 }

 select.onchange = () => {
  const line = lines().find(l => String(l.id) === select.value);

  if (line && lineNo(line).toUpperCase() === "T3") {
   diagramRouteMode = "common";
  } else {
   diagramRouteMode = String(lineRoutes(line || {})[0]?.id || "common");
  }

  renderDiagram();
 };

 renderDiagram();
}

/* RECHERCHE D'ITINÉRAIRE */
function renderJourney(a, b, targetId) {
 const container = $(targetId);
 container.replaceChildren();

 const direct = routes().filter(r => {
  const ids = routeStops(r);

  return (
   lineOfId(r.lineId) &&
   ids.indexOf(String(a)) >= 0 &&
   (isLoop(r)
    ? ids.indexOf(String(b)) >= 0 && String(a) !== String(b)
    : ids.indexOf(String(b)) > ids.indexOf(String(a)))
  );
 });

 let directCount = 0;

 direct.forEach(r => {
  const line = lineOfId(r.lineId);
  if (!line) return;

  const box = el("article", "entry");

  /* Boucle : une arrivée "avant" le départ a lieu au tour suivant */
  const ids = routeStops(r);
  const nextLap = ids.indexOf(String(b)) < ids.indexOf(String(a));

  const trips = tripsFor(line, r, todayCal()).map(t => {
   if (!nextLap || !t.config || !t.times[String(b)]) return t;
   const lap = ids.length * (+t.config.stopInterval || 2);
   return {...t, times: {...t.times, [String(b)]: hm(toMin(t.times[String(b)]) + lap)}};
  }).filter(t =>
   t.times[String(a)] &&
   t.times[String(b)] &&
   toMin(t.times[String(a)]) >= nowMin()
  );

  box.append(
   el("strong", "", "Ligne " + lineNo(line) + " · " + routeLabel(r))
  );

  box.append(
   el(
    "p",
    "",
    trips.length
     ? "Prochains départs : " +
       trips.slice(0, 3).map(t =>
        t.times[String(a)] + " → " + t.times[String(b)]
       ).join(" · ")
     : "Parcours direct trouvé, mais aucun départ restant aujourd'hui dans les horaires."
   )
  );

  container.append(box);
  directCount++;
 });

 /* RECHERCHE AVEC UNE CORRESPONDANCE */
 const found = [];
 const seen = new Set();

 routes().forEach(r1 => {
  const line1 = lineOfId(r1.lineId);
  if (!line1) return;

  let ids1 = routeStops(r1);
  let startIndex = ids1.indexOf(String(a));

  if (startIndex < 0) return;

  if (isLoop(r1)) {
   ids1 = rotate(ids1, startIndex);
   startIndex = 0;
  }

  routes().forEach(r2 => {
   const line2 = lineOfId(r2.lineId);
   if (!line2 || r1 === r2) return;

   let ids2 = routeStops(r2);
   let arrivalIndex = ids2.indexOf(String(b));

   if (arrivalIndex < 0) return;

   if (isLoop(r2)) {
    ids2 = rotate(ids2, arrivalIndex + 1);
    arrivalIndex = ids2.length - 1;
   }

   ids1.forEach((stopId, index) => {
    const transferIndex = ids2.indexOf(stopId);

    if (
     index <= startIndex ||
     transferIndex < 0 ||
     transferIndex >= arrivalIndex
    ) return;

    const key = String(r1.id) + "|" + String(r2.id);

    if (seen.has(key)) return;

    seen.add(key);

    found.push({
     r1,
     r2,
     line1,
     line2,
     stopId
    });
   });
  });
 });

 if (directCount) {
  container.append(
   el("p", "description", "Autres possibilités avec correspondance :")
  );
 }

 found.slice(0, 3).forEach(f => {
  const box = el("article", "entry");

  box.append(
   el(
    "strong",
    "",
    "Ligne " + lineNo(f.line1) + " puis ligne " + lineNo(f.line2)
   )
  );

  box.append(
   el(
    "p",
    "",
    "Prendre la ligne " + lineNo(f.line1) +
    ", puis changer à " + stopName(f.stopId) +
    " pour rejoindre la ligne " + lineNo(f.line2) + "."
   )
  );

  box.append(
   el(
    "p",
    "description",
    "Correspondance identifiée à partir des parcours enregistrés. Les horaires des deux lignes ne sont pas encore coordonnés."
   )
  );

  container.append(box);
 });

 if (!directCount && !found.length) {
  container.append(
   el(
    "div",
    "empty",
    "Aucun trajet trouvé entre ces deux arrêts avec les parcours enregistrés."
   )
  );
 }
}

/* ACTIONS */
function showJourney() {
 showPage("move");
 $("moveJourney").scrollIntoView({ behavior: "smooth" });
}

function showMap() {
 showPage("move");
 $("moveMap").scrollIntoView({ behavior: "smooth" });
}

function showTraffic() {
 showPage("move");
 $("moveTraffic").scrollIntoView({ behavior: "smooth" });
}

function openLineSchedules() {
 showPage("move");
 $("moveSchedules").scrollIntoView({ behavior: "smooth" });
}

/* OUVERTURE DU SCHÉMA DEPUIS SA CARTE */
function showDiagram() {
 showPage("move");
 $("independentDiagram").hidden = false;
 $("independentDiagram").scrollIntoView({ behavior: "smooth" });
}

function featureMessage(name) {
 const target = $("page-tickets").classList.contains("active")
  ? "ticketFeedback"
  : "serviceFeedback";

 const feedback = $(target);

 feedback.textContent =
  name + " : cette fonctionnalité sera disponible dans une prochaine version de LEGO Ville Mobilités.";

 feedback.style.display = "block";
}

/* BOUTONS D'ACTION */
document.querySelectorAll("[data-action]").forEach(button => {
 button.addEventListener("click", () => {
  switch (button.dataset.action) {
   case "go-move":
    showPage("move");
    break;

   case "journey":
    showJourney();
    break;

   case "open-schedules":
    openLineSchedules();
    break;

   case "map":
    showMap();
    break;

   case "traffic":
    showTraffic();
    break;

   case "diagram":
    showDiagram();
    break;

   case "open-flex":
    showPage("move");
    chooseCategory("Bus");
    chooseSubcategory("Flex");
    $("moveSchedules").scrollIntoView({ behavior: "smooth" });
    break;
  }
 });
});

document.querySelectorAll("[data-feature]").forEach(button => {
 button.addEventListener("click", () => {
  featureMessage(button.dataset.feature);
 });
});

/* FORMULAIRE ACCUEIL */
let mode = "route";

function setMode(m) {
 mode = m;

 $("routeTab").classList.toggle("active", m === "route");
 $("timeTab").classList.toggle("active", m === "time");

 $("depField").hidden = m !== "route";
 $("arrField").hidden = m !== "route";
 $("searchField").hidden = m !== "time";

 $("searchButton").textContent =
  m === "route" ? "Rechercher un itinéraire" : "Afficher les horaires";

 $("searchResults").replaceChildren();
 $("feedback").style.display = "none";
}

$("routeTab").addEventListener("click", () => setMode("route"));
$("timeTab").addEventListener("click", () => setMode("time"));

$("journeyForm").addEventListener("submit", e => {
 e.preventDefault();

 const feedback = $("feedback");
 $("searchResults").replaceChildren();

 if (mode === "time") {
  const query = norm($("timetableSearch").value);

  const line = lines().find(l =>
   norm(lineNo(l)) === query ||
   norm(lineName(l)) === query
  );

  if (line) {
   selectLine(line);
  } else {
   feedback.textContent =
    "Aucune ligne trouvée. Vérifie le numéro ou le nom saisi.";

   feedback.style.display = "block";
  }

  return;
 }

 const a = $("departure").value;
 const b = $("arrival").value;

 if (!a || !b) {
  feedback.textContent = "Choisis un départ et une arrivée.";
 } else if (a === b) {
  feedback.textContent = "Choisis deux arrêts différents.";
 } else {
  feedback.textContent =
   "Trajet : " + stopName(a) + " → " + stopName(b);

  renderJourney(a, b, "searchResults");
 }

 feedback.style.display = "block";
});

/* RECHERCHE DEPUIS LA PAGE DÉPLACEMENTS */
$("moveSearchButton").addEventListener("click", () => {
 const a = $("moveDeparture").value;
 const b = $("moveArrival").value;
 const container = $("moveResults");

 container.replaceChildren();

 if (!a || !b) {
  container.append(
   el("div", "empty", "Choisis un départ et une arrivée.")
  );
 } else if (a === b) {
  container.append(
   el("div", "empty", "Choisis deux arrêts différents.")
  );
 } else {
  renderJourney(a, b, "moveResults");
 }
});

/* RENDU INITIAL */
function render() {
 syncCategoryButtons();
 renderLines();
 renderFav();

 renderTraffic("trafficHome");
 renderTraffic("trafficMove");

 renderNews();

 renderMap("mapHome", "legendHome");
 renderMap("mapMove", "legendMove");

 fillStops();
 initDiagram();
}

setMode("route");

/* CHARGEMENT ET SYNCHRONISATION DES DONNÉES */
function applyData(json){
 data=json;
 render();

 /* Actualise la ligne ouverte dans les horaires */
 if(selectedLine){
  selectedLine=lineOfId(selectedLine.id)||null;
  $("selectedLineArea").hidden=!selectedLine;

  if(selectedLine){
   $("selectedLineTitle").textContent="Ligne "+lineNo(selectedLine)+" — "+lineName(selectedLine);
   renderSelectedSchedule();
   renderSchematic();
  }
 }

 if(selectedCategory){
  document.querySelectorAll("[data-category]").forEach(b=>{
   b.classList.toggle("active",b.dataset.category===selectedCategory);
  });
  renderCategoryLines();
 }

 /* Les anciens résultats d'itinéraire ne sont plus à jour */
 $("searchResults").replaceChildren();
 $("moveResults").replaceChildren();
}

/* Sans serveur : lecture seule de data.json */
Sync.start(applyData)
 .catch(()=>fetch("data.json",{cache:"no-cache"})
  .then(res=>{
   if(!res.ok)throw new Error("HTTP "+res.status);
   return res.json();
  })
  .then(applyData))
 .catch(err=>{
  console.error("Chargement de data.json impossible :",err);
  document.querySelector("main").prepend(
   el("div","notice","Impossible de charger les données. Lance « node server.js ».")
  );
 });

/* SCHÉMAS RELIÉS EN SERPENTIN, SELON LA LARGEUR DE L'ÉCRAN */
function relierSchema(id,selector){
 const box=$(id);
 const NS="http://www.w3.org/2000/svg";
 const svg=document.createElementNS(NS,"svg");
 const path=document.createElementNS(NS,"path");
 svg.setAttribute("class","schema-trace");
 svg.setAttribute("aria-hidden","true");
 svg.append(path);

 function draw(){
  if(!box.clientWidth)return;
  const items=[...box.querySelectorAll(selector)];
  if(!items.length){svg.remove();return;}
  if(!svg.isConnected)box.prepend(svg);

  const cols=Math.max(2,Math.floor((box.clientWidth-32)/130));
  box.style.gridTemplateColumns="repeat("+cols+",minmax(0,1fr))";

  /* Les titres et menus occupent les premières rangées */
  const others=[...box.children].filter(n=>n!==svg&&!items.includes(n));
  others.forEach((n,i)=>{n.style.gridColumn="1 / -1";n.style.gridRow=i+1;});

  items.forEach((n,i)=>{
   const row=Math.floor(i/cols);
   const pos=i%cols;
   n.style.gridColumn=(row%2?cols-pos:pos+1);
   n.style.gridRow=others.length+row+1;
  });

  let d="";
  items.forEach((n,i)=>{
   const x=n.offsetLeft+n.offsetWidth/2;
   const y=n.offsetTop+11;
   if(!i){d="M"+x+" "+y;return;}
   if(i%cols){d+=" H"+x;return;}
   /* Changement de rangée : le trait contourne par le côté */
   const right=Math.floor(i/cols)%2===1;
   const edge=right?x+n.offsetWidth/2+8:x-n.offsetWidth/2-8;
   d+=" H"+edge+" V"+y+" H"+x;
  });
  path.setAttribute("d",d);
  const s=getComputedStyle(items[0]);
  path.style.stroke=s.getPropertyValue("--line-color")||s.getPropertyValue("--lc")||"#174b91";
 }

 new ResizeObserver(draw).observe(box);
 new MutationObserver(draw).observe(box,{childList:true});
}

relierSchema("diagramStops",".diagram-stop");
relierSchema("lineSchematic",".schematic-stop");
