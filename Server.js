/* Serveur partagé des 3 espaces. Lancer : node server.js */
const http=require("http"),fs=require("fs"),path=require("path"),crypto=require("crypto");
const DIR=__dirname,FILE=path.join(DIR,"data.json"),BACK=path.join(DIR,"sauvegardes");
const PORT=process.env.PORT||8000,CODE=process.env.ADMIN_CODE||"";
const PUBLIC={"index.html":"text/html","controle.html":"text/html","admin.html":"text/html",
 "style.css":"text/css","app.js":"text/javascript","sync.js":"text/javascript","controle-plus.js":"text/javascript"};
const clients=new Set();

const read=()=>{
 const raw=fs.readFileSync(FILE,"utf8");
 return{rev:crypto.createHash("sha1").update(raw).digest("hex"),data:JSON.parse(raw)};
};
const notify=()=>{
 try{const{rev}=read();clients.forEach(c=>c.write("data: "+rev+"\n\n"));}
 catch(e){console.error("data.json illisible :",e.message);}
};
const json=(res,status,body)=>{
 res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});
 res.end(JSON.stringify(body));
};
const allowed=req=>CODE
 ?req.headers["x-code"]===encodeURIComponent(CODE)
 :["127.0.0.1","::1","::ffff:127.0.0.1"].includes(req.socket.remoteAddress);

function save(req,res){
 if(!allowed(req))return json(res,401,{error:"Code requis"});
 if(!String(req.headers["content-type"]).startsWith("application/json"))return json(res,415,{error:"JSON attendu"});
 const chunks=[];let size=0;
 req.on("data",c=>{size+=c.length;if(size>5e6)req.destroy();else chunks.push(c);});
 req.on("end",()=>{
  try{
   const body=JSON.parse(Buffer.concat(chunks).toString("utf8"));
   if(!["lines","stops","routes"].every(k=>Array.isArray(body.data?.[k])))return json(res,400,{error:"Données invalides"});
   /* Refus si quelqu'un a enregistré entre-temps */
   if(body.rev!==read().rev)return json(res,409,{error:"Conflit"});
   fs.mkdirSync(BACK,{recursive:true});
   fs.copyFileSync(FILE,path.join(BACK,"data-"+Date.now()+".json"));
   fs.writeFileSync(FILE+".tmp",JSON.stringify(body.data,null,2));
   fs.renameSync(FILE+".tmp",FILE);
   json(res,200,read());
   notify();
  }catch(e){json(res,400,{error:e.message});}
 });
}

http.createServer((req,res)=>{
 const url=req.url.split("?")[0];
 try{
  if(url==="/api/data")return req.method==="PUT"?save(req,res):json(res,200,read());
  if(url==="/api/events"){
   res.writeHead(200,{"Content-Type":"text/event-stream","Cache-Control":"no-cache"});
   res.write("retry: 3000\n\n");
   clients.add(res);
   return req.on("close",()=>clients.delete(res));
  }
  if(url==="/data.json")return json(res,200,read().data);
  /* L'administration pointe encore vers l'ancien nom de l'espace voyageur */
  const name=url==="/"||url==="/lego-ville-mobilites-new.html"?"index.html":url.slice(1);
  if(!Object.hasOwn(PUBLIC,name)){res.writeHead(404);return res.end("Introuvable");}
  let content=fs.readFileSync(path.join(DIR,name));
  /* Branche la synchronisation sans modifier les fichiers des deux espaces */
  if(name==="admin.html"||name==="controle.html"){
   content=content.toString("utf8").replace("<head>",'<head>\n<script src="sync.js" data-pont></script>');
   if(name==="controle.html")content=content.replace("</body>",'<script src="controle-plus.js"></script>\n</body>');
  }
  res.writeHead(200,{"Content-Type":PUBLIC[name]+"; charset=utf-8","Cache-Control":"no-cache"});
  res.end(content);
 }catch(e){json(res,500,{error:e.message});}
}).listen(PORT,()=>console.log("Voyageur : http://localhost:"+PORT+
 "  |  /controle.html  |  /admin.html"+(CODE?"":"\nSans ADMIN_CODE, seul cet ordinateur peut modifier.")));

/* Détecte aussi les modifications faites à la main dans data.json */
fs.watchFile(FILE,{interval:1000},notify);
