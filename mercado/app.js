const $=id=>document.getElementById(id);
let db,records=[],queue=[],current=null,worker=null,rows=[];
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
async function init(){
 db=await new Promise((ok,no)=>{let r=indexedDB.open('f76-mercado',1);r.onupgradeneeded=()=>r.result.createObjectStore('data');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
 records=await req(db.transaction('data').objectStore('data').get('records'))||[];render();
}
function persist(){return new Promise((ok,no)=>{let t=db.transaction('data','readwrite');t.objectStore('data').put(records,'records');t.oncomplete=ok;t.onerror=()=>no(t.error)})}
function status(s){$('status').textContent=s}
let heicLoader;
function loadHEIC(){
 if(window.heic2any)return Promise.resolve();
 if(!heicLoader)heicLoader=new Promise((ok,no)=>{let s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js';s.onload=()=>window.heic2any?ok():no(Error('Conversor HEIC indisponível'));s.onerror=()=>{heicLoader=null;no(Error('Falha ao carregar conversor HEIC'))};document.head.append(s)});
 return heicLoader;
}
async function decodeImage(f){
 if(/\.(heic|heif)$/i.test(f.name)||/image\/(heic|heif)/i.test(f.type)){
  status('Convertendo HEIC: '+f.name+'…');
  await loadHEIC();
  let out=await window.heic2any({blob:f,toType:'image/png'});
  return Array.isArray(out)?out[0]:out;
 }
 return f;
}
function loadOCR(){return new Promise((ok,no)=>{if(window.Tesseract)return ok();let s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';s.onload=ok;s.onerror=no;document.head.append(s)})}
async function hash(f){let b=await crypto.subtle.digest('SHA-256',await f.arrayBuffer());return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
function parse(t){
 const lines=t.split(/\n/).map(x=>x.trim()).filter(Boolean),items=[];
 let seller='';
 const headings=['ANOTACOES','SUCATA','MODS','ARMAS','ARMADURAS','COMIDA','AJUDA','PESO','INVENTARIO','VALOR'];
 // Procura o nome no cabeçalho: linha curta em caixa alta, antes dos anúncios.
 for(const l of lines.slice(0,5)){
  const upper=l.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  if(/\b(PESO|PES0|INVENTARIO|VALOR TOTAL)\b/i.test(upper))continue;
  const tagged=l.match(/(?:vendedor|jogador|vendor|player)\s*[:\-]\s*([A-Z0-9_.-]+)/i);
  if(tagged){seller=tagged[1];break}
  const letters=l.replace(/[^A-Za-zÀ-ÿ]/g,'');
  const compact=l.replace(/[^A-Z0-9_]/g,'');
  const isUpper=letters.length>=4 && letters===letters.toUpperCase();
  if(isUpper && /^[A-Z0-9_]{4,24}$/.test(compact) && !headings.includes(compact) && !/^\d+$/.test(compact)){
   seller=compact;break;
  }
 }
 for(const original of lines){
  const upper=original.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  if(/\b(PESO|PES0|INVENTARIO|VALOR TOTAL)\b/i.test(upper))continue;
  let line=original.replace(/(?<=\d)[Oo](?=\d)/g,'0');
  const matches=[...line.matchAll(/\d[\d., ]{2,8}/g)];
  if(!matches.length)continue;
  let chosen=null,price=0;
  for(let j=matches.length-1;j>=0;j--){
   const n=Number(matches[j][0].replace(/\D/g,''));
   if(n>=1&&n<=40000){chosen=matches[j];price=n;break}
  }
  if(!chosen)continue;
  let left=line.slice(0,chosen.index).trim().replace(/[\s¢©Cc]+$/,'').trim();
  // O OCR separa os símbolos das estrelas com espaços e pode inserir um número ou travessão antes deles.
  const prefix=left.match(/^(?:\s*(?:[★☆*%•·]|[-–—]|\d)\s*)+/);
  const prefixText=prefix?prefix[0]:'';
  const starCount=(prefixText.match(/[★☆*%•·]/g)||[]).length;
  if(starCount){
   left=left.slice(prefixText.length).trim();
  }
  const stars=Math.min(4,starCount);
  // Remove pontuação residual no início do nome, sem remover letras ou números internos.
  left=left.replace(/^[^A-Za-zÀ-ÿ0-9]+/,'').trim();
  let quantity=1;
  const qm=left.match(/\s*\((\d{1,3})\)\s*$/);
  if(qm){quantity=Math.max(1,Number(qm[1]));left=left.slice(0,qm.index).trim()}
  if(left.length>=2&&!/^\d+[\/\d\s\[\]]*$/.test(left))items.push({name:left,stars,quantity,price});
 }
 return {seller,items};
}
function addRow(name='',price='',stars=0,quantity=1){
 let div=document.createElement('div');div.className='row item-row';
 let a=document.createElement('input'),st=document.createElement('input'),q=document.createElement('input'),b=document.createElement('input'),del=document.createElement('button');
 a.placeholder='Nome do item / esquema / mod';a.value=name;
 st.type='number';st.min=0;st.max=4;st.placeholder='Estrelas (0 se não houver)';st.value=stars||'';
 q.type='number';q.min=1;q.placeholder='Qtd.';q.value=quantity||1;
 b.type='number';b.min=0;b.placeholder='Preço';b.value=price||'';
 del.textContent='Remover';del.onclick=()=>div.remove();div.append(a,st,q,b,del);$('items').append(div);
}
function review(f,hashValue,t,preview=f){
 current={file:f,hash:hashValue,preview};let p=parse(t);$('seller').value=p.seller;$('raw').value=t;$('items').replaceChildren();(p.items.length?p.items:[{}]).forEach(x=>addRow(x.name,x.price,x.stars,x.quantity));$('parsed-count').textContent=p.items.length+' item(ns) identificados automaticamente. Confira se todos foram separados corretamente.';if($('preview').src.startsWith('blob:'))URL.revokeObjectURL($('preview').src);$('preview').src=URL.createObjectURL(preview);$('review').hidden=false;$('review').scrollIntoView();
}
async function next(){
 $('review').hidden=true;current=null;
 while(queue.length){
  let f=queue.shift(),h=await hash(f);
  // Permite reprocessar uma captura já cadastrada com o parser atualizado.
  status('Reconhecendo '+f.name+'…');
  let t='',preview=f;try{preview=await decodeImage(f);let bitmap=await createImageBitmap(preview);let canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;canvas.getContext('2d').drawImage(bitmap,0,0);bitmap.close();let res=await worker.recognize(canvas);t=res.data.text}catch(e){status('Falha no OCR: '+(e?.message||String(e))+' — revise manualmente.');}
  review(f,h,t,preview);return;
 }
 status('Processamento concluído.');if(worker){await worker.terminate();worker=null} $('scan').disabled=false;
}
$('scan').onclick=async()=>{let fs=[...$('folder').files,...$('files').files].filter(f=>f.type.startsWith('image/')||/\.(heic|heif|jpe?g|png|webp)$/i.test(f.name));if(!fs.length){status('Selecione imagens primeiro.');return}
 $('scan').disabled=true;queue=fs;try{status('Carregando OCR…');await loadOCR();worker=await Tesseract.createWorker('por+eng',1,{workerPath:'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',corePath:'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1',langPath:'https://tessdata.projectnaptha.com/4.0.0',logger:m=>{if(m.status==='recognizing text')status('OCR: '+Math.round(m.progress*100)+'%')}});await next()}catch(e){status('Não foi possível iniciar o OCR. Confira a conexão. '+e.message);$('scan').disabled=false}
};
$('add').onclick=()=>addRow();
$('skip').onclick=()=>next().catch(e=>status(e.message));
$('save').onclick=async()=>{if(!current)return;let seller=$('seller').value.trim();let items=[...$('items').children].map(d=>({name:d.children[0].value.trim(),stars:Number(d.children[1].value)||0,quantity:Math.max(1,Number(d.children[2].value)||1),price:Number(d.children[3].value)})).filter(x=>x.name&&Number.isFinite(x.price)&&x.price>=0);if(!seller||!items.length){status('Informe o jogador e pelo menos um item.');return}
 let updated={hash:current.hash,seller,items,date:new Date().toISOString(),filename:current.file.name,image:current.preview||current.file};let oldIndex=records.findIndex(r=>r.hash===current.hash);if(oldIndex>=0)records[oldIndex]=updated;else records.push(updated);try{await persist();render();await next()}catch(e){status('Erro ao salvar: '+e.message)}
};
function render(){
 let q=norm($('search').value),max=$('max').value,sort=$('sort').value;
 let list=records.flatMap(r=>r.items.map(i=>({...i,seller:r.seller,date:r.date,record:r}))).filter(i=>(norm(i.name).includes(q)||norm(i.seller).includes(q))&&(max===''||i.price<=Number(max)));
 list.sort((a,b)=>sort==='price'?a.price-b.price:sort==='high'?b.price-a.price:sort==='seller'?a.seller.localeCompare(b.seller):sort==='date'?b.date.localeCompare(a.date):a.name.localeCompare(b.name,'pt-BR'));
 $('count').textContent=list.length+' anúncios';$('results').replaceChildren();
 for(let i of list){let a=document.createElement('article'),h=document.createElement('strong'),p=document.createElement('p'),b=document.createElement('button');h.textContent=i.name;p.textContent=(i.stars?'★'.repeat(i.stars)+' · ':'')+'Qtd. '+(i.quantity||1)+' · '+i.price.toLocaleString('pt-BR')+' tampinhas · '+i.seller+' · '+new Date(i.date).toLocaleDateString('pt-BR');p.className='price';b.textContent='Ver captura';b.onclick=()=>{let img=document.createElement('img');let u=URL.createObjectURL(i.record.image);img.src=u;img.onload=()=>URL.revokeObjectURL(u);a.append(img);b.remove()};a.append(h,p,b);$('results').append(a)}
}
for(let id of ['search','max','sort'])$(id).addEventListener('input',render);
$('export').onclick=async()=>{let data=await Promise.all(records.map(async r=>({...r,image:await new Promise((ok,no)=>{let f=new FileReader();f.onload=()=>ok(f.result);f.onerror=no;f.readAsDataURL(r.image)})})));let u=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));let a=document.createElement('a');a.href=u;a.download='mercado-f76-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
$('restore').onchange=async()=>{try{let data=JSON.parse(await $('restore').files[0].text());if(!Array.isArray(data))throw Error('Backup inválido');for(let r of data){if(!r.hash||!r.seller||!Array.isArray(r.items)||typeof r.image!=='string'||!r.image.startsWith('data:image/'))throw Error('Backup inválido')}for(let r of data){if(!records.some(x=>x.hash===r.hash)){let image=await (await fetch(r.image)).blob();records.push({...r,image})}}await persist();render();status('Backup importado.')}catch(e){status('Erro no backup: '+e.message)}};
init().catch(e=>status('Armazenamento local indisponível: '+e.message));
