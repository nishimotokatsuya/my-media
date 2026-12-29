(() => {
  if(document.documentElement.dataset.scopeReady)return
  const api = "https://articles.ryouikuscope.com", loadPage = (path) => fetch(api + path, { headers:{Accept:'application/vnd.scope.v2+json, application/vnd.scope.v1+json, application/json'}, signal:typeof AbortSignal.timeout==="function"?AbortSignal.timeout(20000):undefined, cache: "no-store", redirect: "error", credentials: "omit", referrerPolicy: "no-referrer" });
  const areaKeys=['health-life','motor-sensory','cognition-behavior','language-communication','relationships-social']
  function measure(code){
    if(navigator.globalPrivacyControl||navigator.doNotTrack==='1'||window.doNotTrack==='1'||location.origin!=='https://ryouikuscope.com')return
    try{void fetch(api+'/usage',{method:'POST',body:code,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',keepalive:true}).catch(()=>{})}catch{}
  }
  function areaOf(query){
    const q=normalize(query).replace(/[・・、,]/g,'').replace(/ノ?記事(?:一覧)?$/,'')
    for(const a of document.querySelectorAll('.domain-link')){
      const label=a.querySelector('.domain-name')?.textContent
      if(label&&normalize(label).replaceAll('・','')===q&&areaKeys.includes(a.dataset.key))return a.dataset.key
    }
  }
  let changing = 0;
  const results = document.getElementById("search-results"), input = document.getElementById("search-input"), routeOf = (a) => a.getAttribute("href"), areas = new Map(Array.from(document.querySelectorAll(".domain-link"), (a) => [a.dataset.key, routeOf(a)])), normalize = (s) => s.normalize("NFKC").toLocaleLowerCase("ja").replace(/\s+/g, "").replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 96));
  // Keep only numeric display settings in this tab's history entry.
  // Do not persist typed terms, article titles, article IDs or body text.
  function position() {
    const links = results.querySelectorAll('a.result-title')
    return { age: results.querySelector('select')?.selectedIndex||0, count: links.length, scroll: scrollY }
  }
  function historyPosition(){
    const v=history.state?.listView
    return v && Number.isInteger(v.age) && v.age>=0 && v.age<=7 && Number.isInteger(v.count) && v.count>=0 && Number.isFinite(v.scroll) ? v : undefined
  }
  const goingBack=performance.getEntriesByType('navigation')[0]?.type==='back_forward'
  document.addEventListener('click',event=>{
    if(event.defaultPrevented||event.ctrlKey||event.shiftKey||event.altKey||event.metaKey||event.button!==0)return
    const a=event.target.closest('a[href]')
    if(!a || a.target || results.hidden)return
    const view=position()
    if(!view.count&&!view.age)return
    try{history.replaceState({...history.state,listView:view},'')}catch{}
  })


  function createJapaneseMatcher(normalize2, extra = []) {
    const forms = /* @__PURE__ */ new Map();
    let longest = 0;
    function add(group, suffix = "") {
      const words = group.split("/").map((s) => normalize2(s + suffix));
      if (words.length < 2 || words.some((word) => !word)) throw Error("Invalid search spelling group");
      for (const word of words) {
        longest = Math.max(longest, word.length), forms.has(word) || forms.set(word, /* @__PURE__ */ new Set());
        for (const other of words) forms.get(word).add(other);
      }
    }
    const adjectives = `
はや/早/速 おそ/遅 むずかし/難し むつかし/難し
おおき/大き ちいさ/小さ なが/長 みじか/短 つよ/強 よわ/弱
いた/痛 こわ/怖/恐 ねむ/眠 うれし/嬉し たのし/楽し かなし/悲し
おお/多 すくな/少な たか/高 ひく/低 あつ/暑 あつ/熱 さむ/寒 つめた/冷た
おも/重 かる/軽 ふと/太 ほそ/細 かた/硬/固/堅 やわらか/柔らか/軟らか
うす/薄 こ/濃 あま/甘 から/辛 にが/苦 すっぱ/酸っぱ
くら/暗 あかる/明る まぶし/眩し ひろ/広 せま/狭 ちか/近 とお/遠
よ/良 うま/上手/巧 きたな/汚 とぼし/乏し
ただし/正し いそがし/忙し はずかし/恥ずかし くやし/悔し
やさし/優し やさし/易し くるし/苦し さびし/寂し
ほし/欲し わる/悪 するど/鋭 にぶ/鈍 すばや/素早 こまか/細か
あたらし/新し ふる/古 やす/安 つら/辛 あぶな/危な かゆ/痒
`;
    for (const group of adjectives.trim().split(/\s+/))
      for (const suffix of ["い", "く", "かった", "さ", "そう", "けれ", "すぎ", "がる"]) add(group, suffix);
    
    const vocabulary = `
とめはずし/留め外し/留めはずし/とめ外し きがえ/着替え/着がえ
みじたく/身支度 きがえる/着替える/着がえる くつした/靴下/くつ下 うわぎ/上着
えかーど/絵カード みとおし/見通し/見とおし きりかえ/切り替え/切替え/切りかえ
てあらい/手洗い/手あらい はみがき/歯磨き/歯みがき はさみ/鋏
こえかけ/声かけ/声掛け じゅんばん/順番 おかたづけ/お片付け/お片づけ
ぱーそなるすぺーす/パーソナル・スペース
ひもとおし/ひも通し/紐通し ぼたんかけ/ボタン掛け/ボタンかけ ふくをきる/服を着る
ちゃくだつ/着脱 きがえる/着替える はしのもちかた/箸の持ち方 にぎりばし/握り箸
しょっかく/触覚 かんかくかびん/感覚過敏 ちょうかくかびん/聴覚過敏 へんしょく/偏食
こだわり/拘り かんしゃく/癇癪/かん癪 きもちのきりかえ/気持ちの切り替え/気持ちの切替え
ことばのおくれ/言葉の遅れ/ことばの遅れ 二語文/にごぶん しじりかい/指示理解
ゆびさし/指さし/指差し みとおし/見通し こえかけ/声かけ/声掛け てゆび/手指/しゅし
ねつき/寝つき/寝付き おねしょ/夜尿/やにょう はみがき/歯磨き/歯みがき
しゅうだんかつどう/集団活動 じゅんばんまち/順番待ち
おえかき/お絵かき/お絵描き えんぴつ/鉛筆 ひっあつ/筆圧 うんぴつ/運筆
りょういく/療育 はったつ/発達 しえん/支援 えんじょ/援助 せいちょう/成長
はったつしょうがい/発達障害/発達障がい しょうがい/障害/障がい
けんこう/健康 せいかつ/生活 うんどう/運動 かんかく/感覚 にんち/認知 こうどう/行動
げんご/言語 にんげんかんけい/人間関係 しゃかいせい/社会性 りょういき/領域
こども/子ども/子供 おこさん/お子さん あかちゃん/赤ちゃん ようじ/幼児 にゅうじ/乳児
じどう/児童 えんじ/園児 ほいく/保育 ほいくえん/保育園 ようちえん/幼稚園
ほいくし/保育士 せんせい/先生 がっこう/学校 しょうがっこう/小学校 しょうがくせい/小学生
がくねん/学年 ねんちょう/年長 ねんちゅう/年中 ねんしょう/年少 みしゅうがく/未就学
かぞく/家族 ほごしゃ/保護者 おやこ/親子 おや/親 きょうだい/兄弟
じぶん/自分 あいて/相手 ともだち/友達/友だち おとな/大人 ひとり/一人/1人
ふたり/二人/2人 みんな/皆 しゅうだん/集団 なかま/仲間 かかわり/関わり/関り
そうだん/相談 たいおう/対応 たいさく/対策 なやみ/悩み りゆう/理由 げんいん/原因
ほうほう/方法 しかた/仕方 やりかた/やり方 おしえかた/教え方 つかいかた/使い方
かんがえかた/考え方 くふう/工夫 たいせつ/大切 ひつよう/必要 ちゅうい/注意
れんしゅう/練習 くりかえ/繰り返/繰返 ちょうせん/挑戦 けいけん/経験 せいこう/成功
しっぱい/失敗 かつどう/活動 あそび/遊び あそん/遊ん でき/出来 じょうず/上手
にがて/苦手 とくい/得意 ふきよう/不器用 きよう/器用 たいへん/大変
じかん/時間 じこく/時刻 とけい/時計 あさ/朝 ひる/昼 よる/夜 ばん/晩 ゆうがた/夕方
まいにち/毎日 まいあさ/毎朝 まいばん/毎晩 きょう/今日 きのう/昨日 あした/明日
よなか/夜中 ひるね/昼寝 すいみん/睡眠 よなき/夜泣き ねつき/寝つき/寝付き ねつけ/寝つけ/寝付け
ねる/寝る ねな/寝な ねむり/眠り ねむる/眠る ねかしつけ/寝かしつけ/寝かし付け おき/起き
ふとん/布団 しんしつ/寝室 おふろ/お風呂 ふろ/風呂 にゅうよく/入浴
みじたく/身支度/身じたく したく/支度 じゅんび/準備 もちもの/持ち物 わすれ/忘れ
きがえ/着替え/着がえ/き替え/着換え きがえる/着替える/着がえる/着換える/き替える
ちゃくだつ/着脱 いふく/衣服 ようふく/洋服 ふく/服 うわぎ/上着 そで/袖 えり/襟
とめはずし/留め外し/留めはずし/とめ外し/止め外し/留外し
とめ/留め/止め はずし/外し はずす/外す はずれ/外れ はずせ/外せ ぬぐ/脱ぐ きる/着る はく/履く
くつ/靴 くつした/靴下/くつ下 くつひも/靴紐/靴ひも/くつ紐 ひも/紐 むすぶ/結ぶ
てあらい/手洗い/手あらい てをあら/手を洗/手をあら あらう/洗う ふく/拭く
はみがき/歯磨き/歯みがき/は磨き はぶらし/歯ブラシ はいしゃ/歯医者
かお/顔 かみのけ/髪の毛 かみ/髪 つめ/爪 はいせつ/排泄/排せつ
しょくじ/食事 きゅうしょく/給食 ちょうしょく/朝食 ちゅうしょく/昼食 ゆうしょく/夕食
ごはん/ご飯/御飯 たべもの/食べ物/食べもの たべ/食べ のみもの/飲み物/飲みもの のむ/飲む
へんしょく/偏食 すききらい/好き嫌い/好ききらい しょくよく/食欲 しょうしょく/少食/小食
やさい/野菜 おかし/お菓子 みず/水 すいぶん/水分 おちゃ/お茶 あじ/味 におい/匂い/臭い
しょっかん/食感 しょっき/食器 べんとう/弁当 はし/箸 おはし/お箸
かむ/噛む のみこ/飲み込/飲みこ ひとくち/一口 くち/口 した/舌
からだ/体/身体 しんたい/身体 あたま/頭 かた/肩 うで/腕 ひじ/肘 ひざ/膝
あし/足/脚 つまさき/つま先/爪先 かかと/踵 てあし/手足 かたあし/片足 りょうあし/両足
ゆび/指 ゆびさき/指先/指さき てさき/手先/手さき てくび/手首 りょうて/両手 かたて/片手
ききて/利き手/きき手 てのひら/手のひら/掌 みぎ/右 ひだり/左 さゆう/左右 ぜんご/前後
めとて/目と手 みみ/耳 はな/鼻 はな/花 しせい/姿勢 ちから/力 かげん/加減 たいかん/体幹
うごき/動き うごく/動く どうさ/動作 びさい/微細 きょうちょう/協調 ちょうせい/調整
そだつ/育つ そだち/育ち あるく/歩く あるき/歩き はしる/走る はしり/走り
とぶ/跳ぶ/飛ぶ なげ/投げ うけと/受け取/受取 ころぶ/転ぶ つまずく/躓く/つまづく かいだん/階段
すわる/座る すわり/座り すわっ/座っ たつ/立つ たち/立ち とま/止ま おちつ/落ち着/落ちつ
じてんしゃ/自転車 こうえん/公園 ゆうぐ/遊具 てつぼう/鉄棒 なわとび/縄跳び/なわ跳び/縄とび
おと/音 こえ/声 おんがく/音楽 ひかり/光 しげき/刺激 しょっかく/触覚 ちょうかく/聴覚
しかく/視覚 きゅうかく/嗅覚 みかく/味覚 びんかん/敏感 かびん/過敏 どんかん/鈍感
しょっかん/触感 さわる/触る ふれ/触れ さわぎ/騒ぎ ひとごみ/人混み/人ごみ
ことば/言葉 ことばづかい/言葉遣い/言葉づかい かいわ/会話
はつおん/発音 はつご/発語 ごい/語彙/語い たんご/単語 にごぶん/二語文/2語文
はなす/話す はなし/話 はなしを/話を はなしま/話しま はなせ/話せ はなしかた/話し方 しゃべ/喋 いう/言う いえ/言え
きく/聞く/聴く きき/聞き/聴き きこ/聞こ つたえ/伝え つたわ/伝わ
へんじ/返事 なまえ/名前 よぶ/呼ぶ まね/真似 もほう/模倣 しつもん/質問 こたえ/答え
りかい/理解 いみ/意味 しじ/指示 せつめい/説明 こえかけ/声掛け/声かけ
めせん/目線 しせん/視線 ひょうじょう/表情 きもち/気持ち/気もち かんじょう/感情
おこる/怒る おこり/怒り なき/泣き なく/泣く いや/嫌 きらい/嫌い こわが/怖が
ふあん/不安 あんしん/安心 あんぜん/安全 しんぱい/心配 きんちょう/緊張 こうふん/興奮
かんしゃく/癇癪/かん癪 いらいら/苛々 こだわり/拘り がまん/我慢 じしん/自信
きりかえ/切り替え/切りかえ/切替え/切り換え/きり替え きりかわ/切り替わ/切りかわ
しゅうちゅう/集中 しゅうちゅうりょく/集中力 こまる/困る こまり/困り
とつぜん/突然 きゅう/急 へんか/変化 へんこう/変更 よてい/予定 みとおし/見通し/見とおし
じゅんばん/順番 てじゅん/手順 だんどり/段取り やくそく/約束 まつ/待つ こうたい/交代/交替
おなじ/同じ ちが/違 さいしょ/最初 さいご/最後 とちゅう/途中 つぎ/次
はじめ/始め/初め おわ/終わ いっしょ/一緒 ひとつ/一つ/1つ ふたつ/二つ/2つ
きょうしつ/教室 じゅぎょう/授業 しゅくだい/宿題 がくしゅう/学習 べんきょう/勉強
とうこう/登校 つうがく/通学 とうえん/登園 きたく/帰宅 たいいく/体育
おくれ/遅れ おくら/遅ら ちこく/遅刻 そくど/速度/スピード
もじ/文字 ひらがな/平仮名 かたかな/片仮名 かんじ/漢字 すうじ/数字 かず/数
よみかた/読み方 よみ/読み よむ/読む おんどく/音読 よみかき/読み書き/読みかき
かく/書く かく/描く かき/書き かき/描き かきかた/書き方 ひつあつ/筆圧
えんぴつ/鉛筆 かみ/紙 せん/線 ずこう/図工 こうさく/工作 きる/切る
いろ/色 かたち/形 いち/位置 えほん/絵本 しゃしん/写真 どうが/動画 おもちゃ/玩具
つくえ/机 いす/椅子 じょうぎ/定規 けしごむ/消しゴム そうじ/掃除
かたづけ/片付け/片づけ/かたずけ/片ずけ/かた付け せいり/整理 せいとん/整頓/整とん
くみたて/組み立て/組立て/組みたて あわせ/合わせ/合せ いれる/入れる とおす/通す
つまむ/摘む つかう/使う つかい/使い おさえ/押さえ まわす/回す
どうぐ/道具 ばしょ/場所 かくにん/確認 かのう/可能 はんたい/反対 ちがい/違い
じりつ/自立 しゅうかん/習慣 かいけつ/解決 あそぶ/遊ぶ まもる/守る おぼえ/覚え
みる/見る みえ/見え みつけ/見つけ いうこと/言うこと ことばがで/言葉が出/ことばが出/言葉がで
もつ/持つ もち/持ち みほん/見本 かたほう/片方
あな/穴 せんたく/選択 えらぶ/選ぶ けいさん/計算 ぶんしょう/文章
じょうたい/状態 ようす/様子 たとえば/例えば ぐたいてき/具体的 ばめん/場面
うんどうかい/運動会 きょうそう/競争 きょり/距離 おおきな/大きな ちいさな/小さな
はやま/早ま はやめ/早め/速め はやくち/早口 はやおき/早起き はやね/早寝
しょどう/初動 じゅん/順 すすむ/進む すすめ/進め おくり/送り
しょうじょう/症状 とくちょう/特徴 せいかく/性格 かだい/課題 ばあい/場合
おんど/温度 おおごえ/大声 こごえ/小声 こえをかけ/声をかけ/声を掛け
なれる/慣れる かんきょう/環境 よそく/予測 しんごう/信号 かえる/変える かえる/帰る
あそべ/遊べ はいれ/入れ はいる/入る おしえ/教え いっしょに/一緒に
とりくみ/取り組み/取組み てつだ/手伝 ようい/用意 まいかい/毎回 とき/時
`;
    for (const group of vocabulary.trim().split(/\s+/)) add(group);
    for (const set of forms.values()) {
      const sorted = [...set].sort();
      for (let i = 1; i < sorted.length; i++)
        if (sorted[i].startsWith(sorted[i - 1])) throw Error("Ambiguous search spelling: " + sorted[i]);
    }
    // Keep safe, non-ambiguous custom groups even if one overlaps a built-in alias.
    for (const g of extra) {
      if (!Array.isArray(g)||g.length<2||!g.every(x=>typeof x==="string"&&normalize2(x))) continue
      const parts=[...new Set(g.map(normalize2))]
      if(parts.some(key=>{
        const merged=[...new Set([...(forms.get(key)||[]),...parts])].sort()
        return merged.some((word,i)=>i&&word.startsWith(merged[i-1]))
      })) continue
      add(g.join("/"))
    }
    const escape = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return function(query) {
      let pattern = "", changed = !1;
      for (let i = 0; i < query.length; ) {
        let size = Math.min(longest, query.length - i), options;
        for (; size && (options = forms.get(query.slice(i, i + size)), !options); )
          size--;
        if (!options) {
          pattern += escape(query[i++]);
          continue;
        }
        const choices = [...options];
        pattern += "(?:" + choices.map(escape).join("|") + ")", changed = !0, i += size;
      }
      if (!changed) return null;
      const within = new RegExp(pattern, "u"), whole = new RegExp("^" + pattern + "$", "u");
      return { within: (s) => within.test(s), whole: (s) => whole.test(s) };
    };
  }
  let japaneseMatch, extraTerms = [];
  function compileTerm(q) {
    japaneseMatch ??= createJapaneseMatcher(normalize, extraTerms);
    const spellings = japaneseMatch(q);
    return (a) => {
      const literal = rank(a, q);
      return literal || !spellings ? literal : spellings.within(a.titleKey) ? 0.55 : spellings.within(a.body) ? 0.5 : a.words.some(spellings.within) ? 0.45 : a.A.some(spellings.whole) ? 0.4 : a.B.some(spellings.whole) ? 0.35 : 0;
    };
  }
  function alternateQuery(q){
    const short=q.replace(/[？?。！!]+$/u,"").replace(/(?:ニツイテ(?:教エテ(?:クダサイ)?)?|ノデスガ|ナンデスガ|ナンデス|ンデスガ|ンデス|デス|ンダケド|ケレドモ|ノハドウシタライイ(?:デスカ)?|ノ対処法|ヲ教エテ(?:クダサイ)?|トキハドウシタライイ(?:デスカ)?)$/u,"").replace(/マセン$/u,"ナイ");
    return short.length>=2?short:q
  }
  function nearSpelling(x,y){
    if(Math.min(x.length,y.length)<5||Math.abs(x.length-y.length)>1||x.slice(0,2)!==y.slice(0,2)||x===y)return false
    if(x.length<y.length)return nearSpelling(y,x)
    let i=2
    while(i<y.length&&x[i]===y[i])i++
    if(x.length>y.length)return x.slice(i+1)===y.slice(i)
    if(x.slice(i+1)===y.slice(i+1))return /[ァ-ヺ]/u.test(x[i])&&/[ァ-ヺ]/u.test(y[i])
    return x[i]===y[i+1]&&x[i+1]===y[i]&&x.slice(i+2)===y.slice(i+2)
  }
  function rankQuery(query){
    const q=normalize(query),short=alternateQuery(q)
    const parts=[...new Set(query.split(/[\s、，,・]+/).map(normalize).filter(Boolean))]
    const phrase=compileTerm(q),other=short!==q?compileTerm(short):null,terms=parts.length>1?parts.map(compileTerm):[]
    return a=>{
      if(a.titleKey===q)return 6
      if(a.words.includes(q)||a.A.includes(q))return 4
      const exact=phrase(a)
      if(exact)return exact
      if(other&&other(a))return other(a)*0.25
      if(!terms.length)return 0
      const values=terms.map(match=>match(a))
      return values.every(Boolean)?Math.min(...values)/10:0
    }
  }
  function snippet(row,query){
    if(!row.source||!query||normalize(row.title).includes(query)||normalize(row.summary||"").includes(query))return row
    const at=row.source.indexOf(query)
    if(at<0)return row
    const left=Math.max(0,at-8),right=at+query.length+44
    return {...row,summary:(left?"…":"")+row.source.slice(left,right)+(right<row.source.length?"…":"")}
  }
  let indexInTab
  const pauseSearch=()=>globalThis.scheduler?.yield?globalThis.scheduler.yield():new Promise(r=>setTimeout(r,0))
  const searchKey=k=>typeof k==='string'&&/^[0-9a-f]{64}$/.test(k)
  async function searchRows(run,retry=true) {
    const last=indexInTab
    const res = await loadPage("/articles.json?view=search"+(last?"&v="+last.key:""));
    if(res.status===204&&last&&res.headers.get("X-Scope-Index")===last.key)return last.rows
    if (!res.ok) throw Error()
    const data=await res.json(),key=res.headers.get('X-Scope-Index')
    if(run!==sequence)return []
    let rows=[],terms,blocks
    if(Array.isArray(data)){
      terms=data[0]?.[9]||[]
      for(let i=0;i<data.length;i+=192){
        if(i)await pauseSearch()
        if(run!==sequence)return []
        rows.push(...data.slice(i,i+192).map(asRow))
      }
    }else{
      if(!searchKey(key)||!key.startsWith('e2')||!Array.isArray(data.parts)||!Array.isArray(data.extra))throw Error()
      blocks=new Map()
      terms=data.extra
      let cursor=0,stopped=false
      async function take(){
        while(cursor<data.parts.length&&run===sequence&&!stopped){
          const id=data.parts[cursor++]
          if(!Number.isSafeInteger(id)||id<0)throw Error()
          const prev=last?.blocks?.get(id)
          const r=await loadPage('/articles.json?part='+id+(prev?'&v='+prev.key:''))
          const idKey=r.headers.get('X-Scope-Index')
          if(run!==sequence)return
          if(!r.ok||!searchKey(idKey)||!idKey.startsWith('b2'))throw Error()
          if(r.status===204&&prev?.key===idKey)blocks.set(id,prev)
          else{
            const raw=await r.json()
            if(!Array.isArray(raw)||raw.length>192)throw Error()
            const items=[]
            for(let i=0;i<raw.length;i+=48){
              if(i)await pauseSearch()
              if(run!==sequence)return
              for(const t of raw.slice(i,i+48))items.push({...asRow(t),modified:t[9]})
            }
            blocks.set(id,{key:idKey,items})
          }
        }
      }
      try{await Promise.all([take(),take(),take()])}finally{stopped=true}
      if(run!==sequence)return []
      // A withdrawal or publication during download invalidates the snapshot.
      const final=await loadPage('/articles.json?view=search&v='+key)
      if(run!==sequence)return []
      if(final.status!==204||final.headers.get('X-Scope-Index')!==key){
        if(retry)return searchRows(run,false)
        throw Error()
      }
      for(const block of blocks.values())rows.push(...block.items)
      rows.sort((a,b)=>b.modified-a.modified||(a.url<b.url?-1:a.url>b.url?1:0))
    }
    if(run!==sequence)return []
    extraTerms=terms;japaneseMatch=void 0
    indexInTab=searchKey(key)?{key,rows,blocks}:undefined
    return rows
  }
  function asRow(item){
      let [url, title, headline, summary, body, words, A = [], B = [], age] = Array.isArray(item) ? item : [item.url, item.title, item.headline, item.summary, item.body, [...item.keywords, ...item.related], item.aliases?.A, item.aliases?.B, item.age];
      if(headline===null)headline=title
      if(Array.isArray(summary))summary=body.slice(summary[0],summary[0]+summary[1])
      return {
        source:body,
        url,
        title,
        headline,
        summary,
        age,
        terms: words,
        titleKey: normalize(title),
        body: normalize(body),
        words: [headline, summary, ...words].map(normalize),
        A,
        B
      };
  }
  function rank(a, q) {
    return a.titleKey.includes(q) ? 3 : a.body.includes(q) ? 2 : a.words.some((s) => s.includes(q)) ? 1 : a.A.includes(q) ? 0.8 : a.B.includes(q) ? 0.6 : 0;
  }
  function text(tag, cls, value) {
    const el = document.createElement(tag);
    return el.className = cls, el.textContent = value, el;
  }
  function showCards(matches, area, target = results, prior) {
    let subset = matches;
    const box = document.createElement("div");
    if (matches.some((m) => m.age)) {
      let update2 = function(view) {
        subset = matches.filter((m) => includes(m.age, filter.selectedIndex)), count.textContent = subset.length + "件", box.replaceChildren(), subset.length ? drawCards(subset, area, box, view) : box.append(text("p", "empty-message", "この年齢の記事はまだありません。全年齢をお試しください。"));
      };
      var update = update2;
      const line = text("label", "age-filter", "対象年齢の目安"), filter = document.createElement("select"), count = text("span", "result-summary", "");
      filter.setAttribute("aria-label", "対象年齢の目安"), count.setAttribute("role", "status");
      for (const label of ["全年齢", "1歳", "2歳", "3歳", "4歳", "5歳", "6歳（就学前）", "小学1年生"]) {
        const option = document.createElement("option");
        option.textContent = label, filter.append(option);
      }
      const includes = (age, n) => {
        if (!n) return !0;
        if (!age) return !1;
        const [a, b = a] = age.split("～"), index = (s) => s === "小学1年生" ? 7 : s === "就学前" ? 6 : parseInt(s, 10);
        return index(a) <= n && n <= index(b);
      };
      filter.autocomplete = "off", line.append(filter, count), target.append(line), target.append(box), filter.onchange = () => update2(), prior?.age && (filter.selectedIndex = prior.age), update2(prior);
    } else
      target.append(box), drawCards(matches, area, box, prior);
  }
  function drawCards(matches, area, box, prior) {
    let shown = 0;
    const more = text("button", "search-button", "");
    more.type = "button";
    function append() {
      const fragment = document.createDocumentFragment(), start = shown, end = start ? start + 20 : Math.max(20, prior?.count || 0);
      for (const a of matches.slice(start, end)) {
        if (a.node) {
          fragment.append(a.node), shown++;
          continue;
        }
        const card = text("article", "result-item", ""), title = a.title || a.headline, link = text("a", "result-title", title);
        if (!/^\/(?:post-[a-f0-9]{20}|button-support)\.html$/.test(a.url)) throw Error();
        link.href = api + a.url, link.referrerPolicy = area ? "no-referrer" : "origin";
        {
          const heading = text(area ? "h2" : "h3", "result-heading", "");
          heading.append(link), card.append(heading);
        }
        const line = text("div", "result-info", "");
        a.headline && normalize(a.headline) !== normalize(title) && normalize(a.headline) !== normalize(a.summary) && line.append(text("span", "result-headline", a.headline)), a.summary && line.append(text("span", "result-summary", a.summary)), a.age && line.prepend(text("span", "result-age", "対象年齢の目安　" + a.age)), line.childElementCount && card.append(line), fragment.append(card), shown++;
      }
      const next = fragment.querySelector("a");
      shown < matches.length ? (more.textContent = "次の" + Math.min(20, matches.length - shown) + "件を表示（全" + matches.length + "件）", fragment.append(more)) : more.remove(), box.append(fragment), start && next.focus();
    }
    if (more.onclick = append, append(), prior) {
      const links = [...box.querySelectorAll("a.result-title")], next = links.find((a) => a.getAttribute("href") === prior.anchor) || links[Math.min(links.length - 1, prior.at)];
      next ? (next.focus({ preventScroll: !0 }), window.scrollBy(0, next.getBoundingClientRect().top - Math.min(prior.offset, innerHeight * 0.66))) : window.scrollTo(0, prior.scroll);
    }
  }
  let sequence = 0;
  function suggest(rows, q, select) {
    const scores=new Map()
    for(const row of rows){
      for(const source of [...row.terms,row.title]){
        const v=source.trim()
        if(!v||v.length>40||scores.has(v))continue
        const word=normalize(v)
        if(nearSpelling(q,word))scores.set(v,100)
      }
      if(scores.size>=3)break
    }
    const choices = [...scores.keys()].sort((a, b) => scores.get(b) - scores.get(a)).slice(0, 3);
    if (!choices.length) {
      const link=text("a","scope-anchor","5領域から探す")
      link.href="#domains-heading"
      link.onclick=ev=>{ev.preventDefault();const heading=document.getElementById("domains-heading");heading.tabIndex=-1;heading.focus();heading.scrollIntoView()}
      results.append(link)
      return
    }
    const group = text("div", "suggestions", "");
    group.append(text("p", "search-note", scores.size ? "関連する言葉で探す" : "掲載中の記事から探す"));
    for (const value of choices) {
      const b = text("button", "suggest-key", value);
      b.type = "button", b.onclick = () => select(value), group.append(b);
    }
    results.append(group);
  }
  function setupSearch() {
    let current;
    const clearSearch = text("button", "clear-search", "検索をクリア");
    clearSearch.type = "button", clearSearch.hidden = !0, document.querySelector(".search-note").after(clearSearch), results.removeAttribute("aria-live");
    function remember(term, replace) {
      current = { term };
      try {
        const key = crypto.randomUUID();
        history[replace ? "replaceState" : "pushState"]({ scopeSearch: key }, "", "#search"), current.key = key;
      } catch {
      }
    }
    function forget() {
      if (current = void 0, location.hash) try {
        history.replaceState(null, "", location.href.split("#")[0]);
      } catch {
      }
    }
    function queryFromLocation(hash) {
      if (hash.startsWith("q=")) {
        let term = "";
        try {
          term = decodeURIComponent(hash.slice(2)).slice(0, 120).trim();
        } catch {
        }
        return term ? remember(term, !0) : forget(), term;
      }
      return hash !== "search" ? "" : current && history.state?.scopeSearch === current.key ? current.term : (forget(), "");
    }
    async function show(submitted = !1, prior, auto=true) {
      ++changing;
      const run = ++sequence, hash = location.hash.slice(1);
      if (areas.has(hash)) {
        location.replace(areas.get(hash));
        return;
      }
      const query = current && !current.key ? current?.term || "" : queryFromLocation(hash);
      if (input.value = query, clearSearch.hidden = !query, results.replaceChildren(), results.hidden = !query, results.hidden) return;
      const heading = text("h2", "results-heading", "「" + query + "」の検索結果");
      heading.tabIndex = -1, results.append(heading), heading.focus({ preventScroll: !0 }), results.scrollIntoView({ block: "start" });
      const status = text("p", "empty-message", "記事を読み込んでいます…");
      status.setAttribute("role", "status"), status.setAttribute("aria-atomic", "true"), results.append(status);
      try {
        const area=areaOf(query)
        if(area){
          const reply=await loadPage('/areas/'+area+'.json')
          if(!reply.ok)throw Error()
          const rows=await reply.json()
          if(run!==sequence)return
          status.textContent=rows.length?rows.length+'件の記事があります。':'この領域で公開中の記事はまだありません。'
          if(rows.length)showCards(rows,false,results,prior)
          if(submitted)measure(rows.length?'s1':'s0')
          return
        }
        const rows=await searchRows(run)
        if(run!==sequence)return
        const q=normalize(query),score=rankQuery(query)
        const hits=[]
        for(let i=0;i<rows.length;i+=192){
          if(i)await pauseSearch()
          if(run!==sequence)return
          for(const a of rows.slice(i,i+192)){
            const value=score(a)
            if(value)hits.push({a,score:value})
          }
        }
        const matches=hits.sort((a,b)=>b.score-a.score).map(r=>snippet(r.a,query))
        if(submitted)measure(matches.length?'s1':'s0')
        matches.length ? (status.className = "result-announcement", status.textContent = matches.length + "件の記事があります。") : status.textContent = "該当する記事はまだありません。別の言葉でも検索してみてください。", matches.length ? showCards(matches, !1, results, prior) : suggest(rows, q, (value) => {
          remember(value, !0), show(!0);
        });
      } catch {
        if (run !== sequence) return;
        status.textContent = "記事を読み込めませんでした。時間をおいて再度お試しください。";
        const retry = text("button", "search-button", "もう一度読み込む");
        retry.type = "button", retry.onclick = () => {
          run === sequence && show(submitted, prior);
        }, results.append(retry);
        if(auto)setTimeout(()=>{if(run===sequence&&retry.isConnected&&input.value===query&&document.activeElement!==retry)show(submitted,prior,false)},2200)

      }
    }
    function submit(event) {
      event.preventDefault();
      const q = input.value.trim();
      if (!q) {
        clear();
        const hint = text("p", "empty-message", "検索する言葉を入力してください。");
        hint.setAttribute("role", "status"), results.replaceChildren(hint), results.hidden = !1, input.addEventListener("input", () => {
          hint.isConnected && (hint.remove(), results.hidden = !0);
        }, { once: !0 });
        return;
      }
      remember(q, location.hash === "#search"), show(!0);
    }
    document.getElementById("search-form").addEventListener("submit", submit);
    function clear() {
      forget(), show(), input.focus();
    }
    if (clearSearch.onclick = clear, input.addEventListener("input", () => {
      input.value === "" && (current || location.hash === "#search") && clear();
    }), input.maxLength = 120, input.placeholder === "知りたいこと・困っていることを入力") {
      const hint = input.placeholder, adapt = () => {
        input.placeholder = input.clientWidth < 336 ? "例：着替え" : hint;
      };
      adapt(), typeof ResizeObserver == "function" && new ResizeObserver(adapt).observe(input);
    }
    function restore() {
      const scroll = scrollY, age = results.querySelector("select")?.selectedIndex, count = results.querySelectorAll("a.result-title").length;
      show(!1, count || age ? { age, count, scroll } : void 0);
    }
    window.addEventListener("popstate", () => show()), window.addEventListener("pageshow", (e) => {
      e.persisted && restore();
    }), location.hash === "#search" && performance.getEntriesByType("navigation")[0]?.type === "back_forward" ? window.addEventListener("pageshow", () => setTimeout(() => {
      const view = historyPosition(); input.value.trim() && remember(input.value.trim(), !0); show(false, view);
    }, 0), { once: !0 }) : show();
  }
  function refreshArea() {
    const cards = document.getElementById("area-cards"), status = results.querySelector(".empty-message");
    status.setAttribute("role", "status");
    let counted=goingBack
    async function update(previous,auto=true) {
      const run = ++sequence, age = cards.querySelector("select")?.selectedIndex, count = cards.querySelectorAll("a.result-title").length, scroll = scrollY;
      status.hidden = !1, status.textContent = "記事を読み込んでいます…", cards.replaceChildren();
      try {
        const r = await loadPage("/areas/" + results.dataset.area + ".json");
        if (!r.ok) throw Error();
        const rows = await r.json();
        if (run !== sequence) return;
        if(!counted&&areaKeys.includes(results.dataset.area)){
          counted=true
          const count=()=>measure('a'+areaKeys.indexOf(results.dataset.area))
          if(document.prerendering)document.addEventListener('prerenderingchange',count,{once:true})
          else count()
        }
        if (!rows.length) {
          status.textContent = "この領域で公開中の記事はまだありません。";
          return;
        }
        status.hidden = !0, showCards(rows, !0, cards, previous || (count || age ? { age, count, scroll } : void 0));
      } catch {
        if (run !== sequence) return;
        status.hidden = !1, status.textContent = "記事を読み込めませんでした。";
        const retry = text("button", "search-button", "もう一度読み込む");
        retry.type = "button", retry.onclick = () => update(previous), cards.replaceChildren(retry);
        const link=text('a','scope-anchor','簡易版で一覧を開く')
        link.href=api+'/areas/'+results.dataset.area+'.html'
        cards.append(link)
        if(auto)setTimeout(()=>{if(run===sequence&&retry.isConnected&&!cards.contains(document.activeElement))update(previous,false)},2200)

      }
    }
    window.addEventListener("pageshow", (e) => {
      e.persisted && update(historyPosition());
    }), update(goingBack ? historyPosition() : undefined);
  }
  results.dataset.area ? refreshArea() : setupSearch();
  document.documentElement.dataset.scopeReady='true'
  const fallback=document.getElementById('load-fallback')
  if(fallback)fallback.hidden=true

})();
