/* 趣味数学游戏：比大小 / 加法快算 / 数一数 / 找不同 */
(function(){
  var game=null, score=0, current=null, answered=false;
  var KEY='math_games_progress';
  function $(id){return document.getElementById(id);}

  // 读取进度
  try{var s=JSON.parse(localStorage.getItem(KEY)||'{}');score=s.score||0;}catch(e){}
  $('score').textContent='⭐ '+score+' 分';
  function save(){
    try{localStorage.setItem(KEY,JSON.stringify({score:score,updated:Date.now()}));}catch(e){}
    if(window.parent)try{window.parent.postMessage({type:'gameProgress',game:'math-games',state:{score:score}}, '*');}catch(e){}
  }

  function rnd(a,b){return Math.floor(Math.random()*(b-a+1))+a;}

  function startGame(g){
    game=g;
    $('menu').style.display='none';
    $('gameArea').classList.add('active');
    nextQ();
  }
  function backMenu(){
    game=null;
    $('gameArea').classList.remove('active');
    $('menu').style.display='grid';
  }

  function makeQuestion(){
    if(game==='compare'){
      var a=rnd(1,50),b=rnd(1,50);
      if(a===b)b=a+1;
      var big=Math.max(a,b);
      return {title:'哪个数更大？',main:a+'　和　'+b,shapes:'',opts:[a,b],answer:String(big)};
    }
    if(game==='add'){
      var x=rnd(1,20),y=rnd(1,20),sum=x+y;
      var opts=[sum,sum+rnd(1,3),sum-rnd(1,3)];
      // 去重并补足4个
      opts=opts.filter(function(v,i){return opts.indexOf(v)===i && v>=0;});
      while(opts.length<4){var v=sum+rnd(-5,5);if(v>=0&&opts.indexOf(v)<0)opts.push(v);}
      opts=opts.sort(function(){return Math.random()-.5;}).slice(0,4);
      if(opts.indexOf(sum)<0)opts[0]=sum;
      return {title:'算一算，等于几？',main:x+' + '+y+' = ?',shapes:'',opts:opts.map(String),answer:String(sum)};
    }
    if(game==='count'){
      var emojis=['🍎','🐦','⭐','🐟','🐱','🌸'];
      var e=emojis[rnd(0,emojis.length-1)];
      var n=rnd(3,9);
      var shapes=Array(n).fill('<span class="shape">'+e+'</span>').join('');
      var opts=[n,n-1,n+1,n+2].filter(function(v){return v>0;});
      opts=opts.sort(function(){return Math.random()-.5;});
      return {title:'数一数，一共有几个？',main:'',shapes:shapes,opts:opts.map(String),answer:String(n)};
    }
    if(game==='odd'){
      var pairs=[['🍎','🍎','🍎','🍊'],['🐱','🐱','🐶','🐱'],['⭐','⭐','🌙','⭐'],['🐟','🐟','🐟','🐠']];
      var p=pairs[rnd(0,pairs.length-1)];
      var odd=p[3];
      // 打乱位置
      var arr=p.slice().sort(function(){return Math.random()-.5;});
      return {title:'找出不一样的一个',main:'',shapes:arr.map(function(x){return '<span class="shape">'+x+'</span>';}).join(''),opts:arr,answer:odd,oddMode:true};
    }
  }

  function nextQ(){
    answered=false;
    current=makeQuestion();
    $('qTitle').textContent=current.title;
    $('qMain').textContent=current.main;
    $('qShapes').innerHTML=current.shapes;
    $('fb').textContent=''; $('fb').className='fb';
    $('nextBtn').style.display='none';
    var box=$('opts'); box.innerHTML='';
    current.opts.forEach(function(v){
      var b=document.createElement('button');
      b.className='opt'; b.textContent=v;
      b.addEventListener('click',function(){answer(b,v);});
      box.appendChild(b);
    });
  }

  function answer(btn,val){
    if(answered)return;
    answered=true;
    var ok=(val===current.answer);
    if(ok){
      score+=10; $('score').textContent='⭐ '+score+' 分'; save();
      btn.classList.add('correct');
      $('fb').textContent='✅ 答对啦！+10分'; $('fb').className='fb good';
    }else{
      btn.classList.add('wrong');
      $('fb').textContent='❌ 答错了，正确答案：'+current.answer; $('fb').className='fb bad';
      // 高亮正确项
      Array.prototype.forEach.call($('opts').children,function(b){if(b.textContent===current.answer)b.classList.add('correct');});
    }
    // 锁定所有选项并禁用，避免遥控器焦点停在旧选项
    Array.prototype.forEach.call($('opts').children,function(b){b.disabled=true;});
    $('nextBtn').style.display='block';
    $('nextBtn').disabled=false;
  }
  window.startGame=startGame;
  window.backMenu=backMenu;
  window.nextQ=nextQ;
})();
