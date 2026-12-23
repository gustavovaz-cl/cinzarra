// Cinzarra auto-rig: encaixa uma malha estática (gerada por IA) no esqueleto do rig KayKit (CC0)
// e devolve {root, clips}. Original do projeto Cinzarra.
(function(){
const V=THREE.Vector3,Q=THREE.Quaternion;
function segDist(p,a,b){const ab=b.clone().sub(a),t=Math.max(0,Math.min(1,p.clone().sub(a).dot(ab)/Math.max(1e-9,ab.lengthSq())));return p.distanceTo(a.clone().addScaledVector(ab,t))}
function mergedGeo(scene){scene.updateMatrixWorld(true);const parts=[];scene.traverse(o=>{if(o.isMesh)parts.push(o)});
 const o=parts[0];const g=o.geometry.clone();g.applyMatrix4(o.matrixWorld);return{g,mat:o.material}}
function segsOf(T){const segs=[['hips',T.hips,T.spine],['spine',T.spine,T.chest],['chest',T.chest,T.head],['head',T.head,T.headTop]];
 for(const k of['l','r'])segs.push(['upperarm'+k,T['upperarm'+k],T['lowerarm'+k]],['lowerarm'+k,T['lowerarm'+k],T['wrist'+k]],['hand'+k,T['wrist'+k],T['handEnd'+k]],
  ['upperleg'+k,T['upperleg'+k],T['lowerleg'+k]],['lowerleg'+k,T['lowerleg'+k],T['foot'+k]],['foot'+k,T['foot'+k],T['toes'+k]]);return segs}
function autoWeights(P,T,H,opt,zT){
 const N=P.length,ix=new Uint16Array(N*4),wt=new Float32Array(N*4);const segs=segsOf(T);
 const backZ=zT-.05*H;
 for(let i=0;i<N;i++){const p=P[i];const ds=segs.map(s=>segDist(p,s[1],s[2]));
  const dTorso=Math.min(ds[0],ds[1],ds[2],ds[3]);const side=p.x>0?'l':'r';
  const sc=ds.map((d,j)=>{const n=segs[j][0];const last=n[n.length-1];
   if(/arm|hand/.test(n)){if(last!==side)return 0;if(d>dTorso*opt.armIn)return 0;if(/lowerarm|hand/.test(n)&&Math.abs(p.x)<Math.abs(T['wrist'+side].x)-.045*H)return 0}
   if(/leg|foot/.test(n)){if(last!==side&&Math.abs(p.x)>.025*H)return 0;if(opt.cape!==false&&p.z<backZ&&p.y>.12*H)return 0;if(p.y>.56*H)return 0}
   if(n==='head'&&p.y<.8*H)return 0;
   return 1/Math.pow(d+.012*H,4)});
  // capa atrás das pernas: segue o quadril
  if(opt.cape!==false&&p.z<backZ&&p.y<.56*H&&p.y>.12*H){sc[0]+=1/Math.pow(.02*H,4)}
  const order=sc.map((v,j)=>[v,j]).sort((a,b)=>b[0]-a[0]).slice(0,4);let tot=order.reduce((s,a)=>s+a[0],0)||1;
  order.forEach(([v,j],k)=>{ix[i*4+k]=j;wt[i*4+k]=v/tot})}
 return{ix,wt}}
// encaixa malhas estáticas de outro personagem (já posadas no A-pose) no rig de um herói já montado:
// deforma cada vértice dos ossos do modelo-base (Tb) para os ossos do herói (Th), e usa os mesmos pesos.
THREE.fitToRig=function(P,Tb,Th,H,wo){const segB=segsOf(Tb),segH=segsOf(Th),zT=Tb.hips.z;const {ix,wt}=autoWeights(P,Tb,H,wo||{armIn:.6,cape:false},zT);
 const out=new Float32Array(P.length*3),tmp=new V();
 for(let i=0;i<P.length;i++){const p=P[i];const acc=new V();
  for(let k=0;k<4;k++){const w=wt[i*4+k];if(!w)continue;const j=ix[i*4+k],a=segB[j][1],b=segB[j][2],ah=segH[j][1],bh=segH[j][2];
   const ab=b.clone().sub(a),L2=Math.max(1e-9,ab.lengthSq()),t=Math.max(0,Math.min(1,p.clone().sub(a).dot(ab)/L2));const foot=a.clone().addScaledVector(ab,t),off=p.clone().sub(foot);
   const abh=bh.clone().sub(ah),q=new Q().setFromUnitVectors(ab.clone().normalize(),abh.clone().normalize());off.applyQuaternion(q);
   tmp.copy(ah).addScaledVector(abh,t).add(off);acc.addScaledVector(tmp,w)}
  out[i*3]=acc.x;out[i*3+1]=acc.y;out[i*3+2]=acc.z}
 return{pos:out,ix,wt}};
THREE.autoRig=function(rigGltf,meshGltf,opt){opt=Object.assign({height:1.95,rotY:0,armIn:.6,armDrop:.5},opt||{});
 const root=THREE.SkeletonUtils.clone(rigGltf.scene);root.updateMatrixWorld(true);
 const B={};root.traverse(o=>{if(o.isBone)B[o.name]=o});
 // tira a malha KayKit (fica o esqueleto e as armas/escudos dos handslots)
 const kill=[];root.traverse(o=>{if(o.isMesh&&!/handslot/.test(o.parent.name))kill.push(o)});kill.forEach(o=>o.parent.remove(o));
 // malha gerada: em pé, pés em y=0, centrada, altura H
 const {g,mat}=mergedGeo(meshGltf.scene);if(opt.rotY)g.rotateY(opt.rotY);g.computeBoundingBox();let bb=g.boundingBox;
 const sc=opt.height/(bb.max.y-bb.min.y);g.translate(-(bb.min.x+bb.max.x)/2,-bb.min.y,-(bb.min.z+bb.max.z)/2);g.scale(sc,sc,sc);g.computeBoundingBox();bb=g.boundingBox;
 const H=opt.height,pos=g.attributes.position,N=pos.count,P=[];for(let i=0;i<N;i++)P.push(new V().fromBufferAttribute(pos,i));
 const slice=(y0,y1,f)=>P.filter(p=>p.y>=y0*H&&p.y<=y1*H&&(!f||f(p)));
 const cz=(arr,d=0)=>arr.length?arr.reduce((s,p)=>s+p.z,0)/arr.length:d;
 const mid=(arr)=>{const v=new V();arr.forEach(p=>v.add(p));return arr.length?v.multiplyScalar(1/arr.length):v};
 // marcos do corpo
 const torso=slice(.62,.72);let tw=0;torso.forEach(p=>tw=Math.max(tw,Math.abs(p.x)));
 const zT=cz(slice(.55,.75,p=>Math.abs(p.x)<.06*H));
 const T={};
 T.hips=new V(0,.5*H,zT);T.spine=new V(0,.6*H,zT);T.chest=new V(0,.7*H,zT);T.head=new V(0,.845*H,cz(slice(.84,.9),zT));T.headTop=new V(0,H,T.head.z);
 for(const s of[1,-1]){const k=s>0?'l':'r';
  const hand=slice(.36,.56,p=>p.x*s>0);let hx=0;hand.forEach(p=>hx=Math.max(hx,Math.abs(p.x)));
  const hv=slice(.4,.5,p=>Math.abs(p.x)>hx-.05*H&&p.x*s>0),hy=hv.length?mid(hv).y:.46*H;
  const sh=new V(s*Math.min(tw*.72,.13*H),.8*H,zT),wr=new V(s*(hx-.035*H),Math.max(hy+.03*H,.44*H),cz(hv,zT));
  const el=sh.clone().lerp(wr,.48);el.z-=.02*H;
  T['upperarm'+k]=sh;T['lowerarm'+k]=el;T['wrist'+k]=wr;T['hand'+k]=wr.clone().add(wr.clone().sub(el).setLength(.045*H));T['handEnd'+k]=wr.clone().add(wr.clone().sub(el).setLength(.11*H));
  const ft=slice(0,.06,p=>p.x*s>0),fx=ft.length?Math.abs(mid(ft).x):.07*H;let fz=-1e9;ft.forEach(p=>fz=Math.max(fz,p.z));
  T['upperleg'+k]=new V(s*.06*H,.49*H,zT);T['lowerleg'+k]=new V(s*(fx*.75+.06*H*.25),.27*H,zT+.01*H);T['foot'+k]=new V(s*fx,.065*H,zT-.01*H);T['toes'+k]=new V(s*fx,.015*H,Math.min(fz,zT+.13*H)-.03*H)}
 // proporções de outro corpo (opt.remap): deforma a malha dos marcos dela para os novos marcos
 if(opt.remap){const T2=opt.remap(T);if(T2){const f=THREE.fitToRig(P,T,T2,H,{armIn:opt.armIn,cape:true});for(let i=0;i<N;i++)P[i].set(f.pos[i*3],f.pos[i*3+1],f.pos[i*3+2]);pos.array.set(f.pos);pos.needsUpdate=true;g.computeVertexNormals();for(const k in T2)T[k]=T2[k]}}
 // posa o esqueleto do rig nos marcos (só posição/rotação; a animação usa só rotações)
 const setW=(b,w)=>{b.parent.updateMatrixWorld(true);b.position.copy(b.parent.worldToLocal(w.clone()));b.updateMatrixWorld(true)};
 const aim=(b,childName,target)=>{b.updateMatrixWorld(true);const c=B[childName];const bw=b.getWorldPosition(new V()),cw=c.getWorldPosition(new V());
  const d0=cw.sub(bw).normalize(),d1=target.clone().sub(bw).normalize();const dq=new Q().setFromUnitVectors(d0,d1);
  const wq=b.getWorldQuaternion(new Q()),pq=b.parent.getWorldQuaternion(new Q());b.quaternion.copy(pq.invert().multiply(dq.multiply(wq)));b.updateMatrixWorld(true)};
 setW(B.hips,T.hips);aim(B.hips,'spine',T.spine);setW(B.spine,T.spine);aim(B.spine,'chest',T.chest);setW(B.chest,T.chest);aim(B.chest,'head',T.head);setW(B.head,T.head);
 for(const k of['l','r']){setW(B['upperarm'+k],T['upperarm'+k]);aim(B['upperarm'+k],'lowerarm'+k,T['lowerarm'+k]);setW(B['lowerarm'+k],T['lowerarm'+k]);aim(B['lowerarm'+k],'wrist'+k,T['wrist'+k]);
  setW(B['wrist'+k],T['wrist'+k]);aim(B['wrist'+k],'hand'+k,T['hand'+k]);setW(B['hand'+k],T['hand'+k]);
  setW(B['upperleg'+k],T['upperleg'+k]);aim(B['upperleg'+k],'lowerleg'+k,T['lowerleg'+k]);setW(B['lowerleg'+k],T['lowerleg'+k]);aim(B['lowerleg'+k],'foot'+k,T['foot'+k]);
  setW(B['foot'+k],T['foot'+k]);aim(B['foot'+k],'toes'+k,T['toes'+k]);setW(B['toes'+k],T['toes'+k])}
 root.updateMatrixWorld(true);
 // ossos e segmentos para os pesos
 const segs=[['hips',T.hips,T.spine],['spine',T.spine,T.chest],['chest',T.chest,T.head],['head',T.head,T.headTop]];
 for(const k of['l','r'])segs.push(['upperarm'+k,T['upperarm'+k],T['lowerarm'+k]],['lowerarm'+k,T['lowerarm'+k],T['wrist'+k]],['hand'+k,T['wrist'+k],T['handEnd'+k]],
  ['upperleg'+k,T['upperleg'+k],T['lowerleg'+k]],['lowerleg'+k,T['lowerleg'+k],T['foot'+k]],['foot'+k,T['foot'+k],T['toes'+k]]);
 const bones=segs.map(s=>B[s[0]]);const {ix,wt}=autoWeights(P,T,H,opt,zT);
 g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(ix,4));g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(wt,4));
 if(!g.attributes.normal)g.computeVertexNormals();
 const m=mat.clone();m.skinning=true;
 const sk=new THREE.SkinnedMesh(g,m);sk.name='GenBody';sk.castShadow=true;sk.receiveShadow=true;sk.frustumCulled=false;
 root.add(sk);root.updateMatrixWorld(true);sk.bind(new THREE.Skeleton(bones));
 // clipes: só rotações (+ deslocamento do quadril escalado)
 const kHips=rigGltf.scene.getObjectByName('hips').position.clone(),hipsRest=B.hips.position.clone(),r=T.hips.y/kHips.y;
 const qd={l:new Q().setFromAxisAngle(new V(0,0,1),-opt.armDrop),r:new Q().setFromAxisAngle(new V(0,0,1),opt.armDrop)},tq=new Q();
 const clips=rigGltf.animations.map(c=>{const tr=[];for(const t of c.tracks){if(/\.quaternion$/.test(t.name)){const t2=t.clone();const m=t.name.match(/^upperarm([lr])\./);if(m&&opt.armDrop){const v=t2.values;for(let i=0;i<v.length;i+=4){tq.fromArray(v,i);tq.premultiply(qd[m[1]]);tq.toArray(v,i)}}tr.push(t2)}
   else if(t.name==='hips.position'){const t2=t.clone();const v=t2.values;for(let i=0;i<v.length;i+=3){v[i]=hipsRest.x+(v[i]-kHips.x)*r;v[i+1]=hipsRest.y+(v[i+1]-kHips.y)*r;v[i+2]=hipsRest.z+(v[i+2]-kHips.z)*r}tr.push(t2)}}
  return new THREE.AnimationClip(c.name,c.duration,tr)});
 return{root,clips,mesh:sk,marks:T}};
})();
