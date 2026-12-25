/* Ajoute au centre de contrôle les horaires calculés et les courses en cours */
(()=>{
 const card=document.createElement("div");
 card.className="card";
 card.style.marginTop="17px";
 card.innerHTML='<h2 class="section-title">Courses en cours (positions théoriques, sans GPS)</h2><div></div>';
 document.getElementById("page-dashboard").append(card);

 const hm=n=>String(Math.floor(n/60)%24).padStart(2,"0")+":"+String(n%60).padStart(2,"0");

 /* Mêmes règles de calcul que l'espace voyageur */
 function passages(){
  const out=[];
  safeArray(readJSON(STORAGE_KEY)?.scheduleConfigs).filter(c=>c.enabled!==false).forEach(c=>{
   const route=data.routes.find(r=>r.id===c.routeId),line=route&&lineById(route.lineId);
   if(!line||route.stopIds.length<2)return;
   const ids=[...route.stopIds];
   const shuttle=/navette/i.test((line.subtype||"")+" "+line.type);
   if(shuttle&&line.start===line.end&&ids.at(-1)!==ids[0])ids.push(ids[0]);
   const step=Number(c.stopInterval)||2;
   for(let dep=timeMinutes(c.start),end=timeMinutes(c.end);dep<=end&&end<99999;dep+=Math.max(1,Number(c.frequency)||10)){
    ids.forEach((stopId,i)=>out.push({lineId:line.id,routeId:route.id,stopId,time:hm(dep+i*step),
     serviceType:c.serviceType,direction:route.direction||route.name,days:c.days||[],tripId:c.id+"-"+dep}));
   }
  });
  return out;
 }

 function running(){
  const now=new Date(),min=now.getHours()*60+now.getMinutes(),day=now.getDay();
  const today=day===6?"saturday":day===0?"sunday-holiday":"weekdays";
  const trips=new Map();
  data.schedules.filter(s=>s.serviceType===today&&s.tripId).forEach(s=>{
   if(!trips.has(s.tripId))trips.set(s.tripId,[]);
   trips.get(s.tripId).push(s);
  });
  const rows=[...trips.values()].flatMap(t=>{
   t.sort((a,b)=>timeMinutes(a.time)-timeMinutes(b.time));
   const next=t.findIndex(s=>timeMinutes(s.time)>min);
   if(next<1)return[];
   return['<p><strong>'+esc(lineName(lineById(t[0].lineId)))+'</strong> · '+esc(t[0].direction)+' · entre '+
    esc(stopName(t[next-1].stopId))+' et '+esc(stopName(t[next].stopId))+'</p>'];
  });
  card.lastElementChild.innerHTML=rows.join("")||'<div class="empty">Aucune course prévue en ce moment.</div>';
 }

 const original=renderAll;
 renderAll=()=>{
  data.schedules=data.schedules.concat(passages()); /* en mémoire seulement */
  original();
  running();
 };

 /* La sauvegarde garde les données d'origine, sans les passages calculés */
 exportData=()=>{
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([localStorage.getItem(STORAGE_KEY)],{type:"application/json"}));
  a.download="lego-ville-mobilites-sauvegarde.json";
  a.click();
 };

 loadData();
 setInterval(loadData,60000);
})();
