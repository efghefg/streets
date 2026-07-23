/*
  Urban Beauty Tournament
  Local-first tournament engine. All progress is stored in localStorage.
  The persistence boundary is isolated in StorageAdapter so it can later be
  replaced with Supabase without rewriting the tournament logic.
*/
(() => {
  'use strict';

  const DATA = window.TOURNAMENT_DATA || [];
  const ZONES = window.ZONE_DEFS || [];
  const BY_ID = Object.fromEntries(DATA.map(p => [p.id, p]));
  const STORAGE_KEY = 'urbanBeautyTournament.v1';
  const APP_VERSION = 1;

  const STAGE_ORDER = ['qr1','qr2','main','semis','final1','final2','final3','knockout'];
  const STAGE_META = {
    qr1:{short:'QR1',name:'Qualification Round 1',subtitle:'5 regional zones · 60 participants'},
    qr2:{short:'QR2',name:'Qualification Round 2',subtitle:'Second chance · 15 participants'},
    main:{short:'MR',name:'Main Round',subtitle:'Groups A-D · 32 participants'},
    semis:{short:'SF',name:'Semifinal Pools',subtitle:'2 pools · 16 participants'},
    final1:{short:'F1',name:'Final Stage · Round 1',subtitle:'Visual Impact · 16 participants'},
    final2:{short:'F2',name:'Final Stage · Round 2',subtitle:'Urban Experience · 10 participants'},
    final3:{short:'F3',name:'Final Stage · Round 3',subtitle:'Legacy & Icon Status · 6 participants'},
    knockout:{short:'KO',name:'Knockout Final Four',subtitle:'No new voting · frozen final scores'}
  };

  const CORE_CRITERIA = [
    duelCriterion('architecture','Архитектурная выразительность',18,true,'Какая улица или площадь обладает более сильной и выразительной архитектурой?'),
    rankCriterion('uniqueness','Уникальность',15,true,'Расположите объекты от самого неповторимого к наиболее типичному.'),
    structuredCriterion('history','Историческая значимость',10,false,'Оцените историческую роль объекта по четырём параметрам.',[
      field('age','Возраст и историческая непрерывность',2.5,.5),
      field('events','Связь с важными событиями и личностями',2.5,.5),
      field('preservation','Сохранность исторической среды',2.5,.5),
      field('nationalRole','Значение для города или страны',2.5,.5)
    ]),
    duelCriterion('harmony','Визуальная гармония',15,true,'Где архитектура, покрытие, зелень и масштаб лучше складываются в единую композицию?'),
    duelCriterion('atmosphere','Атмосфера и аутентичность',15,false,'Какое место сильнее передаёт характер города и вызывает желание задержаться?'),
    structuredCriterion('comfort','Благоустройство и комфорт',7,false,'Проведите городской аудит пространства.',[
      field('pedestrian','Пешеходный приоритет',2,.5),
      field('surface','Качество покрытия',2,.5),
      field('rest','Скамейки, тень и места отдыха',2,.5),
      field('access','Доступность для разных посетителей',2,.5),
      field('condition','Чистота и состояние элементов',2,.5),
      field('safety','Безопасность',2,.5),
      field('navigation','Навигация и удобство ориентирования',2,.5)
    ]),
    duelCriterion('photogenic','Живописность и фотогеничность',12,true,'Какое пространство предлагает больше сильных и узнаваемых ракурсов?'),
    rankCriterion('tourism','Туристическая привлекательность',8,false,'Расположите объекты по желанию включить их в реальный маршрут путешествия.')
  ];

  const FINAL1_CRITERIA = [
    duelCriterion('architecture','Архитектурная выразительность',30,true,'Какой объект производит более сильное архитектурное впечатление?'),
    duelCriterion('harmony','Визуальная гармония',25,true,'Какое пространство выглядит более цельным и композиционно совершенным?'),
    duelCriterion('photogenic','Фотогеничность',20,true,'Какой объект предлагает более сильный визуальный материал?'),
    rankCriterion('uniqueness','Уникальность',15,true,'Расположите объекты по степени неповторимости.'),
    duelCriterion('emotional','Первое эмоциональное впечатление',10,true,'После короткого просмотра какой объект впечатляет сильнее?')
  ];

  const FINAL2_CRITERIA = [
    duelCriterion('atmosphere','Атмосфера и аутентичность',25,false,'Где городской опыт кажется более живым, подлинным и запоминающимся?'),
    structuredCriterion('pedestrian','Пешеходная доступность',12,false,'Оцените удобство прогулки.',[
      field('walkability','Непрерывность и удобство маршрута',5,.5),
      field('crossings','Безопасность переходов и движения',3,.5),
      field('universal','Универсальная доступность',2,.5)
    ]),
    structuredCriterion('greenComfort','Озеленение и комфорт',10,false,'Оцените качество среды для длительного пребывания.',[
      field('greenery','Озеленение и сезонное оформление',5,.5),
      field('shade','Тень, места отдыха и микроклимат',5,.5)
    ]),
    structuredCriterion('cleanPreservation','Чистота и сохранность',8,false,'Оцените состояние фасадов и городской среды.',[
      field('clean','Чистота',4,.5),field('preserved','Сохранность',4,.5)
    ]),
    structuredCriterion('visualNoise','Визуальный шум и детали',8,false,'Оцените качество визуальной среды.',[
      field('noise','Отсутствие визуального шума',4,.5),field('details','Уличная мебель и детали',4,.5)
    ]),
    structuredCriterion('cityConnection','Связь с городом и функции',12,false,'Оцените интеграцию объекта в город.',[
      field('connection','Связь с окружающими кварталами',6,.5),field('functions','Разнообразие функций',6,.5)
    ]),
    structuredCriterion('urbanLife','Городская жизнь и гастрономия',10,false,'Оцените жизненность пространства.',[
      field('life','Активность городской жизни',6,.5),field('food','Гастрономическая привлекательность',4,.5)
    ]),
    structuredCriterion('lightingSafety','Освещение, безопасность и сезонность',8,false,'Оцените устойчивость впечатления в разное время.',[
      field('lighting','Освещение',3,.5),field('safety','Безопасность',3,.5),field('season','Сезонная привлекательность',2,.5)
    ]),
    rankCriterion('tourism','Туристическая привлекательность',7,false,'Расположите объекты по силе реального туристического притяжения.')
  ];

  const FINAL3_CRITERIA = [
    structuredCriterion('history','Историческая значимость',20,false,'Оцените исторический масштаб объекта.',[
      field('age','Возраст и историческая непрерывность',2.5,.5),
      field('events','События и личности',2.5,.5),
      field('preservation','Сохранность исторической среды',2.5,.5),
      field('nationalRole','Символическое значение',2.5,.5)
    ]),
    duelCriterion('uniqueness','Уникальность',15,false,'Какой объект труднее спутать с любым другим местом?'),
    duelCriterion('architecture','Архитектурная выразительность',15,false,'Какой объект сильнее как архитектурный символ?'),
    structuredCriterion('culture','Культурная насыщенность',15,false,'Оцените культурную программу и символическую роль.',[
      field('events','Фестивали, церемонии и события',5,.5),
      field('institutions','Музеи, театры и культурные институции рядом',5,.5),
      field('identity','Роль в культурной идентичности города',5,.5)
    ]),
    duelCriterion('emotional','Эмоциональное впечатление',15,false,'Какой объект вызывает более сильное желание увидеть его лично?'),
    duelCriterion('viewpoints','Смотровые точки и перспективы',10,false,'Какой объект предлагает более выразительные перспективы и доминанты?'),
    duelCriterion('authenticity','Аутентичность',10,false,'Какой объект убедительнее сохраняет характер своего города?')
  ];

  function duelCriterion(id,name,weight,blind,prompt){return {id,name,weight,type:'duel',blind,prompt};}
  function rankCriterion(id,name,weight,blind,prompt){return {id,name,weight,type:'rank',blind,prompt};}
  function structuredCriterion(id,name,weight,blind,prompt,fields){return {id,name,weight,type:'structured',blind,prompt,fields};}
  function field(id,name,max,step=1){return {id,name,max,step};}

  const StorageAdapter = (() => {
    let memoryState = null;
    function storage(){
      try {
        const probe='__urban_tournament_probe__';
        window.localStorage.setItem(probe,'1');
        window.localStorage.removeItem(probe);
        return window.localStorage;
      } catch(e){
        console.warn('localStorage is unavailable; using in-memory fallback for this tab.', e);
        return null;
      }
    }
    return {
      load(){
        const store=storage();
        try { return store ? JSON.parse(store.getItem(STORAGE_KEY) || 'null') : memoryState; }
        catch(e){ console.warn('Could not load local state', e); return memoryState; }
      },
      save(value){
        const store=storage();
        memoryState=structuredClone(value);
        if(store) store.setItem(STORAGE_KEY, JSON.stringify(value));
      },
      clear(){
        const store=storage();
        memoryState=null;
        if(store) store.removeItem(STORAGE_KEY);
      }
    };
  })();

  let state = normalizeState(StorageAdapter.load() || freshState());
  let ui = {view:'dashboard',criterion:null,taskId:null,participantZone:'ALL',modal:null,mobileMenu:false};

  function freshState(){
    return {
      version:APP_VERSION,
      createdAt:new Date().toISOString(),
      updatedAt:new Date().toISOString(),
      seed:Math.random().toString(36).slice(2)+Date.now().toString(36),
      started:false,
      currentStage:null,
      stages:{},
      directFinalists:[],
      auditLog:[],
      settings:{blindMode:true},
      champion:null
    };
  }

  function normalizeState(s){
    if(!s || s.version!==APP_VERSION) return freshState();
    s.stages ||= {};
    s.auditLog ||= [];
    s.settings ||= {blindMode:true};
    s.directFinalists ||= [];
    return s;
  }

  function persist(message){
    state.updatedAt=new Date().toISOString();
    StorageAdapter.save(state);
    if(message) toast(message);
  }

  function log(action,details={}){
    state.auditLog.push({at:new Date().toISOString(),action,details});
    if(state.auditLog.length>500) state.auditLog=state.auditLog.slice(-500);
  }

  // ---------- deterministic random helpers ----------
  function hashString(str){
    let h=2166136261>>>0;
    for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619);}
    return h>>>0;
  }
  function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
  function rngFor(label){return mulberry32(hashString(state.seed+'|'+label));}
  function shuffle(arr,rng=Math.random){
    const a=[...arr];
    for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
    return a;
  }
  function round2(n){return Math.round(n*100)/100;}
  function uid(prefix='id'){return prefix+'_'+Math.random().toString(36).slice(2,9)+Date.now().toString(36).slice(-5);}

  // ---------- task generation ----------
  function circleRounds(ids,rng){
    let list=shuffle(ids,rng);
    if(list.length%2) list.push(null);
    const n=list.length, rounds=[];
    for(let r=0;r<n-1;r++){
      const pairs=[];
      for(let i=0;i<n/2;i++){
        const a=list[i],b=list[n-1-i];
        if(a&&b) pairs.push(rng()<.5?[a,b]:[b,a]);
      }
      rounds.push(pairs);
      list=[list[0],list[n-1],...list.slice(1,n-1)];
    }
    return shuffle(rounds,rng);
  }

  function duelTasks(stageKey,criterion,groups,degree,fullRoundRobin=false){
    const tasks=[];
    groups.forEach(g=>{
      const rng=rngFor(stageKey+'|'+criterion.id+'|'+g.id);
      const rounds=circleRounds(g.participantIds,rng);
      const chosen=fullRoundRobin?rounds:rounds.slice(0,degree);
      chosen.flat().forEach((pair,i)=>tasks.push({
        id:`${stageKey}_${criterion.id}_${g.id}_D${i+1}_${pair.join('_')}`,
        type:'duel',criterionId:criterion.id,groupId:g.id,a:pair[0],b:pair[1]
      }));
    });
    return tasks;
  }

  function rankTasks(stageKey,criterion,groups,size,appearances){
    const tasks=[];
    groups.forEach(g=>{
      const rng=rngFor(stageKey+'|'+criterion.id+'|'+g.id);
      const signatures=new Set();
      for(let a=0;a<appearances;a++){
        let perm,attempt=0;
        do{
          perm=shuffle(g.participantIds,rng);attempt++;
        }while(attempt<30 && chunkSignatures(perm,size).some(s=>signatures.has(s)));
        for(let i=0;i<perm.length;i+=size){
          const ids=perm.slice(i,i+size);
          const signature=[...ids].sort().join('|');signatures.add(signature);
          tasks.push({id:`${stageKey}_${criterion.id}_${g.id}_R${a+1}_${i/size+1}`,type:'rank',criterionId:criterion.id,groupId:g.id,participantIds:ids,initialOrder:shuffle(ids,rng)});
        }
      }
    });
    return tasks;
  }
  function chunkSignatures(arr,size){const out=[];for(let i=0;i<arr.length;i+=size)out.push(arr.slice(i,i+size).sort().join('|'));return out;}

  function structuredTasks(stageKey,criterion,groups){
    return groups.flatMap(g=>g.participantIds.map(id=>({id:`${stageKey}_${criterion.id}_${g.id}_${id}`,type:'structured',criterionId:criterion.id,groupId:g.id,participantId:id})));
  }

  function buildTasks(stageKey,criteria,groups,config){
    const tasks=[];
    criteria.forEach(c=>{
      let t=[];
      if(c.type==='duel') t=duelTasks(stageKey,c,groups,config.duelDegree?.[c.id] ?? config.duelDegree ?? 2,config.fullRoundRobin?.includes(c.id));
      if(c.type==='rank') t=rankTasks(stageKey,c,groups,config.rankSize?.[c.id] ?? config.rankSize ?? 4,config.rankAppearances?.[c.id] ?? config.rankAppearances ?? 2);
      if(c.type==='structured') t=structuredTasks(stageKey,c,groups);
      tasks.push(...t);
    });
    return tasks;
  }

  function newStage(key,participants,groups,criteria,config,source={}){
    const tasks=buildTasks(key,criteria,groups,config);
    return {
      key,participants:[...participants],groups:structuredClone(groups),criteria:structuredClone(criteria),config:structuredClone(config),
      tasks,responses:{},phase:'scoring',createdAt:new Date().toISOString(),completedAt:null,
      results:null,announcement:null,draw:null,source,detailsViewed:false
    };
  }

  function createQr1(){
    const groups=ZONES.map(z=>({id:z.id,name:z.name,participantIds:z.countries.map(name=>DATA.find(p=>p.country===name)?.id).filter(Boolean)}));
    return newStage('qr1',DATA.map(p=>p.id),groups,CORE_CRITERIA,{duelDegree:2,rankSize:4,rankAppearances:2});
  }
  function createQr2(ids){
    const groups=[{id:'Q2',name:'Qualification Round 2',participantIds:[...ids]}];
    return newStage('qr2',ids,groups,CORE_CRITERIA,{duelDegree:2,rankSize:5,rankAppearances:2},{fromQr1:true});
  }
  function createMain(assignments){
    const groups=Object.entries(assignments).map(([id,ids])=>({id,name:`Group ${id}`,participantIds:ids}));
    const participants=groups.flatMap(g=>g.participantIds);
    return newStage('main',participants,groups,CORE_CRITERIA,{duelDegree:3,rankSize:4,rankAppearances:2},{drawn:true});
  }
  function createSemis(assignments){
    const groups=Object.entries(assignments).map(([id,ids])=>({id,name:id==='SF1'?'Semifinal Pool 1':'Semifinal Pool 2',participantIds:ids}));
    const participants=groups.flatMap(g=>g.participantIds);
    return newStage('semis',participants,groups,CORE_CRITERIA,{duelDegree:4,rankSize:4,rankAppearances:3},{drawn:true});
  }
  function createFinal1(ids){
    const groups=[{id:'FINAL',name:'Final Stage',participantIds:[...ids]}];
    return newStage('final1',ids,groups,FINAL1_CRITERIA,{duelDegree:{architecture:3,harmony:3,photogenic:3,emotional:2},rankSize:4,rankAppearances:{uniqueness:3}});
  }
  function createFinal2(ids){
    const groups=[{id:'FINAL2',name:'Final Round 2',participantIds:[...ids]}];
    return newStage('final2',ids,groups,FINAL2_CRITERIA,{duelDegree:{atmosphere:3},rankSize:5,rankAppearances:{tourism:2}});
  }
  function createFinal3(ids){
    const groups=[{id:'FINAL3',name:'Final Round 3',participantIds:[...ids]}];
    return newStage('final3',ids,groups,FINAL3_CRITERIA,{duelDegree:5,fullRoundRobin:['uniqueness','architecture','emotional','viewpoints','authenticity']});
  }

  // ---------- scoring ----------
  function criterionScores(stage,criterion){
    const tasks=stage.tasks.filter(t=>t.criterionId===criterion.id);
    const scores=Object.fromEntries(stage.participants.map(id=>[id,0]));
    if(criterion.type==='duel'){
      const tally=Object.fromEntries(stage.participants.map(id=>[id,{received:0,appearances:0,wins:0,ties:0}]));
      tasks.forEach(t=>{
        const r=stage.responses[t.id];if(!r)return;
        const ta=tally[t.a],tb=tally[t.b];
        ta.received+=Number(r.aScore);tb.received+=Number(r.bScore);ta.appearances++;tb.appearances++;
        if(r.aScore>r.bScore)ta.wins++;else if(r.bScore>r.aScore)tb.wins++;else{ta.ties++;tb.ties++;}
      });
      Object.entries(tally).forEach(([id,v])=>{
        if(!v.appearances){scores[id]=0;return;}
        const mean=v.received/(v.appearances*10)*100;
        const win=(v.wins+.5*v.ties)/v.appearances*100;
        scores[id]=round2(.85*mean+.15*win);
      });
    }
    if(criterion.type==='rank'){
      const tally=Object.fromEntries(stage.participants.map(id=>[id,{points:0,appearances:0}]));
      tasks.forEach(t=>{
        const r=stage.responses[t.id];if(!r?.order)return;
        const map=t.participantIds.length===5?[10,7,5,3,1]:[10,6,3,1];
        r.order.forEach((id,index)=>{tally[id].points+=map[index]||0;tally[id].appearances++;});
      });
      Object.entries(tally).forEach(([id,v])=>scores[id]=v.appearances?round2(v.points/(v.appearances*10)*100):0);
    }
    if(criterion.type==='structured'){
      const max=criterion.fields.reduce((s,f)=>s+f.max,0);
      tasks.forEach(t=>{
        const r=stage.responses[t.id];if(!r?.values)return;
        const sum=criterion.fields.reduce((s,f)=>s+Number(r.values[f.id]||0),0);
        scores[t.participantId]=round2(sum/max*100);
      });
    }
    return scores;
  }

  function computeStage(stage){
    const criterionMap={};
    stage.criteria.forEach(c=>criterionMap[c.id]=criterionScores(stage,c));
    const totals={};
    stage.participants.forEach(id=>{
      totals[id]=round2(stage.criteria.reduce((sum,c)=>sum+(criterionMap[c.id][id]||0)*(c.weight/100),0));
    });

    let rankingTotals={...totals};
    if(stage.key==='qr2'){
      const prev=state.stages.qr1?.results?.totals||{};
      stage.participants.forEach(id=>rankingTotals[id]=round2(.9*totals[id]+.1*(prev[id]||0)));
    }
    if(stage.key==='semis'){
      const prev=state.stages.main?.results?.totals||{};
      stage.participants.forEach(id=>rankingTotals[id]=round2(.85*totals[id]+.15*(prev[id]||0)));
    }
    if(stage.key==='final2'){
      const prev=state.stages.final1?.results?.rankingTotals||{};
      stage.participants.forEach(id=>rankingTotals[id]=round2(.55*(prev[id]||0)+.45*totals[id]));
    }
    if(stage.key==='final3'){
      const r1=state.stages.final1?.results?.totals||{};
      const r2=state.stages.final2?.results?.totals||{};
      stage.participants.forEach(id=>rankingTotals[id]=round2(.4*(r1[id]||0)+.3*(r2[id]||0)+.3*totals[id]));
    }

    const tables={};
    stage.groups.forEach(g=>{
      tables[g.id]=stableSort(g.participantIds,rankingTotals,criterionMap,stage).map((id,i)=>({id,rank:i+1,total:rankingTotals[id]}));
    });
    if(['qr2','final1','final2','final3'].includes(stage.key)){
      tables.GLOBAL=stableSort(stage.participants,rankingTotals,criterionMap,stage).map((id,i)=>({id,rank:i+1,total:rankingTotals[id]}));
    }
    return {criterionScores:criterionMap,totals,rankingTotals,tables};
  }

  function stableSort(ids,scoreMap,criterionMap=null,stage=null){
    const prior=tieBreakMap(ids);
    return [...ids].sort((a,b)=>{
      const d=(scoreMap[b]||0)-(scoreMap[a]||0);
      if(Math.abs(d)>.25)return d;

      for(const cid of ['architecture','uniqueness','harmony','atmosphere']){
        const map=criterionMap?.[cid];
        if(!map)continue;
        const cd=(map[b]||0)-(map[a]||0);
        if(Math.abs(cd)>.001)return cd;
      }

      const h2h=headToHead(stage,a,b);
      if(Math.abs(h2h)>.001)return -h2h;

      const winA=duelWinRate(stage,a),winB=duelWinRate(stage,b);
      if(Math.abs(winA-winB)>.001)return winB-winA;

      const previousA=previousStageScore(stage?.key,a),previousB=previousStageScore(stage?.key,b);
      if(Math.abs(previousA-previousB)>.001)return previousB-previousA;

      return prior[a]-prior[b];
    });
  }
  function headToHead(stage,a,b){
    if(!stage?.tasks)return 0;
    let aPoints=0,bPoints=0,seen=0;
    stage.tasks.filter(t=>t.type==='duel'&&((t.a===a&&t.b===b)||(t.a===b&&t.b===a))).forEach(t=>{
      const r=stage.responses[t.id];if(!r)return;seen++;
      if(t.a===a){aPoints+=Number(r.aScore);bPoints+=Number(r.bScore);}
      else{aPoints+=Number(r.bScore);bPoints+=Number(r.aScore);}
    });
    return seen?aPoints-bPoints:0;
  }
  function duelWinRate(stage,id){
    if(!stage?.tasks)return 0;
    let wins=0,ties=0,apps=0;
    stage.tasks.filter(t=>t.type==='duel'&&(t.a===id||t.b===id)).forEach(t=>{
      const r=stage.responses[t.id];if(!r)return;apps++;
      const own=t.a===id?Number(r.aScore):Number(r.bScore);
      const other=t.a===id?Number(r.bScore):Number(r.aScore);
      if(own>other)wins++;else if(own===other)ties++;
    });
    return apps?(wins+.5*ties)/apps:0;
  }
  function previousStageScore(stageKey,id){
    if(stageKey==='qr2')return state.stages.qr1?.results?.rankingTotals?.[id]||0;
    if(stageKey==='main')return qualificationScore(id);
    if(stageKey==='semis')return state.stages.main?.results?.rankingTotals?.[id]||0;
    if(stageKey==='final1')return state.stages.semis?.results?.rankingTotals?.[id]||state.stages.main?.results?.rankingTotals?.[id]||0;
    if(stageKey==='final2')return state.stages.final1?.results?.rankingTotals?.[id]||0;
    if(stageKey==='final3')return state.stages.final2?.results?.rankingTotals?.[id]||0;
    return 0;
  }
  function tieBreakMap(ids){return Object.fromEntries(shuffle(ids,rngFor('tie|'+ids.join(','))).map((id,i)=>[id,i]));}

  function taskComplete(stage,t){
    const r=stage.responses[t.id];
    if(!r)return false;
    if(t.type==='duel')return Number(r.aScore)+Number(r.bScore)===10;
    if(t.type==='rank')return Array.isArray(r.order)&&r.order.length===t.participantIds.length&&new Set(r.order).size===t.participantIds.length;
    if(t.type==='structured'){
      const c=stage.criteria.find(x=>x.id===t.criterionId);
      return c.fields.every(f=>r.values && r.values[f.id]!==undefined);
    }
    return false;
  }
  function stageProgress(stage){const done=stage.tasks.filter(t=>taskComplete(stage,t)).length;return {done,total:stage.tasks.length,pct:stage.tasks.length?done/stage.tasks.length*100:0};}

  // ---------- completion, advancement and announcements ----------
  function completeCurrentStage(){
    const stage=state.stages[state.currentStage];
    if(!stage||stage.phase!=='scoring')return;
    const p=stageProgress(stage);
    if(p.done<p.total){toast(`Осталось оценок: ${p.total-p.done}`);return;}
    stage.results=computeStage(stage);
    stage.completedAt=new Date().toISOString();
    const sections=[];

    if(stage.key==='qr1'){
      const direct=[],second=[],out=[];
      stage.groups.forEach(g=>{const rows=stage.results.tables[g.id];direct.push(...rows.slice(0,5).map(r=>r.id));second.push(...rows.slice(5,8).map(r=>r.id));out.push(...rows.slice(8).map(r=>r.id));});
      stage.outcome={direct,secondChance:second,eliminated:out};
      state.directMain=direct;
      sections.push(section('Прошли напрямую в Main Round',direct,'advanced'),section('Продолжают в Qualification Round 2',second,'advanced'),section('Завершили участие',out,'eliminated'));
    }
    if(stage.key==='qr2'){
      const rows=stage.results.tables.GLOBAL;const advanced=rows.slice(0,7).map(r=>r.id),out=rows.slice(7).map(r=>r.id);
      stage.outcome={advanced,eliminated:out};state.qr2Advanced=advanced;
      sections.push(section('Прошли в Main Round',advanced,'advanced'),section('Завершили участие',out,'eliminated'));
    }
    if(stage.key==='main'){
      const direct=[],semi=[],out=[];
      stage.groups.forEach(g=>{const rows=stage.results.tables[g.id];direct.push(...rows.slice(0,2).map(r=>r.id));semi.push(...rows.slice(2,6).map(r=>r.id));out.push(...rows.slice(6).map(r=>r.id));});
      stage.outcome={directFinal:direct,semifinalists:semi,eliminated:out};state.directFinalists=direct;
      sections.push(section('Прошли напрямую в Final Stage',direct,'advanced'),section('Продолжают в Semifinal Pools',semi,'advanced'),section('Завершили участие',out,'eliminated'));
    }
    if(stage.key==='semis'){
      const advanced=[],out=[];
      stage.groups.forEach(g=>{const rows=stage.results.tables[g.id];advanced.push(...rows.slice(0,4).map(r=>r.id));out.push(...rows.slice(4).map(r=>r.id));});
      stage.outcome={advanced,eliminated:out};state.semiAdvanced=advanced;
      sections.push(section('Прошли в Final Stage',advanced,'advanced'),section('Завершили участие',out,'eliminated'));
    }
    if(stage.key==='final1'){
      const rows=stage.results.tables.GLOBAL;const advanced=rows.slice(0,10).map(r=>r.id),out=rows.slice(10).map(r=>r.id);
      stage.outcome={advanced,eliminated:out};
      sections.push(section('Продолжают борьбу',advanced,'advanced'),section('Завершили участие',out,'eliminated'));
    }
    if(stage.key==='final2'){
      const rows=stage.results.tables.GLOBAL;const advanced=rows.slice(0,6).map(r=>r.id),out=rows.slice(6).map(r=>r.id);
      stage.outcome={advanced,eliminated:out};
      sections.push(section('Прошли в третий финальный раунд',advanced,'advanced'),section('Завершили участие',out,'eliminated'));
    }
    if(stage.key==='final3'){
      const rows=stage.results.tables.GLOBAL;const advanced=rows.slice(0,4).map(r=>r.id),out=rows.slice(4).map(r=>r.id);
      stage.outcome={advanced,eliminated:out};
      sections.push(section('Прошли в Knockout Final Four',advanced,'advanced'),section('Завершили участие',out,'eliminated'));
    }

    stage.announcement={sections,current:0};stage.phase='announcement';
    log('stage_completed',{stage:stage.key});persist();render();
  }
  function section(title,ids,status){return {title,status,order:shuffle(ids,rngFor('announce|'+state.currentStage+'|'+title)),revealed:0};}

  function announcementRevealNext(all=false){
    const stage=state.stages[state.currentStage],ann=stage?.announcement;if(!ann)return;
    const sec=ann.sections[ann.current];
    if(all)sec.revealed=sec.order.length;else sec.revealed=Math.min(sec.order.length,sec.revealed+1);
    persist();render();
  }
  function nextAnnouncementSection(){
    const ann=state.stages[state.currentStage]?.announcement;if(!ann)return;
    const sec=ann.sections[ann.current];if(sec.revealed<sec.order.length){toast('Сначала объявите всех участников раздела');return;}
    if(ann.current<ann.sections.length-1){ann.current++;persist();render();return;}
    continueTournament();
  }

  function continueTournament(){
    const key=state.currentStage,stage=state.stages[key];
    if(key==='qr1'){
      state.stages.qr2=createQr2(stage.outcome.secondChance);state.currentStage='qr2';ui.criterion=null;ui.taskId=null;
    }else if(key==='qr2'){
      const ids=[...(state.directMain||[]),...stage.outcome.advanced];
      state.pendingDraw=prepareMainDraw(ids);state.currentStage='main';
      state.stages.main={key:'main',phase:'draw',draw:state.pendingDraw,participants:ids,groups:[],criteria:[],tasks:[],responses:{}};
    }else if(key==='main'){
      state.pendingDraw=prepareSemiDraw(stage.outcome.semifinalists);state.currentStage='semis';
      state.stages.semis={key:'semis',phase:'draw',draw:state.pendingDraw,participants:stage.outcome.semifinalists,groups:[],criteria:[],tasks:[],responses:{}};
    }else if(key==='semis'){
      const ids=shuffle([...(state.directFinalists||[]),...stage.outcome.advanced],rngFor('final16public'));
      state.stages.final1=createFinal1(ids);state.currentStage='final1';ui.criterion=null;ui.taskId=null;
    }else if(key==='final1'){
      state.stages.final2=createFinal2(stage.outcome.advanced);state.currentStage='final2';ui.criterion=null;ui.taskId=null;
    }else if(key==='final2'){
      state.stages.final3=createFinal3(stage.outcome.advanced);state.currentStage='final3';ui.criterion=null;ui.taskId=null;
    }else if(key==='final3'){
      state.stages.knockout=prepareKnockout(stage.outcome.advanced);state.currentStage='knockout';
    }
    log('stage_advanced',{from:key,to:state.currentStage});persist();render();
  }

  // ---------- draw systems ----------
  function qualificationScore(id){
    if(state.stages.qr2?.results?.rankingTotals?.[id]!==undefined)return state.stages.qr2.results.rankingTotals[id];
    return state.stages.qr1?.results?.rankingTotals?.[id]||0;
  }

  function prepareMainDraw(ids){
    const sorted=[...ids].sort((a,b)=>qualificationScore(b)-qualificationScore(a));
    const pots=[];for(let i=0;i<8;i++)pots.push(sorted.slice(i*4,i*4+4));
    const qr2Set=new Set(state.qr2Advanced||[]);
    let assignments=null;
    for(let attempt=0;attempt<2000&&!assignments;attempt++){
      const rng=rngFor('mainDraw|'+attempt);const groups={A:[],B:[],C:[],D:[]};let ok=true;
      for(const pot of pots){
        const teams=shuffle(pot,rng),labels=shuffle(['A','B','C','D'],rng);
        for(let i=0;i<4;i++){
          const id=teams[i];
          const candidates=shuffle(labels,rng).sort((x,y)=>drawPenalty(groups[x],id,qr2Set)-drawPenalty(groups[y],id,qr2Set));
          const g=candidates.find(label=>canMainPlace(groups[label],id,qr2Set));
          if(!g){ok=false;break;}groups[g].push(id);labels.splice(labels.indexOf(g),1);
        }
        if(!ok)break;
      }
      if(ok&&Object.values(groups).every(g=>g.length===8))assignments=groups;
    }
    if(!assignments){
      const shuffled=shuffle(ids,rngFor('mainFallback'));assignments={A:[],B:[],C:[],D:[]};shuffled.forEach((id,i)=>assignments[['A','B','C','D'][i%4]].push(id));
    }
    const revealSequence=shuffle(Object.entries(assignments).flatMap(([group,arr])=>arr.map(id=>({group,id}))),rngFor('mainReveal'));
    return {type:'main',assignments,revealSequence,revealed:0,complete:false};
  }
  function drawPenalty(group,id,qr2Set){
    const zone=BY_ID[id].zone;return group.filter(x=>BY_ID[x].zone===zone).length*10+group.filter(x=>qr2Set.has(x)).length*3+group.length;
  }
  function canMainPlace(group,id,qr2Set){
    if(group.filter(x=>BY_ID[x].zone===BY_ID[id].zone).length>=2)return false;
    if(qr2Set.has(id)&&group.filter(x=>qr2Set.has(x)).length>=2)return false;
    return group.length<8;
  }

  function prepareSemiDraw(ids){
    const main=state.stages.main,positionPots={3:[],4:[],5:[],6:[]};
    main.groups.forEach(g=>main.results.tables[g.id].slice(2,6).forEach(r=>positionPots[r.rank].push({id:r.id,source:g.id,position:r.rank})));
    let assignments=null;
    for(let attempt=0;attempt<1000&&!assignments;attempt++){
      const rng=rngFor('semiDraw|'+attempt),pools={SF1:[],SF2:[]};let ok=true;
      for(const pos of [3,4,5,6]){
        const pot=shuffle(positionPots[pos],rng);
        const combos=shuffle([[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]],rng);
        let placed=false;
        for(const combo of combos){
          const one=combo.map(i=>pot[i]),two=pot.filter((_,i)=>!combo.includes(i));
          if(canSemiSet(pools.SF1,one)&&canSemiSet(pools.SF2,two)){pools.SF1.push(...one);pools.SF2.push(...two);placed=true;break;}
        }
        if(!placed){ok=false;break;}
      }
      if(ok)assignments={SF1:shuffle(pools.SF1.map(x=>x.id),rng),SF2:shuffle(pools.SF2.map(x=>x.id),rng)};
    }
    if(!assignments){const s=shuffle(ids,rngFor('semiFallback'));assignments={SF1:s.slice(0,8),SF2:s.slice(8)};}
    const revealSequence=shuffle(Object.entries(assignments).flatMap(([group,arr])=>arr.map(id=>({group,id}))),rngFor('semiReveal'));
    return {type:'semi',assignments,revealSequence,revealed:0,complete:false};
  }
  function canSemiSet(pool,items){
    const counts={};pool.forEach(x=>{const src=typeof x==='string'?mainSource(x):x.source;counts[src]=(counts[src]||0)+1;});
    for(const item of items){counts[item.source]=(counts[item.source]||0)+1;if(counts[item.source]>2)return false;}
    return pool.length+items.length<=8;
  }
  function mainSource(id){const g=state.stages.main.groups.find(g=>g.participantIds.includes(id));return g?.id||'?';}

  function revealDrawNext(all=false){
    const st=state.stages[state.currentStage],d=st.draw;if(!d)return;
    d.revealed=all?d.revealSequence.length:Math.min(d.revealSequence.length,d.revealed+1);
    d.complete=d.revealed===d.revealSequence.length;persist();render();
  }
  function beginDrawnStage(){
    const placeholder=state.stages[state.currentStage],d=placeholder.draw;if(!d?.complete){toast('Завершите жеребьёвку');return;}
    if(state.currentStage==='main')state.stages.main=createMain(d.assignments);
    if(state.currentStage==='semis')state.stages.semis=createSemis(d.assignments);
    ui.criterion=null;ui.taskId=null;persist('Этап готов к оцениванию');render();
  }

  // ---------- knockout ----------
  function prepareKnockout(ids){
    const f3=state.stages.final3.results;
    const seeded=stableSort(ids,f3.rankingTotals,f3.criterionScores,state.stages.final3);
    const indices={};ids.forEach(id=>indices[id]=buildIndices(id));
    return {
      key:'knockout',phase:'bracket',participants:ids,seeded,indices,
      semifinals:[match('SF-A',seeded[0],seeded[3]),match('SF-B',seeded[1],seeded[2])],
      final:null,third:null,champion:null,completedAt:null
    };
  }
  function match(id,a,b){return {id,a,b,winner:null,loser:null,aScore:null,bScore:null};}
  function buildIndices(id){
    const f1=state.stages.final1.results.criterionScores;
    const f2=state.stages.final2.results.criterionScores;
    const f3=state.stages.final3.results.criterionScores;
    const overall=state.stages.final3.results.rankingTotals[id];
    const visual=weightedIndex(id,f1,{architecture:30,harmony:25,photogenic:20,uniqueness:15,emotional:10});
    const experience=weightedIndex(id,f2,{atmosphere:30,pedestrian:20,greenComfort:15,urbanLife:15,tourism:10,cityConnection:10});
    const legacy=weightedMixed(id,{history:[f3,35],culture:[f3,20],uniqueness:[f3,20],architecture:[f3,15],emotional:[f3,10]});
    return {overall,visual,experience,legacy};
  }
  function weightedIndex(id,map,weights){let s=0,w=0;Object.entries(weights).forEach(([k,v])=>{s+=(map[k]?.[id]||0)*v;w+=v;});return round2(s/w);}
  function weightedMixed(id,spec){let s=0,w=0;Object.entries(spec).forEach(([k,[map,v]])=>{s+=(map[k]?.[id]||0)*v;w+=v;});return round2(s/w);}
  function resolveMatch(m,formula){
    const ia=state.stages.knockout.indices[m.a],ib=state.stages.knockout.indices[m.b];
    const a=formula(ia),b=formula(ib);m.aScore=round2(a);m.bScore=round2(b);
    if(Math.abs(a-b)<.25){m.winner=state.stages.knockout.seeded.indexOf(m.a)<state.stages.knockout.seeded.indexOf(m.b)?m.a:m.b;}
    else m.winner=a>b?m.a:m.b;
    m.loser=m.winner===m.a?m.b:m.a;
  }
  function resolveSemifinals(){
    const ko=state.stages.knockout;if(ko.semifinals.every(m=>m.winner))return;
    ko.semifinals.forEach(m=>resolveMatch(m,i=>.5*i.overall+.3*i.visual+.2*i.experience));
    ko.final=match('FINAL',ko.semifinals[0].winner,ko.semifinals[1].winner);
    ko.third=match('THIRD',ko.semifinals[0].loser,ko.semifinals[1].loser);
    persist();render();
  }
  function resolveMedalMatches(){
    const ko=state.stages.knockout;if(!ko.final){toast('Сначала определите победителей полуфиналов');return;}
    if(!ko.final.winner)resolveMatch(ko.final,i=>.45*i.overall+.25*i.visual+.2*i.legacy+.1*i.experience);
    if(!ko.third.winner)resolveMatch(ko.third,i=>.5*i.overall+.3*i.experience+.2*i.legacy);
    ko.champion=ko.final.winner;ko.completedAt=new Date().toISOString();state.champion=ko.champion;
    log('tournament_completed',{champion:ko.champion});persist();render();
  }

  // ---------- task interaction ----------
  function currentStage(){return state.currentStage?state.stages[state.currentStage]:null;}
  function selectedCriterion(stage){
    if(!stage?.criteria?.length)return null;
    const id=ui.criterion&&stage.criteria.some(c=>c.id===ui.criterion)?ui.criterion:stage.criteria.find(c=>stage.tasks.some(t=>t.criterionId===c.id&&!taskComplete(stage,t)))?.id||stage.criteria[0].id;
    ui.criterion=id;return stage.criteria.find(c=>c.id===id);
  }
  function selectedTask(stage,criterion){
    const available=stage.tasks.filter(t=>t.criterionId===criterion.id);
    let t=available.find(x=>x.id===ui.taskId);
    if(!t)t=available.find(x=>!taskComplete(stage,x))||available[0];
    ui.taskId=t?.id||null;return t;
  }
  function saveDuel(task,aScore){
    const stage=currentStage();aScore=Number(aScore);stage.responses[task.id]={aScore,bScore:10-aScore,savedAt:new Date().toISOString()};
    persist();moveNextTask(stage,task);render();
  }
  function saveRank(task,order){
    const stage=currentStage();stage.responses[task.id]={order:[...order],savedAt:new Date().toISOString()};persist();moveNextTask(stage,task);render();
  }
  function saveStructured(task,values){
    const stage=currentStage();stage.responses[task.id]={values:{...values},savedAt:new Date().toISOString()};persist();moveNextTask(stage,task);render();
  }
  function moveNextTask(stage,task){
    const same=stage.tasks.filter(t=>t.criterionId===task.criterionId);const idx=same.findIndex(t=>t.id===task.id);
    const next=[...same.slice(idx+1),...same.slice(0,idx)].find(t=>!taskComplete(stage,t));
    if(next){ui.taskId=next.id;return;}
    const ci=stage.criteria.findIndex(c=>c.id===task.criterionId);
    const nextC=[...stage.criteria.slice(ci+1),...stage.criteria.slice(0,ci)].find(c=>stage.tasks.some(t=>t.criterionId===c.id&&!taskComplete(stage,t)));
    if(nextC){ui.criterion=nextC.id;ui.taskId=null;}
  }

  // ---------- demo scoring ----------
  function demoFillStage(){
    const stage=currentStage();if(!stage||stage.phase!=='scoring')return;
    const latent={};stage.participants.forEach(id=>latent[id]={});
    stage.criteria.forEach(c=>stage.participants.forEach(id=>{
      const base=45+((hashString(id+'|'+c.id)%4200)/100);const zoneBias=(Number(BY_ID[id].zone.slice(1))-3)*.7;
      latent[id][c.id]=Math.max(5,Math.min(98,base+zoneBias));
    }));
    stage.tasks.forEach(t=>{
      const c=stage.criteria.find(x=>x.id===t.criterionId),rng=rngFor('demo|'+stage.key+'|'+t.id);
      if(t.type==='duel'){
        const av=latent[t.a][c.id]+(rng()-.5)*12,bv=latent[t.b][c.id]+(rng()-.5)*12;
        let a=5+(av-bv)/18;a=Math.max(0,Math.min(10,Math.round(a*2)/2));stage.responses[t.id]={aScore:a,bScore:10-a,demo:true};
      }
      if(t.type==='rank'){
        stage.responses[t.id]={order:[...t.participantIds].sort((a,b)=>(latent[b][c.id]+rng()*4)-(latent[a][c.id]+rng()*4)),demo:true};
      }
      if(t.type==='structured'){
        const values={};c.fields.forEach(f=>{const ratio=latent[t.participantId][c.id]/100+(rng()-.5)*.12;values[f.id]=Math.max(0,Math.min(f.max,Math.round((ratio*f.max)/f.step)*f.step));});stage.responses[t.id]={values,demo:true};
      }
    });
    log('demo_fill',{stage:stage.key});persist('Текущий этап заполнен демонстрационными оценками');render();
  }

  // ---------- rendering ----------
  function render(){
    const app=document.getElementById('app');
    app.innerHTML=`<div class="app-shell">${renderSidebar()}<main class="main">${renderTopbar()}${renderView()}</main></div>${renderModal()}`;
    bindEvents();
  }

  function renderSidebar(){
    const stage=currentStage(),progress=stage?.phase==='scoring'?stageProgress(stage):{pct:state.champion?100:0,done:0,total:0};
    return `<aside class="sidebar ${ui.mobileMenu?'open':''}">
      <div class="brand"><div class="brand-mark"></div><div><strong>Urban Beauty</strong><span>Tournament Studio</span></div></div>
      <nav class="nav">
        ${navButton('dashboard','Обзор','01')}${navButton('stage','Текущий этап','02')}${navButton('participants','60 адресов','03')}${navButton('archive','Архив результатов','04')}${navButton('admin','Управление','05')}
      </nav>
      <div class="sidebar-progress"><div class="eyebrow">Текущий статус</div><strong>${state.started?(STAGE_META[state.currentStage]?.name||'Турнир завершён'):'Турнир не начат'}</strong><div class="progress-track"><span style="width:${Math.max(0,Math.min(100,progress.pct))}%"></span></div><div style="margin-top:9px;color:#93a8c8;font-size:12px">${stage?.phase==='scoring'?`${progress.done} / ${progress.total} оценок`:(state.champion?'Победитель определён':'Результаты скрыты')}</div></div>
      <div class="sidebar-actions"><button data-action="export">Экспорт</button><button data-action="import">Импорт</button></div>
    </aside>`;
  }
  function navButton(view,label,num){return `<button data-view="${view}" class="${ui.view===view?'active':''}"><span>${label}</span><small>${num}</small></button>`;}

  function renderTopbar(){
    const title={dashboard:'Обзор турнира',stage:'Турнирная студия',participants:'Участники и адреса',archive:'Архив скрытых результатов',admin:'Управление и данные'}[ui.view];
    return `<header class="topbar"><div><button class="btn btn-secondary mobile-menu" data-action="mobile-menu">☰</button><h1>${title}</h1><p>${state.started?'Публичное объявление не раскрывает места и баллы до специального запроса.':'Локальная система проведения турнира улиц и площадей.'}</p></div><div class="top-actions">${state.started&&currentStage()?.phase==='scoring'?`<button class="btn btn-soft" data-action="demo-fill">Demo-fill этап</button>`:''}${!state.started?`<button class="btn btn-primary" data-action="start">Начать турнир</button>`:''}</div></header>`;
  }

  function renderView(){
    if(ui.view==='dashboard')return renderDashboard();
    if(ui.view==='stage')return renderStage();
    if(ui.view==='participants')return renderParticipants();
    if(ui.view==='archive')return renderArchive();
    return renderAdmin();
  }

  function renderDashboard(){
    if(!state.started)return `<section class="hero"><div><div class="eyebrow" style="color:#9ec0ff">60 countries · one urban address each</div><h2>Найти самое привлекательное городское пространство</h2><p>Полный турнир с региональной квалификацией, групповым этапом, полуфинальными пулами, трёхраундовым финалом и knockout без дополнительных оценок.</p><button class="btn btn-primary btn-lg" data-action="start">Запустить Qualification Round 1</button></div><div class="hero-stats"><div class="hero-stat"><strong>60</strong><span>стран и территорий</span></div><div class="hero-stat"><strong>8</strong><span>основных критериев</span></div><div class="hero-stat"><strong>5</strong><span>географических зон</span></div><div class="hero-stat"><strong>1</strong><span>победитель</span></div></div></section>${renderMethodSummary()}`;
    const stage=currentStage(),p=stage?.phase==='scoring'?stageProgress(stage):null;
    return `<section class="hero"><div><div class="eyebrow" style="color:#9ec0ff">${state.champion?'Tournament complete':STAGE_META[state.currentStage]?.short}</div><h2>${state.champion?`${BY_ID[state.champion].street} — победитель`:STAGE_META[state.currentStage]?.name}</h2><p>${state.champion?`${BY_ID[state.champion].country}, ${BY_ID[state.champion].city}. Финальный результат сформирован исключительно из баллов, накопленных в трёх финальных раундах.`:STAGE_META[state.currentStage]?.subtitle}</p><button class="btn btn-primary btn-lg" data-view="stage">${state.champion?'Открыть итоговую сетку':stage?.phase==='scoring'?'Продолжить оценивание':stage?.phase==='draw'?'Открыть жеребьёвку':'Продолжить объявление'}</button></div><div class="hero-stats"><div class="hero-stat"><strong>${stage?.participants?.length||4}</strong><span>участников этапа</span></div><div class="hero-stat"><strong>${p?Math.round(p.pct):stage?.phase==='announcement'?100:'—'}%</strong><span>готовность этапа</span></div><div class="hero-stat"><strong>${completedStageCount()}</strong><span>этапов завершено</span></div><div class="hero-stat"><strong>Hidden</strong><span>места и баллы</span></div></div></section>
      <section class="section"><div class="section-head"><div><h2>Путь к победе</h2><p>Публичные результаты показывают только факт прохода, без ранга.</p></div></div>${renderStageMap()}</section>
      <section class="section grid grid-3"><div class="card metric-card"><div><div class="eyebrow">Privacy by design</div><strong>Случайный порядок</strong></div><p>Прошедшие страны объявляются в перемешанном порядке. Место внутри этапа не выводится.</p></div><div class="card metric-card"><div><div class="eyebrow">Local-first</div><strong>Автосохранение</strong></div><p>Оценки, жеребьёвки и промежуточные итоги сохраняются в браузере после каждого действия.</p></div><div class="card metric-card"><div><div class="eyebrow">Audit access</div><strong>Скрытый архив</strong></div><p>Подробные таблицы доступны только через отдельную кнопку с предупреждением.</p></div></section>`;
  }

  function renderMethodSummary(){return `<section class="section"><div class="section-head"><div><h2>Механика</h2><p>Три типа оценивания используются там, где они наиболее релевантны.</p></div></div><div class="grid grid-3"><div class="card metric-card"><div><div class="eyebrow">Format A</div><strong>Дуэль 10 баллов</strong></div><p>Два объекта делят ровно 10 баллов. Итог учитывает среднюю долю баллов и процент побед.</p></div><div class="card metric-card"><div><div class="eyebrow">Format B</div><strong>Групповое ранжирование</strong></div><p>Четыре или пять объектов располагаются по местам с нелинейной системой очков.</p></div><div class="card metric-card"><div><div class="eyebrow">Format C</div><strong>Структурный аудит</strong></div><p>История и качество городской среды оцениваются по заранее заданным параметрам.</p></div></div></section>`;}

  function renderStageMap(){
    return `<div class="stage-map">${STAGE_ORDER.map((key,i)=>{const status=stageStatus(key);return `<div class="stage-node ${status}"><div class="num">${String(i+1).padStart(2,'0')} · ${STAGE_META[key].short}</div><strong>${STAGE_META[key].name}</strong><small>${status==='done'?'Завершён':status==='current'?'Активный этап':'Ожидает'}</small></div>`;}).join('')}</div>`;
  }
  function stageStatus(key){if(state.champion)return 'done';const i=STAGE_ORDER.indexOf(key),cur=STAGE_ORDER.indexOf(state.currentStage);return i<cur?'done':i===cur?'current':'';}
  function completedStageCount(){return STAGE_ORDER.filter(k=>state.stages[k]?.completedAt||k==='knockout'&&state.champion).length;}

  function renderStage(){
    if(!state.started)return `<div class="card empty-state"><h2>Турнир ещё не запущен</h2><p>Начните с первого квалификационного раунда.</p><button class="btn btn-primary" data-action="start">Начать турнир</button></div>`;
    const stage=currentStage();
    if(state.currentStage==='knockout')return renderKnockout(stage);
    if(stage.phase==='draw')return renderDraw(stage);
    if(stage.phase==='announcement')return renderAnnouncement(stage);
    return renderScoring(stage);
  }

  function renderScoring(stage){
    const criterion=selectedCriterion(stage),task=selectedTask(stage,criterion),p=stageProgress(stage);
    const cp=criterionProgress(stage,criterion.id);
    return `<div class="stage-layout"><section class="card stage-panel"><div class="task-kicker"><div><div class="eyebrow">${STAGE_META[stage.key].name}</div><h2 style="margin:6px 0 4px">${criterion.name}</h2><span>${criterion.prompt}</span></div><span>${cp.done} / ${cp.total}</span></div>${task?renderTask(stage,criterion,task):`<div class="empty-state">Все задания критерия завершены.</div>`}${p.done===p.total?`<div class="notice success" style="margin-top:18px">Все оценки этапа сохранены. Можно рассчитать скрытые итоги и начать публичное объявление прошедших участников.</div><div class="task-actions"><span></span><button class="btn btn-primary btn-lg" data-action="complete-stage">Завершить этап</button></div>`:''}</section><aside class="stage-side"><div class="card stage-progress"><strong><span>Прогресс этапа</span><span>${Math.round(p.pct)}%</span></strong><div class="progress-track" style="background:#e8edf6"><span style="width:${p.pct}%;background:var(--blue)"></span></div><p style="color:var(--muted);font-size:12px;margin-bottom:0">${p.done} из ${p.total} заданий</p></div><div class="card criteria-list">${stage.criteria.map(c=>{const x=criterionProgress(stage,c.id);return `<button class="criteria-item ${c.id===criterion.id?'active':''} ${x.done===x.total?'complete':''}" data-criterion="${c.id}"><span>${c.name}</span><small>${x.done}/${x.total}</small></button>`;}).join('')}</div><div class="notice">Названия скрываются только в визуальных критериях. Слева/справа и порядок карточек рандомизированы.</div></aside></div>`;
  }
  function criterionProgress(stage,id){const tasks=stage.tasks.filter(t=>t.criterionId===id);return {done:tasks.filter(t=>taskComplete(stage,t)).length,total:tasks.length};}
  function renderTask(stage,c,t){if(t.type==='duel')return renderDuel(stage,c,t);if(t.type==='rank')return renderRank(stage,c,t);return renderStructured(stage,c,t);}

  function renderDuel(stage,c,t){
    const r=stage.responses[t.id]||{aScore:5,bScore:5};
    return `<div class="duel-grid">${renderPlace(t.a,c.blind,'A')}<div class="vs">VS</div>${renderPlace(t.b,c.blind,'B')}</div><div class="score-box"><div class="score-numbers"><div><span>Объект A</span><strong id="aScoreLabel">${formatScore(r.aScore)}</strong></div><span>из 10</span><div><span>Объект B</span><strong id="bScoreLabel">${formatScore(r.bScore)}</strong></div></div><input id="duelRange" type="range" min="0" max="10" step="0.5" value="${r.aScore}" /><div class="task-actions"><button class="btn btn-ghost" data-action="skip-task">Пропустить</button><button class="btn btn-primary" data-action="save-duel" data-task="${t.id}">Сохранить оценку</button></div></div>`;
  }
  function renderPlace(id,blind,label){const p=BY_ID[id];return `<article class="place-card"><img class="place-image" src="${p.image}" alt="${p.street}" /><div class="place-body">${blind?`<span class="place-code">OBJECT ${label}</span><div class="blind-name">Городской адрес ${label}</div><p>Название страны и города скрыто до сохранения оценки.</p>`:`<span class="place-code">${p.id}</span><h3>${p.street}</h3><p>${p.country} · ${p.city}</p>`}</div></article>`;}
  function formatScore(n){return Number(n)%1?Number(n).toFixed(1):String(Number(n));}

  function renderRank(stage,c,t){
    const order=stage.responses[t.id]?.order||t.initialOrder||t.participantIds;
    return `<div class="rank-list" id="rankList">${order.map((id,i)=>renderRankRow(id,i,c.blind,order.length)).join('')}</div><div class="task-actions"><button class="btn btn-ghost" data-action="skip-task">Пропустить</button><button class="btn btn-primary" data-action="save-rank" data-task="${t.id}">Сохранить порядок</button></div>`;
  }
  function renderRankRow(id,i,blind,n){const p=BY_ID[id];return `<div class="rank-row" data-rank-id="${id}"><div class="rank-number">${i+1}</div><img src="${p.image}" alt=""/><div class="rank-copy"><strong>${blind?`Объект ${String.fromCharCode(65+i)}`:p.street}</strong><small>${blind?'Название скрыто':`${p.country} · ${p.city}`}</small></div><div class="rank-controls"><button data-rank-move="up" ${i===0?'disabled':''}>↑</button><button data-rank-move="down" ${i===n-1?'disabled':''}>↓</button></div></div>`;}

  function renderStructured(stage,c,t){const p=BY_ID[t.participantId],r=stage.responses[t.id]?.values||{};return `<div class="structured-head"><img src="${p.image}" alt="${p.street}"/><div><span class="place-code">${p.id}</span><h2 style="margin:9px 0 5px">${p.street}</h2><p><strong>${p.country} · ${p.city}</strong><br>${p.description}</p><small style="color:var(--muted)">${p.notMiss?`Не пропустите: ${p.notMiss}`:''}</small></div></div><div class="field-list">${c.fields.map(f=>`<div class="field-row"><label><span>${f.name}</span><strong><span data-field-label="${f.id}">${r[f.id]??0}</span> / ${f.max}</strong></label><input type="range" data-field="${f.id}" min="0" max="${f.max}" step="${f.step}" value="${r[f.id]??0}" /></div>`).join('')}</div><div class="task-actions"><button class="btn btn-ghost" data-action="skip-task">Пропустить</button><button class="btn btn-primary" data-action="save-structured" data-task="${t.id}">Сохранить аудит</button></div>`;}

  function renderAnnouncement(stage){
    const ann=stage.announcement,sec=ann.sections[ann.current],revealed=sec.order.slice(0,sec.revealed),all=sec.revealed===sec.order.length,lastSection=ann.current===ann.sections.length-1;
    return `<section class="card announcement"><div class="eyebrow">${STAGE_META[stage.key].name} · Results announcement</div><h2>${sec.title}</h2><p>Страны появляются в случайном порядке. Их место, точный балл и разница с проходной границей не раскрываются.</p><div class="reveal-grid">${revealed.map(id=>`<div class="reveal-chip">${BY_ID[id].country} · ${BY_ID[id].street}</div>`).join('')||`<div class="notice">Нажмите «Объявить следующего», чтобы начать.</div>`}</div><div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">${!all?`<button class="btn btn-primary btn-lg" data-action="announce-next">Объявить следующего</button><button class="btn btn-secondary" data-action="announce-all">Показать весь раздел</button>`:`<button class="btn btn-primary btn-lg" data-action="announce-section-next">${lastSection?'Перейти к следующему этапу':'Следующий раздел'}</button>`}</div><button class="btn btn-ghost" style="margin-top:18px" data-action="open-results" data-stage="${stage.key}">Открыть скрытые места и баллы</button></section>`;
  }

  function renderDraw(stage){
    const d=stage.draw,labels=d.type==='main'?['A','B','C','D']:['SF1','SF2'];
    const visible=d.revealSequence.slice(0,d.revealed),byGroup=Object.fromEntries(labels.map(l=>[l,visible.filter(x=>x.group===l).map(x=>x.id)]));
    return `<section class="card stage-panel"><div class="section-head"><div><div class="eyebrow">Independent draw system</div><h2>${d.type==='main'?'Жеребьёвка групп A-D':'Жеребьёвка полуфинальных пулов'}</h2><p>${d.type==='main'?'Скрытые корзины учитывают результаты квалификации, но не отображаются публично.':'Распределение учитывает скрытые позиции в группах, но места не выводятся.'}</p></div></div><div class="notice">Жеребьёвка заранее рассчитана с ограничениями и теперь раскрывается по одному участнику. Порядок появления не связан с местом на прошлом этапе.</div><div class="draw-board ${labels.length===2?'two':''}">${labels.map(l=>`<div class="draw-column"><h3>${d.type==='main'?`Group ${l}`:l==='SF1'?'Semifinal Pool 1':'Semifinal Pool 2'}</h3>${Array.from({length:d.type==='main'?8:8},(_,i)=>byGroup[l][i]?`<div class="draw-slot">${BY_ID[byGroup[l][i]].country}<br><small style="color:var(--muted)">${BY_ID[byGroup[l][i]].street}</small></div>`:`<div class="draw-slot empty">Slot ${i+1}</div>`).join('')}</div>`).join('')}</div><div class="task-actions"><span>${d.revealed} / ${d.revealSequence.length} распределено</span><div style="display:flex;gap:9px">${!d.complete?`<button class="btn btn-secondary" data-action="draw-all">Завершить автоматически</button><button class="btn btn-primary" data-action="draw-next">Вытянуть следующего</button>`:`<button class="btn btn-primary btn-lg" data-action="begin-drawn-stage">Начать этап</button>`}</div></div></section>`;
  }

  function renderKnockout(ko){
    const semisDone=ko.semifinals.every(m=>m.winner),medalsDone=ko.champion;
    return `<section class="card stage-panel"><div class="section-head"><div><div class="eyebrow">Frozen score knockout</div><h2>Knockout Final Four</h2><p>Новые оценки не выставляются. Исход рассчитывается по Overall, Visual, Experience и Legacy Index, сформированным до начала сетки.</p></div></div><div class="notice">Посев 1-4 скрыт. Пары сформированы по правилу 1×4 и 2×3, но номера посева публично не показываются.</div><div class="bracket" style="margin-top:20px">${ko.semifinals.map((m,i)=>renderMatch(m,`Semifinal ${i+1}`)).join('')}${ko.third?renderMatch(ko.third,'Third-place match'):''}${ko.final?renderMatch(ko.final,'Championship final'):''}${medalsDone?`<div class="champion"><div class="eyebrow" style="color:#a9c8ff">Tournament winner</div><h2>${BY_ID[ko.champion].street}</h2><p>${BY_ID[ko.champion].country} · ${BY_ID[ko.champion].city}</p></div>`:''}</div><div class="task-actions"><button class="btn btn-ghost" data-action="open-results" data-stage="final3">Открыть исходные финальные баллы</button>${!semisDone?`<button class="btn btn-primary btn-lg" data-action="resolve-semis">Определить финалистов</button>`:!medalsDone?`<button class="btn btn-primary btn-lg" data-action="resolve-medals">Определить призёров</button>`:`<button class="btn btn-secondary" data-view="archive">Открыть архив</button>`}</div></section>`;
  }
  function renderMatch(m,title){return `<div class="match"><h3>${title}</h3><div class="match-team ${m.winner===m.a?'winner':''}"><span>${BY_ID[m.a].country} · ${BY_ID[m.a].street}</span><span>${m.winner===m.a?'WIN':''}</span></div><div class="match-team ${m.winner===m.b?'winner':''}"><span>${BY_ID[m.b].country} · ${BY_ID[m.b].street}</span><span>${m.winner===m.b?'WIN':''}</span></div>${!m.winner?`<small style="color:var(--muted)">Результат пока скрыт</small>`:''}</div>`;}

  function renderParticipants(){
    const filtered=ui.participantZone==='ALL'?DATA:DATA.filter(p=>p.zone===ui.participantZone);
    return `<div class="filters"><button class="${ui.participantZone==='ALL'?'active':''}" data-zone="ALL">Все 60</button>${ZONES.map(z=>`<button class="${ui.participantZone===z.id?'active':''}" data-zone="${z.id}">${z.name}</button>`).join('')}</div><div class="participant-grid">${filtered.map(p=>`<article class="card participant-card"><img src="${p.image}" alt="${p.street}"><div class="copy"><span class="place-code">${p.id}</span><h3>${p.street}</h3><p>${p.country} · ${p.city}</p></div></article>`).join('')}</div>`;
  }

  function renderArchive(){
    const completed=STAGE_ORDER.filter(k=>state.stages[k]?.results||k==='knockout'&&state.champion);
    if(!completed.length)return `<div class="card empty-state"><h2>Архив пока пуст</h2><p>После завершения этапа здесь появится отдельная кнопка для просмотра скрытых мест и баллов.</p></div>`;
    return `<div class="notice warning" style="margin-bottom:16px">Публичная логика турнира не раскрывает места. Кнопки ниже предназначены для внутреннего аудита после завершения объявлений.</div><div class="archive-list">${completed.map(k=>{const s=state.stages[k];return `<div class="card archive-row"><div><h3>${STAGE_META[k].name}</h3><p>${s.completedAt?new Date(s.completedAt).toLocaleString('ru-RU'):'Итоговая knockout-сетка'} · подробные результаты скрыты</p></div><button class="btn btn-secondary" data-action="open-results" data-stage="${k}">Показать баллы и места</button></div>`;}).join('')}</div>`;
  }

  function renderAdmin(){
    return `<div class="admin-grid"><section class="card admin-card"><h3>Локальное хранение</h3><p>Состояние автоматически сохраняется в localStorage. Экспорт создаёт переносимый JSON со всеми оценками, жеребьёвками и скрытыми результатами.</p><div style="display:flex;gap:9px;flex-wrap:wrap"><button class="btn btn-primary" data-action="export">Экспорт JSON</button><button class="btn btn-secondary" data-action="import">Импорт JSON</button></div></section><section class="card admin-card"><h3>Подготовка к Supabase</h3><p>В коде изолирован объект <strong>StorageAdapter</strong>. Для облачной версии его методы load/save можно заменить запросами к таблицам tournament_state, votes и stage_results.</p><div class="code">StorageAdapter.save(state)\n→ await supabase.from('tournament_state').upsert(...)</div></section><section class="card admin-card"><h3>Демонстрационное тестирование</h3><p>Кнопка заполняет только активный этап синтетическими оценками. Она нужна для проверки всей воронки, жеребьёвок и объявлений.</p><button class="btn btn-soft" data-action="demo-fill" ${currentStage()?.phase==='scoring'?'':'disabled'}>Demo-fill активный этап</button></section><section class="card admin-card"><h3>Сброс турнира</h3><p>Удаляет локальные оценки, жеребьёвки и результаты. Исходные 60 карточек остаются в проекте.</p><button class="btn btn-danger" data-action="reset">Полный сброс</button></section><section class="card admin-card" style="grid-column:1/-1"><h3>Журнал действий</h3><div class="table-wrap"><table><thead><tr><th>Время</th><th>Событие</th><th>Детали</th></tr></thead><tbody>${[...state.auditLog].reverse().slice(0,40).map(x=>`<tr><td>${new Date(x.at).toLocaleString('ru-RU')}</td><td>${x.action}</td><td>${escapeHtml(JSON.stringify(x.details))}</td></tr>`).join('')||`<tr><td colspan="3">Событий пока нет</td></tr>`}</tbody></table></div></section></div>`;
  }

  function renderModal(){
    if(!ui.modal)return '';
    if(ui.modal.type==='confirmResults')return `<div class="modal-backdrop"><div class="modal" style="max-width:560px"><div class="modal-head"><h2>Раскрыть скрытые результаты?</h2><button class="icon-btn" data-action="close-modal">×</button></div><div class="modal-body"><div class="notice warning">Эта таблица покажет точные места, общий балл и оценки по критериям. Публичное объявление намеренно скрывает эти данные.</div><div style="display:flex;justify-content:flex-end;gap:9px;margin-top:20px"><button class="btn btn-secondary" data-action="close-modal">Отмена</button><button class="btn btn-primary" data-action="confirm-results" data-stage="${ui.modal.stage}">Показать таблицу</button></div></div></div></div>`;
    if(ui.modal.type==='results')return renderResultsModal(ui.modal.stage);
    return '';
  }

  function renderResultsModal(key){
    if(key==='knockout')return `<div class="modal-backdrop"><div class="modal"><div class="modal-head"><h2>Knockout Final Four</h2><button class="icon-btn" data-action="close-modal">×</button></div><div class="modal-body">${renderKnockout(state.stages.knockout)}</div></div></div>`;
    const stage=state.stages[key],res=stage?.results;if(!res)return '';
    const tableGroups=Object.entries(res.tables).filter(([id])=>!(id==='GLOBAL'&&stage.groups.length>1));
    return `<div class="modal-backdrop"><div class="modal"><div class="modal-head"><div><h2>${STAGE_META[key].name}</h2><small style="color:var(--muted)">Скрытые места и баллы</small></div><button class="icon-btn" data-action="close-modal">×</button></div><div class="modal-body">${tableGroups.map(([gid,rows])=>`<section class="section" style="margin-top:0;margin-bottom:24px"><h3>${gid==='GLOBAL'?'Общий рейтинг':stage.groups.find(g=>g.id===gid)?.name||gid}</h3><div class="table-wrap"><table><thead><tr><th>Место</th><th>Участник</th>${stage.criteria.map(c=>`<th>${c.name}<br><small>${c.weight}%</small></th>`).join('')}<th>Итог</th><th>Статус</th></tr></thead><tbody>${rows.map(r=>`<tr><td><strong>${r.rank}</strong></td><td><strong>${BY_ID[r.id].country}</strong><br><small>${BY_ID[r.id].street}</small></td>${stage.criteria.map(c=>`<td>${formatOne(res.criterionScores[c.id]?.[r.id])}</td>`).join('')}<td><strong>${formatOne(r.total)}</strong></td><td>${resultStatus(stage,r.id)}</td></tr>`).join('')}</tbody></table></div></section>`).join('')}</div></div></div>`;
  }
  function resultStatus(stage,id){
    const o=stage.outcome||{};let label='';let cls='';
    if([...(o.direct||[]),...(o.secondChance||[]),...(o.advanced||[]),...(o.directFinal||[]),...(o.semifinalists||[])].includes(id)){label='Продолжает';cls='advanced';}
    if((o.eliminated||[]).includes(id)){label='Выбыл';cls='eliminated';}
    return `<span class="status-pill ${cls}">${label||'—'}</span>`;
  }
  function formatOne(n){return Number(n||0).toFixed(1);}

  // ---------- events ----------
  function bindEvents(){
    document.querySelectorAll('[data-view]').forEach(el=>el.addEventListener('click',()=>{ui.view=el.dataset.view;ui.mobileMenu=false;render();}));
    document.querySelectorAll('[data-action]').forEach(el=>el.addEventListener('click',()=>handleAction(el.dataset.action,el)));
    document.querySelectorAll('[data-criterion]').forEach(el=>el.addEventListener('click',()=>{ui.criterion=el.dataset.criterion;ui.taskId=null;render();}));
    document.querySelectorAll('[data-zone]').forEach(el=>el.addEventListener('click',()=>{ui.participantZone=el.dataset.zone;render();}));
    const range=document.getElementById('duelRange');if(range)range.addEventListener('input',()=>{document.getElementById('aScoreLabel').textContent=formatScore(range.value);document.getElementById('bScoreLabel').textContent=formatScore(10-Number(range.value));});
    document.querySelectorAll('[data-field]').forEach(el=>el.addEventListener('input',()=>{document.querySelector(`[data-field-label="${el.dataset.field}"]`).textContent=el.value;}));
    document.querySelectorAll('[data-rank-move]').forEach(el=>el.addEventListener('click',()=>moveRankRow(el)));
    const importInput=document.getElementById('importFile');if(importInput)importInput.onchange=importJson;
  }

  function handleAction(action,el){
    if(action==='start'){state=freshState();state.started=true;state.stages.qr1=createQr1();state.currentStage='qr1';log('tournament_started');persist();ui.view='stage';render();}
    if(action==='mobile-menu'){ui.mobileMenu=!ui.mobileMenu;render();}
    if(action==='save-duel'){const t=currentStage().tasks.find(x=>x.id===el.dataset.task);saveDuel(t,document.getElementById('duelRange').value);}
    if(action==='save-rank'){const t=currentStage().tasks.find(x=>x.id===el.dataset.task);const order=[...document.querySelectorAll('[data-rank-id]')].map(x=>x.dataset.rankId);saveRank(t,order);}
    if(action==='save-structured'){const t=currentStage().tasks.find(x=>x.id===el.dataset.task),values={};document.querySelectorAll('[data-field]').forEach(x=>values[x.dataset.field]=Number(x.value));saveStructured(t,values);}
    if(action==='skip-task'){const st=currentStage(),c=selectedCriterion(st),t=selectedTask(st,c),list=st.tasks.filter(x=>x.criterionId===c.id),idx=list.findIndex(x=>x.id===t.id);ui.taskId=list[(idx+1)%list.length]?.id;render();}
    if(action==='complete-stage')completeCurrentStage();
    if(action==='announce-next')announcementRevealNext(false);
    if(action==='announce-all')announcementRevealNext(true);
    if(action==='announce-section-next')nextAnnouncementSection();
    if(action==='draw-next')revealDrawNext(false);
    if(action==='draw-all')revealDrawNext(true);
    if(action==='begin-drawn-stage')beginDrawnStage();
    if(action==='resolve-semis')resolveSemifinals();
    if(action==='resolve-medals')resolveMedalMatches();
    if(action==='demo-fill')demoFillStage();
    if(action==='open-results'){ui.modal={type:'confirmResults',stage:el.dataset.stage};render();}
    if(action==='confirm-results'){ui.modal={type:'results',stage:el.dataset.stage};render();}
    if(action==='close-modal'){ui.modal=null;render();}
    if(action==='export')exportJson();
    if(action==='import')document.getElementById('importFile').click();
    if(action==='reset')resetTournament();
  }

  function moveRankRow(button){
    const row=button.closest('[data-rank-id]'),list=row.parentElement,dir=button.dataset.rankMove;
    if(dir==='up'&&row.previousElementSibling)list.insertBefore(row,row.previousElementSibling);
    if(dir==='down'&&row.nextElementSibling)list.insertBefore(row.nextElementSibling,row);
    [...list.children].forEach((r,i)=>{r.querySelector('.rank-number').textContent=i+1;const buttons=r.querySelectorAll('[data-rank-move]');buttons[0].disabled=i===0;buttons[1].disabled=i===list.children.length-1;});
  }

  function exportJson(){
    const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`urban-tournament-${new Date().toISOString().slice(0,10)}.json`;a.click();URL.revokeObjectURL(url);toast('Экспорт создан');
  }
  function importJson(e){
    const file=e.target.files?.[0];if(!file)return;const reader=new FileReader();reader.onload=()=>{try{const imported=normalizeState(JSON.parse(reader.result));state=imported;persist('Состояние импортировано');ui.view='dashboard';render();}catch(err){alert('Не удалось импортировать JSON: '+err.message);}};reader.readAsText(file);e.target.value='';
  }
  function resetTournament(){if(!confirm('Удалить все локальные оценки, жеребьёвки и результаты?'))return;StorageAdapter.clear();state=freshState();ui={view:'dashboard',criterion:null,taskId:null,participantZone:'ALL',modal:null,mobileMenu:false};render();}

  function toast(message){const old=document.querySelector('.toast');if(old)old.remove();const el=document.createElement('div');el.className='toast';el.textContent=message;document.body.appendChild(el);setTimeout(()=>el.remove(),2600);}
  function escapeHtml(s){return String(s).replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));}

  window.UrbanTournamentApp = Object.freeze({
    version:APP_VERSION,
    getState:()=>structuredClone(state),
    getParticipants:()=>structuredClone(DATA),
    getZones:()=>structuredClone(ZONES)
  });

  render();
})();
