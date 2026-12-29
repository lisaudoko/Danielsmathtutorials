// What each grade studies and sits. q and min are for one full practice test. w gives the number of questions from each topic.
const PAPERS6=PAPERS;
const GRADES={
 4:{exam:'2027-06-02',sure:false,when:'2 June 2027',label:'Grade 4 tests',sits:'Literacy and Numeracy tests',papers:{
   nu:{n:'Numeracy',s:'Numeracy',t:['n4pv','n4as','n4md','n4fr','n4mo','n4me','n4pa','n4sh','n4dp','n4al'],q:30,min:40},
   li:{n:'Literacy',s:'Literacy',t:['w4','v4','g4','p4','r4','i4'],w:[4,4,4,3,8,7],q:30,min:40}}},
 5:{exam:'2027-06-16',sure:true,when:'16 June 2027',label:'Grade 5 performance tasks',sits:'Mathematics and Language Arts Performance Tasks',tasks:true,papers:{
   mf:{n:'Mathematics',s:'Maths',t:['n5num','n5dec','n5frc','n5mea','n5are','n5geo','n5alg','n5dat'],q:32,min:50,skill:true},
   lf:{n:'Language Arts',s:'Language',t:['l5voc','l5gra','l5sen','l5wri','r5','i5'],w:[5,5,5,4,6,5],q:30,min:45,skill:true,tests:3}}},
 6:{exam:'2027-04-21',sure:true,when:'21 and 22 April 2027',label:'Grade 6 exams',sits:'Mathematics, Language Arts and Ability Test',tasks:true,papers:PAPERS6}};
PAPERS=undefined;
let GR=6;
const ALLP=Object.assign({},...Object.values(GRADES).map(g=>g.papers));
const useGrade=g=>{GR=GRADES[g]?g:6;PAPERS=GRADES[GR].papers;return GRADES[GR]};
useGrade(6);
const topicIds=()=>Object.values(PAPERS).flatMap(p=>p.t);
// Official papers on the Ministry's own site. We only link to them. [year, name, address, paper]
const MO='https://pep.moey.gov.jm/wp-content/uploads/';
const OFFICIAL={4:[[2025,'Numeracy Test','2026/02/2025-Grade-4-Numeracy-Test1_compressed.pdf','nu'],[2025,'Literacy Test','2026/02/2025-Grade-4-Literacy-Test.pdf','li'],[2025,'Mathematics Performance Task','2025/09/2025-PEP4-Mathematics-Performance-Task.pdf','nu'],[2025,'Language Arts Performance Task','2025/09/2025-PEP4-Language-Arts-Performance-Task.pdf','li'],[2024,'Mathematics Performance Task','2024/10/2024-PEP4-Mathematics-PT-1.pdf','nu'],[2024,'Language Arts Performance Task','2024/10/2024-PEP4-Language-Arts-PT-1.pdf','li'],[2023,'Mathematics Performance Task','2023/12/2023-PEP4-Mathematics-PT.pdf','nu'],[2023,'Language Arts Performance Task','2023/12/2023-PEP4-Language-Arts-PT.pdf','li'],[2022,'Mathematics Performance Task','2023/12/2022-PEP4-Mathematics-PT.pdf','nu'],[2022,'Language Arts Performance Task','2023/12/2022-PEP4-Language-Arts-PT.pdf','li'],[2019,'Mathematics Performance Task','2023/12/2019-PEP4-Mathematics-PT.pdf','nu'],[2019,'Language Arts Performance Task','2023/12/2019-PEP4-Language-Arts-PT.pdf','li']],
5:[[2026,'Mathematics Performance Task','2026/11/2026-PEP-5-Mathematics-PT-2026.pdf','mf'],[2026,'Language Arts Performance Task','2026/11/2026-PEP-5-Language-Arts-PT-2026.pdf','lf'],[2025,'Mathematics Performance Task','2025/09/2025-PEP5-Mathematics-Performance-Task.pdf','mf'],[2025,'Language Arts Performance Task','2025/09/PEP-5-2025-Language-Arts-Performance-Task.pdf','lf'],[2024,'Mathematics Performance Task','2024/10/2024-PEP5-Mathematics-PT.pdf','mf'],[2024,'Language Arts Performance Task','2024/10/2024-PEP5-Language-Arts-PT.pdf','lf'],[2023,'Mathematics Performance Task','2023/12/2023-PEP5-Mathematics-PT.pdf','mf'],[2023,'Language Arts Performance Task','2023/12/2023-PEP5-Language-Arts-PT.pdf','lf'],[2022,'Mathematics Performance Task','2023/12/2022-PEP5-Mathematics-PT.pdf','mf'],[2022,'Language Arts Performance Task','2023/12/2022-PEP5-Language-Arts-PT.pdf','lf'],[2019,'Language Arts Performance Task','2023/12/2019-PEP5-Language-Arts-PT.pdf','lf']],
6:[[2026,'Mathematics test booklet','2026/02/G6-Mathematics-CBT-Publication_Print-Ready_08-01-2026_compressed-1.pdf','ma'],[2026,'Numeracy items booklet','2026/02/G6-Numeracy_Print-Ready_08-01-2026_compressed-1.pdf','ma'],[2026,'Language Arts test booklet','2026/02/G6-Language-Arts-CBT-Publication_Print-Ready_12-01-2026_compressed-1.pdf','la'],[2026,'Literacy items booklet','2026/02/G6-Literacy_Print-Ready_08-01-2026_compressed-1.pdf','la'],[2022,'Ability sample: verbal reasoning','2022/01/Grade-6-Verbal-Reasoning-Ability-Test-Sample-Test-Booklet-2022.pdf','ab'],[2022,'Ability sample: quantitative reasoning','2022/01/Grade-6-Quantitative-Reasoning-Ability-Test-Sample-Test-Booklet-2022.pdf','ab'],[2025,'Mathematics Performance Task (not sat in 2027)','2025/09/PEP-6-2025-Mathematics-Performance-Task.pdf','ma'],[2025,'Language Arts Performance Task (not sat in 2027)','2025/09/PEP-6-2025-Language-Arts-Performance-Task.pdf','la']]};
// Daniel's video lessons. Add one line for each video, such as: frc:{url:'https://www.youtube.com/watch?v=XXXXXXXXXXX',free:true}
const VIDEOS={};
