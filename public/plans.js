// Plans and prices, in US dollars. Shared by the browser and the server. Change them here only.
(function(root){
const PLANS={
 free:{name:'Free',usd:0,extra:0,usd3:0,extra3:0,ai:5,tests:1,help:0,per:'month',live:2500,for:'Try it out'},
 plus:{name:'Plus',usd:9.99,extra:4.99,usd3:24.99,extra3:12.49,ai:50,tests:5,help:2,per:'month',live:2500,for:'Steady practice until the exam'},
 top:{name:'Top Score',usd:19.99,extra:9.99,usd3:49.99,extra3:24.99,ai:150,tests:5,help:2,per:'week',live:2000,for:'Regular help from Daniel'}};
// help = requests to Daniel that the plan includes, for each month or week. live = Jamaican dollars for one 30-minute session. Hours and other prices are in requests.js.
const PACKS=[[25,350],[50,600],[100,1000]]; // [questions, Jamaican dollars]
const RATE=158.69; // Jamaican dollars for US$1: Bank of Jamaica selling rate, 24 December 2026. Update it now and then.
const DAILY=25,MAXKIDS=4,OFFLINE_DAYS=7;
const PAY_NOTE='Please contact Daniel Tutorial to pay. Your request goes to Daniel when the payment is received.';
const cost=(p,n,three)=>{const x=PLANS[p];return n<1?0:Math.round(((three?x.usd3:x.usd)+(n-1)*(three?x.extra3:x.extra))*100)/100};
const x={PLANS,PACKS,DAILY,RATE,MAXKIDS,OFFLINE_DAYS,PAY_NOTE,cost};if(typeof module!=='undefined'&&module.exports)module.exports=x;else Object.assign(root,x);
})(typeof window!=='undefined'?window:globalThis);
