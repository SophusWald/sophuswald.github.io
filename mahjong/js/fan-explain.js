/* Full explanations of every scoring pattern, in Chinese and English, for the 番种表 pages.
 * MJ.FAN_EXPLAIN[key] = { zh, en? }  – en falls back to MJ.TERMS[key].en
 * MJ.FAN_INTRO[rules] = { zh, en }   – what the system is and how it pays
 * Chinese text may use [[term]] markup (tappable words with pinyin).
 */
(function (root) {
  const MJ = (root.MJ = root.MJ || {});

  MJ.FAN_INTRO = {
    basic: {
      zh: `<p>这是本App的基础规则：任何完整的和牌都可以[[hu]]。把和牌里所有番种的[[fan]]数加起来就是总番数。</p>
        <p>[[dianpao]]：放炮的人付全部番数。[[zimo]]：其他三家每人各付全部番数。</p>`,
      en: `<p>This app's basic rules: any complete hand may win. Add up the 番 of every pattern in the hand.</p>
        <p>Won on a discard: the discarder pays the total. Self-drawn: each of the other three players pays the total.</p>`,
    },
    hongkong: {
      zh: `<p>港式麻将（本App采用的版本）：<b>三番起和</b>，不够三番不能和；<b>十番爆棚</b>，超过十番按十番算。番数按表换算成分数：3番=8分，4番=16分，5番=24分，6番=32分，7番=48分，8番=64分，9番=96分，10番=128分。</p>
        <p>[[banchong]]：放炮者付全数，另外两家各付一半；自摸时三家都付全数。本App不用花牌，也不算七对。香港各地的规矩差别很大，打之前最好先问清楚。</p>`,
      en: `<p>Hong Kong mahjong as this app plays it: <b>at least 3 番 to win</b>, and <b>10 番 is the limit</b> – anything above counts as 10. 番 are turned into points with a table: 3 → 8, 4 → 16, 5 → 24, 6 → 32, 7 → 48, 8 → 64, 9 → 96, 10 → 128.</p>
        <p>"Half gun" payment: the discarder pays in full and the other two pay half; on a self-draw all three pay in full. No flower tiles and no seven pairs here. House rules vary a lot in Hong Kong – ask before you play.</p>`,
    },
    guobiao: {
      zh: `<p>国标麻将（《中国麻将竞赛规则》）共有81个番种；本App不用花牌，所以列出80个。<b>八番起和</b>：总番数不足8番不能和。所有番种直接相加，没有倍数。</p>
        <p><b>计分</b>：每人先付[[difen]]8分；放炮者（自摸时三家）再付番数。例如12番点炮：放炮者付20分，另外两家各付8分。</p>
        <p><b>[[buji]]原则</b>：一个番种已经包含了另一个番种的条件时，后者不再计算，例如清一色不再算无字和缺一门。<b>[[taosuan]]原则</b>：几副牌组成一个番种后，每多算一个组合番种，都必须用到一副新的牌。</p>`,
      en: `<p>Chinese Official mahjong (the national competition rules) has 81 scoring patterns; this app plays without flower tiles, so 80 are listed. <b>You need at least 8 番 to win.</b> All patterns simply add up – there are no multipliers.</p>
        <p><b>Payment</b>: everyone pays a base of 8; the discarder (or, on a self-draw, everyone) also pays the hand's 番. A 12-番 win on a discard: the discarder pays 20, the other two pay 8 each.</p>
        <p><b>No double counting</b>: a pattern that is already implied by a bigger one isn't counted again – e.g. a full flush doesn't also score "no honors" or "one voided suit". <b>Account once</b>: once some sets have formed a pattern, each further combination pattern must bring in a new set.</p>`,
    },
  };

  const E = {};
  const add = (prefix, obj) => { for (const [k, v] of Object.entries(obj)) E[prefix + k] = typeof v === 'string' ? { zh: v } : v; };

  // ---------------- 基础 basic ----------------
  add('', {
    jibenhu: { zh: '和牌的基本分：只要和了就有1番。', en: 'The basic point for winning: every winning hand scores 1 番.' },
    zimo: '自己摸到和牌的那张牌。',
    menqing: '没有[[chi]]、[[peng]]或明杠（暗杠可以），全部靠自己摸牌完成。',
    pengpenghu: '由四副[[kezi]]（或杠）和一对[[jiang]]组成，没有[[shunzi]]。',
    hunyise: '只有一种花色的序数牌，加上字牌（风牌、箭牌）。',
    qingyise: '全部是同一种花色的序数牌，没有字牌。',
    ziyise: '全部由字牌（东南西北中发白）组成。',
    qidui: '由七个[[duizi]]组成的特殊和牌。吃过或碰过就不能做七对。',
    jianke: '中、发或白的刻子（或杠），每副1番。',
    menfengke: '和自己[[menfeng]]相同的风牌刻子。',
    quanfengke: '和[[quanfeng]]相同的风牌刻子。',
    xiaosanyuan: '两副箭牌刻子，第三种箭牌作将。',
    dasanyuan: '中、发、白三副刻子都有。',
    xiaosixi: '三副风牌刻子，第四种风牌作将。',
    dasixi: '东、南、西、北四副风牌刻子都有。',
    minggang: '用别人打出的牌开的杠，或在碰的基础上加杠，每个1番。',
    angang: '自己摸齐四张开的杠，每个2番。',
    gangshangkaihua: '开杠后补摸的那张牌正好和牌。',
    haidilaoyue: '自摸牌墙里最后一张牌和牌。',
    qiangganghu: '别人加杠（补杠）时，用他加上去的那张牌和牌。',
  });

  // ---------------- 港式 Hong Kong ----------------
  add('hk_', {
    dasixi: '东、南、西、北四副风牌刻子。爆棚（10番）。',
    xiaosixi: '三副风牌刻子，第四种风牌作将。本App按爆棚（10番）计算。',
    ziyise: '全部由字牌组成。爆棚。',
    qingyaojiu: '只由序数牌的一和九组成（四副幺九刻子和幺九将）。爆棚。',
    shisanyao: '一、九万筒条各一张，东南西北中发白各一张，再加其中任意一张成对。爆棚。',
    jiulian: '门前清时，同一花色按1112345678999排列，再和同花色任意一张。爆棚。',
    sianke: '“坎”是暗刻。四副刻子都是自己摸齐的（和别人打出的牌组成的不算）。爆棚。',
    sigang: '四个杠，一共十八张牌，像十八罗汉。爆棚。',
    dasanyuan: '中、发、白三副刻子都有。8番（已包含箭刻，不再另算）。',
    qingyise: '全部是同一花色的序数牌，没有字牌。7番。',
    xiaosanyuan: '两副箭牌刻子，第三种箭牌作将。5番（已包含箭刻）。',
    hunyise: '一种花色加字牌。3番，是最常见的达到三番的方法。',
    duiduihu: '四副刻子（或杠）加一对将，没有顺子。也叫碰碰和。3番。',
    hunyaojiu: '只由一、九和字牌组成。1番，通常和对对和一起出现。',
    pinghu: '四副顺子加一对将。1番。',
    menqing: '没有吃、碰、明杠，全靠自己摸牌。1番。',
    zimo: '自己摸到和牌的那张牌。1番，而且三家都要付全数。',
    jianke: '中、发或白的刻子，每副1番。',
    menfeng: '和自己门风相同的风牌刻子。1番。',
    quanfeng: '和圈风相同的风牌刻子。1番（门风和圈风相同时两番都算）。',
    haidi: '自摸牌墙里最后一张牌和牌。1番。',
    gangshang: '开杠后补摸的牌正好和牌。1番。',
    qianggang: '别人加杠时，用他加上去的那张牌和牌。1番。',
    jihu: '普通的和牌，什么番种都没有，0番。在三番起和的规则下不能和。',
  });

  // ---------------- 国标 Chinese Official ----------------
  add('gb_', {
    dasixi: '和牌中有东、南、西、北四副风刻（或杠），将牌不限。',
    dasanyuan: '和牌中有中、发、白三副箭刻（或杠）。',
    lvyise: '和牌只由二、三、四、六、八条和发组成——这些牌的牌面只有绿色。',
    jiulianbaodeng: '门前清时，同一花色按1112345678999排列，再和同花色的任意一张牌。这手牌能和九种牌。',
    sigang: '和牌中有四个杠，明杠、暗杠都算。',
    lianqidui: '同一花色、数字相连的七个对子，例如 22 33 44 55 66 77 88。',
    shisanyao: '一、九万筒条各一张，东南西北中发白各一张，共十三种，再加其中任意一张成对。',
    qingyaojiu: '和牌只由序数牌的一和九组成：幺九刻子和幺九将牌。',
    xiaosixi: '三副风刻，第四种风牌作将。',
    xiaosanyuan: '两副箭刻，第三种箭牌作将。',
    ziyise: '和牌全部由字牌（风牌和箭牌）组成。',
    sianke: '四个暗刻（暗杠也算）。和别人打出的牌而成的刻子不算暗刻。',
    yiseshuanglonghui: '同一花色的两组123、两组789，再以同花色的5作将。',
    yisesitongshun: '同一花色、数字相同的四副顺子，例如 234 234 234 234。',
    yisesijiegao: '同一花色、数字依次递增一的四副刻子，例如 333 444 555 666。',
    yisesibugao: '同一花色的四副顺子，起始数字依次递增一（123 234 345 456）或依次递增二（123 345 567 789）。',
    sangang: '和牌中有三个杠。',
    hunyaojiu: '和牌只由幺九牌和字牌组成，全部是刻子和将牌。',
    qidui: '由七个对子组成的和牌。四张相同的牌可以算两个对子。',
    qixingbukao: '东南西北中发白七张字牌各一张，再加七张组合龙里的牌（不同花色的147、258、369），十四张互不相靠。',
    quanshuangke: '和牌只由二、四、六、八的刻子和将牌组成。',
    qingyise: '和牌全部是同一花色的序数牌，没有字牌。',
    yisesantongshun: '同一花色、数字相同的三副顺子，例如 456 456 456。',
    yisesanjiegao: '同一花色、数字依次递增一的三副刻子，例如 777 888 999。',
    quanda: '和牌只由七、八、九组成。',
    quanzhong: '和牌只由四、五、六组成。',
    quanxiao: '和牌只由一、二、三组成。',
    qinglong: '同一花色的123、456、789三副顺子。',
    sanseshuanglonghui: '两种花色各有123和789，第三种花色的5作将。',
    yisesanbugao: '同一花色的三副顺子，起始数字依次递增一（234 345 456）或依次递增二（123 345 567）。',
    quandaiwu: '每副刻子、顺子和将牌都含有5。',
    santongke: '三种花色、数字相同的三副刻子，例如 555万 555筒 555条。',
    sananke: '三个暗刻（暗杠也算）。',
    quanbukao: '十四张单张，互不相靠：从组合龙（三种花色分别取147、258、369）和七种字牌里选出十四张。',
    zuhelong: '147、258、369分别在三种不同花色中，组成九张的“龙”，再加一副面子和一对将。',
    dayuwu: '和牌只由六、七、八、九组成。',
    xiaoyuwu: '和牌只由一、二、三、四组成。',
    sanfengke: '和牌中有三副风刻。',
    hualong: '三种花色分别有123、456、789，像一条花色不同的龙。',
    tuibudao: '只由倒过来看一样的牌组成：一二三四五八九筒、二四五六八九条和白板。',
    sansesantongshun: '三种花色、数字相同的三副顺子，例如 345万 345筒 345条。',
    sansesanjiegao: '三种花色、数字依次递增一的三副刻子，例如 333万 444筒 555条。',
    wufanhe: '和牌后数不出任何番种（花牌除外）时，计8番。注意：自摸也是番种，所以自摸的“鸡和”只有1番，不能和。',
    miaoshouhuichun: '自摸牌墙里最后一张牌和牌。',
    haidilaoyue: '和别人打出的最后一张牌。',
    gangshangkaihua: '开杠后补摸的那张牌正好和牌。',
    qiangganghe: '别人加杠（补杠）时，用他加上去的那张牌和牌。',
    pengpenghe: '由四副刻子（或杠）和将牌组成。',
    hunyise: '由一种花色的序数牌和字牌组成。',
    sansesanbugao: '三种花色的三副顺子，起始数字依次递增一，例如 123万 234筒 345条。',
    wumenqi: '和牌中万、筒、条、风牌、箭牌五种牌都有。',
    quanqiuren: '四副面子全部靠吃、碰、明杠得来，最后单钓别人打出的牌作将和牌。',
    shuangangang: '和牌中有两个暗杠。',
    shuangjianke: '和牌中有两副箭刻（或杠）。',
    quandaiyao: '每副面子和将牌都含有幺九牌（一或九）或字牌。',
    buqiuren: '没有吃、碰、明杠（暗杠可以），而且自摸和牌。',
    shuangminggang: '和牌中有两个明杠。',
    hejuezhang: '和的这张牌，其余三张已经亮在桌面上（牌河里或别人的明牌里）。',
    jianke: '中、发或白的刻子（或杠）。',
    quanfengke: '与圈风相同的风刻。',
    menfengke: '与自己门风相同的风刻。',
    menqianqing: '没有吃、碰、明杠（暗杠可以），和别人打出的牌。',
    pinghe: '由四副顺子和一对序数牌将组成。',
    siguiyi: '和牌中有四张相同的牌，但没有开成杠。',
    shuangtongke: '两种花色、数字相同的两副刻子。',
    shuanganke: '和牌中有两个暗刻（暗杠也算）。',
    angang: '自己摸齐四张开的杠。',
    duanyao: '和牌中没有一、九和字牌。',
    yibangao: '同一花色、数字相同的两副顺子。',
    xixiangfeng: '两种花色、数字相同的两副顺子。',
    lianliu: '同一花色两副首尾相连的顺子，组成六张连续的牌，例如 234 567。',
    laoshaofu: '同一花色的123和789两副顺子。',
    yaojiuke: '一或九的刻子，或者不是门风、圈风的风刻。',
    minggang: '用别人打出的牌开的杠，或者在碰的基础上加杠。',
    queyimen: '万、筒、条三种花色中缺少一种。',
    wuzi: '和牌中没有字牌。',
    bianzhang: '单和12后面的3或89前面的7，并且只有这一张能和。',
    kanzhang: '和顺子中间的那张牌，并且只有这一张能和。',
    dandiaojiang: '只等将牌的那一张牌，并且只有这一张能和。',
    zimo: '自己摸到和牌的那张牌。',
  });

  MJ.FAN_EXPLAIN = E;
})(typeof window !== 'undefined' ? window : globalThis);
