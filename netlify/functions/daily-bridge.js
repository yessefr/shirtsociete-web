// Read-only link from authenticated Inventory to Admin. No client-defined hosts, table names or credentials.
const send=(statusCode,data)=>({statusCode,headers:{'Content-Type':'application/json','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'},body:JSON.stringify(data)});
const local=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam'});
const eur=n=>Number.isFinite(Number(n))&&n!=null&&String(n).trim()!==''?Math.round(Number(n)*100):null;
const read=async(url,headers)=>{
  const response=await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(6000)});
  if(!response.ok)throw Error('upstream');
  return response.json();
};
async function sales(db,start,end,day){
  const key=process.env.DB_SECRET;
  if(!key)return send(503,{error:'Admin unavailable'});
  const request=async path=>{
    const a=await read(db+'/rest/v1/'+path,{apikey:key,Authorization:'Bearer '+key});
    if(!Array.isArray(a)||a.length>=1000)throw Error('partial result');
    return a;
  };
  const filter='&paid_at=gte.'+encodeURIComponent(start)+'&paid_at=lt.'+encodeURIComponent(end);
  const orders=(await request('orders?select=id,order_ref,paid_at,items,total&status=eq.paid'+filter))
    .filter(x=>x.paid_at&&local.format(new Date(x.paid_at))===day);
  if(!orders.length)return send(200,{orders:[]});
  const links=await request('shirt_codes?select=shirt_id,code');
  const code=x=>String(x||'').trim().toUpperCase();
  const map=new Map(),num=new Map();
  for(const l of links){
    const c=code(l.code);num.set(c,(num.get(c)||0)+1);
    map.set(l.shirt_id,map.has(l.shirt_id)?'':c);
  }
  return send(200,{orders:orders.map(o=>({
    ref:String(o.order_ref||o.id).slice(0,80),cents:eur(o.total),
    items:(Array.isArray(o.items)?o.items:[]).map(item=>{
      const c=map.get(String(item?.id));
      return {code:c&&/^SH\d{3,}$/.test(c)&&num.get(c)===1?c:null,cents:eur(item?.price)};
    })
  }))});
}
async function terminal(start,end,day){
  const token=process.env.SUMUP_API_KEY, merchant=process.env.SUMUP_MERCHANT_CODE;
  if(!token||!merchant||!/^[a-z0-9]+$/i.test(merchant))return send(503,{error:'SumUp unavailable'});
  const base='https://api.sumup.com/v2.1/merchants/'+merchant+'/transactions/history?';
  let q=new URLSearchParams({limit:'100',order:'ascending',oldest_time:start,newest_time:end});
  const seen=new Set(),rows=[];
  for(let i=0;i<20;i++){
    if(seen.has(q.toString()))throw Error('page loop');
    seen.add(q.toString());
    const page=await read(base+q,{Authorization:'Bearer '+token});
    if(!Array.isArray(page.items))throw Error('invalid data');
    for(const entry of page.items){
      if(!entry.timestamp||entry.merchant_code&&entry.merchant_code!==merchant)throw Error('invalid data');
      if(local.format(new Date(entry.timestamp))!==day)continue;
      const note=String(entry.product_summary||'').trim().replace(/^1\s*[X×]\s*/,'').toUpperCase();
      // Retain shirt references, not free-form notes or customer data.
      const pieces=note.match(/\b(?:SH\d{3,}|\d{3})\b/g)||[];
      const summary=pieces.length===1&&pieces[0]===note?note:pieces.length&&pieces.every(v=>v.startsWith('SH'))?pieces.join(' '):'';
      rows.push({date:day,id:entry.transaction_code||entry.transaction_id||entry.id,summary,
        cents:eur(entry.amount),currency:entry.currency,status:entry.status,type:entry.type,
        method:entry.payment_type,refunded:Number(entry.refunded_amount??0)});
    }
    const next=page.links?.find(l=>l.rel==='next');
    if(!next)return send(200,{rows});
    const href=String(next.href||'');
    if(!href.includes('='))throw Error('bad cursor');
    q=new URLSearchParams(href.slice(href.indexOf('?')+1));
  }
  throw Error('partial result');
}
exports.handler=async event=>{
  if(event.httpMethod!=='GET')return send(405,{error:'GET only'});
  const {day,source}=event.queryStringParameters||{};
  const start=Date.parse(day+'T00:00:00Z');
  if(!['shop','sumup'].includes(source)||!/^\d{4}-\d\d-\d\d$/.test(day)||!Number.isFinite(start)||new Date(start).toISOString().slice(0,10)!==day)return send(400,{error:'Invalid request'});
  const auth=event.headers?.authorization||event.headers?.Authorization||'';
  if(!/^Bearer [^\s]+$/.test(auth))return send(401,{error:'Sign in'});
  const db=(process.env.DB_URL||'').replace(/\/$/,'');
  const key=process.env.SUPABASE_ANON_KEY||process.env.DB_SECRET;
  const admins=(process.env.ADMIN_EMAIL||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
  if(!key||!admins.length||!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(db))return send(503,{error:'Admin unavailable'});
  try{
    const user=await read(db+'/auth/v1/user',{apikey:key,Authorization:auth});
    if(!user?.id||!user.email_confirmed_at||!admins.includes(String(user.email).toLowerCase()))return send(403,{error:'Admin only'});
  }catch{return send(401,{error:'Session invalid'});}
  try{
    const from=new Date(start-10800000).toISOString(),to=new Date(start+86400000).toISOString();
    return await (source==='shop'?sales(db,from,to,day):terminal(from,to,day));
  }catch{return send(502,{error:'Source unavailable'});}
};
