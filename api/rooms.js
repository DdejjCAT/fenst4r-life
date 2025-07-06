/**
 *  Lightweight REST API для GitHub‑комнат
 *  POST /api/rooms          (action в JSON)
 *
 *  Доступные action:
 *    register  {room, pass}
 *    login     {room, pass}
 *    list      {room}
 *    upload    {room, fileName, base64}
 *    download  {room, fileName}      ➜ 302 redirect
 */
const fetch = (...args)=>import('node-fetch').then(({default:f})=>f(...args));

const owner   = 'DdejjCAT';
const repo    = 'fenst4r-life-rooms';
const branch  = 'main';
const token   = process.env.GITHUB_PAT || 'github_pat_xxx';   // прод токен держи в ENV!

const gh = (path, method='GET', body=null)=> fetch(
  `https://api.github.com/repos/${owner}/${repo}/contents/${path}`,
  {
    method,
    headers:{
      'Authorization':`token ${token}`,
      'Accept':'application/vnd.github.v3+json',
      ...(body && {'Content-Type':'application/json'})
    },
    body: body?JSON.stringify(body):undefined
  }).then(r=>r.ok?r.json():Promise.reject(`${r.status}:${r.statusText}`));

exports.handler = async (evt)=>{
  if(evt.httpMethod!=='POST') return {statusCode:405,body:'POST only'};
  let data; try{data=JSON.parse(evt.body);}catch{return{statusCode:400,body:'Bad JSON'};}

  const {action,room,pass,fileName,base64}=data;
  if(!action) return {statusCode:400,body:'no action'};
  try{
    switch(action){
      case 'register':{
        if(!room||!pass) return err('room & pass required');
        try{await gh(`rooms/${room}`);return err('room exists',409);}catch(e){}
        await gh(`rooms/${room}/.room_password`,'PUT',{
          message:`create room ${room}`,
          content:Buffer.from(pass).toString('base64'),
          branch
        });
        return ok({msg:'room created'});
      }
      case 'login':{
        if(!room||!pass) return err('room & pass required');
        try{
          const f=await gh(`rooms/${room}/.room_password`);
          const stored=Buffer.from(f.content,'base64').toString();
          return stored===pass?ok({msg:'ok'}):err('bad pass',401);
        }catch{return err('not found',404);}
      }
      case 'list':{
        if(!room) return err('room required');
        try{
          const dir=await gh(`rooms/${room}`);
          const files=dir.filter(x=>x.type==='file'&&x.name!=='.room_password')
                         .map(x=>({name:x.name,url:x.download_url}));
          return ok({files});
        }catch{return err('not found',404);}
      }
      case 'upload':{
        if(!room||!fileName||!base64) return err('room,fileName,base64 required');
        let sha=null;
        try{sha=(await gh(`rooms/${room}/${fileName}`)).sha;}catch{}
        await gh(`rooms/${room}/${fileName}`,'PUT',{
          message:`upload ${fileName}`,
          content:base64,
          branch,
          ...(sha?{sha}:{})
        });
        return ok({msg:'uploaded'});
      }
      case 'download':{
        if(!room||!fileName) return err('room & fileName required');
        try{
          const f=await gh(`rooms/${room}/${fileName}`);
          return {
            statusCode:302,
            headers:{Location:f.download_url},
            body:''
          };
        }catch{return err('not found',404);}
      }
      default:return err('unknown action');
    }
  }catch(e){return err(e.toString(),500);}
  function ok(obj){return{statusCode:200,body:JSON.stringify(obj)};}
  function err(msg,code=400){return{statusCode:code,body:msg};}
};
