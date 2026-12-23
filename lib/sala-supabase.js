// Sala online do Cinzarra fora do Claude: imita claude.use('room'/'user') com o Supabase Realtime.
// Dentro do Claude (window.claude já existe) não faz nada.
(function(){
 if(window.claude&&typeof window.claude.use==='function')return;
 var SB_URL='https://jxaljjjnbbagrnioqqdb.supabase.co',SB_KEY='sb_publishable_TVTA9AyFPpNbZ3QCgrIpxQ_YhGw1OF_',CANAL='cinzarra-mundo',NOME='cinzarra-nome';
 var roomP=null;
 function makeRoom(){return new Promise(function(res){
  if(!window.supabase){res(null);return}
  var sb=window.supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:false,autoRefreshToken:false},realtime:{params:{eventsPerSecond:20}}});
  var me='p'+Math.random().toString(36).slice(2,10);
  var ch=sb.channel(CANAL,{config:{presence:{key:me},broadcast:{self:false}}});
  var mine={},dirty=false,lastSend=0,lastFull=0,conn=false,done=false;
  var others=new Map(),online=new Set(),peerSubs=[],connSubs=[],snap=[],stale=true;
  function build(){var a=[{peer:me,by:null,isMe:true,sameTab:true,kind:'viewer',guest:false,presence:mine,updatedAt:Date.now()}];
   online.forEach(function(id){if(id===me)return;var o=others.get(id);a.push({peer:id,by:null,isMe:false,sameTab:false,kind:'viewer',guest:false,presence:o?o.p:{},updatedAt:o?o.t:0})});snap=a;stale=false;return a}
  function fire(){var a=build();var c={peers:a,joined:[],left:[],updated:[]};peerSubs.forEach(function(f){try{f(c)}catch(e){console.error(e)}})}
  function setConn(v){if(conn===v)return;conn=v;connSubs.forEach(function(f){try{f(v)}catch(e){}})}
  ch.on('broadcast',{event:'p'},function(m){var d=m&&m.payload;if(!d||typeof d.id!=='string'||d.id===me||typeof d.p!=='object'||!d.p)return;others.set(d.id,{p:d.p,t:Date.now()});if(!online.has(d.id)){online.add(d.id);fire()}else stale=true});
  ch.on('presence',{event:'sync'},function(){var st=ch.presenceState();online.clear();for(var k in st)online.add(k);others.forEach(function(v,id){if(!online.has(id))others.delete(id)});fire()});
  ch.on('presence',{event:'join'},function(){lastFull=0});
  var room={
   presence:function(patch){mine=Object.assign({},mine,patch);for(var k in patch)if(patch[k]===null)delete mine[k];dirty=true;stale=true;return Promise.resolve()},
   peers:function(){return stale?build():snap},
   onPeers:function(f){peerSubs.push(f);setTimeout(function(){f({peers:room.peers(),joined:[],left:[],updated:[]})},0);return function(){var i=peerSubs.indexOf(f);if(i>=0)peerSubs.splice(i,1)}},
   onConnection:function(f){connSubs.push(f);setTimeout(function(){f(conn)},0);return function(){var i=connSubs.indexOf(f);if(i>=0)connSubs.splice(i,1)}},
   connected:function(){return conn},
   emit:function(){return Promise.reject({code:'not_permitted'})},on:function(){return function(){}}
  };
  // manda o estado no máximo ~6x por segundo quando muda, e o estado inteiro a cada 2,5 s (para quem entrou depois)
  setInterval(function(){if(!conn)return;var now=Date.now();if((dirty&&now-lastSend>=150)||now-lastFull>2500){ch.send({type:'broadcast',event:'p',payload:{id:me,p:mine}});lastSend=now;dirty=false;if(now-lastFull>2500||lastFull===0)lastFull=now}},50);
  ch.subscribe(function(status){
   if(status==='SUBSCRIBED'){setConn(true);ch.track({t:Date.now()});lastFull=0;if(!done){done=true;res(room)}}
   else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'||status==='CLOSED')setConn(false)});
  setTimeout(function(){if(!done){done=true;res(room)}},10000);
  addEventListener('beforeunload',function(){try{ch.untrack();sb.removeChannel(ch)}catch(e){}});
 })}
 var user={me:function(){var n='';try{n=localStorage.getItem(NOME)||''}catch(e){}return Promise.resolve({name:n,color:'#8fd0ff'})},profiles:function(){return Promise.resolve({})},id:function(){return Promise.resolve(null)}};
 window.claude={use:function(n){return Promise.resolve(n==='room'?(roomP||(roomP=makeRoom())):n==='user'?user:null)}};
})();
