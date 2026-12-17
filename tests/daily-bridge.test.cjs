const test=require('node:test'),a=require('node:assert/strict');
const {handler}=require('../netlify/functions/daily-bridge');
test('Owner access, read-only methods and redaction',async()=>{
  Object.assign(process.env,{DB_URL:'https://demo.supabase.co',DB_SECRET:'test',ADMIN_EMAIL:'owner@example.org',SUMUP_MERCHANT_CODE:'demo',SUMUP_API_KEY:'test'});
  const request={httpMethod:'GET',headers:{},queryStringParameters:{day:'2026-03-29',source:'shop'}};
  const real=global.fetch;
  try{
    let valid=false,requests=0;
    global.fetch=async (url,options)=>{
      a.equal(options.method,undefined);a.equal(options.redirect,'error');
      const respond=x=>({ok:true,json:async()=>x});
      if(url.includes('/auth/v1/user'))return respond({id:'test',email_confirmed_at:'confirmed',email:valid?'owner@example.org':'visitor@example.org'});
      requests++;
      if(url.includes('/orders?')){
        a.match(url,/status=eq.paid/);
        return respond([{paid_at:'2026-03-29T03:00:00Z',order_ref:'O1',total:'125',customer_email:'private',items:[{id:'a',price:90},{id:'b',price:30}]},
          {paid_at:'2026-03-29T22:30:00Z',order_ref:'O2'}]);
      }
      if(url.includes('/shirt_codes?'))return respond([{shirt_id:'a',code:'SH100'},{shirt_id:'b',code:'SH200'},{shirt_id:'old',code:'sh200'}]);
      a.equal(new URL(url).hostname,'api.sumup.com');
      return respond({items:['123','SH234 FC','private'].map(product_summary=>({timestamp:'2026-03-29T13:00:00Z',product_summary,amount:25,merchant_code:'demo',user:'private'}))});
    };
    a.equal((await handler(request)).statusCode,401);
    request.headers.authorization='Bearer simulated';
    a.equal((await handler(request)).statusCode,403);a.equal(requests,0);
    valid=true;
    const shop=await handler(request);
    a.deepEqual(JSON.parse(shop.body).orders,[{ref:'O1',cents:12500,items:[{code:'SH100',cents:9000},{code:null,cents:3000}]}]);
    request.queryStringParameters.source='sumup';
    const terminal=await handler(request);
    a.deepEqual(JSON.parse(terminal.body).rows.map(r=>r.summary),['123','SH234','']);
    a.ok(!terminal.body.includes('private'));
    delete process.env.SUMUP_API_KEY;
    a.equal((await handler(request)).statusCode,503);
    a.equal((await handler({...request,httpMethod:'POST'})).statusCode,405);
    request.queryStringParameters.day='2026-02-31';a.equal((await handler(request)).statusCode,400);
  }finally{global.fetch=real;}
});
